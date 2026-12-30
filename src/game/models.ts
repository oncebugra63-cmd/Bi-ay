import * as THREE from 'three';
import type { TexturePack } from './textures';

export interface InceBelliRig {
  group: THREE.Group;
  liquidMesh: THREE.Mesh;
  liquidMaterial: THREE.MeshPhysicalMaterial;
  meniscusMesh: THREE.Mesh;
  meniscusMaterial: THREE.MeshPhysicalMaterial;
  rippleMesh: THREE.Mesh;
  rippleMaterial: THREE.MeshBasicMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  lemonInCup: THREE.Group;
  spoonRig: THREE.Group;
  simitOnPlate: THREE.Group;
  sugarCubesInCup: THREE.Mesh[];
  updateLiquid: (fill: number, hexColor: string, time: number, rippleStrength: number) => void;
}

export interface TeapotRig {
  pivot: THREE.Group;
  spoutTipLocal: THREE.Vector3;
}

export interface SemaverRig {
  group: THREE.Group;
  tapHandle: THREE.Mesh;
  emberLight: THREE.PointLight;
  emberMesh: THREE.Mesh;
  spoutTipLocal: THREE.Vector3;
}

export interface CustomerVisual {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  happyDot: THREE.Mesh;
  baseY: number;
}

function makeInceBelliProfile(inset = 0): THREE.Vector2[] {
  // Tulip-waisted classic Turkish ince belli tea glass profile (~0.36m tall in stylized counter scale)
  const pts: Array<[number, number]> = [
    [0.0, 0.0],
    [0.072, 0.0],
    [0.088, 0.015],
    [0.106, 0.06],
    [0.112, 0.105],
    [0.102, 0.155],
    [0.082, 0.2], // signature narrow waist ("ince belli")
    [0.086, 0.24],
    [0.106, 0.3],
    [0.118, 0.345],
    [0.116, 0.36],
  ];
  return pts.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r - (r > 0.01 ? inset : 0)), y + (y < 0.01 ? inset * 1.4 : 0)));
}

function radiusAtGlassHeight(y: number): number {
  const profile = makeInceBelliProfile(0.009);
  if (y <= profile[0].y) return profile[0].x;
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i];
    const b = profile[i + 1];
    if (y >= a.y && y <= b.y) {
      const t = (y - a.y) / Math.max(0.0001, b.y - a.y);
      return THREE.MathUtils.lerp(a.x, b.x, t);
    }
  }
  return profile[profile.length - 1].x;
}

