// How each vehicle is turned, thinned and cut into the part ids of data/claim_parts.csv.
// Positions are fractions of the vehicle: x -1..1 (left is +), y 0..1 (up), z 0..1 (tail to nose).
// "shell" is everything the claims data has no name for (pillars, rear quarters, seats on bikes).
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const Q = Math.PI / 4
const side = (t, name) => `${name}_${t.x > 0 ? 'left' : 'right'}`
const mat = (t, re) => re.test(t.name)

/** Shared layout for cars cut by position. `d` holds the panel lines measured from side and top views. */
const car = (d, own) => (t) => {
  const { x, ax, y, z } = t
  const first = own?.(t)
  if (first) return first
  for (const wz of d.wheels) if (ax > d.wheelX && t.reach(wz, d.wheelY) < d.wheelR) return 'wheels'
  if (y < d.sill && z < d.front && z > d.rear && ax < 0.9) return 'undercarriage'
  if (y > d.roofY && z > d.roof[0] && z < d.roof[1]) return 'roof'
  if (ax > d.mirrorX && y > d.belt - 0.06 && z > d.mirror[0] && z < d.mirror[1]) return 'side_mirrors'
  if (d.glass && mat(t, d.glass) && y > d.belt - 0.03 && ax < d.glassX) {
    if (z > d.windscreen) return 'windscreen'
    if (z < d.rearGlass) return 'rear_glass'
  }
  if (z > d.front) {
    if (y < d.bumperY) return 'front_bumper'
    if (ax > d.lampX && y < d.lampY) return 'headlights'
    if (z > d.grilleZ && ax < d.lampX && y < d.grilleY) return 'grille'
  }
  if (z > d.cowl && y > d.hoodY && y < (d.hoodTop ?? 1) && ax < d.hoodX) return 'bonnet'
  if (z > d.door[1] && ax > 0.55) return side(t, 'fender')
  if (z < d.rear) {
    if (y < d.rearBumperY) return 'rear_bumper'
    if (z < d.boot && ax < d.bootX) return 'boot'
  }
  if (z > d.door[0] && z < d.door[1] && ax > d.doorX && y > d.sill) return side(t, 'door')
  if (z > d.boot && z < d.cowl && ax < d.doorX && y < d.roofY && y > d.sill && !mat(t, d.paint)) return 'interior'
  return y < d.sill ? 'undercarriage' : 'shell'
}
const planes = (d) => [
  ...['front', 'cowl', 'rear', 'boot', 'grilleZ'].map((k) => [2, d[k]]), [2, d.door[0]], [2, d.door[1]],
  ...['sill', 'roofY', 'bumperY', 'hoodY', 'rearBumperY', 'lampY', 'grilleY'].map((k) => [1, d[k]]),
  ...['hoodX', 'bootX', 'lampX', 'doorX'].flatMap((k) => [[0, d[k]], [0, -d[k]]]),
]

