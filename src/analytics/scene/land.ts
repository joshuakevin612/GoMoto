import * as THREE from 'three'
import { danger, stateDanger, type StateRisk } from '../risk'

// India as a field of pits: every state is sunk into the ground and half filled with grains. The more a
// state pays out, the lower its grains sit: the cheapest is nearly level with the ground, the costliest far down.
// Rings on the walls mark every ₹10, like the lines on a measuring jug. Built in the browser from the state outlines.

const LON = [67.6, 98], LAT = [6.2, 37.6], CELL = 0.075
const K = 0.3, SQUASH = Math.cos((22 * Math.PI) / 180)
const W = Math.round((LON[1] - LON[0]) / CELL), H = Math.round((LAT[1] - LAT[0]) / CELL)
const worldX = (lon: number) => (lon - 82.4) * SQUASH * K
const worldZ = (lat: number) => -(lat - 22.4) * K
const GRAINS = 70000
/** How far the grains sit below the ground: `SINK.base` for the cheapest state, `SINK.base + SINK.range` for the costliest. */
export const SINK = { base: 0.025, range: 0.6 }
/** Every pit is filled to the same share of its depth, so the grain line alone tells the cost. */
const FILL = 0.5
export const DEEPEST = (SINK.base + SINK.range) / FILL
const LIP = 0.035

export interface Outline { name: string; rings: number[][] }
export interface Land {
  names: string[]
  surface: THREE.BufferGeometry
  grains: THREE.BufferGeometry
  /** Centre and height of each state, and roughly how wide it is. */
  peak: Map<string, THREE.Vector3>
  reach: Map<string, number>
  /** The rates of the cheapest and costliest states, which set the grain line (see SINK). */
  scale: { lo: number; hi: number }
  /** The state a ray lands on. */
  locate: (ray: THREE.Ray) => { name: string; at: THREE.Vector3 } | null
}

function noise(seed: number) {
  const h = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 17.3) * 43758.5453
    return s - Math.floor(s)
  }
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
  }
}

/** Small seeded random source, so the map looks the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Which state each grid cell belongs to (-1 = sea or abroad). */
function paint(outlines: Outline[]): Int16Array {
  const label = new Int16Array(W * H).fill(-1)
  const points = (o: Outline) => o.rings.reduce((n, r) => n + r.length, 0)
  // Small outlines last, so Delhi is not swallowed by its neighbours.
  const order = outlines.map((_, i) => i).sort((a, b) => points(outlines[b]) - points(outlines[a]))
  for (const s of order) for (const ring of outlines[s].rings) for (let j = 0; j < H; j++) {
    const lat = LAT[0] + (j + 0.5) * CELL, cuts: number[] = []
    for (let i = 0, n = ring.length / 2; i < n; i++) {
      const k = (i + 1) % n, x1 = ring[2 * i], y1 = ring[2 * i + 1], x2 = ring[2 * k], y2 = ring[2 * k + 1]
      if (y1 > lat !== y2 > lat) cuts.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1))
    }
    cuts.sort((a, b) => a - b)
    for (let c = 0; c + 1 < cuts.length; c += 2)
      for (let i = Math.max(0, Math.ceil((cuts[c] - LON[0]) / CELL - 0.5)); i < W && LON[0] + (i + 0.5) * CELL < cuts[c + 1]; i++) label[j * W + i] = s
  }
  return label
}

/** Distance from every cell to its own state's border, in cells. */
function borders(label: Int16Array): Float32Array {
  const dist = new Float32Array(W * H)
  for (let i = 0; i < dist.length; i++) dist[i] = label[i] < 0 ? 0 : 1e6
  const relax = (i: number, j: number, di: number, dj: number, w: number) => {
    const a = j * W + i, x = i + di, y = j + dj
    const d = x < 0 || y < 0 || x >= W || y >= H || label[y * W + x] !== label[a] ? 0.5 : dist[y * W + x] + w
    if (d < dist[a]) dist[a] = d
  }
  const pass = (i: number, j: number, s: 1 | -1) => {
    if (label[j * W + i] < 0) return
    relax(i, j, s, 0, 1); relax(i, j, 0, s, 1); relax(i, j, s, s, 1.414); relax(i, j, -s, s, 1.414)
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) pass(i, j, -1)
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) pass(i, j, 1)
  return dist
}

