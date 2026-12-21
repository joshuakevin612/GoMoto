// How each vehicle is turned and cut into the part ids of data/claim_parts.csv.
// Positions are fractions of the vehicle: x -1..1 (left is +), y 0..1 (up), z 0..1 (tail to nose).
// "shell" is everything the claims data has no name for (pillars, rear quarters, seats on bikes).
// Cars are cut by the names their makers gave the pieces; the plain body shell by measured panel lines.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const side = (t, name) => `${name}_${t.x > 0 ? 'left' : 'right'}`
const mat = (t, re) => re.test(t.name)
/** The maker's name for a group of pieces (cars), or for the piece itself (bikes). */
const has = (t, re) => re.test(t.group)
const named = (t, re) => re.test(t.node)

/**
 * The body shell of a car, from where its panels are: `m` is measured from the model (see prepare-vehicles):
 * hood (top of the bonnet), cowl (where the windscreen starts), roof (top of the roof), all as fractions.
 */
function shell(t, m) {
  const { ax, y, z } = t
  if (mat(t, /glass/i) && y > m.hood - 0.02) {
    if (z > m.cowl - 0.12) return 'windscreen'
    if (z < 0.2) return 'rear_glass'
    return z > 0.25 && z < m.cowl - 0.05 ? side(t, 'door') : 'shell'
  }
  if (y < 0.1 && ax < 0.92) return 'undercarriage'
  if (y > m.roof - 0.05 && ax < 0.82 && z > 0.12 && z < m.cowl) return 'roof'
  if (z > 0.9 && y < m.hood * 0.66) return ax < 0.4 && y > m.hood * 0.36 ? 'grille' : 'front_bumper'
  if (z > m.cowl - 0.02 && y > m.hood - 0.09 && ax < 0.86) return 'bonnet'
  if (z > m.cowl - 0.08 && ax > 0.55 && y > 0.12) return side(t, 'fender')
  if (z < 0.085 && y < m.hood * 0.62) return 'rear_bumper'
  if (z < 0.07 && ax < 0.8) return 'boot'
  return 'shell'
}
export const planes = (m) => [[2, m.cowl - 0.02], [2, m.cowl - 0.08], [2, 0.9], [2, 0.085], [1, m.hood - 0.09], [1, m.hood * 0.66], [1, m.hood * 0.62], [1, m.roof - 0.05], [1, 0.1]]

/** The parts a car's maker named, then the cabin, then the body by position. */
/** Cabins and wheels are mostly hidden or small on screen: thin them hard. */
export const CAR_KEEP = [[/\|(.*(IN_|int|interior|seat|dash|console|carpet|steer|speedo|ertiga_misc|sidewall|mb0[167]|^chassis$|ertiga_chassis0).*)$/i, 0.04, 0.01], [/\|(.*(wheel|tyre|alloy|rim).*)$/i, 0.1, 0.005], [/./, null, 0.005]]
const car = (extra) => (t, m) => {
  const first = extra?.(t, m)
  if (first) return first
  if (has(t, /movsteer|steer/i)) return 'interior'
  if (has(t, /wheel|tyre|alloy|^rim|calipers|^bp_/i)) return 'wheels'
  if (has(t, /indicator_[lr]m|mirror/i) && (t.g.lo[0] < 0.1 || t.g.hi[0] > 0.9)) return 'side_mirrors'
  if (has(t, /(^|_)IN_|int_|interior|seat|dash|console|carpet|pedal|gear|airbag|radio|screen|speedo|roof_lights|parcel|hand_brake|headsup|needle|display|tray|ertiga_misc|sidewall|^mb0[167]|^chassis$|ertiga_chassis0|comp$|^ac$|pill|master/i)) return 'interior'
  if (has(t, /door|window_[lr][fr]|_F[LR]_WINDSHILD/i)) return side(t, 'door')
  if (has(t, /windscreen_r/i)) return 'rear_glass'
  if (has(t, /windscreen/i)) return mat(t, /glass/i) || t.y > m.hood ? 'windscreen' : 'shell'
  if (has(t, /tail|break|rev|rear_l|reverse|indicator_[lr]r|sidebar_light|boot_light|rear_lights|signal/i)) return 'tail_lights'
  if (has(t, /headl|frnt_l|front_?light|frontlight|indicator_[lr]f|fog/i)) return 'headlights'
  if (has(t, /boot|tailgate/i)) return 'boot'
  if (has(t, /bonnet|hood/i)) return 'bonnet'
  if (has(t, /bump_front|frnt_bumper|bumper_frtnt|radiator/i)) return 'front_bumper'
  if (has(t, /bump_rear|rear_bumper|bumper_rear/i)) return 'rear_bumper'
  if (has(t, /FRONT_REAR_BUMPER/)) return t.z > 0.5 ? 'front_bumper' : 'rear_bumper'
  if (has(t, /grille/i)) return t.y < m.hood * 0.36 ? 'front_bumper' : 'grille'
  if (has(t, /sunroof|roof_main|roof_gloss|roof_blk/i)) return 'roof'
  if (has(t, /MUDFLAP|wiper|extra1/i)) return 'shell'
  // A piece that stays inside the cabin is trim; one that reaches the outside is body.
  const g = t.g
  if (g.lo[0] > 0.08 && g.hi[0] < 0.92 && g.hi[1] < 0.95 && g.lo[2] > 0.05 && g.hi[2] < 0.86) return 'interior'
  return shell(t, m)
}