const MINI = { paint: /^carpaint/, wheels: [0.848, 0.115], wheelY: 0.145, wheelR: 0.262, wheelX: 0.55, sill: 0.17, roofY: 0.9, roof: [0.1, 0.63], belt: 0.6, mirrorX: 0.86, mirror: [0.62, 0.72], glass: /Glass/, glassX: 0.86, windscreen: 0.6, rearGlass: 0.16, front: 0.885, bumperY: 0.38, lampX: 0.5, lampY: 0.2, grilleZ: 1.1, grilleY: 0.1, cowl: 0.8, hoodY: 0.38, hoodX: 0.62, door: [0.2, 0.725], rear: 0.09, rearBumperY: 0.36, boot: 0.085, bootX: 0.66, doorX: 0.72 }
const CIVIC = { paint: /^Body_MAT/, wheels: [0.797, 0.165], wheelY: 0.218, wheelR: 0.315, wheelX: 0.5, sill: 0.17, roofY: 0.9, roof: [0.17, 0.56], belt: 0.66, mirrorX: 0.84, mirror: [0.54, 0.65], glass: /Glass_MAT/, glassX: 0.8, windscreen: 0.5, rearGlass: 0.21, front: 0.885, bumperY: 0.37, lampX: 0.5, lampY: 0.49, grilleZ: 0.94, grilleY: 0.45, cowl: 0.7, hoodY: 0.44, hoodX: 0.77, door: [0.37, 0.665], rear: 0.1, rearBumperY: 0.43, boot: 0.1, bootX: 0.66, doorX: 0.7 }
const SUV = { paint: /^Material\.00[12]$/, wheels: [0.83, 0.225], wheelY: 0.205, wheelR: 0.425, wheelX: 0.5, sill: 0.2, roofY: 0.925, roof: [0.08, 0.63], belt: 0.6, mirrorX: 0.91, mirror: [0.6, 0.7], glass: /Material\.004/, glassX: 0.8, windscreen: 0.57, rearGlass: 0.14, front: 0.93, bumperY: 0.35, lampX: 0.52, lampY: 0.53, grilleZ: 0.955, grilleY: 0.56, cowl: 0.665, hoodY: 0.5, hoodX: 0.82, door: [0.31, 0.68], rear: 0.13, rearBumperY: 0.29, boot: 0.105, bootX: 0.8, doorX: 0.72 }
const JEEP = { paint: /$^/, wheels: [0.815, 0.155], wheelY: 0.25, wheelR: 0.58, wheelX: 0.45, sill: 0.4, roofY: 0.72, roof: [0.06, 0.34], belt: 0.5, mirrorX: 2, mirror: [0, 0], front: 0.885, bumperY: 0.46, lampX: 0.27, lampY: 0.62, grilleZ: 0.885, grilleY: 0.66, cowl: 0.545, hoodY: 0.575, hoodX: 0.6, door: [0.29, 0.555], rear: 0.05, rearBumperY: 0.46, boot: 0.035, bootX: 0.62, doorX: 0.6 }
const VAN = { hoodTop: 0.6, paint: /^S_Boya/, wheels: [0.775, 0.227], wheelY: 0.158, wheelR: 0.31, wheelX: 0.45, sill: 0.235, roofY: 0.9, roof: [0.03, 0.87], belt: 0.62, mirrorX: 0.84, mirror: [0.8, 0.95], glass: /Material_326/, glassX: 0.8, windscreen: 0.84, rearGlass: 0.1, front: 0.925, bumperY: 0.41, lampX: 0.48, lampY: 0.58, grilleZ: 0.955, grilleY: 0.57, cowl: 0.925, hoodY: 0.41, hoodX: 0.95, door: [0.345, 0.925], rear: 0.065, rearBumperY: 0.33, boot: 0.045, bootX: 0.86, doorX: 0.74 }

