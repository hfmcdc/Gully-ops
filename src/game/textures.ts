import * as THREE from 'three';

function makeCanvas(w = 256, h = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalize(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAsphaltTexture(repeatX = 1, repeatY = 8) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#3B3F46';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i += 1) {
    const v = 45 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Subtle worn center yellow dashed line
  ctx.fillStyle = 'rgba(235, 198, 92, 0.72)';
  ctx.fillRect(124, 18, 8, 96);
  ctx.fillRect(124, 152, 8, 86);
  // Subtle dusty edges
  ctx.fillStyle = 'rgba(155, 118, 78, 0.28)';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);
  return finalize(canvas, repeatX, repeatY);
}

export function createEarthTexture(repeatX = 12, repeatY = 14) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#A87C56';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i += 1) {
    const tone = Math.random();
    if (tone < 0.45) ctx.fillStyle = 'rgba(130, 82, 50, 0.32)';
    else if (tone < 0.8) ctx.fillStyle = 'rgba(186, 146, 102, 0.28)';
    else ctx.fillStyle = 'rgba(92, 116, 62, 0.22)';
    const r = 1 + Math.random() * 3.5;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, r, r);
  }
  return finalize(canvas, repeatX, repeatY);
}

export function createLateriteWallTexture(repeatX = 2, repeatY = 1) {
  const { canvas, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = '#9C5A43';
  ctx.fillRect(0, 0, 256, 128);
  const rows = 4;
  const bh = 128 / rows;
  for (let r = 0; r < rows; r += 1) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 5; c += 1) {
      const x = c * 64 + off;
      const y = r * bh;
      const shade = 135 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgb(${shade + 18}, ${Math.floor(shade * 0.58)}, ${Math.floor(shade * 0.44)})`;
      ctx.fillRect(x + 2, y + 2, 60, bh - 4);
    }
  }
  // Subtle weathering plaster stain
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(60,36,28,0.18)' : 'rgba(225,205,180,0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 3, 2);
  }
  return finalize(canvas, repeatX, repeatY);
}

export function createMangaloreRoofTexture(baseHex: string, repeatX = 3, repeatY = 2) {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y + 12, 128, 4);
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 2, y + 2, 5, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.fillRect(x + 14, y, 2, 16);
    }
  }
  return finalize(canvas, repeatX, repeatY);
}

export function createSignTexture(
  bg: string,
  border: string,
  title: string,
  sub: string,
  textColor: string,
) {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = textColor;
  ctx.font = '700 50px "Noto Sans Malayalam", "Nirmala UI", "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 60);
  ctx.font = '600 24px "Noto Sans Malayalam", "Nirmala UI", "Inter", sans-serif';
  ctx.globalAlpha = 0.9;
  ctx.fillText(sub, 256, 114);
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlasterTexture(hex: string) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle Kerala monsoon wall weathering at bottom
  const grad = ctx.createLinearGradient(0, 170, 0, 256);
  grad.addColorStop(0, 'rgba(62, 52, 42, 0)');
  grad.addColorStop(1, 'rgba(48, 42, 34, 0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 170, 256, 86);
  for (let i = 0; i < 1200; i += 1) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  return finalize(canvas, 1, 1);
}
