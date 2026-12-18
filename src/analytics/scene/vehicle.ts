import * as THREE from 'three'

// Procedural vehicles. Part ids match data/claim_parts.csv exactly so claim cost maps straight onto geometry.
// Cars point their nose at +Z; width is X; up is Y.

export interface VMat { m: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; base: THREE.Color; emissive: THREE.Color; emissiveIntensity: number; opacity: number }
export interface Part {
  id: string
  g: THREE.Group
  home: THREE.Vector3
  explode: THREE.Vector3
  mats: VMat[]
  heat: number
  share: number
}
export interface Vehicle {
  body: string
  root: THREE.Group
  parts: Map<string, Part>
  clearance: number; wheelRadius: number; length: number; width: number
  exhaust: THREE.Object3D
  headlamps: THREE.SpotLight[]
  dome: THREE.PointLight | null
  wipers: THREE.Object3D[]
  cracks: THREE.Object3D
  dents: { m: THREE.Object3D; part: string; idx: number }[]
}

interface Spec { L: number; W: number; C: number; Bh: number; Ch: number; Wr: number; Hood: number; Boot: number; Wind: number; Rear: number; paint: string; rack?: boolean }
const SPECS: Record<string, Spec> = {
  mini: { L: 3.4, W: 1.5, C: 0.17, Bh: 0.58, Ch: 0.52, Wr: 0.27, Hood: 0.2, Boot: 0.06, Wind: 0.8, Rear: 0.35, paint: '#f2c61a' },
  hatchback: { L: 3.9, W: 1.68, C: 0.17, Bh: 0.6, Ch: 0.55, Wr: 0.3, Hood: 0.24, Boot: 0.08, Wind: 0.9, Rear: 0.45, paint: '#c91f1f' },
  sedan: { L: 4.5, W: 1.8, C: 0.15, Bh: 0.6, Ch: 0.5, Wr: 0.32, Hood: 0.27, Boot: 0.22, Wind: 1.0, Rear: 0.9, paint: '#c8c9d2' },
  suv: { L: 4.4, W: 1.88, C: 0.24, Bh: 0.78, Ch: 0.62, Wr: 0.38, Hood: 0.24, Boot: 0.06, Wind: 0.7, Rear: 0.3, paint: '#1f3a6b', rack: true },
  jeep: { L: 3.9, W: 1.8, C: 0.28, Bh: 0.85, Ch: 0.62, Wr: 0.39, Hood: 0.22, Boot: 0.04, Wind: 0.3, Rear: 0.05, paint: '#3a5a2e', rack: true },
  mpv: { L: 4.5, W: 1.8, C: 0.19, Bh: 0.72, Ch: 0.68, Wr: 0.33, Hood: 0.2, Boot: 0.07, Wind: 0.8, Rear: 0.4, paint: '#e6e6e8' },
  limo: { L: 6.2, W: 1.9, C: 0.15, Bh: 0.62, Ch: 0.48, Wr: 0.33, Hood: 0.2, Boot: 0.16, Wind: 1.0, Rear: 0.9, paint: '#0b0b0e' },
}
export const isBike = (b: string) => b === 'scooter' || b === 'motorcycle'

const GEO = { cube: new THREE.BoxGeometry(1, 1, 1), sphere: new THREE.SphereGeometry(0.5, 20, 14), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 28), capsule: new THREE.CapsuleGeometry(0.5, 1, 6, 16) }
const DEG = Math.PI / 180

const paint = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 })
const glass = () => new THREE.MeshPhysicalMaterial({ color: 0x07090d, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.55, clearcoat: 1 })
const std = (c: THREE.ColorRepresentation, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal })
const glow = (c: string, i: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, emissive: c, emissiveIntensity: i })

type V3 = [number, number, number]
function box(parent: THREE.Object3D, c: V3, size: V3, mat: THREE.Material, rotX = 0) {
  const m = new THREE.Mesh(GEO.cube, mat); m.position.set(...c); m.scale.set(...size); m.rotation.x = rotX * DEG; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m
}
/** Cylinder with diameter and length, axis along Y (rotate after). */
function cyl(parent: THREE.Object3D, c: V3, dia: number, len: number, mat: THREE.Material, rot: V3 = [0, 0, 0]) {
  const m = new THREE.Mesh(GEO.cyl, mat); m.position.set(...c); m.scale.set(dia, len, dia); m.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG); m.castShadow = true; parent.add(m); return m
}
function sph(parent: THREE.Object3D, c: V3, size: V3, mat: THREE.Material) {
  const m = new THREE.Mesh(GEO.sphere, mat); m.position.set(...c); m.scale.set(...size); m.castShadow = true; parent.add(m); return m
}