export const VEHICLES = {
  mini: { length: 3.1, tex: [512, 512], turn: 2 * Q, engine: [0.83, 0.36, 0.62], planes: planes(MINI),
    part: car(MINI, (t) => (mat(t, /chrome_red|red_glass/) && t.z < 0.14 ? 'tail_lights' : mat(t, /chrome_orage|Glass/) && t.z > 0.83 && t.y < 0.7 && t.ax > 0.35 ? 'headlights' : t.z > 0.95 && t.ax < 0.35 && !mat(t, /carpaint/) && t.y > 0.28 ? 'grille' : null)) },
  hatchback: { length: 4.18, turn: 0, engine: [0.83, 0.4, 0.9], planes: planes(CIVIC),
    part: car(CIVIC, (t) => (mat(t, /Glass_02/) && t.z < 0.12 ? 'tail_lights' : t.z < 0.09 && t.ax > 0.66 && t.y > 0.46 && t.y < 0.72 ? 'tail_lights' : null)) },
  sedan: { length: 4.96, tex: [512, 512], turn: 0, engine: [0.83, 0.4, 1], planes: [[1, 0.93], [2, 0.26], [2, 0.63]],
    keep: [[/Car_Paint/, 0.2], [/Seat|Dashboard|DoorPanel|Shell|Console|Steering|Vents|Stalk|Speedo/i, 0.02, 0.02], [/Rim|Tire|Grille/i, 0.05, 0.006], [/./, 0.05]],
    part: ({ node: n, ...t }) => {
      if (/^(Brake|Caliper|Rim|Tire|Wheelhub)/.test(n)) return 'wheels'
      if (/^MI?rr|^Mirror|^MIrror/.test(n)) return 'side_mirrors'
      if (/aillight|ReverseLight/.test(n)) return 'tail_lights'
      if (/eadlight|unninglight|urnsignal|ighbeam/.test(n)) return 'headlights'
      if (/^(Bumper Front|LowerGrille|Foglight|Null)/.test(n)) return 'front_bumper'
      if (/Grille|Emblem Front|FrontCamera/.test(n)) return 'grille'
      if (/^(Hood|LeafCatcher)/.test(n)) return 'bonnet'
      if (/^Fender/.test(n)) return side(t, 'fender')
      if (/^Door|DoorGlass|DoorPanel|Plane\.0[25]7/.test(n)) return side(t, 'door')
      if (/^Windsheild.?Rear/.test(n)) return 'rear_glass'
      if (/^Windsh/.test(n)) return 'windscreen'
      if (/^(Trunk|Lettering)/.test(n)) return 'boot'
      if (/^Bumper Rear/.test(n)) return 'rear_bumper'
      if (/^(Underbody|Exhaust)/.test(n)) return 'undercarriage'
      if (/^SunRoof/.test(n) || (/^Body Frame/.test(n) && t.y > 0.93 && t.z > 0.26 && t.z < 0.63)) return 'roof'
      if (/^(Body Frame|Quarter)/.test(n)) return 'shell'
      return 'interior'
    } },
  suv: { length: 4.66, tex: [512, 512], turn: 0, engine: [0.82, 0.42, 1], cabin: [0.66, 0.06, 0.2, 0.9, 0.78], planes: planes(SUV),
    part: car(SUV, (t) => (mat(t, /Material\.01[23]/) && t.z < 0.14 ? 'tail_lights' : t.z < 0.075 && t.y > 0.3 ? 'boot' : null)) },
  jeep: { length: 3.95, turn: 0, engine: [0.75, 0.46, 0.9], planes: [...planes(JEEP), [1, 0.69], [2, 0.465]],
    part: car(JEEP, (t) => (t.z > 0.455 && t.z < 0.565 && t.y > 0.69 && !(t.ax < 0.5 && t.z < 0.5) ? 'windscreen' : t.ax > 0.56 && t.z < 0.07 && t.y > 0.56 && t.y < 0.67 ? 'tail_lights' : t.z > 0.91 && t.ax > 0.44 && t.y > 0.43 && t.y < 0.57 && t.c.n < 900 ? 'headlights' : null)) },
  mpv: { length: 3.3, tex: [512, 512], turn: Q, drop: /Zemin/, engine: [0.66, 0.24, 0.8], cabin: [0.8, 0.08, 0.2, 0.84, 0.74], planes: [...planes(VAN), [2, 0.66], [1, 0.6]],
    part: car(VAN, (t) => (mat(t, /Stop|Signal|08_|10_|material$/) && t.z < 0.1 ? 'tail_lights' : mat(t, /Lights|Signal/) && t.z > 0.9 ? 'headlights' : t.z > 0.66 && t.z < 0.925 && t.y < 0.41 && t.y > 0.235 && t.ax > 0.6 && t.reach(0.775, 0.158) > 0.31 ? side(t, 'fender') : null)) },
  limo: { length: 5.12, tex: [512, 512], turn: 0, engine: [0.83, 0.4, 1.05], cabin: [0.7, 0.2, 0.14, 0.92, 0.74], planes: [[2, 0.17], [1, 0.48], [1, 0.94], [2, 0.26], [2, 0.6]],
    part: (t) => {
      const n = t.node.match(/^(Plane|Circle|Cylinder)\D*(\d*)(?:\.(\d+))?/)
      if (n?.[1] === 'Cylinder') return 'wheels'
      const id = n?.[1] === 'Circle' ? (/002/.test(t.node) ? 'C2' : 'C') : +(t.node.match(/^Plane\.(\d+)/)?.[1] ?? 0)
      if ([36, 37].includes(id)) return 'tail_lights'
      if ([29, 34, 35].includes(id)) return 'side_mirrors'
      if ([10, 11, 16, 18, 20, 26].includes(id)) return side(t, 'door')
      if (id === 'C2' || id === 33) return 'rear_bumper'
      if ([12, 32].includes(id)) return 'boot'
      if ([23, 24, 27].includes(id)) return 'headlights'
      if ([15, 21].includes(id)) return 'windscreen'
      if (id === 17) return 'rear_glass'
      if (id === 14) return t.z < 0.17 && t.y < 0.48 ? 'rear_bumper' : 'shell'
      if (id === 13) return 'undercarriage'
      if ([4, 8, 9].includes(id)) return 'grille'
      if (id === 3 || (id === 7 && t.y > 0.94 && t.z > 0.26 && t.z < 0.6)) return 'roof'
      if ([6, 7].includes(id)) return 'shell'
      if ([5, 28, 30, 31].includes(id)) return 'front_bumper'
      if (id === 2) return side(t, 'fender')
      return 'bonnet' // 0, 1 and the star
    } },
  scooter: { length: 1.76, turn: 4 * Q + 0.084, keep: [[/^material\|BOUE|^material\|GUIDON/, 0.6], [/^material\|/, 0.6], [/BORDURE/, 0.12], [/./, 0.3]], extras: 'scooter',
    planes: [[2, 0.44], [0, 0.2], [0, -0.2], [2, 0.12], [1, 0.36]],
    part: (t) => {
      const n = t.node
      if (/^(GUIDON|POIGNEE|FREIN|CADRAN|KM)/.test(n)) return 'handlebar'
      if (/^PHARE/.test(n)) return 'headlight'
      if (/^(Tube00|Cylinder0(05|06|10|11)|Object)/.test(n)) return 'wheels'
      if (/^(Box003|Cylinder00[789]|Spring|Line001|BOUE|DECO|VIS)/.test(n)) return 'front_fork'
      if (/^(BARRE|JOINT|PIEDS|MARCHE)/.test(n)) return 'side_panels'
      if (/^FEUX/.test(n)) return 'rear_cowl'
      if (/^MOTEUR/.test(n)) return 'engine'
      if (/^SCOOT/.test(n) && t.z < 0.44) return t.ax > 0.2 && t.y < 0.56 ? 'side_panels' : t.z < 0.2 ? 'rear_cowl' : 'shell'
      return 'shell'
    } },
  motorcycle: { length: 2.2, turn: 0, planes: [],
    part: (t) => {
      const { x, ax, y, z, c } = t, [cx, cy, cz] = c.mid, big = c.size
      const inWheel = (wz) => Math.hypot(...c.far(wz, 0.24)) < 0.37
      if (mat(t, /^tire|brakedisc/)) return 'wheels'
      if (mat(t, /^mirrors/) || (cy > 0.8 && Math.abs(cx) > 0.45)) return 'mirrors'
      if (mat(t, /^boby|hondaside|lines|material_18$/) && z > 0.43 && y > 0.5) return 'fuel_tank'
      if (mat(t, /^(boby|brakelight|hondabac)/)) return 'rear_cowl'
      if (mat(t, /^(tex_seat|hondaseat)/) && y > 0.5) return 'shell'
      if (cz > 0.69 || (cz > 0.6 && cy > 0.6)) {
        if (inWheel(0.838) && big[2] < 0.3) return 'wheels'
        if (cy > 0.72 || (cy > 0.6 && cz < 0.72)) return 'handlebar'
        if (cy > 0.52 && big[1] < 0.22) return 'headlight'
        return 'front_fork'
      }
      if (cz < 0.12 && cy > 0.42) return 'rear_cowl'
      if (cz < 0.34 && inWheel(0.18) && Math.abs(cx) < 0.22) return 'wheels'
      if (cy < 0.4 && (Math.abs(cx) > 0.28 && big[2] > 0.22 || cz < 0.3 && Math.abs(cx) > 0.3)) return 'exhaust'
      if (cz > 0.24 && cz < 0.52 && cy > 0.38 && cy < 0.58) return 'side_panels'
      if (cz > 0.36 && cz < 0.68 && cy > 0.12 && cy < 0.56) return 'engine'
      return 'shell'
    } },
}