export function buildLand(outlines: Outline[], states: StateRisk[]): Land {
  const names = outlines.map((o) => o.name), byName = new Map(states.map((s) => [s.id, s]))
  /** 0 = lowest state, 1 = highest, -1 = no policies there. */
  const level = names.map((n) => { const s = byName.get(n); return s ? stateDanger(s.rate, states) : -1 })
  const label = paint(outlines), dist = borders(label)
  const inner = new Float32Array(names.length)
  for (let i = 0; i < dist.length; i++) if (label[i] >= 0) inner[label[i]] = Math.max(inner[label[i]], dist[i])

  const small = noise(11), height = new Float32Array(W * H)
  // How deep each pit is, and how high its grains reach (both 0 at the lip, negative below).
  const fill = level.map((l) => (l < 0 ? 0 : -(SINK.base + SINK.range * l)))
  const depth = fill.map((f) => f / FILL)
  for (let a = 0; a < label.length; a++) {
    const s = label[a]
    if (s < 0) continue
    const x = (a % W) * CELL, y = Math.floor(a / W) * CELL
    // Steep walls from the border, then a floor with a little give in it.
    const wall = THREE.MathUtils.smoothstep(dist[a] / Math.min(inner[s], 7), 0, 1)
    height[a] = level[s] < 0 ? LIP * 0.4 : LIP * (1 - wall * 1.6) + wall * depth[s] * (0.96 + 0.04 * small(x * 2.6, y * 2.6))
  }

  // The ground.
  const index = new Int32Array(W * H).fill(-1), pos: number[] = [], tint: number[] = [], id: number[] = []
  const bare = new THREE.Color('#2a3c41'), low = new THREE.Color('#0c1719'), c = new THREE.Color(), hot = new THREE.Color()
  for (let a = 0; a < label.length; a++) if (label[a] >= 0) {
    index[a] = id.length
    pos.push(worldX(LON[0] + ((a % W) + 0.5) * CELL), height[a], worldZ(LAT[0] + (Math.floor(a / W) + 0.5) * CELL))
    const l = level[label[a]]
    if (l < 0) c.copy(bare)
    // Deeper ground is darker, as it would be in a real hole.
    else c.copy(low).lerp(hot.set(danger(l)), 0.16 + 0.2 * Math.max(0, height[a] / LIP)).multiplyScalar(1 - 0.45 * Math.min(1, -height[a] / DEEPEST))
    tint.push(c.r, c.g, c.b)
    id.push(label[a])
  }
  const tri: number[] = []
  for (let j = 0; j + 1 < H; j++) for (let i = 0; i + 1 < W; i++) {
    const a = index[j * W + i], b = index[j * W + i + 1], d = index[(j + 1) * W + i], e = index[(j + 1) * W + i + 1]
    if (a >= 0 && b >= 0 && d >= 0) tri.push(a, b, d)
    if (b >= 0 && e >= 0 && d >= 0) tri.push(b, e, d)
  }
  const surface = new THREE.BufferGeometry()
  surface.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  surface.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
  surface.setAttribute('aState', new THREE.Float32BufferAttribute(id, 1))
  surface.setIndex(tri)
  surface.computeVertexNormals()

  // The grains: poured into each pit up to its fill line. Every cell gets a top layer at the line, so even the
  // shallowest pit reads as full ground; the rest of the grains fill in below by volume.
  const vol = new Float32Array(names.length)
  for (let a = 0; a < label.length; a++) { const s = label[a]; if (s >= 0 && level[s] >= 0) vol[s] += Math.max(0, fill[s] - height[a]) }
  let total = 0
  for (let s = 0; s < names.length; s++) total += vol[s]
  // Small states would hold almost nothing: every pit gets at least a handful.
  const share = names.map((_, s) => (level[s] < 0 || !vol[s] ? 0 : Math.max(vol[s] / total, 0.0022)))
  const rnd = seeded(7), gp: number[] = [], gc: number[] = [], gs: number[] = [], gr: number[] = []
  for (let a = 0; a < label.length; a++) {
    const s = label[a]
    if (s < 0 || !share[s]) continue
    const room = fill[s] - height[a]
    if (room <= 0) continue
    const want = (share[s] * GRAINS * room) / vol[s] + 1.6, n = Math.floor(want) + (rnd() < want % 1 ? 1 : 0)
    const i = a % W, j = Math.floor(a / W)
    for (let q = 0; q < n; q++) {
      const u = rnd() - 0.5, v = rnd() - 0.5
      // Packed from the floor up; the top layer settles flat at the fill line.
      const y = q < 1.6 ? fill[s] + rnd() * 0.012 : height[a] + 0.012 + Math.pow(rnd(), 0.7) * room
      gp.push(worldX(LON[0] + (i + 0.5 + u) * CELL), y, worldZ(LAT[0] + (j + 0.5 + v) * CELL))
      c.set(danger(level[s] + (rnd() - 0.5) * 0.09))
      // Grains lower down sit in shadow, so the costliest pits look deepest.
      const dim = (1 - 0.5 * Math.min(1, -fill[s] / (SINK.base + SINK.range))) * (0.85 + rnd() * 0.3)
      gc.push(c.r * dim, c.g * dim, c.b * dim)
      gs.push(s)
      gr.push(rnd())
    }
  }
  const grains = new THREE.BufferGeometry()
  grains.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3))
  grains.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3))
  grains.setAttribute('aState', new THREE.Float32BufferAttribute(gs, 1))
  grains.setAttribute('aRand', new THREE.Float32BufferAttribute(gr, 1))

  const peak = new Map<string, THREE.Vector3>(), reach = new Map<string, number>(), sums = names.map(() => [0, 0, 0, 0])
  for (let a = 0; a < label.length; a++) if (label[a] >= 0) {
    const q = sums[label[a]]
    q[0] += worldX(LON[0] + ((a % W) + 0.5) * CELL)
    q[1] += worldZ(LAT[0] + (Math.floor(a / W) + 0.5) * CELL)
    q[2] = fill[label[a]]
    q[3]++
  }
  names.forEach((n, s) => {
    const q = sums[s]
    if (!q[3]) return
    peak.set(n, new THREE.Vector3(q[0] / q[3], q[2], q[1] / q[3]))
    reach.set(n, Math.sqrt(q[3]) * CELL * K)
  })

  const p = new THREE.Vector3()
  const locate: Land['locate'] = ({ origin, direction }) => {
    if (direction.y > -0.02) return null
    // Walk down the ray until it meets the ground.
    for (let h = LIP * 2; h >= -DEEPEST * 1.05; h -= 0.015) {
      p.copy(origin).addScaledVector(direction, (h - origin.y) / direction.y)
      const i = Math.floor((p.x / (SQUASH * K) + 82.4 - LON[0]) / CELL), j = Math.floor((-p.z / K + 22.4 - LAT[0]) / CELL)
      if (i < 0 || j < 0 || i >= W || j >= H) continue
      const a = j * W + i
      if (label[a] >= 0 && Math.max(height[a], fill[label[a]]) >= h - 0.02) return { name: names[label[a]], at: p }
    }
    return null
  }
  const rates = states.map((s) => s.rate)
  return { names, surface, grains, peak, reach, locate, scale: { lo: Math.min(...rates), hi: Math.max(...rates) } }
}
