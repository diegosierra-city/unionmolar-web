/**
 * Prepare brand + hero assets for delivery.
 * - Hero estatico: docs/imagenes/hero.webp se copia tal cual a public/img (ya es WebP optimizado).
 *   Es además la imagen social (og:image) del sitio: se NO debe regenerar hero.jpg, se retiró
 *   porque intervenía en el salto de la animación del hero.
 * - Icons: brand favicon.png / apple-touch-icon.png from public/logo/icon-512.png (variante clara del logo v2).
 *   El favicon lleva el fondo crema convertido en transparencia; el logo conserva la burbuja blanca.
 * Run: bun run scripts/prepare-assets.mjs
 */
import sharp from 'sharp';
import { copyFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
const docs = path.resolve(root, '../docs');
const pub = path.join(root, 'public');
const img = path.join(pub, 'img');

const HERO_WEBP_SRC = path.join(docs, 'imagenes/hero.webp');
const ICON_SRC = path.join(pub, 'logo/icon-512.png');

// El master trae fondo crema. El favicon necesita alfa real, pero mantiene
// opaca la burbuja de chat para que no desaparezca sobre pestañas oscuras.
async function buildFavicon(source, size) {
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const n = w * h;
  const bg = [247, 248, 242];
  const diff = (i) => Math.max(
    Math.abs(data[i * 3] - bg[0]),
    Math.abs(data[i * 3 + 1] - bg[1]),
    Math.abs(data[i * 3 + 2] - bg[2]),
  );

  const flood = (seeds, limit, blocked) => {
    const seen = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0, tail = 0;
    const push = (i) => {
      if (seen[i] || blocked?.[i] || diff(i) > limit) return;
      seen[i] = 1;
      queue[tail++] = i;
    };
    for (const seed of seeds) push(seed);
    while (head < tail) {
      const i = queue[head++];
      const x = i % w, y = (i / w) | 0;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (y > 0) push(i - w);
      if (y < h - 1) push(i + w);
    }
    return seen;
  };

  const dilate = (mask, radius) => {
    let out = mask;
    for (let step = 0; step < radius; step++) {
      const next = new Uint8Array(out);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!out[i] && ((x > 0 && out[i - 1]) || (x < w - 1 && out[i + 1]) || (y > 0 && out[i - w]) || (y < h - 1 && out[i + w]))) next[i] = 1;
      }
      out = next;
    }
    return out;
  };

  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  const bubble = dilate(flood([(h >> 1) * w + (w >> 1)], 4), 2);
  const outside = flood(border, 8, bubble);
  const fringe = dilate(outside, 2);
  const rgba = Buffer.alloc(n * 4);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (outside[i]) continue;
    rgba[o] = data[i * 3];
    rgba[o + 1] = data[i * 3 + 1];
    rgba[o + 2] = data[i * 3 + 2];
    rgba[o + 3] = 255;
    if (bubble[i] || !fringe[i]) continue;

    const x = i % w, y = (i / w) | 0;
    let core = -1, coreDiff = 0;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = yy * w + xx;
      if (outside[j] || bubble[j]) continue;
      const d = diff(j);
      if (d > coreDiff) { coreDiff = d; core = j; }
    }
    if (core < 0) continue;

    const u = [rgba[o] - bg[0], rgba[o + 1] - bg[1], rgba[o + 2] - bg[2]];
    const v = [data[core * 3] - bg[0], data[core * 3 + 1] - bg[1], data[core * 3 + 2] - bg[2]];
    const len = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    const alpha = len > 0 ? Math.min(1, Math.max(0, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / len)) : 0;
    rgba[o] = data[core * 3];
    rgba[o + 1] = data[core * 3 + 1];
    rgba[o + 2] = data[core * 3 + 2];
    rgba[o + 3] = Math.round(alpha * 255);
  }

  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .resize(size, size, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
}

async function main() {
  // ---- Hero estatico del sitio: master WebP sin recomprimir (póster + og:image) ----
  await copyFile(HERO_WEBP_SRC, path.join(img, 'hero.webp'));

  // ---- Icons from brand Icon.png ----
  await writeFile(path.join(pub, 'favicon.png'), await buildFavicon(ICON_SRC, 64));
  await sharp(ICON_SRC).resize(180, 180).png().toFile(path.join(pub, 'apple-touch-icon.png'));
  await sharp(ICON_SRC).resize(512, 512).png().toFile(path.join(pub, 'icon-512.png'));

  // ---- Remove test/placeholder assets ----
  for (const stale of [
    path.join(img, 'fase-01.jpg'),
    path.join(img, 'fase-02.jpg'),
    path.join(img, 'fase-03.jpg'),
    path.join(img, 'hero.jpg'),
    path.join(img, 'hero-2x.jpg'),
    path.join(pub, 'favicon.ico'),
    path.join(pub, 'citydent-logo.svg'),
  ]) {
    if (existsSync(stale)) await rm(stale);
  }

  console.log('Assets preparados:');
  for (const f of ['img/hero.webp', 'favicon.png', 'apple-touch-icon.png', 'icon-512.png']) {
    const p = path.join(pub, f);
    console.log(`  ${f}  ${existsSync(p) ? 'ok' : 'FALTA'}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
