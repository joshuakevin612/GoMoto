// Four screens, switched from the menu. Within People and Vehicles the picture is a pure function of
// `story.t` (0..1, that screen's own scroll), so scrolling back plays it in reverse. Picking a new subject
// winds the screen back to the start: the stage goes dark and the next scroll lights it again.
// States and the Matrix do not scroll: the map sinks into place, and the landscape rises from flat, when they open.
import { clamp01, easeInOutSine, segment } from '../landing/timeline'

export type Screen = 'people' | 'vehicles' | 'states' | 'matrix'
export const SCREENS: Screen[] = ['people', 'vehicles', 'states', 'matrix']

/** Each screen's length, in screen heights. */
export const PAGES: Record<Screen, number> = { people: 2.2, vehicles: 4.2, states: 1, matrix: 1 }
/** How long the scene takes to catch up (s), and its top speed (screens per second). */
const DAMPING = 0.32
const MAX_SPEED = 1.8

export const BEATS = {
  // People: a figure in silhouette, then the spotlight strikes.
  strike: [0.08, 0.62],
  // Vehicles: the light strikes, the vehicle comes apart, the parts take their colour.
  carStrike: [0.03, 0.22],
  separate: [0.34, 0.6],
  colour: [0.62, 0.8],
} as const

/** When each block of words is on screen: [screen, starts in, fully in, starts out, gone]. */
export const WORDS = {
  ask: ['people', -1, -0.5, 2, 2],
  cue: ['people', -1, -0.5, 0.03, 0.12],
  person: ['people', 0.5, 0.74, 2, 2],
  carAsk: ['vehicles', -1, -0.5, 0.3, 0.38],
  carPick: ['vehicles', -1, -0.5, 2, 2],
  carCue: ['vehicles', -1, -0.5, 0.02, 0.08],
  vehicle: ['vehicles', 0.17, 0.26, 2, 2],
  compare: ['vehicles', 0.17, 0.26, 0.34, 0.42],
  parts: ['vehicles', 0.68, 0.78, 2, 2],
  states: ['states', -1, -0.5, 2, 2],
  matrix: ['matrix', -1, -0.5, 2, 2],
} as const
export type Words = keyof typeof WORDS

export const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** `screen` is the one on view; `fast` winds the scene back quickly after a new pick. */
export const story = { t: 0, target: 0, screen: 'people' as Screen, fast: false }

/**
 * Opening warm-up. Once every screen have something to show, they are all drawn for a few
 * frames behind the cover, so no shader or texture is prepared later on.
 * For the same reason lights and fog are never added or removed, only dimmed: three.js rebuilds every
 * material when their number changes.
 */
export const boot = { person: false, vehicle: false, land: false, frames: 10, waited: 0 }
export const warming = () => boot.person && boot.vehicle && boot.land && boot.frames > 0
export const beat = (k: keyof typeof BEATS) => easeInOutSine(segment(story.t, BEATS[k][0], BEATS[k][1]))
export const wordsAt = (k: Words) => {
  const [screen, a, b, c, d] = WORDS[k]
  if (screen !== story.screen) return 0
  return easeInOutSine(clamp01((story.t - a) / (b - a))) * (1 - easeInOutSine(clamp01((story.t - c) / (d - c))))
}

/** Glide towards the scroll position: exponential, with a speed limit. */
export function advance(dt: number) {
  if (reducedMotion) { story.t = story.target; return }
  const want = (story.target - story.t) * (1 - Math.exp(-dt / (story.fast ? 0.12 : DAMPING)))
  const cap = (story.fast ? 3.2 : MAX_SPEED / PAGES[story.screen]) * dt
  story.t += Math.max(-cap, Math.min(cap, want))
  if (Math.abs(story.target - story.t) < 1e-4) { story.t = story.target; story.fast = false }
}

/** A tungsten lamp striking: it catches, dips, then holds. */
export function lamp(k: number) {
  if (k <= 0) return 0
  if (k < 0.25) return (k / 0.25) * 0.35
  if (k < 0.4) return 0.35 - ((k - 0.25) / 0.15) * 0.27
  return 0.08 + 0.92 * easeInOutSine((k - 0.4) / 0.6)
}
