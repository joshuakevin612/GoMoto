import { useSyncExternalStore } from 'react'
import type { Compare, Risk } from './risk'
import type { Screen } from './story'

/** What is selected. `shown*` follows once the new model has loaded and is on stage, so words and picture never disagree. */
export interface AppState {
  risk: Risk | null
  person: string
  shownPerson: string | null
  vehicle: string
  shownVehicle: string | null
  /** Which way the last arrow went: the new vehicle enters from that side. */
  direction: 1 | -1
  part: string | null
  state: string | null
  hover: string | null
  failed: string | null
  /** The opening warm-up is done and the cover can lift. */
  ready: boolean
  screen: Screen
  /** The Matrix: the state (or India), what is compared inside it, and which tile is being read. */
  place: string
  compare: Compare
  cell: [row: number, col: number] | null
}

let state: AppState = {
  risk: null, person: 'M|18-24', shownPerson: null, vehicle: 'hatchback', shownVehicle: null,
  direction: 1, part: null, state: null, hover: null, failed: null, ready: false, screen: 'people',
  place: 'India', compare: 'ageCar', cell: null,
}
const listeners = new Set<() => void>()

export const getApp = () => state
export function setApp(patch: Partial<AppState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
export function useApp<T>(pick: (s: AppState) => T): T {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => pick(state))
}