/** Splits triangles on the panel lines, finds connected pieces, and names every triangle. */
export function classify(spec, tris, size) {
  const norm = (P) => [P[0] / (size[0] / 2), P[1] / size[1], P[2] / size[2] + 0.5]
  for (const [axis, at] of spec.planes) {
    const world = axis === 0 ? (at * size[0]) / 2 : axis === 1 ? at * size[1] : (at - 0.5) * size[2]
    const next = []
    for (const t of tris) {
      const d = t.v.map((v) => v[axis] - world)
      if (d.every((v) => v > -1e-3) || d.every((v) => v < 1e-3)) { next.push(t); continue }
      const halves = [[], []]
      for (let i = 0; i < 3; i++) {
        const a = t.v[i], b = t.v[(i + 1) % 3], da = d[i], db = d[(i + 1) % 3]
        halves[da >= 0 ? 0 : 1].push(a)
        if (da * db < 0) { const k = da / (da - db), m = a.map((v, q) => v + (b[q] - v) * k); halves[0].push(m); halves[1].push(m) }
      }
      for (const poly of halves) for (let i = 1; i + 1 < poly.length; i++) next.push({ ...t, v: [poly[0], poly[i], poly[i + 1]] })
    }
    tris = next
  }
  // Connected pieces, per material.
  const parent = [], ids = new Map(), find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a }
  const at = (t, v) => { const k = t.name + t.node + v.slice(0, 3).map((q) => Math.round(q * 2000)).join(); let i = ids.get(k); if (i === undefined) { i = parent.length; parent.push(i); ids.set(k, i) } return i }
  const root = tris.map((t) => { const [a, b, c] = t.v.map((v) => at(t, v)); parent[find(b)] = find(a); parent[find(c)] = find(a); return a })
  const pieces = new Map()
  tris.forEach((t, i) => {
    const r = find(root[i])
    const p = pieces.get(r) ?? pieces.set(r, { n: 0, min: [9, 9, 9], max: [-9, -9, -9] }).get(r)
    p.n++
    for (const v of t.v) norm(v).forEach((q, a) => { p.min[a] = Math.min(p.min[a], q); p.max[a] = Math.max(p.max[a], q) })
    t.c = p
  })
  for (const p of pieces.values()) {
    p.mid = p.min.map((v, a) => (v + p.max[a]) / 2); p.size = p.max.map((v, a) => v - p.min[a])
    p.far = (wz, wy) => [Math.max(Math.abs(p.min[2] - wz), Math.abs(p.max[2] - wz)) * size[2] * 0.8, Math.max(Math.abs(p.min[1] - wy), Math.abs(p.max[1] - wy)) * size[1] * 0.8]
  }
  const parts = new Map()
  for (const t of tris) {
    const m = [0, 1, 2].map((a) => (t.v[0][a] + t.v[1][a] + t.v[2][a]) / 3), [x, y, z] = norm(m)
    const reach = (wz, wy) => Math.hypot(m[2] - (wz - 0.5) * size[2], m[1] - wy * size[1])
    const part = spec.part({ ...t, x, ax: Math.abs(x), y, z, reach })
    ;(parts.get(part) ?? parts.set(part, []).get(part)).push(t)
  }
  return parts
}

