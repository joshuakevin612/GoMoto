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