function newPart(v: Vehicle, id: string, explode: V3): Part {
  const g = new THREE.Group(); g.name = id; v.root.add(g)
  const p: Part = { id, g, home: new THREE.Vector3(), explode: new THREE.Vector3(...explode), mats: [], heat: 0, share: 0 }
  v.parts.set(id, p); return p
}

/** Side panel with wheel-arch cut-outs: solid blocks between the wheels and a thin strip above each arch. */
function sidePanel(parent: THREE.Object3D, sx: number, x: number, zA: number, zB: number, y0: number, y1: number, archTop: number, wheelZ: number[], wr: number, mat: THREE.Material) {
  if (zB <= zA) return
  const cuts: [number, number][] = []
  for (const wz of wheelZ) { const a = wz - wr - 0.04, b = wz + wr + 0.04; if (b > zA && a < zB) cuts.push([Math.max(a, zA), Math.min(b, zB)]) }
  cuts.sort((p, q) => p[0] - q[0])
  const seg = (za: number, zb: number, ya: number, yb: number) => box(parent, [sx * x, (ya + yb) / 2, (za + zb) / 2], [0.07, yb - ya, zb - za], mat)
  let cur = zA
  for (const [a, b] of cuts) { if (a > cur) seg(cur, a, y0, y1); if (y1 > archTop) seg(a, b, archTop, y1); cur = b }
  if (zB > cur) seg(cur, zB, y0, y1)
}

export function buildVehicle(body: string): Vehicle {
  return isBike(body) ? buildBike(body) : buildCar(body)
}

function finish(v: Vehicle) {
  // Every part gets its own copies of its materials so heat colours never bleed between parts.
  for (const p of v.parts.values()) {
    const map = new Map<THREE.Material, VMat>()
    p.g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const src = m.material as THREE.MeshStandardMaterial
      if (!(src instanceof THREE.MeshStandardMaterial)) return
      let e = map.get(src)
      if (!e) {
        const copy = src.clone()
        e = { m: copy, base: copy.color.clone(), emissive: copy.emissive.clone(), emissiveIntensity: copy.emissiveIntensity, opacity: copy.opacity }
        map.set(src, e); p.mats.push(e)
      }
      m.material = e.m
    })
    p.home.copy(p.g.position)
  }
}