export function createInceBelliAssembly(
  textures: TexturePack,
  isSoftwareGl: boolean,
): InceBelliRig {
  const group = new THREE.Group();
  group.name = 'ince_belli_assembly';

  // Soft contact shadow directly under saucer
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.003;
  group.add(shadow);

  // Classic porcelain Turkish saucer (LatheGeometry)
  const saucerPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.095, 0.0),
    new THREE.Vector2(0.11, 0.012),
    new THREE.Vector2(0.205, 0.026),
    new THREE.Vector2(0.235, 0.044),
    new THREE.Vector2(0.23, 0.05),
    new THREE.Vector2(0.195, 0.036),
    new THREE.Vector2(0.095, 0.019),
    new THREE.Vector2(0.0, 0.019),
  ];
  const saucerGeo = new THREE.LatheGeometry(saucerPts, 36);
  const saucerMat = new THREE.MeshStandardMaterial({
    color: 0xfbf7ef,
    roughness: 0.22,
    metalness: 0.05,
  });
  const saucerMesh = new THREE.Mesh(saucerGeo, saucerMat);
  saucerMesh.castShadow = true;
  saucerMesh.receiveShadow = true;
  group.add(saucerMesh);

  // Printed red & white floral decal ring on saucer top
  const decal = new THREE.Mesh(
    new THREE.CircleGeometry(0.222, 36),
    new THREE.MeshStandardMaterial({
      map: textures.saucerPattern,
      roughness: 0.24,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.039;
  decal.receiveShadow = true;
  // Slightly dish decal vertices downward to fit well
  const posAttr = decal.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const r = Math.hypot(x, y);
    const dip = THREE.MathUtils.clamp((r - 0.08) / 0.14, 0, 1) * 0.014;
    posAttr.setZ(i, dip - 0.016);
  }
  decal.geometry.computeVertexNormals();
  group.add(decal);

  // Glass base group sits flush inside saucer well
  const glassBaseY = 0.021;
  const glassHolder = new THREE.Group();
  glassHolder.position.y = glassBaseY;
  group.add(glassHolder);

  // Liquid volume using exact inner tulip profile, sliced smoothly by scaling/rebuilding
  const liquidGeo = new THREE.LatheGeometry(makeInceBelliProfile(0.012), 28);
  const liquidBasePositions = new Float32Array(
    (liquidGeo.attributes.position as THREE.BufferAttribute).array,
  );
  const liquidMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8a1c12'),
    emissive: new THREE.Color('#3a0905'),
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.9,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
  });
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMaterial);
  liquidMesh.renderOrder = 2;
  liquidMesh.visible = false;
  glassHolder.add(liquidMesh);

  // Meniscus top surface disc
  const meniscusMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b02b1b'),
    emissive: new THREE.Color('#4a1008'),
    emissiveIntensity: 0.24,
    roughness: 0.06,
    metalness: 0.02,
    transparent: true,
    opacity: 0.92,
    clearcoat: 1.0,
  });
  const meniscusMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 28), meniscusMaterial);
  meniscusMesh.rotation.x = -Math.PI / 2;
  meniscusMesh.renderOrder = 3;
  meniscusMesh.visible = false;
  glassHolder.add(meniscusMesh);

  // Concentric surface ripple ring
  const rippleMaterial = new THREE.MeshBasicMaterial({
    color: 0xffeed6,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rippleMesh = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), rippleMaterial);
  rippleMesh.rotation.x = -Math.PI / 2;
  rippleMesh.renderOrder = 4;
  glassHolder.add(rippleMesh);

  // Thick solid glass foot puck (realistic weight at bottom of ince belli)
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xf7fbff,
    roughness: 0.04,
    metalness: 0.0,
    ior: 1.52,
    thickness: isSoftwareGl ? 0 : 0.06,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const outerGlassGeo = new THREE.LatheGeometry(makeInceBelliProfile(0), 36);
  const outerGlassMesh = new THREE.Mesh(outerGlassGeo, glassMaterial);
  outerGlassMesh.renderOrder = 5;
  outerGlassMesh.castShadow = !isSoftwareGl;
  glassHolder.add(outerGlassMesh);

  // Crisp highlight glass foot disc & lip ring
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.55,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.006, 10, 32), rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.358;
  rimMesh.renderOrder = 6;
  glassHolder.add(rimMesh);

  const footMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.086, 0.074, 0.022, 28),
    new THREE.MeshPhysicalMaterial({
      color: 0xeef5fa,
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: 0.48,
      clearcoat: 1,
      depthWrite: false,
    }),
  );
  footMesh.position.y = 0.011;
  footMesh.renderOrder = 4;
  glassHolder.add(footMesh);

  // Lemon wedge floating/resting near glass rim
  const lemonInCup = new THREE.Group();
  const lemonRind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.016, 18, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xf0c929, roughness: 0.55, metalness: 0.0 }),
  );
  const lemonFaceMat = new THREE.MeshStandardMaterial({
    map: textures.lemonFace,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const lemonCap = new THREE.Mesh(new THREE.CircleGeometry(0.056, 18, 0, Math.PI), lemonFaceMat);
  lemonCap.rotation.y = Math.PI / 2;
  lemonRind.add(lemonCap);
  lemonRind.rotation.z = Math.PI * 0.18;
  lemonInCup.add(lemonRind);
  lemonInCup.position.set(0.055, 0.31, 0.01);
  lemonInCup.rotation.set(0.35, 0.3, -0.5);
  lemonInCup.visible = false;
  lemonInCup.renderOrder = 4;
  glassHolder.add(lemonInCup);

  // Sugar cubes sitting at bottom of glass (shrunk as stirred!)
  const sugarCubesInCup: THREE.Mesh[] = [];
  const cubeGeo = new THREE.BoxGeometry(0.036, 0.03, 0.036);
  const cubeMat = new THREE.MeshStandardMaterial({
    color: 0xfbfaf6,
    roughness: 0.78,
    metalness: 0.0,
  });
  const offsets = [
    [-0.025, 0.038, 0.015],
    [0.026, 0.038, -0.012],
    [0.0, 0.068, 0.008],
    [0.018, 0.038, 0.032],
  ];
  for (let i = 0; i < 4; i++) {
    const cube = new THREE.Mesh(cubeGeo, cubeMat);
    cube.position.set(offsets[i][0], offsets[i][1], offsets[i][2]);
    cube.rotation.set(0.1 * i, 0.6 * i, 0.15);
    cube.visible = false;
    cube.renderOrder = 2;
    glassHolder.add(cube);
    sugarCubesInCup.push(cube);
  }

  // Tiny classic Turkish silver teaspoon
  const spoonRig = new THREE.Group();
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe3e6ea,
    metalness: 0.94,
    roughness: 0.16,
  });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.34, 10), silverMat);
  stem.position.y = 0.24;
  spoonRig.add(stem);
  const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), silverMat);
  spoonBowl.scale.set(0.75, 0.28, 1.35);
  spoonBowl.position.set(0, 0.075, 0.01);
  spoonBowl.rotation.x = Math.PI * 0.45;
  spoonRig.add(spoonBowl);
  const spoonHandleEnd = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), silverMat);
  spoonHandleEnd.scale.set(1, 0.45, 1.5);
  spoonHandleEnd.position.y = 0.41;
  spoonRig.add(spoonHandleEnd);

  // Rest position: lying beside glass on saucer
  spoonRig.position.set(0.155, 0.055, 0.04);
  spoonRig.rotation.set(0.1, 0.4, -Math.PI * 0.42);
  spoonRig.castShadow = true;
  group.add(spoonRig);

  // Small side plate + golden braided simit (visible when player adds simit)
  const simitOnPlate = new THREE.Group();
  const sidePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.19, 0.026, 28),
    new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.25, metalness: 0.04 }),
  );
  sidePlate.position.y = 0.013;
  sidePlate.castShadow = true;
  sidePlate.receiveShadow = true;
  simitOnPlate.add(sidePlate);

  const simitRing = createSimitMesh(textures, 0.145, 0.036);
  simitRing.position.y = 0.055;
  simitRing.rotation.x = Math.PI / 2;
  simitOnPlate.add(simitRing);

  simitOnPlate.position.set(0.54, 0, 0.06);
  simitOnPlate.visible = false;
  group.add(simitOnPlate);

  // Update helper reshapes liquid cylinder cleanly to match inner glass waist
  const maxLiquidH = 0.318;
  const minLiquidH = 0.025;
  const posBuffer = liquidGeo.attributes.position as THREE.BufferAttribute;

  function updateLiquid(fill: number, hexColor: string, time: number, rippleStrength: number) {
    const clampedFill = Math.max(0, Math.min(1, fill));
    if (clampedFill < 0.015) {
      liquidMesh.visible = false;
      meniscusMesh.visible = false;
      rippleMaterial.opacity = 0;
      return;
    }
    liquidMesh.visible = true;
    meniscusMesh.visible = true;

    const topY = minLiquidH + clampedFill * (maxLiquidH - minLiquidH);

    // Clamp every vertex above topY down to topY with its proper inner waist radius
    for (let i = 0; i < posBuffer.count; i++) {
      const bx = liquidBasePositions[i * 3];
      const by = liquidBasePositions[i * 3 + 1];
      const bz = liquidBasePositions[i * 3 + 2];
      const clampedY = Math.min(by, topY);
      const baseR = Math.hypot(bx, bz);
      if (baseR > 0.0001) {
        const targetR = radiusAtGlassHeight(clampedY) - 0.004;
        const scaleR = targetR / baseR;
        posBuffer.setXYZ(i, bx * scaleR, clampedY, bz * scaleR);
      } else {
        posBuffer.setXYZ(i, 0, clampedY, 0);
      }
    }
    posBuffer.needsUpdate = true;
    liquidGeo.computeVertexNormals();

    const rTop = radiusAtGlassHeight(topY) - 0.004;
    meniscusMesh.position.y = topY + Math.sin(time * 8) * 0.002 * rippleStrength;
    meniscusMesh.scale.set(rTop, rTop, 1);

    const col = new THREE.Color(hexColor);
    liquidMaterial.color.copy(col);
    liquidMaterial.emissive.copy(col).multiplyScalar(0.32);

    meniscusMaterial.color.copy(col).offsetHSL(0, 0.05, 0.09);
    meniscusMaterial.emissive.copy(col).multiplyScalar(0.28);

    // Subtle transparency shift: hot water is clear, strong tea is richer & deeper
    const opacity = THREE.MathUtils.lerp(0.68, 0.94, Math.min(1, clampedFill * 1.1));
    liquidMaterial.opacity = opacity;

    if (rippleStrength > 0.02) {
      const phase = (time * 2.2) % 1;
      rippleMesh.position.y = topY + 0.002;
      const rs = Math.max(0.02, rTop * (0.28 + phase * 0.65));
      rippleMesh.scale.set(rs, rs, 1);
      rippleMaterial.opacity = (1 - phase) * 0.45 * rippleStrength;
    } else {
      rippleMaterial.opacity = 0;
    }

    // Float lemon near liquid surface
    if (lemonInCup.visible) {
      lemonInCup.position.y = Math.max(0.11, topY - 0.015);
      lemonInCup.rotation.z = -0.5 + Math.sin(time * 2.2) * 0.04;
    }
  }

  return {
    group,
    liquidMesh,
    liquidMaterial,
    meniscusMesh,
    meniscusMaterial,
    rippleMesh,
    rippleMaterial,
    glassMaterial,
    lemonInCup,
    spoonRig,
    simitOnPlate,
    sugarCubesInCup,
    updateLiquid,
  };
}

