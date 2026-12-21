// One-off: Indian people from Sketchfab (CC-BY, see ASSETS.md), unpacked into model-src/analytics/sf/<id>/,
// -> public/analytics/people/<id>.glb. <id> is gender and age band: F0 = women 18-24 ... M7 = men 80-90.
// Every figure comes out in metres, feet on y = 0, facing +z, arms down, with a gentle idle when it has a skeleton.
// Older women get grey hair and two of the old men a different shirt, so no two look alike.
// Run: node scripts/prepare-people.mjs [ids...]
import { mkdirSync, statSync } from 'node:fs'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, getBounds, meshopt, prune, simplify, textureCompress, transformPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const OUT = 'public/analytics/people'
mkdirSync(OUT, { recursive: true })

/**
 * height: metres. how: 'own' keeps the model's idle, 'pose' lowers the arms of a skeleton and adds an idle,
 * 'tpose' lowers the arms of a model without a skeleton, 'static' leaves it as scanned.
 * grey: how grey the hair goes (0..1). shirt: [from hue, to hue] in degrees. keep: triangle budget.
 */
const PEOPLE = {
  F0: { height: 1.6, how: 'pose' }, F1: { height: 1.62, how: 'own' }, F2: { height: 1.61, how: 'own' }, F3: { height: 1.59, how: 'own' },
  F4: { height: 1.57, how: 'tpose', grey: 0.35 }, F5: { height: 1.55, how: 'pose', grey: 0.75 }, F6: { height: 1.53, how: 'static', grey: 0.9 }, F7: { height: 1.5, how: 'static', grey: 1 },
  M0: { height: 1.75, how: 'pose' }, M1: { height: 1.74, how: 'pose' }, M2: { height: 1.73, how: 'pose' }, M3: { height: 1.71, how: 'pose' },
  M4: { height: 1.69, how: 'static' }, M5: { height: 1.67, how: 'tpose', shirt: [[250, 330], 205] }, M6: { height: 1.65, how: 'tpose', shirt: [[250, 330], 28] }, M7: { height: 1.62, how: 'static' },
}
const KEEP = 70000

// ---------- small quaternion kit ----------
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]]
const qnorm = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l) }
const axisAngle = (ax, a) => { const s = Math.sin(a / 2), l = Math.hypot(...ax); return [(ax[0] / l) * s, (ax[1] / l) * s, (ax[2] / l) * s, Math.cos(a / 2)] }
const vnorm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Shortest turn taking direction a onto direction b. */
const between = (a, b) => { a = vnorm(a); b = vnorm(b); const c = cross(a, b), d = dot(a, b); return d < -0.9999 ? axisAngle([0, 0, 1], Math.PI) : qnorm([c[0], c[1], c[2], 1 + d]) }
/** Rotation part of a column-major 4x4 with uniform scale. */
function rotOf(m) {
  const s = Math.hypot(m[0], m[1], m[2])
  const r = [m[0] / s, m[1] / s, m[2] / s, m[4] / s, m[5] / s, m[6] / s, m[8] / s, m[9] / s, m[10] / s] // columns
  const [m00, m10, m20, m01, m11, m21, m02, m12, m22] = r, tr = m00 + m11 + m22
  if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; return [(m21 - m12) / S, (m02 - m20) / S, (m10 - m01) / S, 0.25 * S] }
  if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; return [0.25 * S, (m01 + m10) / S, (m02 + m20) / S, (m21 - m12) / S] }
  if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / S, 0.25 * S, (m12 + m21) / S, (m02 - m20) / S] }
  const S = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / S, (m12 + m21) / S, 0.25 * S, (m10 - m01) / S]
}

// ---------- skeletons ----------
function skeleton(root) {
  const parent = new Map()
  for (const n of root.listNodes()) for (const c of n.listChildren()) parent.set(c, n)
  const bone = (name) => root.listNodes().find((n) => new RegExp(`^${name}(_\\d+)?$`).test(n.getName()))
  /** Turn a bone by a rotation given in model space. */
  const turn = (node, q) => {
    const p = parent.get(node), qp = p ? rotOf(p.getWorldMatrix()) : [0, 0, 0, 1]
    node.setRotation(qnorm(qmul(qmul(qinv(qp), qmul(q, qp)), node.getRotation())))
  }
  /** Same, as a new local rotation, without changing the bone. */
  const turned = (node, base, q) => { const p = parent.get(node), qp = p ? rotOf(p.getWorldMatrix()) : [0, 0, 0, 1]; return qnorm(qmul(qmul(qinv(qp), qmul(q, qp)), base)) }
  return { bone, turn, turned }
}

