import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createEmptyCup,
  evaluateTea,
  generateCustomerOrder,
  getCupLiquidMetrics,
  getDayTarget,
  getUpgradeCost,
  loadPersistentData,
  savePersistentData,
} from './config';
import {
  createCustomerVisual,
  createInceBelliAssembly,
  createLemonDish,
  createSemaver,
  createSimitBasket,
  createSugarBowl,
  createUpperTeapot,
  type CustomerVisual,
  type InceBelliRig,
  type SemaverRig,
  type TeapotRig,
} from './models';
import { TeaSoundEngine } from './sound';
import { createTexturePack, type TexturePack } from './textures';
import type {
  CameraPreset,
  CustomerOrder,
  DaySummary,
  GamePhase,
  HudSnapshot,
  PersistentData,
  ServeFeedback,
  TeaCupState,
  UpgradeId,
} from './types';

interface CustomerEntity {
  order: CustomerOrder;
  visual: CustomerVisual;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  state: 'walking_in' | 'waiting' | 'leaving_happy' | 'leaving_sad';
  leaveTimer: number;
  walkPhase: number;
  waveTimer: number;
}

interface SteamParticle {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  active: boolean;
}

interface SparkleParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

interface FlyingSugar {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  t: number;
  active: boolean;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: THREE.Vector3; target: THREE.Vector3 }
> = {
  counter: {
    pos: new THREE.Vector3(0.05, 2.38, 3.22),
    target: new THREE.Vector3(0.0, 1.34, -0.35),
  },
  closeup: {
    pos: new THREE.Vector3(0.18, 1.66, 1.68),
    target: new THREE.Vector3(0.05, 1.24, 0.05),
  },
  shop: {
    pos: new THREE.Vector3(2.45, 2.55, 4.15),
    target: new THREE.Vector3(-0.15, 1.38, -0.65),
  },
};

const COUNTER_TOP_Y = 1.05;
const GLASS_HOME = new THREE.Vector3(0.05, COUNTER_TOP_Y, 0.14);
const GLASS_UNDER_SEMAVER = new THREE.Vector3(-0.37, COUNTER_TOP_Y, -0.11);
const GLASS_SERVE_POS = new THREE.Vector3(0.05, COUNTER_TOP_Y, -0.78);
const TEAPOT_HOME = new THREE.Vector3(-0.88, COUNTER_TOP_Y + 1.18, -0.02);
const TEAPOT_POUR_POS = new THREE.Vector3(-0.43, COUNTER_TOP_Y + 0.58, 0.14);

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();