export function createSimitMesh(
  textures: TexturePack,
  radius: number,
  tube: number,
): THREE.Mesh {
  const geo = new THREE.TorusGeometry(radius, tube, 14, 36);
  // Subtle braided twist displacement along torus
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(y, x);
    const bump = 1 + Math.sin(angle * 10) * 0.06;
    pos.setXYZ(i, x * bump, y * bump, z + Math.cos(angle * 10) * 0.005);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: textures.simitCrust,
    roughness: 0.78,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createUpperTeapot(textures: TexturePack): TeapotRig {
  // Traditional hammered copper üst demlik (tea brewer)
  const pivot = new THREE.Group();
  pivot.name = 'upper_teapot_dem';

  const copperMat = new THREE.MeshStandardMaterial({
    map: textures.copperAlbedo,
    bumpMap: textures.copperBump,
    bumpScale: 0.012,
    color: 0xd98452,
    metalness: 0.88,
    roughness: 0.24,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd7a84f,
    metalness: 0.9,
    roughness: 0.2,
  });
  const woodHandleMat = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: 0x3b2416,
    roughness: 0.65,
    metalness: 0.02,
  });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.56),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  pivot.add(shadow);

  // Hammered copper teapot body
  const bodyPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.195, 0.06),
    new THREE.Vector2(0.205, 0.14),
    new THREE.Vector2(0.175, 0.24),
    new THREE.Vector2(0.128, 0.305),
    new THREE.Vector2(0.135, 0.32),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 32), copperMat);
  body.castShadow = true;
  body.receiveShadow = true;
  pivot.add(body);

  // Brass collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 10, 28), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.312;
  pivot.add(collar);

  // Domed lid + finial knob
  const lidPts = [
    new THREE.Vector2(0.0, 0.075),
    new THREE.Vector2(0.055, 0.068),
    new THREE.Vector2(0.118, 0.03),
    new THREE.Vector2(0.128, 0.0),
  ];
  const lid = new THREE.Mesh(new THREE.LatheGeometry(lidPts, 28), copperMat);
  lid.position.y = 0.318;
  lid.castShadow = true;
  pivot.add(lid);

  const knobStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.038, 12), brassMat);
  knobStem.position.y = 0.405;
  pivot.add(knobStem);
  const knobBall = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), woodHandleMat);
  knobBall.position.y = 0.435;
  pivot.add(knobBall);

  // Curved gooseneck spout pointing along +X
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.165, 0.11, 0),
    new THREE.Vector3(0.28, 0.13, 0),
    new THREE.Vector3(0.32, 0.255, 0),
    new THREE.Vector3(0.365, 0.32, 0),
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 22, 0.028, 14, false), copperMat);
  spout.castShadow = true;
  pivot.add(spout);

  // Flared brass spout tip
  const tipRing = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.006, 8, 16), brassMat);
  tipRing.position.set(0.365, 0.32, 0);
  tipRing.rotation.set(0, Math.PI / 2, -0.5);
  pivot.add(tipRing);

  // Insulated curved handle pointing along -X
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, 0.25, 0),
    new THREE.Vector3(-0.305, 0.275, 0),
    new THREE.Vector3(-0.325, 0.14, 0),
    new THREE.Vector3(-0.185, 0.09, 0),
  ]);
  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 20, 0.02, 12, false),
    woodHandleMat,
  );
  handle.castShadow = true;
  pivot.add(handle);

  return {
    pivot,
    spoutTipLocal: new THREE.Vector3(0.365, 0.32, 0),
  };
}