/** Arms down by the sides, elbows a little bent. */
function lowerArms({ bone, turn }) {
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const arm = bone(`${side}Arm`), fore = bone(`${side}ForeArm`), hand = bone(`${side}Hand`)
    const at = (n) => n.getWorldTranslation()
    turn(arm, between(at(fore).map((v, i) => v - at(arm)[i]), [s * 0.16, -1, 0.04]))
    turn(fore, between(at(hand).map((v, i) => v - at(fore)[i]), [s * 0.07, -1, 0.24]))
  }
}

/** An 8 second breathing loop: chest rises twice, the head drifts, the weight shifts once. */
function idle(doc, sk) {
  const T = [0, 1, 2, 3, 4, 5, 6, 7, 8], buf = doc.getRoot().listBuffers()[0]
  const anim = doc.createAnimation('idle')
  const moves = [
    ['Spine2', [1, 0, 0], (t) => 0.018 * Math.sin((t / 4) * 2 * Math.PI)],
    ['Spine', [0, 0, 1], (t) => 0.012 * Math.sin((t / 8) * 2 * Math.PI)],
    ['Hips', [0, 0, 1], (t) => -0.01 * Math.sin((t / 8) * 2 * Math.PI)],
    ['Neck', [0, 1, 0], (t) => 0.05 * Math.sin((t / 8) * 2 * Math.PI + 1)],
    ['Head', [1, 0, 0], (t) => 0.02 * Math.sin((t / 4) * 2 * Math.PI + 0.5)],
    ['LeftArm', [0, 0, 1], (t) => 0.022 * Math.sin((t / 4) * 2 * Math.PI)],
    ['RightArm', [0, 0, 1], (t) => -0.022 * Math.sin((t / 4) * 2 * Math.PI)],
  ]
  for (const [name, ax, f] of moves) {
    const node = sk.bone(name)
    if (!node) continue
    const base = node.getRotation()
    const out = T.flatMap((t) => sk.turned(node, base, axisAngle(ax, f(t))))
    const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(T)).setBuffer(buf)
    const output = doc.createAccessor().setType('VEC4').setArray(new Float32Array(out)).setBuffer(buf)
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR')
    anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(sampler))
  }
}

// ---------- meshes without a skeleton ----------
/** Bake every node's transform into its vertices and hang all meshes off the scene. */
function flatten(doc) {
  const scene = doc.getRoot().listScenes()[0]
  const meshes = doc.getRoot().listNodes().filter((n) => n.getMesh())
  for (const n of meshes) {
    for (const p of n.getMesh().listPrimitives()) transformPrimitive(p, n.getWorldMatrix())
    n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  }
  for (const c of scene.listChildren()) scene.removeChild(c)
  for (const n of meshes) { for (const p of n.listParents()) if (p.propertyType === 'Node') p.removeChild(n); scene.addChild(n) }
}

/** Swing a T-posed body's arms down about the shoulders, blending through the shoulder so nothing tears. */
function tpose(doc) {
  const b = getBounds(doc.getRoot().listScenes()[0]), H = b.max[1] - b.min[1], cx = (b.min[0] + b.max[0]) / 2
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  const armY = []
  for (const p of prims) { const P = p.getAttribute('POSITION'); for (let i = 0; i < P.getCount(); i += 7) { const v = P.getElement(i, []); if (Math.abs(v[0] - cx) > 0.28 * H) armY.push(v[1]) } }
  armY.sort((a, c) => a - c)
  const sy = armY[armY.length >> 1], sx = 0.1 * H
  const smooth = (a, c, x) => { const k = Math.min(1, Math.max(0, (x - a) / (c - a))); return k * k * (3 - 2 * k) }
  for (const p of prims) {
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL')
    for (let i = 0; i < P.getCount(); i++) {
      const v = P.getElement(i, []), dx = v[0] - cx, s = Math.sign(dx), ax = Math.abs(dx)
      const w = smooth(0.08 * H, 0.15 * H, ax) * (ax > 0.17 * H ? 1 : smooth(sy - 0.09 * H, sy - 0.03 * H, v[1]))
      if (!w) continue
      const a = -s * 1.36 * w, c = Math.cos(a), sn = Math.sin(a)
      const px = v[0] - (cx + s * sx), py = v[1] - sy
      P.setElement(i, [cx + s * sx + px * c - py * sn, sy + px * sn + py * c, v[2]])
      if (N) { const n = N.getElement(i, []); N.setElement(i, [n[0] * c - n[1] * sn, n[0] * sn + n[1] * c, n[2]]) }
    }
  }
}

