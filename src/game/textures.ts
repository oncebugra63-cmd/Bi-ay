import * as THREE from 'three';

export interface TexturePack {
  marble: THREE.CanvasTexture;
  tileBacksplash: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  copperBump: THREE.CanvasTexture;
  copperAlbedo: THREE.CanvasTexture;
  saucerPattern: THREE.CanvasTexture;
  cobblestone: THREE.CanvasTexture;
  simitCrust: THREE.CanvasTexture;
  lemonFace: THREE.CanvasTexture;
  shopSign: THREE.CanvasTexture;
  wallPlaster: THREE.CanvasTexture;
  steamPuff: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createMarble(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ebe6dc';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm-cool cloudy base
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 30 + Math.random() * 90;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const shade = Math.random() > 0.5 ? 'rgba(218,210,198,0.16)' : 'rgba(255,252,246,0.22)';
    g.addColorStop(0, shade);
    g.addColorStop(1, 'rgba(235,230,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Soft Anatolian grey-gold veins
  for (let v = 0; v < 22; v++) {
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += 26 + Math.random() * 38;
      y += (Math.random() - 0.45) * 42;
      ctx.lineTo(x % 512, y);
    }
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(166,144,114,0.22)' : 'rgba(130,126,118,0.2)';
    ctx.lineWidth = 0.8 + Math.random() * 2.2;
    ctx.stroke();
  }

  return finalizeTexture(c, true, maxAniso, 2.2, 1.1);
}

function createTurkishTile(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const tiles = 4;
  const step = 512 / tiles;

  ctx.fillStyle = '#ddd4c2'; // grout
  ctx.fillRect(0, 0, 512, 512);

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const ox = tx * step;
      const oy = ty * step;
      const cx = ox + step / 2;
      const cy = oy + step / 2;

      // Ivory glaze tile
      ctx.fillStyle = (tx + ty) % 2 === 0 ? '#f4efe5' : '#eee7da';
      ctx.fillRect(ox + 3, oy + 3, step - 6, step - 6);

      // Subtle cobalt frame
      ctx.strokeStyle = '#1f4e78';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(ox + 10, oy + 10, step - 20, step - 20);

      // 8-pointed Seljuk star motif
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = (tx + ty) % 2 === 0 ? '#1b4965' : '#2a7b88';
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, -40);
        ctx.lineTo(10, -14);
        ctx.lineTo(0, -2);
        ctx.lineTo(-10, -14);
        ctx.closePath();
        ctx.fill();
      }

      // Inner burgundy rosette
      ctx.fillStyle = '#9a2d24';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f4efe5';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();

      // Corner dots
      ctx.fillStyle = '#2a7b88';
      const cd = step * 0.34;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * cd, sy * cd, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  return finalizeTexture(c, true, maxAniso, 3.8, 1.45);
}

function createWood(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.015) * 8;
    const tone = Math.floor(14 * Math.sin(y * 0.1 + wave * 0.12));
    ctx.fillStyle = `rgb(${84 + tone}, ${52 + Math.floor(tone * 0.6)}, ${30 + Math.floor(tone * 0.4)})`;
    ctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 65; i++) {
    const y = Math.random() * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(38,20,10,0.22)' : 'rgba(130,84,48,0.18)';
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + (Math.random() - 0.5) * 18, 340, y + (Math.random() - 0.5) * 18, 512, y);
    ctx.stroke();
  }
  return finalizeTexture(c, true, maxAniso, 2, 1.2);
}

function createHammeredCopper(maxAniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [ca, ctxa] = makeCanvas(256, 256);
  const [cb, ctxb] = makeCanvas(256, 256);

  ctxa.fillStyle = '#c46c3d';
  ctxa.fillRect(0, 0, 256, 256);
  ctxb.fillStyle = '#808080';
  ctxb.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 520; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 4 + Math.random() * 9;

    const ga = ctxa.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
    ga.addColorStop(0, 'rgba(226,144,90,0.34)');
    ga.addColorStop(0.7, 'rgba(168,84,44,0.18)');
    ga.addColorStop(1, 'rgba(140,66,34,0)');
    ctxa.fillStyle = ga;
    ctxa.beginPath();
    ctxa.arc(x, y, r, 0, Math.PI * 2);
    ctxa.fill();

    const gb = ctxb.createRadialGradient(x, y, 0.5, x, y, r);
    gb.addColorStop(0, 'rgba(55,55,55,0.65)');
    gb.addColorStop(0.8, 'rgba(195,195,195,0.35)');
    gb.addColorStop(1, 'rgba(128,128,128,0)');
    ctxb.fillStyle = gb;
    ctxb.beginPath();
    ctxb.arc(x, y, r, 0, Math.PI * 2);
    ctxb.fill();
  }

  return {
    albedo: finalizeTexture(ca, true, maxAniso, 2, 1.5),
    bump: finalizeTexture(cb, false, maxAniso, 2, 1.5),
  };
}

