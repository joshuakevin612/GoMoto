import * as THREE from 'three'

// The track centre-line, in metres. It enters far away at the top-right of the
// frame, sweeps down through the centre of the screen (the origin, where the car
// stops) and leaves past the bottom-left corner.
export const TRACK = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(150, 0, -170),
    new THREE.Vector3(80, 0, -110),
    new THREE.Vector3(38, 0, -62),
    new THREE.Vector3(18, 0, -26),
    new THREE.Vector3(6, 0, -8),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-6, 0, 7),
    new THREE.Vector3(-18, 0, 15),
    new THREE.Vector3(-40, 0, 22),
    new THREE.Vector3(-80, 0, 26),
  ],
  false,
  'centripetal',
)

export const ROAD_HALF_WIDTH = 7
export const TRACK_LENGTH = TRACK.getLength()

/** Arc-length parameter (0..1) of the point nearest the origin: where the car stops. */
export const U_STOP = (() => {
  let best = 0
  let bestD = Infinity
  const p = new THREE.Vector3()
  for (let i = 0; i <= 4000; i++) {
    const u = i / 4000
    TRACK.getPointAt(u, p)
    const d = p.lengthSq()
    if (d < bestD) {
      bestD = d
      best = u
    }
  }
  return best
})()

/** Where the car starts its run (far up the straight, hidden in the fog). */
export const U_START = U_STOP - 120 / TRACK_LENGTH

const UP = new THREE.Vector3(0, 1, 0)

/** Sideways (left) unit vector of the track at u. */
export function sideAt(u: number, target = new THREE.Vector3()) {
  return target.crossVectors(UP, TRACK.getTangentAt(u)).normalize()
}

/** Heading (rotation about Y) for an object whose nose points +X. */
export function headingAt(u: number) {
  const t = TRACK.getTangentAt(u)
  return Math.atan2(-t.z, t.x)
}

type Offset = number | ((d: number) => number)
const at = (o: Offset, d: number) => (typeof o === 'number' ? o : o(d))

/**
 * Flat ribbon following the track between lateral offsets [a, b] (metres from the
 * centre-line, + is left; either may vary with the distance d along the track).
 * UV.x runs across, UV.y runs along in metres / tile.
 * If `dash` is given, only the [on] part of every [on + off] metres is emitted.
 * `from` / `to` limit it to a stretch of the track, in metres.
 */
export function ribbonGeometry(
  a: Offset,
  b: Offset,
  {
    y = 0,
    yb = y,
    step = 0.5,
    tile = 1,
    dash,
    colors,
    from = 0,
    to = TRACK_LENGTH,
  }: {
    y?: number
    /** Height of the b edge, when the ribbon slopes (kerbs). */
    yb?: number
    step?: number
    tile?: number
    dash?: { on: number; off: number }
    /** Alternate vertex colours every `length` metres (kerbs). */
    colors?: { length: number; a: THREE.Color; b: THREE.Color }
    from?: number
    to?: number
  } = {},
) {
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const end = Math.min(to, TRACK_LENGTH)
  from = Math.max(0, from)

  const edge = (d: number) => {
    const u = THREE.MathUtils.clamp(d / TRACK_LENGTH, 0, 1)
    TRACK.getPointAt(u, p)
    sideAt(u, s)
    const ka = at(a, d)
    const kb = at(b, d)
    pos.push(p.x + s.x * ka, y, p.z + s.z * ka, p.x + s.x * kb, yb, p.z + s.z * kb)
    uv.push(0, d / tile, 1, d / tile)
  }

  const quad = (d0: number, d1: number) => {
    const base = pos.length / 3
    for (const d of [d0, d1]) {
      edge(d)
      if (colors) {
        const c = Math.floor(d0 / colors.length) % 2 === 0 ? colors.a : colors.b
        col.push(c.r, c.g, c.b, c.r, c.g, c.b)
      }
    }
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
  }

  if (dash) {
    for (let d = from; d + dash.on < end; d += dash.on + dash.off) {
      for (let k = d; k < d + dash.on; k += step) quad(k, Math.min(k + step, d + dash.on))
    }
  } else if (colors) {
    for (let d = from; d + step < end; d += step) quad(d, d + step)
  } else {
    // Continuous strip with shared vertices.
    const n = Math.max(1, Math.floor((end - from) / step))
    for (let i = 0; i <= n; i++) {
      edge(from + (i / n) * (end - from))
      if (i < n) {
        const k = i * 2
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Upright ribbon at a lateral offset, from y0 to y1 (barriers, fences, walls).
 * UV.x runs along in metres / tile, UV.y runs up 0..1.
 */
export function wallGeometry(
  offset: number,
  y0: number,
  y1: number,
  { step = 1, tile = 1, from = 0, to = TRACK_LENGTH, colors }: {
    step?: number
    tile?: number
    from?: number
    to?: number
    colors?: { length: number; a: THREE.Color; b: THREE.Color }
  } = {},
) {
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const end = Math.min(to, TRACK_LENGTH)
  from = Math.max(0, from)
  for (let d = from; d + step <= end + 1e-6; d += step) {
    const base = pos.length / 3
    for (const k of [d, d + step]) {
      const u = THREE.MathUtils.clamp(k / TRACK_LENGTH, 0, 1)
      TRACK.getPointAt(u, p)
      sideAt(u, s)
      const x = p.x + s.x * offset
      const z = p.z + s.z * offset
      pos.push(x, y0, z, x, y1, z)
      uv.push(k / tile, 0, k / tile, 1)
      if (colors) {
        const c = Math.floor(d / colors.length) % 2 === 0 ? colors.a : colors.b
        col.push(c.r, c.g, c.b, c.r, c.g, c.b)
      }
    }
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Position and facing (towards the track) of a point at distance d, offset sideways. */
export function trackside(d: number, offset: number) {
  const u = THREE.MathUtils.clamp(d / TRACK_LENGTH, 0, 1)
  const p = TRACK.getPointAt(u)
  const s = sideAt(u)
  return {
    position: new THREE.Vector3(p.x + s.x * offset, 0, p.z + s.z * offset),
    // Rotation about Y that turns +Z towards the centre-line.
    facing: Math.atan2(-s.x * Math.sign(offset), -s.z * Math.sign(offset)),
  }
}

/** Distance along the track, in metres, where the car stops. */
export const D_STOP = U_STOP * TRACK_LENGTH
