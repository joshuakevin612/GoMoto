import { useSyncExternalStore } from 'react'
import type { Agg, GeoState, Gender, Metric, Sky, Tod } from './data'

export type Mode = 'people' | 'car' | 'map'

export interface AppState {
  data: { agg: Agg; geo: GeoState[] } | null
  mode: Mode
  sky: Sky
  tod: Tod
  metric: Metric
  gender: Gender
  band: number        // selected age band index
  body: number        // selected vehicle index
  split: boolean
  month: number       // 0..11
  allYear: boolean
  autoplay: boolean
  state: string | null
}

export const VEHICLES = ['mini', 'hatchback', 'sedan', 'suv', 'jeep', 'mpv', 'limo', 'scooter', 'motorcycle'] as const

let s: AppState = {
  data: null, mode: 'people', sky: 'clear', tod: 'day', metric: 'frequency', gender: 'M', band: 0, body: 3, split: false,
  month: 6, allYear: false, autoplay: true, state: null,
}
const subs = new Set<() => void>()
export const getApp = () => s
export function setApp(patch: Partial<AppState>) {
  s = { ...s, ...patch }
  subs.forEach((f) => f())
}
export function useApp<T>(sel: (a: AppState) => T): T {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => sel(s))
}
