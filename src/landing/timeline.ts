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

/** Scroll windows for each phase (the page is 6 screens tall). */
export const PHASES = {
  driveIn: [0.06, 0.24],
  spin: [0.27, 0.42],
  explode: [0.45, 0.62],
  // The car stays apart while the camera pulls far away: the whole scene
  // shrinks into a frame, blurs and fades into the red behind it.
  pullBack: [0.71, 0.9],
  wash: [0.7, 0.8],
  banner: [0.84, 1],
} as const

/** Eased progress of every phase at scroll offset t. */
export function phasesAt(t: number) {
  return {
    drive: easeOutCubic(segment(t, ...PHASES.driveIn)),
    spin: easeInOutCubic(segment(t, ...PHASES.spin)),
    explode: easeInOutCubic(segment(t, ...PHASES.explode)),
    // The camera dolly: eases away, then settles as the picture fades.
    pullBack: easeInOutCubic(segment(t, ...PHASES.pullBack)),
    wash: easeInOutCubic(segment(t, ...PHASES.wash)),
    banner: easeOutCubic(segment(t, ...PHASES.banner)),
  }
}