function buildCar(body: string): Vehicle {
  const s = SPECS[body]
  const v: Vehicle = { body, root: new THREE.Group(), parts: new Map(), clearance: s.C, wheelRadius: s.Wr, length: s.L, width: s.W, exhaust: new THREE.Object3D(), headlamps: [], dome: null, wipers: [], cracks: new THREE.Group(), dents: [] }
  const { L, W, C: c, Bh: bh, Ch: ch } = s
  const bd = 0.26, hw = W / 2, zF = L / 2, zR = -L / 2
  const zWF = zF - L * s.Hood, zBR = zR + L * s.Boot
  const dzW = ch * s.Wind, dzR = ch * s.Rear
  const zRoofF = zWF - dzW, zRoofR = zBR + dzR
  const yBelt = c + bh, yRoof = c + bh + ch
  const wzF = zF - L * 0.19, wzR = zR + L * 0.2, wheelZ = [wzF, wzR], wx = hw - 0.12

  const pm = paint(s.paint), dark = std(0x08080a, 0.4, 0.2), gl = glass(), chrome = std(0xcccdd2, 0.15, 1), rubber = std(0x080808, 0.8)
  const headM = glow('#fff6e0', 2.5), tailM = glow('#ff1208', 1.8)

  const fb = newPart(v, 'front_bumper', [0, 0, 1.5])
  box(fb.g, [0, c + 0.2, zF - bd / 2], [W - 0.04, 0.34, bd], pm); box(fb.g, [0, c + 0.03, zF - 0.05], [W - 0.2, 0.05, 0.2], dark)
  const rb = newPart(v, 'rear_bumper', [0, 0, -1.5])
  box(rb.g, [0, c + 0.2, zR + bd / 2], [W - 0.04, 0.34, bd], pm); box(rb.g, [0, c + 0.04, zR + 0.1], [W - 0.5, 0.06, 0.16], dark)
  const gr = newPart(v, 'grille', [0, 0.1, 2])
  box(gr.g, [0, c + bh * 0.58, zF - 0.06], [W * 0.42, bh * 0.26, 0.08], dark); box(gr.g, [0, c + bh * 0.58, zF - 0.02], [W * 0.4, 0.025, 0.03], chrome)
  const hl = newPart(v, 'headlights', [0, 0.25, 2.3])
  for (const sx of [-1, 1]) box(hl.g, [sx * (hw - 0.3), c + bh * 0.6, zF - 0.08], [0.38, 0.14, 0.1], headM)
  const tl = newPart(v, 'tail_lights', [0, 0.25, -2.3])
  for (const sx of [-1, 1]) box(tl.g, [sx * (hw - 0.25), c + bh * 0.62, zR + 0.07], [0.34, 0.12, 0.08], tailM)

  const bo = newPart(v, 'bonnet', [0, 1.2, 0.9])
  box(bo.g, [0, yBelt - 0.03, (zF - bd + zWF) / 2], [W - 0.18, 0.07, zF - bd - zWF], pm)

  const ws = newPart(v, 'windscreen', [0, 1.6, 0.8])
  const wl = Math.hypot(dzW, ch), wRot = Math.atan2(-ch, -dzW) / DEG
  box(ws.g, [0, (yBelt + yRoof) / 2, (zWF + zRoofF) / 2], [W - 0.22, 0.025, wl], gl).rotation.x = wRot * DEG
  const wipers: THREE.Object3D[] = []
  for (const sx of [-0.28, 0.2]) {
    const piv = new THREE.Group(); piv.position.set(sx * W * 0.5, yBelt + 0.03, zWF - 0.02); ws.g.add(piv)
    box(piv, [0, 0.01, -0.2], [0.025, 0.02, 0.42], dark); wipers.push(piv)
  }
  v.wipers = wipers
  const crack = new THREE.Group(); ws.g.add(crack)
  const white = new THREE.MeshBasicMaterial({ color: 0xe6f0ff })
  for (let i = 0; i < 7; i++) {
    const a = i * 51
    const m = box(crack, [Math.sin(a) * 0.18, (yBelt + yRoof) / 2 + 0.014, (zWF + zRoofF) / 2], [0.006, 0.003, 0.2 + 0.05 * (i % 3)], white)
    m.rotation.set(wRot * DEG, a * DEG, 0, 'XYZ')
  }
  crack.visible = false; v.cracks = crack

  const ro = newPart(v, 'roof', [0, 1.8, 0])
  box(ro.g, [0, yRoof + 0.01, (zRoofF + zRoofR) / 2], [W - 0.24, 0.05, zRoofF - zRoofR], pm)
  if (s.rack) for (const sx of [-1, 1]) box(ro.g, [sx * (hw - 0.22), yRoof + 0.07, (zRoofF + zRoofR) / 2], [0.04, 0.04, zRoofF - zRoofR - 0.2], dark)

  const rg = newPart(v, 'rear_glass', [0, 1.5, -1])
  const rl = Math.hypot(dzR, ch), rRot = Math.atan2(-ch, dzR) / DEG
  box(rg.g, [0, (yBelt + yRoof) / 2, (zBR + zRoofR) / 2], [W - 0.22, 0.025, rl], gl).rotation.x = rRot * DEG

  const bt = newPart(v, 'boot', [0, 1, -1.2])
  box(bt.g, [0, yBelt - 0.03, (zR + bd + zBR) / 2], [W - 0.18, 0.07, zBR - zR - bd], pm)
  for (const sx of [-1, 1]) sidePanel(bt.g, sx, hw - 0.04, zR + bd, zBR, c, yBelt, 2 * s.Wr + 0.04, wheelZ, s.Wr, pm)

  for (const [id, sx] of [['door_left', -1], ['door_right', 1]] as const) {
    const d = newPart(v, id, [sx * 1.5, 0.1, 0])
    sidePanel(d.g, sx, hw - 0.04, zBR, zWF, c, yBelt, 2 * s.Wr + 0.04, wheelZ, s.Wr, pm)
    const zw0 = Math.min(zRoofR, zWF - 0.3), zw1 = zRoofF, zMid = (zRoofF + zRoofR) / 2
    box(d.g, [sx * (hw - 0.1), (yBelt + yRoof) / 2, (zw0 + zw1) / 2], [0.025, ch * 0.92, zw1 - zw0], gl)
    box(d.g, [sx * (hw - 0.1), (yBelt + yRoof) / 2, zMid], [0.04, ch * 0.92, 0.07], pm)
    box(d.g, [sx * (hw - 0.02), c + 0.04, (zBR + zWF) / 2], [0.05, 0.06, zWF - zBR], dark)
    box(d.g, [sx * hw, yBelt - 0.12, zMid - 0.5], [0.03, 0.03, 0.14], chrome)
  }
  for (const [id, sx] of [['fender_left', -1], ['fender_right', 1]] as const) {
    const f = newPart(v, id, [sx * 1.2, 0.15, 1])
    sidePanel(f.g, sx, hw - 0.04, zWF, zF - bd, c, yBelt, 2 * s.Wr + 0.04, wheelZ, s.Wr, pm)
  }
  const mir = newPart(v, 'side_mirrors', [0, 0.3, 0])
  for (const sx of [-1, 1]) box(mir.g, [sx * (hw + 0.1), yBelt + 0.1, zWF - 0.12], [0.14, 0.1, 0.07], pm)

  const wh = newPart(v, 'wheels', [0, -0.2, 0])
  const rim = std(0xc0c2c8, 0.25, 1)
  for (const sx of [-1, 1]) for (const wz of wheelZ) {
    cyl(wh.g, [sx * wx, s.Wr, wz], s.Wr * 2, 0.24, rubber, [0, 0, 90])
    cyl(wh.g, [sx * (wx + sx * 0.035), s.Wr, wz], s.Wr * 1.3, 0.14, rim, [0, 0, 90])
  }

  const en = newPart(v, 'engine', [0, 0.9, 1.4])
  box(en.g, [0, c + bh * 0.42, (zF - bd + zWF) / 2 + 0.05], [W * 0.6, bh * 0.5, (zF - bd - zWF) * 0.8], std(0x3a3b40, 0.45, 0.8))
  box(en.g, [0, c + bh * 0.72, (zF - bd + zWF) / 2 + 0.05], [W * 0.4, bh * 0.12, (zF - bd - zWF) * 0.6], std(0xb02218, 0.4, 0.3))

  const inn = newPart(v, 'interior', [0, 0.55, 0])
  const seat = std(0x2c2824, 0.8), zc = (zRoofF + zRoofR) / 2
  for (const sx of [-0.4, 0.4]) {
    box(inn.g, [sx * hw, c + bh * 0.6, zc + 0.35], [0.5, 0.12, 0.5], seat)
    box(inn.g, [sx * hw, c + bh + ch * 0.35, zc + 0.1], [0.5, ch * 0.7, 0.12], seat, -12)
    box(inn.g, [sx * hw, c + bh * 0.6, zc - 0.55], [0.5, 0.12, 0.5], seat)
  }
  box(inn.g, [0, yBelt + 0.02, zWF - 0.25], [W - 0.4, 0.14, 0.35], seat)
  box(inn.g, [-0.35 * hw, yBelt + 0.1, zWF - 0.3], [0.28, 0.08, 0.03], glow('#1a8aa8', 1.6))
  cyl(inn.g, [-0.4 * hw, yBelt + 0.09, zWF - 0.45], 0.34, 0.02, dark, [55, 0, 0])
  const dome = new THREE.PointLight(0xffe6b0, 0, 3.5, 2); dome.position.set(0, yRoof - 0.08, zc); inn.g.add(dome); v.dome = dome

  const un = newPart(v, 'undercarriage', [0, -0.5, 0])
  box(un.g, [0, c + 0.05, 0], [W - 0.16, 0.08, L - 2 * bd], std(0x111114, 0.7))
  cyl(un.g, [hw * 0.5, c + 0.1, zR + 0.6], 0.07, 0.9, chrome, [90, 0, 0])
  v.exhaust.position.set(hw * 0.5, c + 0.1, zR - 0.02); v.root.add(v.exhaust)

  for (const sx of [-1, 1]) {
    const l = new THREE.SpotLight(0xfff4dc, 0, 16, 0.75, 0.5, 1.6)
    l.position.set(sx * (hw - 0.3), c + bh * 0.6, zF - 0.1)
    const t = new THREE.Object3D(); t.position.set(sx * (hw - 0.3), c + bh * 0.6 - 0.3, zF + 8); v.root.add(t); l.target = t
    v.root.add(l); v.headlamps.push(l)
  }

  // Hail dents on the bonnet and roof (hidden until needed).
  let seed = 5; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  for (const [pid, y, z0, z1] of [['bonnet', yBelt + 0.012, zWF + 0.1, zF - bd - 0.1], ['roof', yRoof + 0.04, zRoofR + 0.1, zRoofF - 0.1]] as [string, number, number, number][])
    for (let i = 0; i < 14; i++) {
      const d = sph(v.parts.get(pid)!.g, [(rnd() - 0.5) * (W - 0.5), y, z0 + (z1 - z0) * rnd()], [0.12, 0.012, 0.12], dark)
      d.visible = false; v.dents.push({ m: d, part: pid, idx: i })
    }
  finish(v)
  return v
}