// Paint for models that came without colours.
const PAINT = (color, metal = 0.1, rough = 0.45) => ({ color, metal, rough })
const RUBBER = PAINT([0.03, 0.03, 0.032], 0, 0.85), CHROME_ = PAINT([0.8, 0.8, 0.82], 1, 0.14), ALU = PAINT([0.55, 0.56, 0.57], 0.9, 0.34)
const BLACK = PAINT([0.025, 0.026, 0.028], 0.2, 0.5)

export const VEHICLES = {
  scooter: { length: 1.86, turn: 0, tex: [512, 512], extras: 'scooter',
    planes: [[2, 0.36], [2, 0.18], [1, 0.42], [1, 0.8]],
    part: (t) => {
      const { ax, y, z, c } = t
      const wheel = (wz) => Math.hypot((c.mid[2] - wz) * 1.86, (c.mid[1] - 0.17) * 1.15) < 0.16 && c.size[1] < 0.4
      if (wheel(0.86) || wheel(0.18)) return 'wheels'
      if (y > 0.78) return ax > 0.25 && y > 0.86 ? 'mirrors' : z > 0.72 ? 'handlebar' : 'shell'
      if (z > 0.8 && y > 0.48) return 'headlight'
      if (z > 0.72) return 'front_fork'
      if (z < 0.18 && y > 0.36) return 'rear_cowl'
      if (y < 0.42 && z < 0.5) return 'engine'
      if (y < 0.42) return 'side_panels'
      return z < 0.36 ? 'side_panels' : 'shell'
    },
    paint: (t, part) => (part === 'wheels' ? (t.c.size[2] > 0.17 ? RUBBER : ALU) : named(t, /second_color/) || part === 'handlebar' ? BLACK : part === 'engine' ? ALU : PAINT([0.86, 0.85, 0.82], 0.25, 0.28)) },
  motorcycle: { length: 2.0, turn: Math.PI, tex: [512, 512],
    planes: [[2, 0.62], [2, 0.3], [1, 0.45]],
    part: (t) => {
      const { ax, y, z, c } = t
      if (mat(t, /caucho/) || named(t, /plato/)) return 'wheels'
      if (named(t, /manillar/)) return 'handlebar'
      if (named(t, /orquilla/)) return 'front_fork'
      if (named(t, /direccionales/)) return z > 0.5 ? 'headlight' : 'rear_cowl'
      if (mat(t, /luces_rojas/) || named(t, /placa/)) return 'rear_cowl'
      if (mat(t, /glass/) && z > 0.6) return 'headlight'
      if (y > 0.86 && ax > 0.3) return 'mirrors'
      if (z > 0.75) return y > 0.62 ? (y > 0.8 ? 'handlebar' : 'headlight') : Math.hypot((c.mid[2] - 0.84) * 2, (c.mid[1] - 0.3) * 1.1) < 0.36 ? 'wheels' : 'front_fork'
      if (z < 0.22) return y > 0.42 ? 'rear_cowl' : Math.hypot((c.mid[2] - 0.17) * 2, (c.mid[1] - 0.3) * 1.1) < 0.36 ? 'wheels' : 'exhaust'
      if (mat(t, /plastico_verde/)) return z > 0.5 && y > 0.5 ? 'fuel_tank' : 'side_panels'
      if (y < 0.36 && t.x < -0.25 && z < 0.55) return 'exhaust'
      if (y < 0.52 && z > 0.3 && z < 0.7) return 'engine'
      if (z > 0.5 && y > 0.55) return 'fuel_tank'
      return 'shell'
    } },
  cruiser: { length: 2.15, turn: 0, tex: [512, 512],
    planes: [[2, 0.72], [2, 0.3], [1, 0.62]],
    part: (t) => {
      const { ax, y, z, c } = t, R = 0.31
      const inWheel = (wz) => Math.hypot((c.mid[2] - wz) * 2.15, (c.mid[1] - R) * 1.08) < 0.36 && c.size[2] < 0.32
      if (inWheel(0.86) || inWheel(0.15)) return 'wheels'
      if (y > 0.86) return ax > 0.25 && y > 0.9 ? 'mirrors' : 'handlebar'
      if (z > 0.8 && y > 0.66) return 'headlight'
      if (z > 0.72) return 'front_fork'
      if (z < 0.3 && y > 0.45) return 'rear_cowl'
      if (y < 0.3 && ax > 0.12 && z < 0.55) return 'exhaust'
      if (z > 0.44 && z < 0.72 && y > 0.6) return 'fuel_tank'
      if (z > 0.3 && z < 0.44 && y > 0.36 && y < 0.62 && ax > 0.15) return 'side_panels'
      if (z > 0.36 && z < 0.72 && y > 0.12 && y < 0.62) return 'engine'
      return 'shell'
    },
    paint: (t, part) => ({ wheels: t.c.size[2] > 0.25 ? RUBBER : CHROME_, exhaust: CHROME_, engine: ALU, handlebar: CHROME_, mirrors: CHROME_, headlight: CHROME_, front_fork: CHROME_,
      fuel_tank: PAINT([0.36, 0.035, 0.03], 0.55, 0.22), rear_cowl: PAINT([0.36, 0.035, 0.03], 0.55, 0.22), side_panels: PAINT([0.36, 0.035, 0.03], 0.55, 0.22) })[part] ?? BLACK },
  entry: { keep: CAR_KEEP, length: 3.53, turn: 0, engine: [0.83, 0.4, 0.82], dropNode: /ANTENA/, part: car() },
  hatchback: { keep: CAR_KEEP, length: 3.66, turn: Math.PI, engine: [0.84, 0.4, 0.84], part: car() },
  sedan: { keep: CAR_KEEP, length: 3.99, turn: Math.PI, engine: [0.84, 0.4, 0.92], tex: [1024, 1024], part: car() },
  compact: { keep: CAR_KEEP, length: 3.99, turn: Math.PI, engine: [0.84, 0.43, 0.95], tex: [1024, 1024], part: car() },
  suv: { keep: CAR_KEEP, length: 4.66, turn: Math.PI, engine: [0.83, 0.45, 1.05], tex: [1024, 1024], part: car() },
  mpv: { keep: CAR_KEEP, length: 4.4, turn: Math.PI, engine: [0.85, 0.42, 0.95], tex: [1024, 1024], part: car() },
  auto: { length: 2.64, turn: Math.PI, double: true, tex: [2048, 2048],
    planes: [[2, 0.82], [2, 0.72], [2, 0.33], [2, 0.6], [2, 0.04], [1, 0.84], [1, 0.6], [1, 0.3]],
    part: (t) => {
      const { ax, y, z } = t
      const wheel = (wz, wx) => Math.hypot((z - wz) * 2.64, (y - 0.13) * 1.75) < 0.24 && (wx === 0 ? ax < 0.3 : ax > 0.6)
      if (wheel(0.9, 0) || wheel(0.2, 1)) return 'wheels'
      if (y > 0.84) return 'roof'
      if (z > 0.82) return y > 0.42 && y < 0.62 ? 'headlight' : 'front_panel'
      if (z > 0.72) return y > 0.6 ? 'windscreen' : y > 0.42 && ax < 0.5 ? 'handlebar' : 'front_panel'
      if (z < 0.04 && y > 0.3 && y < 0.6 && ax > 0.55) return 'tail_lights'
      if (z < 0.33) return y < 0.3 && ax < 0.55 ? 'engine' : 'rear_body'
      if (y > 0.3 && y < 0.6 && ax < 0.7 && z < 0.6) return 'seats'
      if (y < 0.6) return 'side_panels'
      return 'roof'
    } },
}

/** What a car's body is like, measured from the model: bonnet height, windscreen start, roof height. */
export function measure(tris, size) {
  const top = new Array(100).fill(0)
  for (const t of tris) {
    if (/wheel|tyre|alloy|rim|ANTENA|mirror|indicator_[lr]m/i.test(t.group)) continue
    for (const v of t.v) {
      const z = Math.min(99, Math.max(0, Math.floor((v[2] / size[2] + 0.5) * 100))), y = v[1] / size[1]
      if (Math.abs(v[0]) < size[0] * 0.3) top[z] = Math.max(top[z], y)
    }
  }
  const hood = Math.max(...top.slice(84, 89))
  let cowl = 0.85
  for (let z = 88; z > 40; z--) if (top[z] > hood + 0.07) { cowl = z / 100; break }
  const roof = Math.max(...top.slice(30, 60))
  return { hood, cowl, roof }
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