export function createSemaver(textures: TexturePack): SemaverRig {
  const group = new THREE.Group();
  group.name = 'bakir_semaver';

  const copperMat = new THREE.MeshStandardMaterial({
    map: textures.copperAlbedo,
    bumpMap: textures.copperBump,
    bumpScale: 0.014,
    color: 0xcc7342,
    metalness: 0.9,
    roughness: 0.22,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9aa4c,
    metalness: 0.92,
    roughness: 0.18,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x2c2420,
    metalness: 0.72,
    roughness: 0.45,
  });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  group.add(shadow);

  // Drip tray pedestal base
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.06, 28), darkMetal);
  basePlate.position.y = 0.03;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  // Glowing firebox ember chamber
  const emberMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.26, 0.24, 24),
    new THREE.MeshStandardMaterial({
      color: 0x3b180e,
      emissive: new THREE.Color('#ff5e1a'),
      emissiveIntensity: 1.5,
      roughness: 0.6,
    }),
  );
  emberMesh.position.y = 0.19;
  group.add(emberMesh);

  // Perforated brass cage collar around firebox
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.035), brassMat);
    strut.position.set(Math.cos(a) * 0.275, 0.19, Math.sin(a) * 0.275);
    strut.rotation.y = -a;
    group.add(strut);
  }

  // Main bulbous hammered copper urn body
  const urnPts = [
    new THREE.Vector2(0.0, 0.32),
    new THREE.Vector2(0.28, 0.32),
    new THREE.Vector2(0.36, 0.42),
    new THREE.Vector2(0.38, 0.64),
    new THREE.Vector2(0.35, 0.86),
    new THREE.Vector2(0.29, 0.98),
    new THREE.Vector2(0.22, 1.04),
    new THREE.Vector2(0.25, 1.08),
  ];
  const urn = new THREE.Mesh(new THREE.LatheGeometry(urnPts, 36), copperMat);
  urn.castShadow = true;
  urn.receiveShadow = true;
  group.add(urn);

  // Brass decorative bands
  for (const [ry, rr] of [
    [0.36, 0.31],
    [0.64, 0.385],
    [0.98, 0.295],
  ]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.012, 10, 36), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = ry;
    group.add(band);
  }

  // Crown ring on top where demlik rests
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 24), brassMat);
  crown.position.y = 1.13;
  crown.castShadow = true;
  group.add(crown);

  // Dual brass side handles
  for (const side of [-1, 1]) {
    const hc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.36, 0.82, 0),
      new THREE.Vector3(side * 0.49, 0.8, 0),
      new THREE.Vector3(side * 0.49, 0.56, 0),
      new THREE.Vector3(side * 0.36, 0.54, 0),
    ]);
    const hMesh = new THREE.Mesh(new THREE.TubeGeometry(hc, 16, 0.022, 10, false), brassMat);
    hMesh.castShadow = true;
    group.add(hMesh);
  }

  // Spigot facing +X (toward glass center)
  const spigotBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 16), brassMat);
  spigotBody.rotation.z = Math.PI / 2;
  spigotBody.position.set(0.43, 0.48, 0);
  spigotBody.castShadow = true;
  group.add(spigotBody);

  const spigotNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.08, 12), brassMat);
  spigotNozzle.position.set(0.51, 0.44, 0);
  group.add(spigotNozzle);

  // Turnable brass lever handle
  const tapHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.11, 0.024), darkMetal);
  tapHandle.position.set(0.46, 0.55, 0);
  group.add(tapHandle);

  // Subtle warm firebox point light
  const emberLight = new THREE.PointLight(0xff7426, 0.85, 2.2, 2);
  emberLight.position.set(0, 0.2, 0.28);
  group.add(emberLight);

  return {
    group,
    tapHandle,
    emberLight,
    emberMesh,
    spoutTipLocal: new THREE.Vector3(0.51, 0.4, 0),
  };
}

