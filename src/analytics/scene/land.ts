import * as THREE from 'three'
import { danger, stateDanger, type StateRisk } from '../risk'

// India as a relief: every state is a hill, higher and more thickly covered in grains the more it
// pays out. Built in the browser from the state outlines, on a fine grid.

const LON = [67.6, 98], LAT = [6.2, 37.6], CELL = 0.075
const K = 0.3, SQUASH = Math.cos((22 * Math.PI) / 180)
const W = Math.round((LON[1] - LON[0]) / CELL), H = Math.round((LAT[1] - LAT[0]) / CELL)
const worldX = (lon: number) => (lon - 82.4) * SQUASH * K
const worldZ = (lat: number) => -(lat - 22.4) * K
const GRAINS = 85000
const TALLEST = 1.35

export interface Outline { name: string; rings: number[][] }
export interface Land {
  names: string[]
  surface: THREE.BufferGeometry
  grains: THREE.BufferGeometry
  /** Centre and height of each state, and roughly how wide it is. */
  peak: Map<string, THREE.Vector3>
  reach: Map<string, number>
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

  const big = noise(3), small = noise(11), height = new Float32Array(W * H)
  for (let a = 0; a < label.length; a++) {
    const s = label[a]
    if (s < 0) continue
    const x = (a % W) * CELL, y = Math.floor(a / W) * CELL
    // A hill that climbs from the border, broken into bumps.
    const climb = THREE.MathUtils.smoothstep(dist[a] / Math.min(inner[s], 30), 0, 1)
    const bumps = 0.5 + 0.62 * big(x * 0.95, y * 0.95) + 0.22 * small(x * 2.6, y * 2.6)
    height[a] = level[s] < 0 ? 0.035 : 0.05 + climb * bumps * (0.16 + 0.84 * Math.pow(level[s], 1.25)) * TALLEST
  }

  // The ground.
  const index = new Int32Array(W * H).fill(-1), pos: number[] = [], tint: number[] = [], id: number[] = []
  const bare = new THREE.Color('#22343a'), low = new THREE.Color('#15262a'), c = new THREE.Color(), hot = new THREE.Color()
  for (let a = 0; a < label.length; a++) if (label[a] >= 0) {
    index[a] = id.length
    pos.push(worldX(LON[0] + ((a % W) + 0.5) * CELL), height[a], worldZ(LAT[0] + (Math.floor(a / W) + 0.5) * CELL))
    const l = level[label[a]]
    if (l < 0) c.copy(bare)
    else c.copy(low).lerp(hot.set(danger(l)), 0.2)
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

  // The grains: the more danger, the more of them.
  const weight = level.map((l) => (l < 0 ? 0 : 0.1 + 1.25 * Math.pow(l, 1.4)))
  let total = 0
  for (let a = 0; a < label.length; a++) if (label[a] >= 0) total += weight[label[a]]
  const rnd = seeded(7), gp: number[] = [], gc: number[] = [], gs: number[] = [], gr: number[] = []
  const at = (i: number, j: number) => {
    const a = Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))
    return label[a] < 0 ? 0 : height[a]
  }
  for (let a = 0; a < label.length; a++) {
    const s = label[a]
    if (s < 0 || !weight[s]) continue
    const i = a % W, j = Math.floor(a / W)
    // Steep ground has more surface to cover.
    const slope = Math.min(6, Math.hypot(1, (at(i + 1, j) - at(i - 1, j)) / (2 * CELL * K), (at(i, j + 1) - at(i, j - 1)) / (2 * CELL * K)))
    const want = (weight[s] / total) * GRAINS * slope * 0.8, n = Math.floor(want) + (rnd() < want % 1 ? 1 : 0)
    for (let q = 0; q < n; q++) {
      const u = rnd() - 0.5, v = rnd() - 0.5
      const h = height[a] + (u * (at(i + 1, j) - at(i - 1, j)) + v * (at(i, j + 1) - at(i, j - 1))) * 0.5
      gp.push(worldX(LON[0] + (i + 0.5 + u) * CELL), h + 0.012 + rnd() * rnd() * 0.05 * (0.3 + level[s]), worldZ(LAT[0] + (j + 0.5 + v) * CELL))
      // Coloured by state, a touch hotter near the top of each hill.
      c.set(danger(level[s] + (height[a] / TALLEST - 0.45) * 0.16 + (rnd() - 0.5) * 0.07))
      const dim = 0.82 + rnd() * 0.36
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
    q[2] = Math.max(q[2], height[a])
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
    for (let h = TALLEST * 1.4; h >= 0; h -= 0.02) {
      p.copy(origin).addScaledVector(direction, (h - origin.y) / direction.y)
      const i = Math.floor((p.x / (SQUASH * K) + 82.4 - LON[0]) / CELL), j = Math.floor((-p.z / K + 22.4 - LAT[0]) / CELL)
      if (i < 0 || j < 0 || i >= W || j >= H) continue
      const a = j * W + i
      if (label[a] >= 0 && height[a] >= h - 0.02) return { name: names[label[a]], at: p }
    }
    return null
  }
  return { names, surface, grains, peak, reach, locate }
}