function buildBike(body: string): Vehicle {
  const sc = body === 'scooter', wr = sc ? 0.22 : 0.32, L = sc ? 1.8 : 2.1
  const v: Vehicle = { body, root: new THREE.Group(), parts: new Map(), clearance: 0.1, wheelRadius: wr, length: L, width: 0.7, exhaust: new THREE.Object3D(), headlamps: [], dome: null, wipers: [], cracks: new THREE.Group(), dents: [] }
  const pm = paint(sc ? '#1a8cb3' : '#c21414'), dark = std(0x0a0a0c, 0.5, 0.4), rubber = std(0x080808, 0.8), metal = std(0x9c9ea6, 0.3, 1), headM = glow('#fff6e0', 3)
  const wzF = L / 2 - wr, wzR = -L / 2 + wr

  const wh = newPart(v, 'wheels', [0, -0.2, 0])
  for (const wz of [wzF, wzR]) { cyl(wh.g, [0, wr, wz], wr * 2, 0.14, rubber, [0, 0, 90]); cyl(wh.g, [0, wr, wz], wr * 1.3, 0.16, metal, [0, 0, 90]) }
  const ff = newPart(v, 'front_fork', [0, 0.3, 1.2])
  for (const sx of [-0.07, 0.07]) cyl(ff.g, [sx, wr + 0.3, wzF - 0.06], 0.04, 0.62, metal, [-14, 0, 0])
  const hb = newPart(v, 'handlebar', [0, 0.8, 0.6])
  cyl(hb.g, [0, wr + 0.72, wzF - 0.18], 0.035, 0.7, dark, [0, 0, 90])
  const hl = newPart(v, 'headlight', [0, 0.4, 1.6])
  sph(hl.g, [0, wr + 0.62, wzF], [0.22, 0.22, 0.16], headM)
  const mi = newPart(v, 'mirrors', [0, 0.7, 0.2])
  for (const sx of [-1, 1]) box(mi.g, [sx * 0.35, wr + 0.88, wzF - 0.22], [0.12, 0.08, 0.03], dark)
  const ft = newPart(v, 'fuel_tank', [0, 0.9, 0.1])
  const tk = new THREE.Mesh(GEO.capsule, pm); tk.position.set(0, wr + (sc ? 0.45 : 0.65), sc ? 0.1 : 0.35); tk.scale.set(0.34, 0.3, 0.6); tk.rotation.x = Math.PI / 2; tk.castShadow = true; ft.g.add(tk)
  const en = newPart(v, 'engine', [0, -0.4, 0.4])
  box(en.g, [0, wr + 0.2, -0.05], [0.3, 0.34, 0.42], std(0x3a3b40, 0.45, 0.8))
  const sp = newPart(v, 'side_panels', [0, 0.1, 0])
  for (const sx of [-1, 1]) box(sp.g, [sx * 0.19, wr + 0.28, sc ? -0.25 : 0], [0.05, sc ? 0.45 : 0.28, sc ? 0.9 : 0.5], pm)
  const rc = newPart(v, 'rear_cowl', [0, 0.7, -1.1])
  box(rc.g, [0, wr + 0.62, -0.4], [0.3, 0.1, 0.8], dark); box(rc.g, [0, wr + 0.5, wzR + 0.1], [0.28, 0.22, 0.4], pm)
  const ex = newPart(v, 'exhaust', [0.9, -0.2, -0.6])
  cyl(ex.g, [0.2, wr * 0.8, wzR + 0.2], 0.09, 0.7, metal, [90, 0, 0])
  v.exhaust.position.set(0.2, wr * 0.8, wzR - 0.15); v.root.add(v.exhaust)
  const l = new THREE.SpotLight(0xfff4dc, 0, 14, 0.7, 0.5, 1.6); l.position.set(0, wr + 0.62, wzF + 0.1)
  const t = new THREE.Object3D(); t.position.set(0, wr + 0.4, wzF + 8); v.root.add(t); l.target = t; v.root.add(l); v.headlamps = [l]
  finish(v)
  return v
}