export class TeaShopEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: TexturePack;
  private sound = new TeaSoundEngine();
  private isSoftwareGl: boolean;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private elapsed = 0;
  private lastHudPush = 0;
  private hudDirty = true;

  // Lighting
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private lanternLights: THREE.PointLight[] = [];
  private fog!: THREE.FogExp2;

  // Hero 3D rigs
  private glassRig!: InceBelliRig;
  private teapotRig!: TeapotRig;
  private semaverRig!: SemaverRig;
  private sugarBowl!: THREE.Group;
  private lemonDish!: THREE.Group;
  private simitBasket!: THREE.Group;
  private demStream!: THREE.Mesh;
  private waterStream!: THREE.Mesh;
  private demStreamMat!: THREE.MeshPhysicalMaterial;
  private waterStreamMat!: THREE.MeshPhysicalMaterial;

  // Particles
  private steamPool: SteamParticle[] = [];
  private sparklePool: SparkleParticle[] = [];
  private flyingSugar: FlyingSugar | null = null;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private proxyMeshes: THREE.Mesh[] = [];
  private lastRaycastAt = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private hoveredPart: string | null = null;

  // Camera transition
  private cameraPreset: CameraPreset = 'counter';
  private cameraTransitioning = false;
  private camGoalPos = CAMERA_PRESETS.counter.pos.clone();
  private camGoalTarget = CAMERA_PRESETS.counter.target.clone();

  // Game state
  private persistent: PersistentData;
  private phase: GamePhase = 'title';
  private dayServed = 0;
  private dayTarget = 5;
  private dayRevenue = 0;
  private dayTips = 0;
  private dayMissed = 0;
  private dayPerfect = 0;
  private combo = 0;
  private dayBestCombo = 0;
  private timeProgress = 0.08;
  private nextOrderId = 1;
  private spawnTimer = 1.2;

  private demStock = 100;
  private waterStock = 100;
  private steeping = 0; // 0 ready, >0 brewing

  private cup: TeaCupState = createEmptyCup();
  private pouring: 'none' | 'dem' | 'water' | 'stir' = 'none';
  private glassSlidingOut = 0; // 0..1 when serving
  private cupRipple = 0;
  private spoonAngle = 0;
  private customers: CustomerEntity[] = [];
  private feedback: ServeFeedback | null = null;
  private feedbackTimer = 0;
  private summary: DaySummary | null = null;
  private toast: string | null = null;
  private toastTimer = 0;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handleContextLostBound: (e: Event) => void;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.persistent = loadPersistentData();
    this.sound.setMuted(this.persistent.muted);
    this.dayTarget = getDayTarget(this.persistent.day);

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8d9e6');
    this.fog = new THREE.FogExp2('#d8cbb8', 0.032);
    this.scene.fog = this.fog;

    const initAspect = width / height;
    const initFov = this.computeResponsiveFov(initAspect);
    this.camera = new THREE.PerspectiveCamera(initFov, initAspect, 0.1, 80);
    this.camera.position.copy(CAMERA_PRESETS.counter.pos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    // Zero-dependency procedural studio environment map for copper, brass, silver & glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTexturePack(maxAniso);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.counter.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 6.2;
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.5;
    this.controls.minAzimuthAngle = -Math.PI * 0.42;
    this.controls.maxAzimuthAngle = Math.PI * 0.42;
    this.controls.addEventListener('start', () => {
      this.cameraTransitioning = false;
    });
    this.controls.update();

    this.setupLighting();
    this.buildShopEnvironment();
    this.buildCounterHeroProps();
    this.buildSteamAndSparkles();
    this.buildRaycastProxies();

    // Seed one friendly ambient customer on title screen so shop feels alive immediately
    this.spawnCustomer(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);

    this.pushSnapshot(true);
    this.clock.start();
    this.tick();
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x805d3f, 0.85);
    this.hemiLight.position.set(0, 12, 0);
    this.scene.add(this.hemiLight);

    // Warm sunlit key light coming from street-side front-left
    this.keyLight = new THREE.DirectionalLight(0xfff1d4, 2.25);
    this.keyLight.position.set(-4.5, 6.2, 4.8);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    const d = 5.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    // Cool rim/backlight to separate copper teapot & customers from warm plaster
    this.rimLight = new THREE.DirectionalLight(0xaecae8, 0.78);
    this.rimLight.position.set(4.5, 4.2, -5.2);
    this.scene.add(this.rimLight);

    // Two cozy hanging brass pendant point lights above the counter
    for (const lx of [-1.25, 1.25]) {
      const pLight = new THREE.PointLight(0xffcb78, 1.5, 8.5, 1.6);
      pLight.position.set(lx, 2.75, 0.15);
      this.scene.add(pLight);
      this.lanternLights.push(pLight);
    }
  }

  private buildShopEnvironment() {
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      roughness: 0.62,
      metalness: 0.04,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: 0x3f2818,
      roughness: 0.58,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      metalness: 0.9,
      roughness: 0.22,
    });
    const marbleMat = new THREE.MeshStandardMaterial({
      map: this.textures.marble,
      roughness: 0.18,
      metalness: 0.04,
    });
    const tileMat = new THREE.MeshStandardMaterial({
      map: this.textures.tileBacksplash,
      roughness: 0.28,
      metalness: 0.05,
    });
    const plasterMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPlaster,
      roughness: 0.92,
      metalness: 0.0,
    });
    const streetMat = new THREE.MeshStandardMaterial({
      map: this.textures.cobblestone,
      roughness: 0.88,
      metalness: 0.02,
    });

    // Extended cobblestone street outside (customers walk here at Z < -0.6)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), streetMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Interior warm wood plank floor behind counter
    const shopFloor = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 5.2), darkWoodMat);
    shopFloor.rotation.x = -Math.PI / 2;
    shopFloor.position.set(0, 0.02, 2.0);
    shopFloor.receiveShadow = true;
    this.scene.add(shopFloor);

    // Counter main body (centered at Z = 0, top surface at Y = 1.05)
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.97, 1.38), woodMat);
    counterBase.position.set(0, 0.485, -0.02);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    this.scene.add(counterBase);

    // Decorative front Turkish tile inset on customer-facing & subtle top trim
    const counterFrontTrim = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.72, 0.04), tileMat);
    counterFrontTrim.position.set(0, 0.5, -0.71);
    this.scene.add(counterFrontTrim);

    // Anatolian marble countertop slab
    const marbleSlab = new THREE.Mesh(new THREE.BoxGeometry(4.02, 0.08, 1.54), marbleMat);
    marbleSlab.position.set(0, COUNTER_TOP_Y - 0.04, -0.02);
    marbleSlab.castShadow = true;
    marbleSlab.receiveShadow = true;
    this.scene.add(marbleSlab);

    // Brass edge moulding along front & rear lip
    for (const tz of [-0.79, 0.75]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.04, 0.032, 0.022), brassMat);
      strip.position.set(0, COUNTER_TOP_Y - 0.04, tz);
      this.scene.add(strip);
    }

    // Wooden shop side pillars creating the open-air archway frame
    for (const px of [-2.05, 2.05]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.44), darkWoodMat);
      pillar.position.set(px, 1.8, -0.78);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.52), brassMat);
      cap.position.set(px, 2.95, -0.78);
      this.scene.add(cap);
    }

    // Top beam / lintel supporting the Bİ ÇAY wooden fascia sign
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.42, 0.48), darkWoodMat);
    beam.position.set(0, 3.22, -0.78);
    beam.castShadow = true;
    this.scene.add(beam);

    // Hand-painted Bİ ÇAY sign visible on the front inside face above the window!
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.58, 0.06),
      [
        darkWoodMat,
        darkWoodMat,
        darkWoodMat,
        darkWoodMat,
        new THREE.MeshStandardMaterial({
          map: this.textures.shopSign,
          roughness: 0.45,
          metalness: 0.12,
        }),
        new THREE.MeshStandardMaterial({
          map: this.textures.shopSign,
          roughness: 0.45,
          metalness: 0.12,
        }),
      ],
    );
    signBoard.position.set(0, 3.05, -0.49);
    signBoard.castShadow = true;
    this.scene.add(signBoard);

    // Left & right interior side walls with İznik ceramic tile wainscot
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 4.2), plasterMat);
      wall.position.set(side * 2.28, 1.9, 1.15);
      wall.receiveShadow = true;
      this.scene.add(wall);

      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.55, 4.15), tileMat);
      dado.position.set(side * 2.13, 0.88, 1.15);
      dado.receiveShadow = true;
      this.scene.add(dado);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 4.15), darkWoodMat);
      rail.position.set(side * 2.12, 1.66, 1.15);
      this.scene.add(rail);
    }

    // Small decorative tea glass rack on right side wall
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 1.3), darkWoodMat);
    shelf.position.set(1.98, 2.02, -0.05);
    shelf.castShadow = true;
    this.scene.add(shelf);

    // Stack of gleaming spare ince belli glasses on right shelf
    const spareGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xeef6fc,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.55,
      clearcoat: 1,
    });
    for (let i = 0; i < 4; i++) {
      const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.22, 14), spareGlassMat);
      sg.position.set(1.98, 2.16, -0.45 + i * 0.26);
      this.scene.add(sg);
    }

    // Cozy brass pendant lanterns hanging over the counter
    for (const lx of [-1.25, 1.25]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 8), darkWoodMat);
      cord.position.set(lx, 3.35, 0.15);
      this.scene.add(cord);

      const shadePts = [
        new THREE.Vector2(0.02, 0.16),
        new THREE.Vector2(0.09, 0.12),
        new THREE.Vector2(0.24, -0.02),
        new THREE.Vector2(0.26, -0.05),
      ];
      const shade = new THREE.Mesh(
        new THREE.LatheGeometry(shadePts, 20),
        new THREE.MeshStandardMaterial({
          color: 0xd49c42,
          metalness: 0.88,
          roughness: 0.26,
          side: THREE.DoubleSide,
        }),
      );
      shade.position.set(lx, 2.9, 0.15);
      this.scene.add(shade);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffe4ad }),
      );
      bulb.position.set(lx, 2.84, 0.15);
      this.scene.add(bulb);
    }

    // Classic striped awning extending outward over the waiting street edge
    const awningMat = new THREE.MeshStandardMaterial({
      color: 0x8d2b24,
      roughness: 0.86,
      side: THREE.DoubleSide,
    });
    const awning = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.45), awningMat);
    awning.position.set(0, 3.05, -1.62);
    awning.rotation.x = Math.PI * 0.34;
    awning.castShadow = true;
    this.scene.add(awning);

    // Outdoor Istanbul street scene (sunny facades, potted plants, small tea table & tabure stools)
    this.buildStreetBackground(plasterMat, darkWoodMat, brassMat);
  }

  private buildStreetBackground(
    plasterMat: THREE.Material,
    darkWoodMat: THREE.Material,
    brassMat: THREE.Material,
  ) {
    // Distant warm pastel Istanbul apartment facades across the narrow alley
    const facadeColors = [0xd9b892, 0xc7a38a, 0xbec9c2, 0xdfc9a8, 0xcbb198];
    const buildings: Array<[number, number, number, number, number]> = [
      [-6.5, 4.2, -9.5, 4.6, 8.4],
      [-2.0, 3.9, -10.2, 4.5, 7.8],
      [2.6, 4.4, -9.8, 4.6, 8.8],
      [7.2, 4.0, -9.2, 4.8, 8.0],
    ];
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x3b4956,
      roughness: 0.25,
      metalness: 0.3,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf0e8da, roughness: 0.8 });

    buildings.forEach(([x, y, z, w, h], idx) => {
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.wallPlaster,
        color: facadeColors[idx % facadeColors.length],
        roughness: 0.9,
      });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.2), mat);
      b.position.set(x, y, z);
      b.receiveShadow = true;
      this.scene.add(b);

      // Framed windows
      for (const wy of [2.2, 4.4, 6.4]) {
        for (const wx of [-1.1, 0, 1.1]) {
          const wf = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.18, 0.08), frameMat);
          wf.position.set(x + wx, wy, z + 1.11);
          this.scene.add(wf);
          const wg = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.04, 0.1), windowMat);
          wg.position.set(x + wx, wy, z + 1.12);
          this.scene.add(wg);
        }
      }
    });

    // Potted olive/geranium planters flanking the shop doorway
    for (const px of [-2.45, 2.45]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.2, 0.44, 16),
        new THREE.MeshStandardMaterial({ color: 0xa45435, roughness: 0.85 }),
      );
      pot.position.set(px, 0.22, -1.65);
      pot.castShadow = true;
      this.scene.add(pot);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.72, 10), darkWoodMat);
      trunk.position.set(px, 0.72, -1.65);
      this.scene.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4c6b42, roughness: 0.82 });
      for (let i = 0; i < 4; i++) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26 + (i % 2) * 0.06, 0), leafMat);
        crown.position.set(
          px + Math.cos(i * 1.6) * 0.16,
          1.1 + (i % 2) * 0.14,
          -1.65 + Math.sin(i * 1.6) * 0.14,
        );
        crown.castShadow = true;
        this.scene.add(crown);
      }
    }

    // Small sidewalk round tea table & two classic Turkish tabure stools
    const tableGroup = new THREE.Group();
    tableGroup.position.set(-2.3, 0, -3.5);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.72, 12), darkWoodMat);
    pole.position.y = 0.36;
    pole.castShadow = true;
    tableGroup.add(pole);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24), brassMat);
    top.position.y = 0.73;
    top.castShadow = true;
    tableGroup.add(top);
    this.scene.add(tableGroup);

    for (const sx of [-2.95, -1.65]) {
      const stool = new THREE.Group();
      stool.position.set(sx, 0, -3.5);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.34), darkWoodMat);
      seat.position.y = 0.45;
      seat.castShadow = true;
      stool.add(seat);
      for (const lx of [-0.13, 0.13]) {
        for (const lz of [-0.13, 0.13]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.45, 0.045), plasterMat);
          leg.position.set(lx, 0.225, lz);
          stool.add(leg);
        }
      }
      this.scene.add(stool);
    }
  }

  private buildCounterHeroProps() {
    // Copper Semaver on the left
    this.semaverRig = createSemaver(this.textures);
    this.semaverRig.group.position.set(-0.88, COUNTER_TOP_Y, -0.02);
    this.semaverRig.group.rotation.y = 0.18;
    this.scene.add(this.semaverRig.group);

    // Hammered copper üst demlik resting on top of the semaver
    this.teapotRig = createUpperTeapot(this.textures);
    this.teapotRig.pivot.position.copy(TEAPOT_HOME);
    this.scene.add(this.teapotRig.pivot);

    // Center hero tulip-shaped ince belli glass + saucer + silver spoon + simit side plate
    this.glassRig = createInceBelliAssembly(this.textures, this.isSoftwareGl);
    this.glassRig.group.position.copy(GLASS_HOME);
    this.scene.add(this.glassRig.group);

    // Sugar bowl (Küp Şekerlik) right of glass
    this.sugarBowl = createSugarBowl(this.textures);
    this.sugarBowl.position.set(0.68, COUNTER_TOP_Y, -0.14);
    this.scene.add(this.sugarBowl);

    // Lemon dish (Limon Tabağı) front-right
    this.lemonDish = createLemonDish(this.textures);
    this.lemonDish.position.set(0.95, COUNTER_TOP_Y, 0.24);
    this.scene.add(this.lemonDish);

    // Warm braided Simit basket on far right
    this.simitBasket = createSimitBasket(this.textures);
    this.simitBasket.position.set(1.36, COUNTER_TOP_Y, -0.12);
    this.scene.add(this.simitBasket);

    // Realistic pouring streams (hidden until pouring!)
    this.demStreamMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#6b120b'),
      emissive: new THREE.Color('#3d0805'),
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      clearcoat: 1,
    });
    this.demStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.009, 1, 10),
      this.demStreamMat,
    );
    this.demStream.visible = false;
    this.demStream.renderOrder = 6;
    this.scene.add(this.demStream);

    this.waterStreamMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e8f4fc'),
      roughness: 0.04,
      metalness: 0.02,
      transparent: true,
      opacity: 0.56,
      clearcoat: 1,
    });
    this.waterStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.01, 1, 10),
      this.waterStreamMat,
    );
    this.waterStream.visible = false;
    this.waterStream.renderOrder = 6;
    this.scene.add(this.waterStream);
  }

  private buildSteamAndSparkles() {
    const steamMatBase = new THREE.SpriteMaterial({
      map: this.textures.steamPuff,
      transparent: true,
      depthWrite: false,
      opacity: 0.25,
    });

    // Pool of 26 soft steam sprites rising from semaver, teapot & glass
    for (let i = 0; i < 26; i++) {
      const mat = steamMatBase.clone();
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.steamPool.push({
        sprite,
        origin: new THREE.Vector3(),
        age: Math.random() * 2,
        life: 1.8 + Math.random() * 1.1,
        vx: 0,
        vy: 0.3,
        vz: 0,
        baseScale: 0.22,
        active: false,
      });
    }

    // Gold sparkle burst on perfect serves
    const sparkGeo = new THREE.OctahedronGeometry(0.036, 0);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf4c44e : 0xffe9a8,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparklePool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.85,
        active: false,
      });
    }
  }

  private buildRaycastProxies() {
    const makeProxy = (
      name: string,
      action: string,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      m.position.set(x, y, z);
      m.userData = { partName: name, action };
      this.scene.add(m);
      this.proxyMeshes.push(m);
    };

    makeProxy('Üst Demlik (Dem Dök)', 'dem', 0.65, 0.52, 0.55, -0.88, COUNTER_TOP_Y + 1.4, -0.02);
    makeProxy('Bakır Semaver (Sıcak Su)', 'water', 0.86, 1.05, 0.82, -0.88, COUNTER_TOP_Y + 0.56, -0.02);
    makeProxy('İnce Belli (Karıştır)', 'stir', 0.46, 0.46, 0.46, 0.05, COUNTER_TOP_Y + 0.22, 0.14);
    makeProxy('Küp Şekerlik (+1 Şeker)', 'sugar', 0.44, 0.34, 0.44, 0.68, COUNTER_TOP_Y + 0.16, -0.14);
    makeProxy('Limon Tabağı (+Limon)', 'lemon', 0.44, 0.26, 0.44, 0.95, COUNTER_TOP_Y + 0.12, 0.24);
    makeProxy('Simit Sepeti (+Simit)', 'simit', 0.64, 0.42, 0.64, 1.36, COUNTER_TOP_Y + 0.2, -0.12);
  }

  // ---- Public API invoked by React HUD ----

  public startDay() {
    this.sound.playCustomerArrive();
    this.phase = 'playing';
    this.dayServed = 0;
    this.dayRevenue = 0;
    this.dayTips = 0;
    this.dayMissed = 0;
    this.dayPerfect = 0;
    this.combo = 0;
    this.dayBestCombo = 0;
    this.timeProgress = 0.04;
    this.dayTarget = getDayTarget(this.persistent.day);
    this.demStock = 100;
    this.waterStock = 100;
    this.steeping = 0;
    this.summary = null;
    this.feedback = null;
    this.cup = createEmptyCup();
    this.pouring = 'none';
    this.spawnTimer = 0.6;

    // Clear previous day customers smoothly
    for (const c of this.customers) {
      this.scene.remove(c.visual.group);
    }
    this.customers = [];
    this.spawnCustomer(false);
    this.setCameraPreset('counter');
    this.showToast(`Gün ${this.persistent.day} başladı — İlk müşteri geliyor!`);
    this.pushSnapshot(true);
  }

  public nextDay() {
    this.persistent.day += 1;
    savePersistentData(this.persistent);
    this.startDay();
  }

  public restartDay() {
    this.startDay();
  }

  public togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.setPouring('none');
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
    this.pushSnapshot(true);
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    const cfg = CAMERA_PRESETS[preset];
    this.camGoalPos.copy(cfg.pos);
    this.camGoalTarget.copy(cfg.target);
    this.cameraTransitioning = true;
    this.pushSnapshot(true);
  }

  public toggleMute() {
    this.persistent.muted = !this.persistent.muted;
    this.sound.setMuted(this.persistent.muted);
    savePersistentData(this.persistent);
    this.pushSnapshot(true);
  }

  public setPouring(mode: 'none' | 'dem' | 'water' | 'stir') {
    if (this.phase !== 'playing') {
      this.pouring = 'none';
      return;
    }
    if (mode === 'dem' && this.steeping > 0) {
      this.showToast('Çay demleniyor, birkaç saniye bekle.');
      this.pouring = 'none';
      return;
    }
    if (mode === 'dem' && this.demStock <= 1) {
      this.showToast('Dem bitti! "Çay Demle" ile tazele.');
      this.pouring = 'none';
      return;
    }
    if (mode === 'water' && this.waterStock <= 1) {
      this.showToast('Semaver suyu azaldı! "Çay Demle" ile doldur.');
      this.pouring = 'none';
      return;
    }
    if (mode === 'stir' && this.cup.dem + this.cup.water < 5) {
      this.showToast('Önce bardağa dem ve sıcak su ekle.');
      this.pouring = 'none';
      return;
    }
    this.pouring = mode;
    this.hudDirty = true;
  }

  public addSugar() {
    if (this.phase !== 'playing') return;
    if (this.cup.sugar >= 4) {
      this.showToast('Bu bardak yeterince şekerli oldu.');
      return;
    }
    this.cup.sugar += 1;
    this.cup.stirred = Math.max(0, this.cup.stirred - 25);
    this.cupRipple = 1.0;
    this.sound.playSugarDrop();
    this.launchSugarCubeAnimation();
    this.hudDirty = true;
  }

  public addLemon() {
    if (this.phase !== 'playing') return;
    if (this.cup.lemon) {
      this.cup.lemon = false;
      this.showToast('Limon çıkarıldı.');
    } else {
      this.cup.lemon = true;
      this.cupRipple = 0.85;
      this.sound.playLemonDrop();
    }
    this.hudDirty = true;
  }

  public toggleSimit() {
    if (this.phase !== 'playing') return;
    this.cup.hasSimit = !this.cup.hasSimit;
    if (this.cup.hasSimit) {
      this.sound.playSimitPlace();
      this.showToast('Taze simit tabağa eklendi.');
    }
    this.hudDirty = true;
  }

  public dumpGlass() {
    if (this.phase !== 'playing') return;
    if (this.cup.dem + this.cup.water < 1 && this.cup.sugar === 0 && !this.cup.lemon && !this.cup.hasSimit) {
      return;
    }
    this.cup = createEmptyCup();
    this.pouring = 'none';
    this.sound.playDump();
    this.showToast('Bardak döküldü, yeni bardak hazır.');
    this.hudDirty = true;
  }

  public brewFreshDem() {
    if (this.phase !== 'playing') return;
    if (this.steeping > 0) return;
    this.steeping = 1.0;
    this.demStock = 100;
    this.waterStock = 100;
    this.sound.playBrewSteam();
    this.showToast('Taze Rize çayı ve su dolduruldu, demleniyor...');
    this.hudDirty = true;
  }

  public buyUpgrade(id: UpgradeId) {
    const level = this.persistent.upgrades[id];
    if (level >= 3) return;
    const cost = getUpgradeCost(id, level);
    if (this.persistent.money < cost) {
      this.showToast('Yeterli bakiye yok.');
      return;
    }
    this.persistent.money -= cost;
    this.persistent.upgrades[id] = level + 1;
    savePersistentData(this.persistent);
    this.sound.playServeCoin(true);
    this.spawnSparkles(new THREE.Vector3(0.05, COUNTER_TOP_Y + 0.35, 0.14));
    this.showToast('Dükkan geliştirildi!');
    this.pushSnapshot(true);
  }

  public serveTea() {
    if (this.phase !== 'playing') return;
    const active = this.getActiveCustomer();
    if (!active) {
      this.showToast('Şu an sırada bekleyen müşteri yok.');
      return;
    }
    if (this.cup.dem + this.cup.water < 8) {
      this.showToast('Önce bardağa dem ve sıcak su doldur!');
      return;
    }

    this.pouring = 'none';
    const evalResult = evaluateTea(this.cup, active.order, this.persistent.upgrades);
    const patienceRatio = THREE.MathUtils.clamp(
      active.order.patience / active.order.maxPatience,
      0,
      1,
    );

    const earned = evalResult.isBad
      ? Math.round(active.order.basePrice * 0.25)
      : Math.round(active.order.basePrice * (0.55 + (evalResult.accuracy / 100) * 0.45));
    const tipBase = evalResult.isPerfect ? 12 + patienceRatio * 10 : evalResult.accuracy >= 72 ? 4 + patienceRatio * 6 : 0;
    const tipMultiplier = 1 + this.persistent.upgrades.gumus * 0.35;
    const tip = Math.round(tipBase * tipMultiplier);

    if (evalResult.isPerfect) {
      this.combo += 1;
      this.dayPerfect += 1;
      this.dayBestCombo = Math.max(this.dayBestCombo, this.combo);
      this.persistent.bestCombo = Math.max(this.persistent.bestCombo, this.combo);
      this.spawnSparkles(new THREE.Vector3(0.05, COUNTER_TOP_Y + 0.45, -0.35));
    } else if (evalResult.isBad) {
      this.combo = 0;
    }

    this.dayServed += 1;
    this.dayRevenue += earned + tip;
    this.dayTips += tip;
    this.persistent.money += earned + tip;
    this.persistent.totalServed += 1;
    savePersistentData(this.persistent);

    this.sound.playServeCoin(evalResult.isPerfect);

    this.feedback = {
      id: Date.now(),
      customerName: active.order.name,
      verdict: evalResult.verdict,
      earned,
      tip,
      accuracy: evalResult.accuracy,
      isPerfect: evalResult.isPerfect,
      isBad: evalResult.isBad,
      note: evalResult.note,
    };
    this.feedbackTimer = 2.8;

    // Animate glass sliding forward & customer leaving happily
    this.glassSlidingOut = 1.0;
    active.state = evalResult.isBad ? 'leaving_sad' : 'leaving_happy';
    active.targetX = 4.6;
    active.targetZ = -1.65;
    active.leaveTimer = 2.2;
    active.waveTimer = evalResult.isBad ? 0 : 1.3;

    // Advance remaining queue
    this.reassignQueuePositions();

    // Reset cup for next customer
    this.cup = createEmptyCup();
    this.cupRipple = 0.2;

    if (this.dayServed + this.dayMissed >= this.dayTarget) {
      this.finishDay();
    } else {
      this.spawnTimer = Math.min(this.spawnTimer, 1.5);
    }

    this.pushSnapshot(true);
  }

  private finishDay() {
    this.phase = 'dayEnd';
    this.pouring = 'none';
    this.sound.updatePourSound(false, 0, false);
    if (this.dayRevenue > this.persistent.bestDayRevenue) {
      this.persistent.bestDayRevenue = this.dayRevenue;
      savePersistentData(this.persistent);
    }
    this.summary = {
      day: this.persistent.day,
      served: this.dayServed,
      missed: this.dayMissed,
      perfectCount: this.dayPerfect,
      revenue: this.dayRevenue,
      tips: this.dayTips,
      bestCombo: this.dayBestCombo,
    };
    this.pushSnapshot(true);
  }

  private launchSugarCubeAnimation() {
    if (this.flyingSugar) {
      this.scene.remove(this.flyingSugar.mesh);
    }
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.036, 0.044),
      new THREE.MeshStandardMaterial({ color: 0xfcfaf5, roughness: 0.85 }),
    );
    this.scene.add(mesh);
    this.flyingSugar = {
      mesh,
      start: new THREE.Vector3(0.68, COUNTER_TOP_Y + 0.24, -0.14),
      end: new THREE.Vector3(GLASS_HOME.x, COUNTER_TOP_Y + 0.22, GLASS_HOME.z),
      t: 0,
      active: true,
    };
  }

  private spawnSparkles(origin: THREE.Vector3) {
    let spawned = 0;
    for (const sp of this.sparklePool) {
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.life = 0.65 + Math.random() * 0.4;
      const a = Math.random() * Math.PI * 2;
      const speed = 0.55 + Math.random() * 1.1;
      sp.vx = Math.cos(a) * speed;
      sp.vy = 1.2 + Math.random() * 1.4;
      sp.vz = Math.sin(a) * speed;
      sp.mesh.position.copy(origin);
      sp.mesh.visible = true;
      spawned += 1;
      if (spawned >= 14) break;
    }
  }

  private spawnCustomer(ambient: boolean) {
    const waiting = this.customers.filter(
      (c) => c.state === 'walking_in' || c.state === 'waiting',
    );
    if (waiting.length >= 3) return;

    const usedNames = new Set(waiting.map((c) => c.order.name));
    const order = generateCustomerOrder(
      this.nextOrderId++,
      this.persistent.day,
      this.persistent.upgrades,
      usedNames,
    );
    const visual = createCustomerVisual(order.appearanceIndex);
    const startX = ambient ? 0.05 : -4.2;
    const startZ = ambient ? -1.42 : -1.85;
    visual.group.position.set(startX, 0, startZ);
    visual.group.rotation.y = ambient ? 0 : Math.PI / 2;
    this.scene.add(visual.group);

    const entity: CustomerEntity = {
      order,
      visual,
      x: startX,
      z: startZ,
      targetX: 0.05,
      targetZ: -1.42,
      state: ambient ? 'waiting' : 'walking_in',
      leaveTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      waveTimer: 0,
    };
    this.customers.push(entity);
    this.reassignQueuePositions();
    if (!ambient) {
      this.sound.playCustomerArrive();
    }
  }

  private reassignQueuePositions() {
    const activeList = this.customers.filter(
      (c) => c.state === 'walking_in' || c.state === 'waiting',
    );
    activeList.forEach((c, idx) => {
      c.order.seatIndex = idx;
      if (idx === 0) {
        c.targetX = 0.05;
        c.targetZ = -1.42;
      } else if (idx === 1) {
        c.targetX = -1.25;
        c.targetZ = -1.78;
      } else {
        c.targetX = 1.38;
        c.targetZ = -1.82;
      }
    });
  }

  private getActiveCustomer(): CustomerEntity | null {
    const list = this.customers.filter(
      (c) => (c.state === 'walking_in' || c.state === 'waiting') && c.order.seatIndex === 0,
    );
    return list[0] ?? null;
  }

  private showToast(msg: string) {
    this.toast = msg;
    this.toastTimer = 2.4;
    this.hudDirty = true;
  }

  // ---- Input & Raycasting ----

  private computeResponsiveFov(aspect: number): number {
    if (aspect >= 1.15) return 42;
    const t = THREE.MathUtils.clamp((1.15 - aspect) / (1.15 - 0.48), 0, 1);
    return THREE.MathUtils.lerp(42, 68, t);
  }

  private onResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = this.computeResponsiveFov(aspect);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerMove(e: PointerEvent) {
    const now = performance.now();
    if (now - this.lastRaycastAt < 45) return;
    this.lastRaycastAt = now;

    if (this.phase !== 'playing') {
      this.hoveredPart = null;
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.proxyMeshes, false);
    const nextHover = hits.length > 0 ? String(hits[0].object.userData.partName) : null;
    if (nextHover !== this.hoveredPart) {
      this.hoveredPart = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      this.hudDirty = true;
    }
  }

  private onPointerDown(e: PointerEvent) {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.phase !== 'playing') return;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.proxyMeshes, false);
    if (hits.length > 0) {
      const action = hits[0].object.userData.action as string;
      if (action === 'dem' || action === 'water' || action === 'stir') {
        this.controls.enabled = false;
        this.setPouring(action);
      }
    }
  }

  private onPointerUp(e: PointerEvent) {
    this.controls.enabled = true;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (this.pouring !== 'none') {
      this.setPouring('none');
    }
    if (this.phase !== 'playing' || dist > 8) return;

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.proxyMeshes, false);
    if (hits.length > 0) {
      const action = hits[0].object.userData.action as string;
      if (action === 'sugar') this.addSugar();
      else if (action === 'lemon') this.addLemon();
      else if (action === 'simit') this.toggleSimit();
    }
  }

  // ---- Main Simulation Loop ----

  private tick() {
    if (this.disposed) return;

    const dt = Math.min(0.05, Math.max(0.001, this.clock.getDelta()));
    this.elapsed += dt;

    this.updateSimulation(dt);
    this.updateAtmosphereAndLighting();
    this.updateHeroAnimations(dt);
    this.updateCustomers(dt);
    this.updateSteamAndParticles(dt);

    if (this.cameraTransitioning) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, 5.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, 5.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, 5.2, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, 5.2, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, 5.2, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, 5.2, dt);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.015 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.015
      ) {
        this.cameraTransitioning = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    const now = performance.now();
    if (this.hudDirty || now - this.lastHudPush > 110) {
      this.pushSnapshot(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private updateSimulation(dt: number) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.hudDirty = true;
      }
    }

    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0) {
        this.feedback = null;
        this.hudDirty = true;
      }
    }

    if (this.phase !== 'playing') {
      this.sound.updatePourSound(false, 0, false);
      return;
    }

    // Gentle morning -> golden hour -> dusk arc based on served progress
    const targetTime = Math.min(1, 0.06 + ((this.dayServed + this.dayMissed) / Math.max(1, this.dayTarget)) * 0.88);
    this.timeProgress = THREE.MathUtils.damp(this.timeProgress, targetTime, 1.4, dt);

    // Fresh brew steeping timer
    if (this.steeping > 0) {
      this.steeping = Math.max(0, this.steeping - dt * 0.38);
      if (this.steeping === 0) {
        this.showToast('Çay demini aldı, mis gibi kokuyor!');
      }
      this.hudDirty = true;
    }

    // Active pouring mechanics
    const total = this.cup.dem + this.cup.water;
    const drainScale = 1 - this.persistent.upgrades.semaver * 0.18;
    const pourSpeed = 30 + this.persistent.upgrades.semaver * 6;

    if (this.pouring === 'dem') {
      if (total < 100 && this.demStock > 0 && this.steeping === 0) {
        const amount = Math.min(pourSpeed * dt, 100 - total, this.demStock / (0.28 * drainScale));
        this.cup.dem += amount;
        this.demStock = Math.max(0, this.demStock - amount * 0.28 * drainScale);
        this.cupRipple = Math.min(1, this.cupRipple + dt * 5);
        this.sound.updatePourSound(true, (this.cup.dem + this.cup.water) / 100, true);
        this.hudDirty = true;
      } else {
        this.pouring = 'none';
        this.sound.updatePourSound(false, 0, true);
      }
    } else if (this.pouring === 'water') {
      if (total < 100 && this.waterStock > 0) {
        const amount = Math.min((pourSpeed + 8) * dt, 100 - total, this.waterStock / (0.22 * drainScale));
        this.cup.water += amount;
        this.waterStock = Math.max(0, this.waterStock - amount * 0.22 * drainScale);
        this.cupRipple = Math.min(1, this.cupRipple + dt * 5);
        this.sound.updatePourSound(true, (this.cup.dem + this.cup.water) / 100, false);
        this.hudDirty = true;
      } else {
        this.pouring = 'none';
        this.sound.updatePourSound(false, 0, false);
      }
    } else if (this.pouring === 'stir') {
      this.sound.updatePourSound(false, 0, false);
      const stirSpeed = 58 + this.persistent.upgrades.gumus * 22;
      this.cup.stirred = Math.min(100, this.cup.stirred + stirSpeed * dt);
      this.spoonAngle += dt * 11.5;
      this.cupRipple = Math.min(1, this.cupRipple + dt * 4);
      if (Math.sin(this.spoonAngle) > 0.92) {
        this.sound.playSpoonClink((this.cup.dem + this.cup.water) * 2.5);
      }
      this.hudDirty = true;
    } else {
      this.sound.updatePourSound(false, 0, false);
    }

    // Spawn customers gently during the day
    const remainingToSpawn =
      this.dayTarget - (this.dayServed + this.dayMissed) -
      this.customers.filter((c) => c.state === 'walking_in' || c.state === 'waiting').length;

    if (remainingToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnCustomer(false);
        this.spawnTimer = Math.max(4.5, 9.5 - this.persistent.day * 0.45);
      }
    }

    // Tick waiting customer patience
    const active = this.getActiveCustomer();
    if (active && active.state === 'waiting') {
      active.order.patience = Math.max(0, active.order.patience - dt);
      if (active.order.patience <= 0) {
        active.state = 'leaving_sad';
        active.targetX = -4.6;
        active.targetZ = -1.85;
        active.leaveTimer = 2.0;
        this.dayMissed += 1;
        this.combo = 0;
        this.sound.playMiss();
        this.showToast(`${active.order.name} beklemekten sıkılıp gitti.`);
        this.reassignQueuePositions();
        if (this.dayServed + this.dayMissed >= this.dayTarget) {
          this.finishDay();
        }
        this.hudDirty = true;
      }
    }
  }

  private updateAtmosphereAndLighting() {
    const t = this.timeProgress;
    // Morning cool blue -> warm golden afternoon -> cozy twilight blue
    if (t < 0.65) {
      const f = t / 0.65;
      _c1.set('#b8d2e6');
      _c2.set('#e6b27a');
      this.scene.background = _c1.clone().lerp(_c2, f);
      this.fog.color.copy(this.scene.background as THREE.Color);
      this.keyLight.color.set('#fff3dc').lerp(_c2.set('#ffbd72'), f);
      this.keyLight.intensity = THREE.MathUtils.lerp(2.25, 1.9, f);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.72, f);
    } else {
      const f = (t - 0.65) / 0.35;
      _c1.set('#e6b27a');
      _c2.set('#3d4363');
      this.scene.background = _c1.clone().lerp(_c2, f);
      this.fog.color.copy(this.scene.background as THREE.Color);
      this.keyLight.color.set('#ffbd72').lerp(_c2.set('#9ab0dc'), f);
      this.keyLight.intensity = THREE.MathUtils.lerp(1.9, 0.88, f);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.72, 0.46, f);
    }

    // Lanterns warm up as evening settles
    const lanternBoost = THREE.MathUtils.lerp(1.2, 3.2, t);
    for (const l of this.lanternLights) {
      l.intensity = lanternBoost + Math.sin(this.elapsed * 3.1) * 0.08;
    }

    // Semaver ember glow pulses gently like live charcoal
    this.semaverRig.emberLight.intensity =
      0.85 + Math.sin(this.elapsed * 5.2) * 0.16 + (this.steeping > 0 ? 0.45 : 0);
  }

  private updateHeroAnimations(dt: number) {
    // Liquid visual inside ince belli glass
    const metrics = getCupLiquidMetrics(this.cup);
    this.cupRipple = Math.max(0, this.cupRipple - dt * 1.1);
    this.glassRig.updateLiquid(metrics.fill, metrics.hex, this.elapsed, this.cupRipple);
    this.glassRig.lemonInCup.visible = this.cup.lemon;
    this.glassRig.simitOnPlate.visible = this.cup.hasSimit;

    // Show undissolved sugar cubes inside glass (shrink as stirred)
    const dissolve = THREE.MathUtils.clamp(this.cup.stirred / 100, 0, 1);
    this.glassRig.sugarCubesInCup.forEach((cube, idx) => {
      if (idx < this.cup.sugar && dissolve < 0.92) {
        cube.visible = true;
        const sc = THREE.MathUtils.lerp(1, 0.12, dissolve);
        cube.scale.setScalar(sc);
      } else {
        cube.visible = false;
      }
    });

    // Slide glass smoothly under semaver spigot when pouring water, or forward on serve
    let targetGlassX = GLASS_HOME.x;
    let targetGlassZ = GLASS_HOME.z;
    if (this.glassSlidingOut > 0.01) {
      this.glassSlidingOut = Math.max(0, this.glassSlidingOut - dt * 2.1);
      targetGlassZ = THREE.MathUtils.lerp(GLASS_HOME.z, GLASS_SERVE_POS.z, Math.sin(this.glassSlidingOut * Math.PI));
    } else if (this.pouring === 'water') {
      targetGlassX = GLASS_UNDER_SEMAVER.x;
      targetGlassZ = GLASS_UNDER_SEMAVER.z;
    }
    this.glassRig.group.position.x = THREE.MathUtils.damp(this.glassRig.group.position.x, targetGlassX, 8, dt);
    this.glassRig.group.position.z = THREE.MathUtils.damp(this.glassRig.group.position.z, targetGlassZ, 8, dt);

    // Animate upper copper teapot (üst demlik) gliding & tilting over glass to pour dem
    const potGoalPos = this.pouring === 'dem' ? TEAPOT_POUR_POS : TEAPOT_HOME;
    const potGoalRotZ = this.pouring === 'dem' ? -0.68 : 0.0;
    this.teapotRig.pivot.position.x = THREE.MathUtils.damp(this.teapotRig.pivot.position.x, potGoalPos.x, 7.5, dt);
    this.teapotRig.pivot.position.y = THREE.MathUtils.damp(this.teapotRig.pivot.position.y, potGoalPos.y, 7.5, dt);
    this.teapotRig.pivot.position.z = THREE.MathUtils.damp(this.teapotRig.pivot.position.z, potGoalPos.z, 7.5, dt);
    this.teapotRig.pivot.rotation.z = THREE.MathUtils.damp(this.teapotRig.pivot.rotation.z, potGoalRotZ, 8.5, dt);

    // Show & aim dark ruby dem pouring stream from teapot spout to glass center
    const showDemStream = this.pouring === 'dem' && this.teapotRig.pivot.rotation.z < -0.35;
    this.demStream.visible = showDemStream;
    if (showDemStream) {
      this.teapotRig.pivot.updateMatrixWorld();
      _v1.copy(this.teapotRig.spoutTipLocal).applyMatrix4(this.teapotRig.pivot.matrixWorld);
      _v2.set(this.glassRig.group.position.x, COUNTER_TOP_Y + 0.14 + metrics.fill * 0.24, this.glassRig.group.position.z);
      const len = Math.max(0.05, _v1.distanceTo(_v2));
      this.demStream.position.copy(_v1).lerp(_v2, 0.5);
      this.demStream.scale.set(1 + Math.sin(this.elapsed * 26) * 0.12, len, 1);
      _v3.copy(_v1).sub(_v2).normalize();
      this.demStream.quaternion.setFromUnitVectors(_up, _v3);
    }

    // Semaver brass spigot tap lever & glistening water stream
    const tapGoal = this.pouring === 'water' ? 0.95 : 0;
    this.semaverRig.tapHandle.rotation.z = THREE.MathUtils.damp(
      this.semaverRig.tapHandle.rotation.z,
      tapGoal,
      12,
      dt,
    );
    const showWaterStream = this.pouring === 'water' && Math.abs(this.glassRig.group.position.x - GLASS_UNDER_SEMAVER.x) < 0.14;
    this.waterStream.visible = showWaterStream;
    if (showWaterStream) {
      this.semaverRig.group.updateMatrixWorld();
      _v1.copy(this.semaverRig.spoutTipLocal).applyMatrix4(this.semaverRig.group.matrixWorld);
      _v2.set(this.glassRig.group.position.x, COUNTER_TOP_Y + 0.14 + metrics.fill * 0.24, this.glassRig.group.position.z);
      const len = Math.max(0.05, _v1.distanceTo(_v2));
      this.waterStream.position.copy(_v1).lerp(_v2, 0.5);
      this.waterStream.scale.set(1 + Math.sin(this.elapsed * 30) * 0.1, len, 1);
      _v3.copy(_v1).sub(_v2).normalize();
      this.waterStream.quaternion.setFromUnitVectors(_up, _v3);
    }

    // Animate silver teaspoon dipping & swirling smoothly when stirring
    if (this.pouring === 'stir') {
      const r = 0.042;
      this.glassRig.spoonRig.position.x = THREE.MathUtils.damp(
        this.glassRig.spoonRig.position.x,
        Math.cos(this.spoonAngle) * r,
        16,
        dt,
      );
      this.glassRig.spoonRig.position.z = THREE.MathUtils.damp(
        this.glassRig.spoonRig.position.z,
        Math.sin(this.spoonAngle) * r,
        16,
        dt,
      );
      this.glassRig.spoonRig.position.y = THREE.MathUtils.damp(this.glassRig.spoonRig.position.y, 0.11, 12, dt);
      this.glassRig.spoonRig.rotation.set(
        Math.sin(this.spoonAngle) * 0.16,
        this.spoonAngle,
        Math.cos(this.spoonAngle) * 0.16,
      );
    } else {
      // Rest neatly on the saucer beside glass
      this.glassRig.spoonRig.position.x = THREE.MathUtils.damp(this.glassRig.spoonRig.position.x, 0.155, 8, dt);
      this.glassRig.spoonRig.position.y = THREE.MathUtils.damp(this.glassRig.spoonRig.position.y, 0.055, 8, dt);
      this.glassRig.spoonRig.position.z = THREE.MathUtils.damp(this.glassRig.spoonRig.position.z, 0.04, 8, dt);
      this.glassRig.spoonRig.rotation.x = THREE.MathUtils.damp(this.glassRig.spoonRig.rotation.x, 0.1, 8, dt);
      this.glassRig.spoonRig.rotation.z = THREE.MathUtils.damp(this.glassRig.spoonRig.rotation.z, -Math.PI * 0.42, 8, dt);
    }

    // Flying sugar cube parabolic drop
    if (this.flyingSugar && this.flyingSugar.active) {
      this.flyingSugar.t += dt * 3.1;
      const p = Math.min(1, this.flyingSugar.t);
      this.flyingSugar.mesh.position.lerpVectors(this.flyingSugar.start, this.flyingSugar.end, p);
      this.flyingSugar.mesh.position.y += Math.sin(p * Math.PI) * 0.34;
      this.flyingSugar.mesh.rotation.x += dt * 8;
      this.flyingSugar.mesh.rotation.y += dt * 6;
      if (p >= 1) {
        this.scene.remove(this.flyingSugar.mesh);
        this.flyingSugar.active = false;
        this.flyingSugar = null;
      }
    }
  }

  private updateCustomers(dt: number) {
    const toRemove: CustomerEntity[] = [];

    for (const c of this.customers) {
      const dx = c.targetX - c.x;
      const dz = c.targetZ - c.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.05) {
        const speed = c.state === 'walking_in' ? 1.85 : 2.1;
        c.x += (dx / dist) * Math.min(dist, speed * dt);
        c.z += (dz / dist) * Math.min(dist, speed * dt);
        c.walkPhase += dt * 9;
        c.visual.leftLeg.rotation.x = Math.sin(c.walkPhase) * 0.45;
        c.visual.rightLeg.rotation.x = -Math.sin(c.walkPhase) * 0.45;
        c.visual.leftArm.rotation.x = -Math.sin(c.walkPhase) * 0.32;
        c.visual.rightArm.rotation.x = Math.sin(c.walkPhase) * 0.32;

        const targetRotY = Math.atan2(dx, dz);
        c.visual.group.rotation.y = THREE.MathUtils.damp(c.visual.group.rotation.y, targetRotY, 8, dt);
      } else {
        if (c.state === 'walking_in') {
          c.state = 'waiting';
          this.hudDirty = true;
        }
        c.visual.leftLeg.rotation.x = THREE.MathUtils.damp(c.visual.leftLeg.rotation.x, 0, 8, dt);
        c.visual.rightLeg.rotation.x = THREE.MathUtils.damp(c.visual.rightLeg.rotation.x, 0, 8, dt);
        // Face the counter (+Z toward camera)
        c.visual.group.rotation.y = THREE.MathUtils.damp(c.visual.group.rotation.y, 0, 6, dt);

        // Natural breathing & impatient glancing
        c.visual.head.position.y = 1.84 + Math.sin(this.elapsed * 2.2 + c.order.id) * 0.012;
        if (c.waveTimer > 0) {
          c.waveTimer -= dt;
          c.visual.rightArm.rotation.z = -2.35 + Math.sin(this.elapsed * 14) * 0.28;
        } else {
          c.visual.rightArm.rotation.z = THREE.MathUtils.damp(c.visual.rightArm.rotation.z, 0, 8, dt);
          c.visual.rightArm.rotation.x = THREE.MathUtils.damp(c.visual.rightArm.rotation.x, 0, 8, dt);
          c.visual.leftArm.rotation.x = THREE.MathUtils.damp(c.visual.leftArm.rotation.x, 0, 8, dt);
        }
      }

      c.visual.group.position.set(c.x, 0, c.z);

      // Subtle patience color dot on front waiting customer
      const isFront = c.state === 'waiting' && c.order.seatIndex === 0 && this.phase === 'playing';
      c.visual.happyDot.visible = isFront;
      if (isFront) {
        const p = c.order.patience / c.order.maxPatience;
        (c.visual.happyDot.material as THREE.MeshBasicMaterial).color.set(
          p > 0.45 ? '#e09f3e' : p > 0.22 ? '#e07a3e' : '#d6403a',
        );
        c.visual.happyDot.position.y = 0.78 + Math.sin(this.elapsed * 4) * 0.03;
      }

      if (c.state === 'leaving_happy' || c.state === 'leaving_sad') {
        c.leaveTimer -= dt;
        if (c.leaveTimer <= 0 || dist < 0.1) {
          toRemove.push(c);
        }
      }
    }

    for (const rem of toRemove) {
      this.scene.remove(rem.visual.group);
      this.customers = this.customers.filter((x) => x !== rem);
    }
  }

  private updateSteamAndParticles(dt: number) {
    const metrics = getCupLiquidMetrics(this.cup);

    for (let i = 0; i < this.steamPool.length; i++) {
      const p = this.steamPool[i];
      if (!p.active) {
        // Keep active steam from teapot spout, semaver, and filled hot tea glass
        const sourceType = i % 3;
        if (sourceType === 0) {
          p.origin.set(this.teapotRig.pivot.position.x + 0.34, this.teapotRig.pivot.position.y + 0.36, this.teapotRig.pivot.position.z);
          p.baseScale = this.steeping > 0 ? 0.36 : 0.22;
        } else if (sourceType === 1) {
          p.origin.set(-0.88, COUNTER_TOP_Y + 1.18, -0.02);
          p.baseScale = this.steeping > 0 ? 0.44 : 0.26;
        } else if (metrics.fill > 0.25) {
          p.origin.set(this.glassRig.group.position.x, COUNTER_TOP_Y + 0.36, this.glassRig.group.position.z);
          p.baseScale = 0.17;
        } else {
          p.sprite.visible = false;
          continue;
        }
        p.active = true;
        p.age = 0;
        p.life = 1.6 + Math.random() * 1.1;
        p.vx = (Math.random() - 0.5) * 0.08;
        p.vy = 0.24 + Math.random() * 0.18 + (this.steeping > 0 ? 0.18 : 0);
        p.vz = (Math.random() - 0.5) * 0.08;
        p.sprite.position.copy(p.origin);
        p.sprite.visible = true;
      }

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      const u = p.age / p.life;
      p.sprite.position.x += (p.vx + Math.sin(this.elapsed * 2.1 + i) * 0.04) * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = p.baseScale * (0.55 + u * 1.35);
      p.sprite.scale.set(sc, sc, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity =
        Math.sin(u * Math.PI) * (this.steeping > 0 ? 0.34 : 0.19);
    }

    // Update celebration sparkles
    for (const sp of this.sparklePool) {
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      sp.vy -= 3.8 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.y += dt * 7;
      sp.mesh.rotation.x += dt * 5;
      const u = sp.age / sp.life;
      sp.mesh.scale.setScalar(1 - u);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - u;
    }
  }

  private pushSnapshot(force: boolean) {
    if (!force && !this.hudDirty && performance.now() - this.lastHudPush < 110) return;
    this.hudDirty = false;
    this.lastHudPush = performance.now();

    const active = this.getActiveCustomer();
    const queueCount = this.customers.filter(
      (c) => c.state === 'walking_in' || c.state === 'waiting',
    ).length;

    this.onSnapshot({
      phase: this.phase,
      day: this.persistent.day,
      timeProgress: this.timeProgress,
      dayServed: this.dayServed,
      dayTarget: this.dayTarget,
      dayRevenue: this.dayRevenue,
      dayTips: this.dayTips,
      dayMissed: this.dayMissed,
      money: this.persistent.money,
      combo: this.combo,
      demStock: this.demStock,
      waterStock: this.waterStock,
      steeping: this.steeping,
      cup: { ...this.cup },
      activeOrder: active ? { ...active.order } : null,
      queueCount,
      pouring: this.pouring,
      feedback: this.feedback,
      summary: this.summary,
      upgrades: { ...this.persistent.upgrades },
      cameraPreset: this.cameraPreset,
      muted: this.persistent.muted,
      hoveredPart: this.hoveredPart,
      bestDayRevenue: this.persistent.bestDayRevenue,
      totalServed: this.persistent.totalServed,
      toast: this.toast,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.sound.dispose();
    this.textures.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