export function createSugarBowl(textures: TexturePack): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sugar_bowl';

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.46),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  g.add(shadow);

  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe6e6e8,
    metalness: 0.9,
    roughness: 0.22,
  });
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.09, 0),
    new THREE.Vector2(0.055, 0.045),
    new THREE.Vector2(0.14, 0.085),
    new THREE.Vector2(0.175, 0.16),
    new THREE.Vector2(0.162, 0.165),
    new THREE.Vector2(0.125, 0.098),
    new THREE.Vector2(0, 0.085),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), silverMat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  // Mound of crisp white sugar cubes
  const cubeGeo = new THREE.BoxGeometry(0.052, 0.044, 0.052);
  const cubeMat = new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.85 });
  const spots: Array<[number, number, number, number]> = [
    [0, 0.12, 0, 0.2],
    [0.065, 0.125, 0.03, 0.7],
    [-0.06, 0.125, 0.035, 0.4],
    [0.02, 0.125, -0.065, 1.1],
    [-0.055, 0.13, -0.048, 0.9],
    [0.045, 0.165, 0.0, 0.5],
    [-0.032, 0.165, 0.025, 1.2],
    [0.0, 0.195, -0.01, 0.3],
  ];
  for (const [x, y, z, r] of spots) {
    const c = new THREE.Mesh(cubeGeo, cubeMat);
    c.position.set(x, y, z);
    c.rotation.set(r * 0.12, r, r * 0.08);
    c.castShadow = true;
    g.add(c);
  }

  return g;
}

