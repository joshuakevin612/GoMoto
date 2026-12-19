// One-off: Microsoft Rocketbox avatars (MIT) in model-src/analytics/people/<id>/ -> public/analytics/people/<id>.glb
// Posed by a looping idle animation, textures shrunk to WebP. Run: node scripts/prepare-people.mjs [ids...]
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions'
import * as THREE from 'three'

// Just enough browser for three's loader and exporter.
globalThis.window ??= globalThis
globalThis.self ??= globalThis
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) }
globalThis.FileReader ??= class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.() }) }
}
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')

const SRC = 'model-src/analytics'
const OUT = 'public/analytics/people'
mkdirSync(OUT, { recursive: true })
const warn = console.warn
console.warn = (...a) => (/texture|image|skinning weights|material/i.test(String(a[0])) ? null : warn(...a))

const fbx = (f) => { const b = readFileSync(f); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '') }

/** Uncompressed or RLE 24/32-bit TGA -> raw RGB(A), top row first. */
async function tga(file) {
  const b = readFileSync(file)
  const w = b.readUInt16LE(12), h = b.readUInt16LE(14), n = b[16] / 8, topDown = b[17] & 32
  let p = 18 + b[0]
  const out = Buffer.alloc(w * h * n)
  const put = (i, q) => {
    const y = Math.floor(i / w), o = ((topDown ? y : h - 1 - y) * w + (i % w)) * n
    out[o] = b[q + 2]; out[o + 1] = b[q + 1]; out[o + 2] = b[q]
    if (n === 4) out[o + 3] = b[q + 3]
  }
  if (b[2] === 2) for (let i = 0; i < w * h; i++, p += n) put(i, p)
  else if (b[2] === 10)
    for (let i = 0; i < w * h; ) {
      const c = b[p++], run = (c & 127) + 1
      for (let k = 0; k < run; k++) { put(i++, p); if (!(c & 128)) p += n }
      if (c & 128) p += n
    }
  else throw new Error(`${file}: TGA type ${b[2]}`)
  return sharp(await sharp(out, { raw: { width: w, height: h, channels: n } }).flip().raw().toBuffer(), { raw: { width: w, height: h, channels: n } }) // glTF reads images top-down
}

/** The oldest figures ship with brown or blond hair: grey it, leaving the face alone. [amount, lift] */
const GREY = { F4: [0.45, 10], F5: [0.9, 35], F6: [0.95, 40], F7: [0.95, 75], M5: [0.85, 45] }
async function greyHair(img, size, [amount, lift], isHead) {
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true })
  const n = info.channels
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * n
    let k = amount
    if (isHead) {
      const face = Math.hypot((u - 0.5) / 0.265, (v - 0.63) / 0.27)
      const hair = v > 0.42 ? Math.min(1, Math.max(0, (face - 0.95) * 6)) * Math.min(1, (v - 0.42) * 12) : u > 0.62 && v < 0.34 ? 1 : 0
      k *= hair
    }
    if (!k) continue
    const g = Math.min(235, 0.3 * data[i] + 0.5 * data[i + 1] + 0.2 * data[i + 2] + lift)
    const to = [g, g * 0.985, g * 0.96]
    for (let q = 0; q < 3; q++) data[i + q] = data[i + q] + (to[q] - data[i + q]) * k
  }
  return sharp(data, { raw: { width: size, height: size, channels: n } })
}

const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMeshQuantization, EXTMeshoptCompression])
const ids = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(`${SRC}/people`)
for (const id of ids) {
  const dir = `${SRC}/people/${id}`
  const files = readdirSync(dir)
  const model = fbx(`${dir}/${files.find((f) => f.endsWith('.fbx'))}`)
  const g = id[0] === 'M' ? 'm' : 'f'
  const clip = fbx(`${SRC}/anim/${g}_idle_breathe_01.fbx`).animations[0]
  // Rotations fit every body; only the hips may move, and only as the body's own rest height allows.
  clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') && !/Bip01\.quaternion|Finger.*Nub|Footsteps/.test(t.name))
  const names = new Set()
  model.traverse((o) => names.add(o.name))
  const before = clip.tracks.length
  clip.tracks = clip.tracks.filter((t) => names.has(t.name.split('.')[0]))
  if (process.env.DEBUG) {
    console.log(id, 'bones', names.size, 'tracks', before, '->', clip.tracks.length, 'secs', clip.duration.toFixed(1))
    model.traverse((o) => { if (o.isMesh) console.log(' mesh', o.name, o.isSkinnedMesh, o.geometry.attributes.position.count, [o.material].flat().map((m) => m.name).join(), 'groups', o.geometry.groups.length) })
    const box = new THREE.Box3().setFromObject(model)
    console.log(' size', box.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(1)).join(), 'rot', model.rotation.toArray().join())
  }
  clip.name = 'idle'
model.children.filter((o) => o.isLight).forEach((o) => model.remove(o))
  model.traverse((o) => { if (o.isMesh) o.material = [o.material].flat().map((m) => new THREE.MeshStandardMaterial({ name: m.name, roughness: 0.8 })) })
  model.traverse((o) => { if (o.isMesh && o.material.length === 1) o.material = o.material[0] })
  const glb = await new Promise((ok, no) => new GLTFExporter().parse(model, ok, no, { binary: true, animations: [clip], onlyVisible: false }))
  const doc = await io.readBinary(new Uint8Array(glb))
  const find = (re) => files.find((f) => re.test(f) && f.endsWith('.tga'))
  const tex = async (file, size, quality) => {
    let pic = (await tga(`${dir}/${file}`)).resize(size, size)
    if (GREY[id] && (/head_color/.test(file) || (/opac.*color/.test(file) && !/glass/.test(file)))) pic = await greyHair(pic, size, GREY[id], /head/.test(file))
    const img = await pic.webp({ quality }).toBuffer()
    return doc.createTexture(file.replace('.tga', '')).setImage(new Uint8Array(img)).setMimeType('image/webp')
  }
  doc.createExtension(EXTTextureWebP).setRequired(true)
  for (const m of doc.getRoot().listMaterials()) {
    const kind = /glass/i.test(m.getName()) ? 'glasses_opacity' : /head/i.test(m.getName()) ? 'head' : /opac|hair|lash/i.test(m.getName()) ? 'opacity' : 'body'
    const color = find(new RegExp(`^[^_]+_${kind}_color`)) ?? find(new RegExp(`${kind}_color`)) ?? find(/body_color/)
    m.setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(kind === 'head' ? 0.62 : 0.85)
    m.setBaseColorTexture(await tex(color, 1024, 84))
    const normal = find(new RegExp(`${kind}_normal`))
    if (normal) m.setNormalTexture(await tex(normal, 1024, 80))
    if (kind.endsWith('opacity')) m.setAlphaMode('MASK').setAlphaCutoff(0.35).setDoubleSided(true)
    if (process.env.DEBUG) console.log(' material', m.getName(), kind, color)
  }
  await doc.transform(dedup(), prune({ keepAttributes: false }), weld(), resample(), quantize())
  await io.write(`${OUT}/${id}.glb`, doc)
  console.log(id, (statSync(`${OUT}/${id}.glb`).size / 1024).toFixed(0) + ' KB')
}
