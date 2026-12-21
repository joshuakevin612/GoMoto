// One-off: CC-BY vehicles from Sketchfab, unpacked into model-src/analytics/sf/<id>/ -> public/analytics/vehicles/<id>.glb
// Every vehicle comes out nose +Z, left side +X, wheels on y = 0, in metres, cut into the
// parts named in data/claim_parts.csv (one node per part). Run: node scripts/prepare-vehicles.mjs [ids...]
import { mkdirSync, statSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, simplifyPrimitive, transformPrimitive, weldPrimitive } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { VEHICLES, classify, engineBlock, measure, planes, scooterExtras } from './vehicle-parts.mjs'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const OUT = 'public/analytics/vehicles'
mkdirSync(OUT, { recursive: true })
const TARGET = 90000 // triangles per vehicle
const WHOLE = process.env.WHOLE // write uncut models, for measuring

async function load(id) {
  const spec = VEHICLES[id]
  const src = await io.read(`model-src/analytics/sf/${id}/scene.gltf`)
  const scene = src.getRoot().listScenes()[0]
  const parentOf = new Map()
  for (const n of src.getRoot().listNodes()) for (const c of n.listChildren()) parentOf.set(c, n)

  // 1. Every primitive in world space, junk removed, thinned out.
  const prims = []
  scene.traverse((node) => {
    const mesh = node.getMesh()
    if (!mesh) return
    for (const p of mesh.listPrimitives()) {
      const name = p.getMaterial()?.getName() ?? ''
      if (p.getMode() !== 4 || spec.drop?.test(name) || spec.dropNode?.test(node.getName())) continue
      const copy = p.clone()
      for (const s of copy.listSemantics()) if (!/^(POSITION|NORMAL|TEXCOORD_0)$/.test(s)) copy.setAttribute(s, null)
      for (const s of copy.listSemantics()) copy.setAttribute(s, copy.getAttribute(s).clone())
      if (copy.getIndices()) copy.setIndices(copy.getIndices().clone())
      transformPrimitive(copy, node.getWorldMatrix())
      prims.push({ p: copy, name, node: node.getName(), group: (parentOf.get(node)?.getName() ?? '').replace(/_\d+$/, '') })
    }
  })
  const count = (p) => (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3
  const total = prims.reduce((a, x) => a + count(x.p), 0)
  for (const x of prims) {
    const n = count(x.p)
    const [, rate, error = 0.0015] = spec.keep?.find(([re]) => re.test(x.name + '|' + x.group)) ?? []
    const keep = rate ?? Math.min(1, TARGET / total)
    if (keep < 1 && n > 200) {
      weldPrimitive(x.p)
      simplifyPrimitive(x.p, { simplifier: MeshoptSimplifier, ratio: keep, error })
    }
  }

  // 2. One flat triangle list in the common frame.
  const c = Math.cos(spec.turn), s = Math.sin(spec.turn)
  const tris = []
  const box = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]
  for (const { p, name, node, group } of prims) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0')
    const idx = p.getIndices()
    const n = idx ? idx.getCount() : pos.getCount()
    const rot = (v) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
    for (let i = 0; i + 2 < n; i += 3) {
      const t = { mat: p.getMaterial(), name, node, group, v: [] }
      for (let k = 0; k < 3; k++) {
        const j = idx ? idx.getScalar(i + k) : i + k
        const P = rot(pos.getElement(j, []))
        for (let a = 0; a < 3; a++) { box[0][a] = Math.min(box[0][a], P[a]); box[1][a] = Math.max(box[1][a], P[a]) }
        t.v.push([...P, ...rot(nor ? nor.getElement(j, []) : [0, 1, 0]), ...(uv ? uv.getElement(j, []) : [0, 0])])
      }
      tris.push(t)
    }
  }
  const k = spec.length / (box[1][2] - box[0][2])
  const mid = [(box[0][0] + box[1][0]) / 2, box[0][1], (box[0][2] + box[1][2]) / 2]
  for (const t of tris) for (const v of t.v) for (let a = 0; a < 3; a++) v[a] = (v[a] - mid[a]) * k
  const size = box[1].map((v, a) => (v - box[0][a]) * k)
  // Where each named group of pieces reaches, as fractions (x 0..1, y 0..1, z tail 0 .. nose 1).
  const groups = new Map()
  for (const t of tris) {
    const g = groups.get(t.group) ?? groups.set(t.group, { lo: [9, 9, 9], hi: [-9, -9, -9] }).get(t.group)
    for (const v of t.v) [v[0] / size[0] + 0.5, v[1] / size[1], v[2] / size[2] + 0.5].forEach((f, a) => { g.lo[a] = Math.min(g.lo[a], f); g.hi[a] = Math.max(g.hi[a], f) })
    t.g = g
  }

  return { src, tris, size, total }
}

/** Geometry built here (engines and the scooter's missing pieces) as triangles. */
function built(list, [ox, oy, oz] = [0, 0, 0], k = 1) {
  return list.flatMap(([m, g]) => {
    const n = g.index ? g.index.count : g.attributes.position.count, P = g.attributes.position, N = g.attributes.normal, out = []
    for (let i = 0; i < n; i += 3) out.push({ mat: m, v: [0, 1, 2].map((q) => { const j = g.index ? g.index.getX(i + q) : i + q; return [P.getX(j) * k + ox, P.getY(j) * k + oy, P.getZ(j) * k + oz, N.getX(j), N.getY(j), N.getZ(j), 0, 0] }) })
    return out
  })
}

