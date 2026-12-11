// One-off prep for the RB22 model (model-src/rb22.glb -> public/models/rb22.glb).
//
// The source model is one mesh split only by material, so e.g. the red paint covers
// nose, sidepods and engine cover at once. This script:
//   1. moves everything into the landing-page car frame (nose +X, up +Y, ground y = 0,
//      centred on X/Z),
//   2. finds every physically separate piece (connected triangles) and sorts it into a
//      car part by where it sits (front wing, halo, wheels, ...), splitting a piece by
//      triangle only when it straddles several parts,
//   3. writes one node per part (named by part id), each with a primitive per material,
//   4. compresses geometry (meshopt) and textures (WebP, max 2048px).
//
// Run: node scripts/prepare-model.mjs
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'

const SRC = 'model-src/rb22.glb'
const OUT = 'public/models/rb22.glb'

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(SRC)
const root = doc.getRoot()
const scene = root.getDefaultScene() ?? root.listScenes()[0]

// ---------------------------------------------------------------------------
// 1. Car frame. Source mesh (node matrix ignored): x = lateral, +y = forward
//    (nose), -z = up. Map to X = forward, Y = up, Z = -lateral (a proper rotation).
const toCar = (x, y, z) => [y, -z, -x]

// Bounds in the car frame (for centring).
let min = [Infinity, Infinity, Infinity]
let max = [-Infinity, -Infinity, -Infinity]
const prims = []
for (const mesh of root.listMeshes())
  for (const prim of mesh.listPrimitives()) {
    prims.push(prim)
    const pos = prim.getAttribute('POSITION').getArray()
    for (let i = 0; i < pos.length; i += 3) {
      const p = toCar(pos[i], pos[i + 1], pos[i + 2])
      for (let k = 0; k < 3; k++) {
        if (p[k] < min[k]) min[k] = p[k]
        if (p[k] > max[k]) max[k] = p[k]
      }
    }
  }
const offset = [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2]
const carPos = (x, y, z) => {
  const p = toCar(x, y, z)
  return [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]]
}
console.log('car length %s m, height %s m, width %s m', (max[0] - min[0]).toFixed(2), (max[1] - min[1]).toFixed(2), (max[2] - min[2]).toFixed(2))

// ---------------------------------------------------------------------------
// 2. Part classifier, in the car frame (metres). Hubs found from the wheel discs.
const WHEEL_MATS = /sidewall|wheel_hub|discs/
const COCKPIT_MATS = /steering|sw_decals|LCD|clearled|kers_blue|cinture|chrome/

const hubs = (() => {
  const disc = prims.find((p) => /discs/.test(p.getMaterial()?.getName() ?? ''))
  const pos = disc.getAttribute('POSITION').getArray()
  const xs = []
  const ys = []
  for (let i = 0; i < pos.length; i += 3) {
    const p = carPos(pos[i], pos[i + 1], pos[i + 2])
    xs.push(p[0])
    ys.push(p[1])
  }
  const front = xs.filter((x) => x > 0)
  const rear = xs.filter((x) => x < 0)
  const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length
  return { front: avg(front), rear: avg(rear), y: avg(ys) }
})()
console.log('hubs', hubs)

function classify(x, y, z, mat) {
  const az = Math.abs(z)
  const side = z > 0 ? 'L' : 'R'
  const nearHub = (hx) => Math.hypot(x - hx, y - hubs.y) < 0.42
  if (WHEEL_MATS.test(mat) || (az > 0.55 && (nearHub(hubs.front) || nearHub(hubs.rear)))) {
    return `wheel${x > 0 ? 'F' : 'R'}${side}`
  }
  if (COCKPIT_MATS.test(mat)) return /cinture|chrome/.test(mat) ? 'monocoque' : 'steeringWheel'
  if (az > 0.28 && y > 0.12 && y < 0.62) {
    if (Math.abs(x - hubs.front) < 0.45) return 'suspensionF'
    if (Math.abs(x - hubs.rear) < 0.45) return 'suspensionR'
  }
  if (x > hubs.front + 0.3 && y < 0.42) return 'frontWing'
  if (x > 0.85 && az < 0.32) return 'nose'
  if (x < hubs.rear - 0.05 && y > 0.5) return 'rearWing'
  if (x < hubs.rear + 0.4 && y <= 0.38) return 'diffuser'
  if (y < 0.1) return 'floor'
  if (x < -1.3 && az < 0.28 && y < 0.6) return 'gearbox'
  if (x > -0.05 && x < 0.95 && y > 0.8 && az < 0.42) return 'halo'
  if (x < 0.05 && x > -1.9 && y > 0.55 && az < 0.42) return 'engineCover'
  if (az > 0.3 && x > -1.6 && x < 0.95) return `sidepod${side}`
  return 'monocoque'
}

// ---------------------------------------------------------------------------
// 3. Islands (connected pieces) per primitive; weld by position so UV seams
//    don't split a piece.
function find(parent, i) {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]]
    i = parent[i]
  }
  return i
}

