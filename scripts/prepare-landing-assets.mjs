// One-off: turns the Poly Haven downloads in model-src/polyhaven/ (git-ignored) into the
// small files the landing page loads. Run: node scripts/prepare-landing-assets.mjs
//
//   track.hdr (zwartkops_straight_sunset, 4k) -> public/landing/sky.webp   visible backdrop
//                                             -> public/landing/light.hdr  1k, lighting only
//   <scan>_{Diffuse,nor_gl,arm}.jpg           -> public/landing/<name>_{diff,nor,arm}.webp
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { FloatType } from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

const SRC = 'model-src/polyhaven'
const OUT = 'public/landing'
mkdirSync(OUT, { recursive: true })

const file = readFileSync(`${SRC}/track.hdr`)
const { width: W, height: H, data } = new HDRLoader()
  .setDataType(FloatType)
  .parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))

// The sun: brightest pixel, as a direction in three's equirect convention.
let best = 0
let at = 0
for (let i = 0; i < W * H; i++) {
  const l = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]
  if (l > best) [best, at] = [l, i]
}
const azimuth = ((at % W) / W - 0.5) * Math.PI * 2
const elevation = (0.5 - Math.floor(at / W) / H) * Math.PI
console.log('sun azimuth', azimuth.toFixed(4), 'elevation', elevation.toFixed(4), 'peak', best.toFixed(0))

// Backdrop: the sky and horizon only (the ground is our own geometry). Encoded as
// (x / (1 + x)) ^ (1 / 2.2) so highlights survive 8 bits; Trackside.tsx undoes it.
const SKY_ROWS = Math.round(H * 0.56)
const px = Buffer.alloc(W * SKY_ROWS * 3)
for (let i = 0; i < W * SKY_ROWS; i++)
  for (let c = 0; c < 3; c++) {
    const x = Math.max(0, data[i * 4 + c])
    px[i * 3 + c] = Math.round(255 * Math.pow(x / (1 + x), 1 / 2.2))
  }
await sharp(px, { raw: { width: W, height: SKY_ROWS, channels: 3 } }).webp({ quality: 90 }).toFile(`${OUT}/sky.webp`)

// Lighting: 1k Radiance file, box-filtered. The sun disc is clamped because Scene.tsx adds it
// back as a real (shadow-casting) light; left in, it would sparkle in every reflection.
const SUN_CLAMP = 30
const F = W / 1024
const w = W / F
const h = H / F
const rgbe = Buffer.alloc(w * h * 4)
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const s = [0, 0, 0]
    for (let j = 0; j < F; j++)
      for (let i = 0; i < F; i++) for (let c = 0; c < 3; c++) s[c] += Math.min(SUN_CLAMP, data[((y * F + j) * W + x * F + i) * 4 + c]) / (F * F)
    const m = Math.max(...s)
    if (m < 1e-32) continue
    const e = Math.floor(Math.log2(m)) + 1
    const o = (y * w + x) * 4
    for (let c = 0; c < 3; c++) rgbe[o + c] = Math.min(255, Math.floor((s[c] / 2 ** e) * 256))
    rgbe[o + 3] = e + 128
  }
writeFileSync(`${OUT}/light.hdr`, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`), rgbe]))

/** Evens out broad light/dark areas in a scan; repeated over a long road they show up as ripples. */
async function level(path, size) {
  const { data: p, info } = await sharp(path).resize(size).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const C = info.channels
  // Blur a 3x3 tiling and keep the middle, so the result still tiles.
  const raw = { raw: { width: size, height: size, channels: C } }
  const pad = await sharp(p, raw).extend({ top: size / 2, bottom: size / 2, left: size / 2, right: size / 2, extendWith: 'repeat' }).raw().toBuffer()
  const soft = await sharp(pad, { raw: { width: size * 2, height: size * 2, channels: C } }).blur(size / 14).raw().toBuffer()
  const mean = Array(C).fill(0)
  for (let i = 0; i < p.length; i++) mean[i % C] += p[i] / (size * size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      for (let c = 0; c < C; c++) {
        const i = (y * size + x) * C + c
        const s = ((y + size / 2) * size * 2 + x + size / 2) * C + c
        p[i] = Math.min(255, Math.max(0, p[i] - soft[s] + mean[c]))
      }
  return sharp(p, raw)
}

const SCANS = { leafy_grass: ['grass', 1024], asphalt_track: ['asphalt', 2048], gravel: ['gravel', 1024], concrete_wall_008: ['concrete', 1024] }
await Promise.all(
  Object.entries(SCANS).flatMap(([src, [name, size]]) =>
    [['Diffuse', 'diff', 82], ['nor_gl', 'nor', 86], ['arm', 'arm', 78]].map(async ([m, short, quality]) =>
      (await level(`${SRC}/${src}_${m}.jpg`, size)).webp({ quality }).toFile(`${OUT}/${name}_${short}.webp`),
    ),
  ),
)
console.log('sky', statSync(`${OUT}/sky.webp`).size, 'light', statSync(`${OUT}/light.hdr`).size)