export function createLemonDish(textures: TexturePack): THREE.Group {
  const g = new THREE.Group();
  g.name = 'lemon_dish';

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.42),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  g.add(shadow);

  const dish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.13, 0.042, 24),
    new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.28, metalness: 0.04 }),
  );
  dish.position.y = 0.021;
  dish.castShadow = true;
  dish.receiveShadow = true;
  g.add(dish);

  const rindMat = new THREE.MeshStandardMaterial({ color: 0xeec427, roughness: 0.52 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.lemonFace,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < 4; i++) {
    const slice = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.024, 18), rindMat);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.082, 18), faceMat);
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.013;
    slice.add(body, face);

    const a = (i / 4) * Math.PI * 2 + 0.4;
    slice.position.set(Math.cos(a) * 0.048, 0.055 + i * 0.016, Math.sin(a) * 0.048);
    slice.rotation.set(0.24 - i * 0.06, a, 0.18);
    slice.castShadow = true;
    g.add(slice);
  }

  return g;
}

export function createSimitBasket(textures: TexturePack): THREE.Group {
  const g = new THREE.Group();
  g.name = 'simit_basket';

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  g.add(shadow);

  const brassTray = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.25, 0.045, 28),
    new THREE.MeshStandardMaterial({ color: 0xcf9b42, metalness: 0.82, roughness: 0.3 }),
  );
  brassTray.position.y = 0.022;
  brassTray.castShadow = true;
  brassTray.receiveShadow = true;
  g.add(brassTray);

  // Stack of 3 golden braided simits
  for (let i = 0; i < 3; i++) {
    const s = createSimitMesh(textures, 0.175, 0.042);
    s.position.set((i - 1) * 0.02, 0.08 + i * 0.072, (i % 2) * 0.015);
    s.rotation.set(Math.PI / 2 + (i - 1) * 0.04, 0, i * 0.7);
    g.add(s);
  }

  return g;
}

const CUSTOMER_PALETTES = [
  { skin: 0xeac09d, coat: 0x264653, shirt: 0xf4efe6, pants: 0x2b2d42, hair: 0x2f241d, scarf: 0xb83c2c, hat: 'flatcap', mustache: true, glasses: true },
  { skin: 0xf2cfb4, coat: 0x8f3a2e, shirt: 0xfaf3e8, pants: 0x3b3532, hair: 0x452d1d, scarf: 0xe6d4b7, hat: 'scarf', mustache: false, glasses: false },
  { skin: 0xe4b68f, coat: 0x3f5d45, shirt: 0xf2ebe0, pants: 0x2e2f36, hair: 0x221b17, scarf: 0xc99c4c, hat: 'none', mustache: false, glasses: false },
  { skin: 0xf0d2b8, coat: 0x5c476b, shirt: 0xf7f1e6, pants: 0x33353d, hair: 0x6f6861, scarf: 0xdfd0be, hat: 'scarf', mustache: false, glasses: true },
  { skin: 0xe1ad84, coat: 0x8a6434, shirt: 0xf4ede1, pants: 0x262933, hair: 0x1e1815, scarf: 0x3a5a68, hat: 'flatcap', mustache: true, glasses: false },
  { skin: 0xefcaab, coat: 0x2b5073, shirt: 0xf7f2ea, pants: 0x252830, hair: 0x563923, scarf: 0xd4a45a, hat: 'none', mustache: false, glasses: false },
];

