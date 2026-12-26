import * as THREE from 'three'
import { reducedMotion } from '../story'

/** The Matrix's labels on the page. Terrain.tsx moves them each frame, so each sits on its own spot of the landscape. */
export const labels = { figures: [] as (HTMLElement | null)[], rows: [] as (HTMLElement | null)[], cols: [] as (HTMLElement | null)[] }
/** Where every value sits on the page now, row by row, for the pointer to find the nearest. */
export const spots: { x: number; y: number }[] = []

export const WIDE = 10, DEEP = 6.4, TALL = 2.15
/** The space the page leaves for the sheet, in pixels, and the line its row names start from. */
export const room = { x: 0, y: 0, w: 0, h: 0, names: 0 }
/** How the sheet is stretched so that it fills that space, on a tall screen as on a wide one. */
export const fit = { x: 1, z: 1 }

const TILT = 0.66, FAR = 32, PEAK = 1.08 * TALL
const now = { x: 0, y: 0, w: 0, h: 0, sw: 0, sh: 0 }, v = new THREE.Vector3(), look = new THREE.Vector3(0, 0.5, 0)

/** Faces the sheet squarely and crops the lens so it fills its room exactly: level at the foot, margins kept. */
export function frameSheet(cam: THREE.PerspectiveCamera, w: number, h: number, dt: number) {
  if (!room.w || !room.h) return
  const jump = reducedMotion || now.sw !== w || now.sh !== h || !now.w, k = jump ? 1 : 1 - Math.exp(-dt * 5)
  for (const a of ['x', 'y', 'w', 'h'] as const) now[a] += (room[a] - now[a]) * k
  now.sw = w; now.sh = h
  cam.position.set(0, Math.sin(TILT), Math.cos(TILT)).multiplyScalar(FAR).add(look)
  cam.setViewOffset(w, h, 0, 0, w, h)
  cam.lookAt(look)
  cam.updateMatrixWorld()
  fit.x = w < 821 ? 0.52 : 1
  const at = (y: number, z: number) => { v.set((WIDE / 2) * fit.x, y, z).project(cam); return [(v.x * w) / 2, ((1 - v.y) / 2) * h] }
  let lo = 0.6, hi = 2.3, half = 1, foot = 0, top = 0
  for (let i = 0; i < 12; i++) {
    fit.z = (lo + hi) / 2
    ;[half, foot] = at(0, (DEEP / 2) * fit.z)
    top = at(PEAK, (-DEEP / 2) * fit.z)[1]
    if ((foot - top) / (2 * half) > now.h / now.w) hi = fit.z
    else lo = fit.z
  }
  const s = Math.min(now.w / (2 * half), now.h / (foot - top))
  cam.setViewOffset(w * s, h * s, (w / 2) * s - (now.x + now.w / 2), foot * s - (now.y + now.h), w, h)
}
