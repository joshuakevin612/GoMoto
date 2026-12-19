// Every animation on the landing page is a pure function of scroll offset t (0..1),
// so scrolling back up plays everything in reverse.

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** Progress (0..1) of t through the window [start, end]. */
export const segment = (t: number, start: number, end: number) =>
  clamp01((t - start) / (end - start))

export const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3)
export const easeInOutCubic = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2

export const easeInCubic = (x: number) => x * x * x

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** Soft at both ends without the mid-way rush of a cubic: the right default for scroll. */
export const easeInOutSine = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2

/** A car arriving: pulls in gently, then brakes for a long time before it stops. */
export const easeArrive = (x: number) => 1 - Math.pow(1 - Math.pow(x, 1.5), 2.4)

/**
 * How scrolling feels. Scrolling only sets a target; the scene glides to it.
 *  - PAGES: how much scrolling the whole story takes (screens).
 *  - DAMPING: seconds the scene takes to catch up (higher = heavier).
 *  - MAX_SPEED: the fastest the story can play, in fractions of the page per second,
 *    however hard the wheel is spun.
 */
export const PAGES = 12
export const DAMPING = 0.4
export const MAX_SPEED = 0.13

/**
 * Scroll windows for each phase. Leave a gap between two phases: that is the
 * moment the finished picture holds still and the caption gets read.
 */
export const PHASES = {
  driveIn: [0.04, 0.24],
  spin: [0.29, 0.45],
  explode: [0.49, 0.64],
  // The car stays apart while the camera pulls far away: the whole scene
  // shrinks into a frame, blurs and fades into the red behind it.
  pullBack: [0.74, 0.9],
  wash: [0.73, 0.83],
  banner: [0.85, 0.97],
} as const

/** When each pinned caption is on screen: [starts in, fully in, starts out, gone]. */
export const CAPTIONS = {
  hero: [-1, -0.5, 0.02, 0.07],
  drive: [0.1, 0.14, 0.24, 0.28],
  spin: [0.3, 0.34, 0.43, 0.47],
  explode: [0.5, 0.54, 0.71, 0.75],
} as const

/** Eased progress of every phase at scroll offset t. */
export function phasesAt(t: number) {
  return {
    drive: easeArrive(segment(t, ...PHASES.driveIn)),
    spin: easeInOutSine(segment(t, ...PHASES.spin)),
    explode: easeInOutCubic(segment(t, ...PHASES.explode)),
    // The camera dolly: eases away, then settles as the picture fades.
    pullBack: easeInOutSine(segment(t, ...PHASES.pullBack)),
    wash: easeInOutSine(segment(t, ...PHASES.wash)),
    banner: easeOutCubic(segment(t, ...PHASES.banner)),
  }
}