// ---------- textures ----------
async function pixels(tex) {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, w: info.width, h: info.height, save: async () => tex.setImage(new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer())).setMimeType('image/png') }
}

/** Grey the dark hair: on the head's triangles, away from the face, dark texels turn silver. */
async function greyHair(doc, amount) {
  const b = getBounds(doc.getRoot().listScenes()[0]), H = b.max[1] - b.min[1], top = b.max[1]
  const done = new Map()
  // Hair painted as a plain dark colour, not a texture.
  for (const m of doc.getRoot().listMaterials()) {
    const c = m.getBaseColorFactor()
    if (/hair/i.test(m.getName()) && !m.getBaseColorTexture() && c[0] + c[1] + c[2] < 0.3) m.setBaseColorFactor([0.62 * amount + c[0] * (1 - amount), 0.6 * amount + c[1] * (1 - amount), 0.57 * amount + c[2] * (1 - amount), c[3]])
  }
  for (const node of doc.getRoot().listNodes().filter((n) => n.getMesh())) {
    const M = node.getWorldMatrix(), skinned = false
    if (/eye|teeth|tongue|lash|brow/i.test(node.getName() + node.getMesh().getName())) continue
    for (const p of node.getMesh().listPrimitives()) {
      if (/eye|teeth|tongue|lash/i.test(p.getMaterial()?.getName() ?? '')) continue
      const tex = p.getMaterial()?.getBaseColorTexture()
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), UV = p.getAttribute('TEXCOORD_0'), idx = p.getIndices()
      if (!tex || !UV || !N) continue
      const img = done.get(tex) ?? (await pixels(tex))
      done.set(tex, img)
      const world = (v, w = 1) => [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + (w ? M[12 + r] : 0))
      const n = idx ? idx.getCount() : P.getCount()
      for (let t = 0; t < n; t += 3) {
        const ids = [0, 1, 2].map((k) => (idx ? idx.getScalar(t + k) : t + k))
        const ps = ids.map((i) => (skinned ? P.getElement(i, []) : world(P.getElement(i, []))))
        const y = (ps[0][1] + ps[1][1] + ps[2][1]) / 3
        if (y < top - 0.14 * H) continue
        const nz = ids.reduce((a, i) => a + vnorm(skinned ? N.getElement(i, []) : world(N.getElement(i, []), 0))[2], 0) / 3
        if (y < top - 0.05 * H && nz > 0.3) continue // the face
        const uv = ids.map((i) => { const u = UV.getElement(i, []); return [(u[0] - Math.floor(u[0])) * img.w, (u[1] - Math.floor(u[1])) * img.h] })
        const [x0, x1] = [Math.floor(Math.min(...uv.map((q) => q[0]))), Math.ceil(Math.max(...uv.map((q) => q[0])))]
        const [y0, y1] = [Math.floor(Math.min(...uv.map((q) => q[1]))), Math.ceil(Math.max(...uv.map((q) => q[1])))]
        if ((x1 - x0) * (y1 - y0) > img.w * img.h * 0.05) continue // wraps the whole atlas: not a head triangle
        const area = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * (uv[1][1] - uv[0][1])
        if (!area) continue
        for (let py = Math.max(0, y0); py <= Math.min(img.h - 1, y1); py++)
          for (let px = Math.max(0, x0); px <= Math.min(img.w - 1, x1); px++) {
            const cx = px + 0.5, cy = py + 0.5
            const w1 = ((uv[2][0] - uv[1][0]) * (cy - uv[1][1]) - (uv[2][1] - uv[1][1]) * (cx - uv[1][0])) / area
            const w2 = ((uv[0][0] - uv[2][0]) * (cy - uv[2][1]) - (uv[0][1] - uv[2][1]) * (cx - uv[2][0])) / area
            if (w1 < -0.02 || w2 < -0.02 || w1 + w2 > 1.02) continue
            const o = (py * img.w + px) * 4, d = img.data, l = 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2]
            if (l > 70 || d[o + 3] === 1) continue
            d[o + 3] = d[o + 3] === 255 ? 254 : d[o + 3] // mark: a texel is greyed once
            const k = amount * Math.min(1, (70 - l) / 25), g = 150 + l * 1.1
            d[o] += (g - d[o]) * k; d[o + 1] += (g * 0.985 - d[o + 1]) * k; d[o + 2] += (g * 0.96 - d[o + 2]) * k
          }
      }
    }
  }
  for (const img of done.values()) { for (let o = 3; o < img.data.length; o += 4) if (img.data[o] === 254) img.data[o] = 255; await img.save() }
}