export function createCustomerVisual(appearanceIndex: number): CustomerVisual {
  const pal = CUSTOMER_PALETTES[appearanceIndex % CUSTOMER_PALETTES.length];
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.58, metalness: 0.02 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xe08f82, roughness: 0.72, transparent: true, opacity: 0.42 });
  const coatMat = new THREE.MeshStandardMaterial({ color: pal.coat, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: pal.shirt, roughness: 0.76 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pal.pants, roughness: 0.88 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x241b15, roughness: 0.48 });
  const hairMat = new THREE.MeshStandardMaterial({ color: pal.hair, roughness: 0.74 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: pal.scarf, roughness: 0.84 });
  const brassBtnMat = new THREE.MeshStandardMaterial({ color: 0xd8a852, metalness: 0.75, roughness: 0.28 });

  // Grounding legs with rounded shoes
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.92, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.102, 0.62, 6, 12), pantsMat);
    thigh.position.y = -0.42;
    thigh.castShadow = true;
    leg.add(thigh);
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.15, 1, 0.82);
    shoe.position.set(0, -0.84, 0.06);
    shoe.castShadow = true;
    leg.add(shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  group.add(leftLeg, rightLeg);

  // Sculpted torso using LatheGeometry for soft shoulders & natural waist
  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.29, 0.02),
    new THREE.Vector2(0.32, 0.22),
    new THREE.Vector2(0.29, 0.48),
    new THREE.Vector2(0.33, 0.72),
    new THREE.Vector2(0.28, 0.86),
    new THREE.Vector2(0.16, 0.92),
    new THREE.Vector2(0.0, 0.92),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), coatMat);
  torso.position.y = 0.9;
  torso.scale.set(1.06, 1, 0.76);
  torso.castShadow = true;
  group.add(torso);

  // Crisp inner shirt V-front & brass jacket buttons
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.08), shirtMat);
  shirtFront.position.set(0, 1.54, 0.22);
  shirtFront.rotation.x = -0.05;
  group.add(shirtFront);

  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), brassBtnMat);
    btn.position.set(0, 1.06 + i * 0.14, 0.245);
    group.add(btn);
  }

  // Warm folded jacket lapels flanking shirt
  for (const sx of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.36, 0.05), coatMat);
    lapel.position.set(sx * 0.11, 1.56, 0.23);
    lapel.rotation.set(0.04, sx * -0.18, sx * -0.18);
    group.add(lapel);
  }

  // Cozy knitted scarf collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.056, 10, 22), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.79;
  group.add(collar);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.04), scarfMat);
  scarfTail.position.set(0.09, 1.63, 0.235);
  scarfTail.rotation.z = -0.14;
  group.add(scarfTail);

  // Rounded articulated arms with sleeve cuffs & hands
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.35, 1.68, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), coatMat);
    shoulder.castShadow = true;
    arm.add(shoulder);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.46, 6, 12), coatMat);
    sleeve.position.y = -0.28;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.05, 12), shirtMat);
    cuff.position.y = -0.54;
    arm.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), skinMat);
    hand.scale.set(0.92, 1.12, 0.85);
    hand.position.y = -0.62;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftArm, rightArm);

  // Expressive head group
  const head = new THREE.Group();
  head.position.set(0, 1.84, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.1, 0.16, 12), skinMat);
  neck.position.y = 0.04;
  head.add(neck);

  // Softly proportioned oval face
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.245, 24, 20), skinMat);
  skull.position.y = 0.29;
  skull.scale.set(0.94, 1.06, 0.96);
  skull.castShadow = true;
  head.add(skull);

  // Ears (hidden gently if wearing scarf)
  if (pal.hat !== 'scarf') {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
      ear.scale.set(0.45, 0.95, 0.72);
      ear.position.set(sx * 0.228, 0.275, -0.01);
      head.add(ear);
    }
  }

  // Rosy warm cheeks
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), cheekMat);
    cheek.scale.set(1.25, 0.72, 0.4);
    cheek.position.set(sx * 0.128, 0.24, 0.19);
    head.add(cheek);
  }

  // Detailed eyes: white sclera + dark warm iris + glossy white catchlight sparkle
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfbf9f5, roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x261710, roughness: 0.12 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), scleraMat);
    sclera.scale.set(1.02, 1.12, 0.62);
    sclera.position.set(sx * 0.082, 0.315, 0.205);
    head.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 8), irisMat);
    iris.scale.set(1, 1.05, 0.55);
    iris.position.set(sx * 0.082, 0.314, 0.225);
    head.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), glintMat);
    glint.position.set(sx * 0.089, 0.324, 0.236);
    head.add(glint);

    // Sculpted arched eyebrow
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.056, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2 + sx * -0.14;
    brow.position.set(sx * 0.082, 0.376, 0.21);
    head.add(brow);
  }

  // Optional round brass-rimmed reading glasses
  if (pal.glasses) {
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x563f27, metalness: 0.78, roughness: 0.28 });
    for (const sx of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.007, 8, 20), rimMat);
      frame.position.set(sx * 0.082, 0.315, 0.226);
      head.add(frame);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 6), rimMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.322, 0.23);
    head.add(bridge);
  }

  // Sculpted friendly nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
  nose.scale.set(0.82, 0.92, 1.32);
  nose.position.set(0, 0.258, 0.23);
  head.add(nose);

  // Warm curved smile mouth
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.056, 0.196, 0.212),
    new THREE.Vector3(0, 0.174, 0.226),
    new THREE.Vector3(0.056, 0.196, 0.212),
  ]);
  const smile = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 12, 0.009, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x9b4d42, roughness: 0.5 }),
  );
  head.add(smile);

  // Curved handlebar mustache for classic tea-house amca/usta charm
  if (pal.mustache) {
    const stacheCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.082, 0.198, 0.208),
      new THREE.Vector3(-0.03, 0.218, 0.23),
      new THREE.Vector3(0.03, 0.218, 0.23),
      new THREE.Vector3(0.082, 0.198, 0.208),
    ]);
    const stache = new THREE.Mesh(new THREE.TubeGeometry(stacheCurve, 14, 0.017, 8, false), hairMat);
    head.add(stache);
  }

  // Hair / Headwear variations
  if (pal.hat === 'flatcap') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x4b4137, roughness: 0.88 });
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.246, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairBack.position.set(0, 0.31, -0.025);
    head.add(hairBack);

    const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.258, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), capMat);
    capDome.position.set(0, 0.37, 0.01);
    capDome.scale.set(1.04, 0.62, 1.15);
    capDome.rotation.x = 0.08;
    head.add(capDome);

    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.022, 18, 1, false, -Math.PI * 0.42, Math.PI * 0.84), capMat);
    visor.position.set(0, 0.405, 0.145);
    visor.rotation.x = 0.12;
    head.add(visor);
  } else if (pal.hat === 'scarf') {
    const wrapMat = new THREE.MeshStandardMaterial({ color: pal.coat, roughness: 0.82 });
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.268, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.78), wrapMat);
    wrap.position.set(0, 0.305, -0.028);
    wrap.scale.set(1.02, 1.06, 1.04);
    head.add(wrap);

    const foldBand = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.036, 10, 22, Math.PI * 1.15), scarfMat);
    foldBand.position.set(0, 0.31, 0.08);
    foldBand.rotation.set(0.32, 0, -Math.PI * 0.07);
    head.add(foldBand);
  } else {
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.255, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hairTop.position.set(0, 0.325, -0.015);
    hairTop.scale.set(1.0, 1.05, 1.04);
    head.add(hairTop);

    // Sculpted side swept front hair tufts
    const bang = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), hairMat);
    bang.scale.set(1.45, 0.62, 0.85);
    bang.position.set(-0.04, 0.47, 0.14);
    bang.rotation.z = -0.22;
    head.add(bang);
  }

  // Subtle floating order beacon sphere
  const happyDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.058, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xe09f3e, transparent: true, opacity: 0.92 }),
  );
  happyDot.position.set(0, 0.8, 0);
  happyDot.visible = false;
  head.add(happyDot);

  group.add(head);

  return {
    group,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    head,
    happyDot,
    baseY: 0,
  };
}
