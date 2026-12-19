// The whole page is one scroll story. Everything is a pure function of `story.t` (0..1),
// so scrolling back plays it in reverse. Only changing the subject (arrows, map clicks) runs on time.
import { clamp01, easeInOutSine, segment } from '../landing/timeline'

/** Length in screens, how long the scene takes to catch up (s), and its top speed (story per second). */
export const PAGES = 13
const DAMPING = 0.32
const MAX_SPEED = 0.14

export const BEATS = {
  // People: a figure in silhouette, then the spotlight strikes.
  strike: [0.07, 0.115],
  lightsOut: [0.265, 0.3],
  // Vehicles: the studio comes up, the vehicle comes apart, the parts take their colour.
  studioUp: [0.305, 0.36],
  separate: [0.435, 0.545],
  colour: [0.56, 0.635],
  studioDown: [0.735, 0.78],
  // States: the land rises.
  rise: [0.785, 0.89],
} as const

/** When each block of words is on screen: [starts in, fully in, starts out, gone]. */
export const WORDS = {
  intro: [-1, -0.5, 0.025, 0.06],
  person: [0.11, 0.14, 0.25, 0.275],
  vehicle: [0.35, 0.38, 0.725, 0.75],
  compare: [0.35, 0.38, 0.49, 0.53],
  parts: [0.575, 0.62, 0.725, 0.75],
  states: [0.85, 0.89, 2, 2],
} as const
export type Words = keyof typeof WORDS

/** Where the menu lands: each chapter's finished picture. */
export const CHAPTERS = { people: 0.19, vehicles: 0.4, states: 0.95 } as const
export type Chapter = keyof typeof CHAPTERS
export const chapterAt = (t: number): Chapter => (t < 0.3 ? 'people' : t < 0.78 ? 'vehicles' : 'states')

export const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export const story = { t: 0, target: 0 }

/**
 * Opening warm-up. Once all three chapters have something to show, every one of them is drawn for a few
 * frames behind the cover, so no shader or texture is prepared in the middle of a scroll.
 * For the same reason lights and fog are never added or removed, only dimmed: three.js rebuilds every
 * material when their number changes.
 */
export const boot = { person: false, vehicle: false, land: false, frames: 10, waited: 0 }
export const warming = () => boot.person && boot.vehicle && boot.land && boot.frames > 0
export const beat = (k: keyof typeof BEATS) => easeInOutSine(segment(story.t, BEATS[k][0], BEATS[k][1]))
export const wordsAt = (k: Words) => {
  const [a, b, c, d] = WORDS[k]
  return easeInOutSine(clamp01((story.t - a) / (b - a))) * (1 - easeInOutSine(clamp01((story.t - c) / (d - c))))
}

/** Glide towards the scroll position: exponential, with a speed limit. */
export function advance(dt: number) {
  if (reducedMotion) { story.t = story.target; return }
  const want = (story.target - story.t) * (1 - Math.exp(-dt / DAMPING))
  const cap = MAX_SPEED * dt
  story.t += Math.max(-cap, Math.min(cap, want))
  if (Math.abs(story.target - story.t) < 1e-5) story.t = story.target
}

/** A tungsten lamp striking: it catches, dips, then holds. */
export function lamp(k: number) {
  if (k <= 0) return 0
  if (k < 0.25) return (k / 0.25) * 0.35
  if (k < 0.4) return 0.35 - ((k - 0.25) / 0.15) * 0.27
  return 0.08 + 0.92 * easeInOutSine((k - 0.4) / 0.6)
}
