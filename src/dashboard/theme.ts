import { useSyncExternalStore } from 'react'

/** Night (the Analytics stage, the default) or light. Remembered on this device. */
export type Theme = 'night' | 'light'
const KEY = 'gomoto:theme'
const listeners = new Set<() => void>()

function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'night'
  } catch {
    return 'night'
  }
}
let theme: Theme = read()

export function setTheme(next: Theme) {
  theme = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* private mode: the choice lasts for this visit */
  }
  listeners.forEach((l) => l())
}

export function useTheme() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => theme,
  )
}

/**
 * Chart colours. Recharts writes these into SVG attributes, where CSS variables are not reliable,
 * so they mirror the tokens in index.css by hand: change both together. Premium is the Lamp accent,
 * claims the risk red, so the two lines differ in lightness as well as hue.
 */
const VIZ_NIGHT = {
  surface: '#111e21',
  ink: '#eef1ec',
  inkMuted: '#a9b8b6',
  grid: '#1a292c',
  axis: '#3a4d51',
  premium: '#f2c98a',
  claims: '#e5675b',
  bar: '#5d7376',
  good: '#7fd39c',
  bad: '#f0796d',
}
const VIZ_LIGHT: typeof VIZ_NIGHT = {
  surface: '#ffffff',
  ink: '#1a1a1c',
  inkMuted: '#5f5f66',
  grid: '#eeede9',
  axis: '#c9c8c2',
  premium: '#b7791f',
  claims: '#c2392d',
  bar: '#3d3d43',
  good: '#18632d',
  bad: '#912018',
}
export type Viz = typeof VIZ_NIGHT
export const useViz = (): Viz => (useTheme() === 'light' ? VIZ_LIGHT : VIZ_NIGHT)