function createSaucerPattern(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#fbf7ef';
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;

  // Classic red outer rim
  ctx.strokeStyle = '#b42322';
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  // Thin gold hairline
  ctx.strokeStyle = '#d3a24a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.stroke();

  // Iconic scalloped red Turkish saucer ring
  ctx.fillStyle = '#b42322';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(18, 0, 0, 26);
    ctx.quadraticCurveTo(-18, 0, 0, -24);
    ctx.fill();
    ctx.restore();
  }

  // Secondary dots
  ctx.fillStyle = '#b42322';
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inner well ring
  ctx.strokeStyle = '#d8cdbc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  return finalizeTexture(c, true, maxAniso);
}

function createCobblestone(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#5e564d';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 6;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      const v = Math.floor((Math.random() - 0.5) * 26);
      ctx.fillStyle = `rgb(${132 + v}, ${122 + v}, ${108 + v})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,245,230,0.08)';
      ctx.fillRect(x + 4, y + 4, w - 8, 8);
    }
  }

  return finalizeTexture(c, true, maxAniso, 6, 6);
}

function createSimitCrust(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#a85f24';
  ctx.fillRect(0, 0, 256, 256);

  // Baked twist shading
  for (let x = -64; x < 320; x += 24) {
    const g = ctx.createLinearGradient(x, 0, x + 22, 256);
    g.addColorStop(0, 'rgba(130,68,18,0.45)');
    g.addColorStop(0.5, 'rgba(218,140,62,0.32)');
    g.addColorStop(1, 'rgba(110,54,14,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 22, 256);
  }

  // Toasted sesame seeds
  for (let i = 0; i < 420; i++) {
    ctx.save();
    ctx.translate(Math.random() * 256, Math.random() * 256);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = Math.random() > 0.2 ? '#efd8a6' : '#f7e9c7';
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return finalizeTexture(c, true, maxAniso, 3, 1);
}

function createLemonFace(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f2cc39';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#fbf5d9';
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2 + 0.08;
    const a2 = ((i + 1) / 8) * Math.PI * 2 - 0.08;
    ctx.fillStyle = '#f6df5d';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 102, a1, a2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#fffce8';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, true, maxAniso);
}

function createShopSign(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);

  // Deep espresso walnut board
  ctx.fillStyle = '#241710';
  ctx.fillRect(0, 0, 1024, 256);

  // Brass inlaid border
  ctx.strokeStyle = '#d4a353';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 984, 216);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(36, 36, 952, 184);

  // Title
  ctx.fillStyle = '#f7e6c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 108px Georgia, serif';
  ctx.fillText('Bİ ÇAY', 512, 112);

  // Subtitle
  ctx.fillStyle = '#d4a353';
  ctx.font = '600 28px "DM Sans", sans-serif';
  ctx.fillText('TAZE RİZE DEMİ  ·  İNCE BELLİ  ·  SEMAVER', 512, 184);

  return finalizeTexture(c, true, maxAniso);
}

function createWallPlaster(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#d8ccb8';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 8 + Math.random() * 34;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(246,240,228,0.12)' : 'rgba(176,158,132,0.1)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, true, maxAniso, 2, 1.5);
}

function createSteamPuff(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,250,242,0.68)');
  g.addColorStop(0.45, 'rgba(255,248,238,0.3)');
  g.addColorStop(1, 'rgba(255,248,238,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(c, true, maxAniso);
}

function createContactShadow(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(20,12,8,0.52)');
  g.addColorStop(0.55, 'rgba(20,12,8,0.22)');
  g.addColorStop(1, 'rgba(20,12,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(c, true, maxAniso);
}

export function createTexturePack(maxAnisotropy: number): TexturePack {
  const copper = createHammeredCopper(maxAnisotropy);
  const pack: TexturePack = {
    marble: createMarble(maxAnisotropy),
    tileBacksplash: createTurkishTile(maxAnisotropy),
    wood: createWood(maxAnisotropy),
    copperAlbedo: copper.albedo,
    copperBump: copper.bump,
    saucerPattern: createSaucerPattern(maxAnisotropy),
    cobblestone: createCobblestone(maxAnisotropy),
    simitCrust: createSimitCrust(maxAnisotropy),
    lemonFace: createLemonFace(maxAnisotropy),
    shopSign: createShopSign(maxAnisotropy),
    wallPlaster: createWallPlaster(maxAnisotropy),
    steamPuff: createSteamPuff(maxAnisotropy),
    contactShadow: createContactShadow(maxAnisotropy),
    dispose() {
      pack.marble.dispose();
      pack.tileBacksplash.dispose();
      pack.wood.dispose();
      pack.copperAlbedo.dispose();
      pack.copperBump.dispose();
      pack.saucerPattern.dispose();
      pack.cobblestone.dispose();
      pack.simitCrust.dispose();
      pack.lemonFace.dispose();
      pack.shopSign.dispose();
      pack.wallPlaster.dispose();
      pack.steamPuff.dispose();
      pack.contactShadow.dispose();
    },
  };
  return pack;
}
