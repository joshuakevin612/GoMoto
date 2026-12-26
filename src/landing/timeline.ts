// The landing page is one drive, and everything in it is a pure function of scroll offset t (0..1), so scrolling
// back up plays it in reverse. Only the falling rain and the drifting haze run on their own clock.

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** Progress (0..1) of t through the window [start, end]. */
export const segment = (t: number, start: number, end: number) => clamp01((t - start) / (end - start))

export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** Soft at both ends without the mid-way rush of a cubic: the right default for scroll. */
export const easeInOutSine = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2

/**
 * How scrolling feels. Scrolling only sets a target; the scene glides to it.
 *  - PAGES: how much scrolling the whole story takes (screens).
 *  - DAMPING: seconds the scene takes to catch up (higher = heavier).
 *  - MAX_SPEED: the fastest the story can play, in fractions of the page per second.
 */
export const PAGES = 14
export const DAMPING = 0.45
export const MAX_SPEED = 0.1

/** The drive, act by act. */
export const PHASES = {
  // On the move: pulling away, and slowing to a stop under a lamp.
  go: [0.035, 0.12], brake: [0.56, 0.645],
  rainIn: [0.265, 0.32], rainOut: [0.43, 0.48],
  fogIn: [0.44, 0.51], fogOut: [0.585, 0.645],
  apart: [0.655, 0.72], together: [0.8, 0.87],
  dawn: [0.8, 0.95],
  // Away again, into the morning.
  away: [0.865, 1],
} as const

/** When each caption is lit: [light arrives, fully lit, light leaves, gone]. */
export const CAPTIONS = {
  hero: [-1, -0.5, 0.035, 0.075],
  person: [0.1, 0.15, 0.235, 0.265],
  rain: [0.305, 0.35, 0.42, 0.45],
  fog: [0.49, 0.53, 0.58, 0.61],
  parts: [0.665, 0.7, 0.785, 0.81],
  end: [0.925, 0.985, 2, 3],
} as const

const on = (t: number, inn: readonly [number, number], out?: readonly [number, number]) =>
  easeInOutSine(segment(t, ...inn)) * (out ? 1 - easeInOutSine(segment(t, ...out)) : 1)

/** The weather, the light and the state of the car at t, each 0..1. */
export function moodAt(t: number) {
  const rain = on(t, PHASES.rainIn, PHASES.rainOut)
  return {
    rain,
    // The road wets quickly and dries slowly.
    wet: Math.max(rain, on(t, PHASES.rainIn, [0.48, 0.95])),
    fog: on(t, PHASES.fogIn, PHASES.fogOut),
    apart: easeInOutCubic(segment(t, ...PHASES.apart)) * (1 - easeInOutCubic(segment(t, ...PHASES.together))),
    dawn: easeInOutSine(segment(t, ...PHASES.dawn)),
  }
}

/** Distance covered while speed ramps from 0 to 1 over [a, b]. */
const ramp = (t: number, a: number, b: number) => { const k = segment(t, a, b); return ((k * k * k - (k * k * k * k) / 2) * (b - a)) + Math.max(0, t - b) }
const METRES = 760
/** Metres driven at t. The road moves by this much under a car that stays where it is. */
export const travel = (t: number) => METRES * (ramp(t, ...PHASES.go) - ramp(t, ...PHASES.brake) + ramp(t, ...PHASES.away) * 0.9)
/** Where the car stands for the breakdown. */
export const STOP = travel(0.75)