let donor // the sedan's cabin, for cars modelled without one
async function cabin() {
  if (donor) return donor
  const s = await load('sedan')
  const tris = classify(VEHICLES.sedan, s.tris, s.size).get('interior')
  return (donor = { src: s.src, tris, size: s.size })
}

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VEHICLES)) {
  const spec = VEHICLES[id]
  const { src, tris, size, total } = await load(id)

  // 3. Cut into parts.
  const m = measure(tris, size)
  const cut = { ...spec, planes: spec.planes ?? planes(m), part: (t) => spec.part(t, m) }
  const parts = WHOLE ? new Map([['whole', tris]]) : classify(cut, tris, size)
  // Models that came without colour get painted, part by part.
  if (spec.paint) {
    const made = new Map()
    for (const [part, list] of parts) for (const t of list) {
      const p = spec.paint(t, part)
      if (p) t.mat = made.get(JSON.stringify(p)) ?? made.set(JSON.stringify(p), p).get(JSON.stringify(p))
    }
  }
  let borrowed
  if (!WHOLE) {
    if (spec.engine) parts.set('engine', built(engineBlock(), [0, spec.engine[1] * size[1], (spec.engine[0] - 0.5) * size[2]], spec.engine[2]))
    if (spec.extras) for (const [k, g] of Object.entries(scooterExtras())) parts.set(k, [...(parts.get(k) ?? []), ...built(g)])
    if (spec.cabin) {
      borrowed = await cabin()
      const [z1, z0, y0, y1, w] = spec.cabin, lo = [9, 9, 9], hi = [-9, -9, -9]
      for (const t of borrowed.tris) for (const v of t.v) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]) }
      const to = [[-w * size[0] / 2, w * size[0] / 2], [y0 * size[1], y1 * size[1]], [(z0 - 0.5) * size[2], (z1 - 0.5) * size[2]]]
      const fit = borrowed.tris.map((t) => ({ ...t, v: t.v.map((v) => [...[0, 1, 2].map((a) => to[a][0] + ((v[a] - lo[a]) / (hi[a] - lo[a])) * (to[a][1] - to[a][0])), ...v.slice(3)]) }))
      parts.set('interior', fit)
    }
  }

  // Wheels, mirrors and lamps come apart left from right (and front from back).
  for (const name of ['wheels', 'side_mirrors', 'mirrors', 'headlights', 'tail_lights']) {
    if (!parts.has(name)) continue
    for (const t of parts.get(name)) {
      const x = t.v[0][0] + t.v[1][0] + t.v[2][0], z = t.v[0][2] + t.v[1][2] + t.v[2][2]
      const key = name === 'wheels' ? `wheels-${z > 0 ? 'f' : 'b'}${spec.engine ? (x > 0 ? 'l' : 'r') : ''}` : `${name}-${x > 0 ? 'l' : 'r'}`
      ;(parts.get(key) ?? parts.set(key, []).get(key)).push(t)
    }
    parts.delete(name)
  }

  // 4. Write: one node per part, one primitive per material.
  const doc = new Document()
  const buffer = doc.createBuffer()
  const out = doc.createScene(id)
  const mats = new Map()
  const { copyToDocument } = await import('@gltf-transform/functions')
  const all = [...new Set([...parts.values()].flatMap((l) => [...new Set(l.map((t) => t.mat))]))].filter(Boolean)
  for (const from of [src, borrowed?.src].filter(Boolean)) {
    const used = all.filter((m) => from.getRoot().listMaterials().includes(m))
    const map = copyToDocument(doc, from, used)
    for (const m of used) mats.set(m, map.get(m))
  }
  for (const m of all) if (!mats.has(m) && m.color) mats.set(m, doc.createMaterial('built').setBaseColorFactor([...m.color, 1]).setMetallicFactor(m.metal).setRoughnessFactor(m.rough))
  for (const [part, list] of parts) {
    const mesh = doc.createMesh(part)
    const byMat = new Map()
    for (const t of list) (byMat.get(t.mat) ?? byMat.set(t.mat, []).get(t.mat)).push(t)
    for (const [m, ts] of byMat) {
      const a = { POSITION: [3, 0], NORMAL: [3, 3], TEXCOORD_0: [2, 6] }
      const prim = doc.createPrimitive().setMaterial(mats.get(m) ?? null)
      for (const [sem, [w, o]] of Object.entries(a)) {
        if (sem === 'TEXCOORD_0' && !m?.getBaseColorTexture?.()) continue
        const arr = new Float32Array(ts.length * 3 * w)
        let i = 0
        for (const t of ts) for (const v of t.v) for (let q = 0; q < w; q++) arr[i++] = v[o + q]
        prim.setAttribute(sem, doc.createAccessor().setType(w === 3 ? 'VEC3' : 'VEC2').setArray(arr).setBuffer(buffer))
      }
      weldPrimitive(prim)
      mesh.addPrimitive(prim)
    }
    out.addChild(doc.createNode(part).setMesh(mesh))
  }
  if (spec.double) for (const mm of doc.getRoot().listMaterials()) mm.setDoubleSided(true)
  const { textureCompress } = await import('@gltf-transform/functions')
  const sharp = (await import('sharp')).default
  await doc.transform(dedup(), prune({ keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: spec.tex ?? [1024, 1024], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  const file = WHOLE ? `${WHOLE}/${id}.glb` : `${OUT}/${id}.glb`
  await io.write(file, doc)
  console.log(id, JSON.stringify(Object.fromEntries(Object.entries(m).map(([a, b]) => [a, +b.toFixed(2)]))), total, '->', tris.length, 'tris', size.map((v) => v.toFixed(2)).join(' x '), (statSync(file).size / 1024).toFixed(0) + ' KB', WHOLE ? '' : [...parts].map(([a, b]) => `${a} ${b.length}`).join(', '))
}