/** Re-dye one colour of cloth: texels in the hue range move to a new hue, keeping their light and shade. */
async function dye(doc, [[lo, hi], to]) {
  for (const tex of new Set(doc.getRoot().listMaterials().map((m) => m.getBaseColorTexture()).filter(Boolean))) {
    const img = await pixels(tex), d = img.data
    for (let o = 0; o < d.length; o += 4) {
      const r = d[o] / 255, g = d[o + 1] / 255, b = d[o + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn
      if (c < 0.12 || mx < 0.12) continue
      let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4
      h = (h * 60 + 360) % 360
      if (h < lo || h > hi) continue
      const H = to / 60, X = c * (1 - Math.abs((H % 2) - 1)), m = mx - c
      const [R, G, B] = H < 1 ? [c, X, 0] : H < 2 ? [X, c, 0] : H < 3 ? [0, c, X] : H < 4 ? [0, X, c] : H < 5 ? [X, 0, c] : [c, 0, X]
      d[o] = (R + m) * 255; d[o + 1] = (G + m) * 255; d[o + 2] = (B + m) * 255
    }
    await img.save()
  }
}

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PEOPLE)) {
  const spec = PEOPLE[id]
  const doc = await io.read(`model-src/analytics/sf/${id}/scene.gltf`)
  const root = doc.getRoot()
  if (spec.how === 'own') {
    // Keep the idle's turns only: moving the hips would walk the figure off its mark.
    for (const a of root.listAnimations()) { a.setName('idle'); for (const c of a.listChannels()) if (c.getTargetPath() !== 'rotation') c.dispose() }
  } else for (const a of root.listAnimations()) a.dispose()
  if (spec.how === 'pose') { const sk = skeleton(root); lowerArms(sk); idle(doc, sk) }
  if (spec.how === 'tpose' || spec.how === 'static') flatten(doc)
  if (spec.how === 'tpose') tpose(doc)
  if (spec.grey) await greyHair(doc, spec.grey)
  if (spec.shirt) await dye(doc, spec.shirt)

  // Metres, feet on the floor, centred.
  const scene = root.listScenes()[0]
  const b = getBounds(scene), k = spec.height / (b.max[1] - b.min[1])
  const top = doc.createNode('person').setScale([k, k, k]).setTranslation([(-(b.min[0] + b.max[0]) / 2) * k, -b.min[1] * k, (-(b.min[2] + b.max[2]) / 2) * k])
  for (const c of scene.listChildren()) { scene.removeChild(c); top.addChild(c) }
  scene.addChild(top)

  let tris = 0
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3
  const single = root.listTextures().length <= 3
  await doc.transform(
    dedup(), prune(), weld(),
    ...(tris > KEEP ? [simplify({ simplifier: MeshoptSimplifier, ratio: KEEP / tris, error: 0.004 })] : []),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: single ? [2048, 2048] : [1024, 1024], quality: 84 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  )
  await io.write(`${OUT}/${id}.glb`, doc)
  console.log(id, spec.how, Math.round(tris), 'tris', (statSync(`${OUT}/${id}.glb`).size / 1024).toFixed(0) + ' KB')
}