// ---------- what the source models leave out ----------
const METAL = { color: [0.32, 0.33, 0.34], metal: 0.9, rough: 0.42 }, DARK = { color: [0.035, 0.037, 0.04], metal: 0.2, rough: 0.6 }, CHROME = { color: [0.8, 0.8, 0.82], metal: 1, rough: 0.12 }
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)))
const box = (w, h, d, r = 0.015) => new RoundedBoxGeometry(w, h, d, 3, r)
const rod = (r, l) => new THREE.CylinderGeometry(r, r, l, 28)
const pipe = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 40, r, 14)

/** A transverse four-cylinder: block, head, cover, intake runners, pulleys, alternator, battery. */
export function engineBlock() {
  const g = [[METAL, at(box(0.56, 0.26, 0.34), 0, 0, 0)], [METAL, at(box(0.54, 0.1, 0.28), 0, 0.17, 0)], [DARK, at(box(0.5, 0.07, 0.22, 0.03), 0, 0.25, 0)], [METAL, at(box(0.24, 0.24, 0.28, 0.05), 0.36, -0.03, 0)], [DARK, at(box(0.46, 0.06, 0.24, 0.02), 0, -0.16, 0)]]
  for (let i = 0; i < 4; i++) {
    const x = -0.18 + i * 0.12
    g.push([METAL, pipe([[x, 0.2, 0.12], [x, 0.26, 0.2], [x, 0.16, 0.28]], 0.026)], [DARK, at(rod(0.018, 0.05), x, 0.3, 0)], [METAL, pipe([[x, 0.15, -0.14], [x * 0.8, 0.05, -0.23], [x * 0.3, -0.16, -0.22]], 0.02)])
  }
  g.push([DARK, at(rod(0.04, 0.5), 0, 0.16, 0.29, 0, 0, Math.PI / 2)])
  for (const [r, y, z] of [[0.085, -0.06, 0], [0.05, 0.08, 0.12], [0.05, 0.1, -0.1], [0.04, 0, 0.17]]) g.push([METAL, at(rod(r, 0.035), -0.3, y, z, 0, 0, Math.PI / 2)], [DARK, at(rod(r * 0.4, 0.05), -0.3, y, z, 0, 0, Math.PI / 2)])
  g.push([METAL, at(rod(0.06, 0.13), -0.2, 0.02, 0.23, 0, 0, Math.PI / 2)], [DARK, at(box(0.18, 0.17, 0.2, 0.012), 0.4, 0.17, 0.02)])
  return g
}