/** part -> material -> { prim, tris: number[] } */
const buckets = new Map()
const counts = {}

for (const prim of prims) {
  const mat = prim.getMaterial()?.getName() ?? ''
  const pos = prim.getAttribute('POSITION').getArray()
  const nv = pos.length / 3
  const idx = prim.getIndices()?.getArray() ?? Uint32Array.from({ length: nv }, (_, i) => i)
  const nt = idx.length / 3

  const parent = Int32Array.from({ length: nv }, (_, i) => i)
  const union = (a, b) => {
    a = find(parent, a)
    b = find(parent, b)
    if (a !== b) parent[a] = b
  }
  const seen = new Map()
  for (let v = 0; v < nv; v++) {
    const key = `${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}`
    const o = seen.get(key)
    if (o === undefined) seen.set(key, v)
    else union(v, o)
  }
  for (let t = 0; t < nt; t++) {
    union(idx[t * 3], idx[t * 3 + 1])
    union(idx[t * 3], idx[t * 3 + 2])
  }

  // Classify each triangle by its centroid, then vote per island.
  const triPart = new Array(nt)
  const islandVotes = new Map()
  for (let t = 0; t < nt; t++) {
    let cx = 0, cy = 0, cz = 0
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k]
      cx += pos[v * 3]; cy += pos[v * 3 + 1]; cz += pos[v * 3 + 2]
    }
    const c = carPos(cx / 3, cy / 3, cz / 3)
    const part = classify(c[0], c[1], c[2], mat)
    triPart[t] = part
    const isl = find(parent, idx[t * 3])
    let votes = islandVotes.get(isl)
    if (!votes) islandVotes.set(isl, (votes = { total: 0, by: new Map() }))
    votes.total++
    votes.by.set(part, (votes.by.get(part) ?? 0) + 1)
  }
  const islandPart = new Map()
  for (const [isl, { total, by }] of islandVotes) {
    const [top, n] = [...by].sort((a, b) => b[1] - a[1])[0]
    // Small or clearly-one-part islands move as a whole; big mixed ones are cut.
    if (n / total >= 0.6 || total < 400) islandPart.set(isl, top)
  }

  for (let t = 0; t < nt; t++) {
    const part = islandPart.get(find(parent, idx[t * 3])) ?? triPart[t]
    counts[part] = (counts[part] ?? 0) + 1
    if (!buckets.has(part)) buckets.set(part, new Map())
    const byMat = buckets.get(part)
    if (!byMat.has(prim)) byMat.set(prim, [])
    byMat.get(prim).push(t)
  }
}
console.log('triangles per part', counts)

// ---------------------------------------------------------------------------
// 4. Rebuild: one node per part, compacted primitives in the car frame.
const buffer = root.listBuffers()[0] ?? doc.createBuffer()
const vecSemantics = new Set(['POSITION', 'NORMAL', 'TANGENT'])

for (const [part, byMat] of buckets) {
  const mesh = doc.createMesh(part)
  for (const [src, tris] of byMat) {
    const srcIdx = src.getIndices()?.getArray()
    const remap = new Map()
    const newIdx = new Uint32Array(tris.length * 3)
    let n = 0
    tris.forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        const v = srcIdx ? srcIdx[t * 3 + k] : t * 3 + k
        let nvIdx = remap.get(v)
        if (nvIdx === undefined) remap.set(v, (nvIdx = n++))
        newIdx[i * 3 + k] = nvIdx
      }
    })
    const order = [...remap.keys()]
    const prim = doc.createPrimitive().setMaterial(src.getMaterial()).setMode(src.getMode())
    for (const sem of src.listSemantics()) {
      const acc = src.getAttribute(sem)
      const size = acc.getElementSize()
      const arr = acc.getArray()
      const out = new arr.constructor(order.length * size)
      order.forEach((v, i) => {
        for (let k = 0; k < size; k++) out[i * size + k] = arr[v * size + k]
        if (vecSemantics.has(sem)) {
          const [x, y, z] = [out[i * size], out[i * size + 1], out[i * size + 2]]
          const p = sem === 'POSITION' ? carPos(x, y, z) : toCar(x, y, z)
          out[i * size] = p[0]; out[i * size + 1] = p[1]; out[i * size + 2] = p[2]
        }
      })
      prim.setAttribute(
        sem,
        doc.createAccessor().setType(acc.getType()).setArray(out).setNormalized(acc.getNormalized()).setBuffer(buffer),
      )
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(newIdx).setBuffer(buffer))
    mesh.addPrimitive(prim)
  }
  scene.addChild(doc.createNode(part).setMesh(mesh))
}

// Drop the original node tree.
for (const node of [...scene.listChildren()]) {
  if (!buckets.has(node.getName())) node.dispose()
}

await doc.transform(
  prune(),
  dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048], quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
)
await io.write(OUT, doc)
console.log('wrote', OUT)