export function scooterExtras() {
  const g = { engine: [], fuel_tank: [], exhaust: [], mirrors: [] }
  g.engine.push([METAL, at(box(0.2, 0.18, 0.24, 0.04), -0.02, 0.33, -0.42)], [METAL, at(rod(0.085, 0.1), -0.12, 0.33, -0.46, 0, 0, Math.PI / 2)])
  for (let i = 0; i < 7; i++) g.engine.push([METAL, at(box(0.17, 0.008, 0.16, 0.003), -0.02, 0.43 + i * 0.016, -0.42)])
  g.fuel_tank.push([{ color: [0.5, 0.5, 0.48], metal: 0.75, rough: 0.35 }, at(box(0.19, 0.11, 0.27, 0.04), 0, 0.5, -0.24)], [CHROME, at(rod(0.03, 0.025), 0, 0.565, -0.17)])
  g.exhaust.push([CHROME, pipe([[-0.06, 0.24, -0.25], [-0.1, 0.15, -0.3], [-0.12, 0.15, -0.42]], 0.016)], [METAL, at(new THREE.CapsuleGeometry(0.05, 0.22, 8, 28), -0.12, 0.16, -0.55, Math.PI / 2)], [CHROME, at(rod(0.014, 0.12), -0.12, 0.15, -0.74, Math.PI / 2)])
  for (const s of [1, -1]) {
    const m = new THREE.SphereGeometry(0.062, 36, 24).scale(1, 0.82, 0.3)
    g.mirrors.push([CHROME, pipe([[s * 0.16, 0.97, 0.3], [s * 0.19, 1.06, 0.3], [s * 0.25, 1.13, 0.27]], 0.006)], [CHROME, at(m, s * 0.27, 1.17, 0.26)])
  }
  return g
}
