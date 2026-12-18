// Aggregate access for the analytics pieces. Everything here reads public/analytics/agg.json,
// which holds only aggregates (that is also all the AI layer ever sees).

export const SKIES = ['clear', 'rain', 'flood', 'fog', 'hail', 'heat'] as const
export const TODS = ['day', 'dusk', 'night'] as const
export type Sky = (typeof SKIES)[number]
export type Tod = (typeof TODS)[number]
export type Metric = 'frequency' | 'severity' | 'cost'
export type Gender = 'M' | 'F'

export interface Agg {
  generated: string
  policies: number
  claims: number
  bands: string[]
  bodies: string[]
  polCount: Record<string, number>
  median: Record<string, number>
  people: Record<string, [number, number]>
  premium: Record<string, number>
  partCost: Record<string, Record<string, number>>
  bodyClaims: Record<string, number>
  stateApproved: Record<string, number>
  cityNight: Record<string, number>
  cityState: Record<string, string>
  topBody: Record<string, string>
}

export interface GeoState { name: string; centroid: [number, number]; rings: number[][] }

export async function loadAgg(): Promise<{ agg: Agg; geo: GeoState[] }> {
  const [a, g] = await Promise.all([fetch(`${import.meta.env.BASE_URL}analytics/agg.json`).then((r) => r.json()), fetch(`${import.meta.env.BASE_URL}analytics/india.json`).then((r) => r.json())])
  return { agg: a as Agg, geo: g.states as GeoState[] }
}

export const wk = (s: Sky) => (s === 'clear' ? 'all' : s)
export const tk = (t: Tod) => (t === 'day' ? 'all' : t)

export const BODY_LABEL: Record<string, string> = {
  mini: 'Mini (Alto-class)', hatchback: 'Hatchback', sedan: 'Sedan', suv: 'SUV', jeep: 'Jeep (Thar-class)', mpv: 'MPV', limo: 'Limousine', scooter: 'Scooter', motorcycle: 'Motorcycle',
}

// ---------- people ----------
export interface GroupStat { policies: number; claims: number; frequency: number; severity: number; cost: number }

export function groupStat(a: Agg, band: string, g: Gender): GroupStat {
  const pol = a.polCount[`${band}|${g}`] ?? 0
  const [claims, sum] = a.people[`${band}|${g}|all|all`] ?? [0, 0]
  return { policies: pol, claims, frequency: pol ? (100 * claims) / pol : 0, severity: a.median[`${band}|${g}`] ?? 0, cost: pol ? sum / pol : 0 }
}

/** Risk 0..1 of a band and gender, scaled across all groups for the metric. */
export function risk01(a: Agg, band: string, g: Gender, m: Metric): number {
  const pick = (s: GroupStat) => (m === 'frequency' ? s.frequency : m === 'severity' ? s.severity : s.cost)
  const all = a.bands.flatMap((b) => (['M', 'F'] as Gender[]).map((x) => groupStat(a, b, x))).filter((s) => s.policies >= 30).map(pick)
  const lo = Math.min(...all), hi = Math.max(...all)
  return hi <= lo ? 0 : Math.max(0, Math.min(1, (pick(groupStat(a, band, g)) - lo) / (hi - lo)))
}

/** How over-represented a group is among claims under a weather and time (1 = as expected). */
export function exposureIndex(a: Agg, band: string, g: Gender, sky: Sky, tod: Tod): number {
  const w = wk(sky), t = tk(tod)
  let total = 0
  for (const b of a.bands) for (const x of ['M', 'F']) total += a.people[`${b}|${x}|${w}|${t}`]?.[0] ?? 0
  const mine = a.people[`${band}|${g}|${w}|${t}`]?.[0] ?? 0
  const pol = a.polCount[`${band}|${g}`] ?? 0
  if (!total || !pol) return 1
  return mine / total / (pol / a.policies)
}

/** Per-figure risk (0..1) for the carousel under the current selection. */
export function peopleRisk(a: Agg, g: Gender, metric: Metric, sky: Sky, tod: Tod): number[] {
  if (sky === 'clear' && tod === 'day') return a.bands.map((b) => risk01(a, b, g, metric))
  const all: number[] = []
  for (const b of a.bands) for (const x of ['M', 'F'] as Gender[]) all.push(exposureIndex(a, b, x, sky, tod))
  const lo = Math.min(...all), hi = Math.max(...all)
  return a.bands.map((b) => (hi <= lo ? 0 : (exposureIndex(a, b, g, sky, tod) - lo) / (hi - lo)))
}

// ---------- cars ----------
export function claimCount(a: Agg, body: string, sky: Sky, tod: Tod): number { return a.bodyClaims[`${body}|${wk(sky)}|${tk(tod)}`] ?? 0 }

/** Share of claim cost per part. Thin slices are widened step by step so heat maps stay meaningful. */
export function partShare(a: Agg, body: string, sky: Sky, tod: Tod): { share: Record<string, number>; claims: number; widened: boolean } {
  let w = wk(sky), t = tk(tod), widened = false
  if ((a.bodyClaims[`${body}|${w}|${t}`] ?? 0) < 12) { t = 'all'; widened = true }
  if ((a.bodyClaims[`${body}|${w}|${t}`] ?? 0) < 12) { w = 'all'; widened = true }
  const cost = a.partCost[`${body}|${w}|${t}`] ?? {}
  const total = Object.values(cost).reduce((x, y) => x + y, 0)
  const share: Record<string, number> = {}
  for (const [k, v] of Object.entries(cost)) share[k] = total ? v / total : 0
  return { share, claims: a.bodyClaims[`${body}|${w}|${t}`] ?? 0, widened }
}

export const topBody = (a: Agg, key = 'all') => a.topBody[key] ?? 'hatchback'

// ---------- states ----------
/** Claims paid / premium. For one month the premium is a twelfth of the annual figure. 1.0 = full reservoir. */
export function stateLevel(a: Agg, state: string, month: number, sky: Sky, tod: Tod): number {
  const prem = a.premium[state] ?? 0
  if (!prem) return 0
  const paid = a.stateApproved[`${state}|${month}|${wk(sky)}|${tk(tod)}`] ?? 0
  return paid / (month < 0 ? prem : prem / 12)
}
export const statePaid = (a: Agg, state: string, month: number, sky: Sky, tod: Tod) => a.stateApproved[`${state}|${month}|${wk(sky)}|${tk(tod)}`] ?? 0

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function inr(v: number): string {
  if (v >= 1e7) return `INR ${(v / 1e7).toFixed(1)} crore`
  if (v >= 1e5) return `INR ${(v / 1e5).toFixed(1)} lakh`
  return `INR ${Math.round(v).toLocaleString('en-IN')}`
}

/** Spotlight colour for a 0..1 risk: green, amber, red. */
export function riskColor(t: number): [number, number, number] {
  const g: [number, number, number] = [0.12, 0.85, 0.5], am: [number, number, number] = [1, 0.72, 0.08], r: [number, number, number] = [1, 0.08, 0.1]
  const mix = (x: number[], y: number[], k: number) => x.map((v, i) => v + (y[i] - v) * k) as [number, number, number]
  return t < 0.5 ? mix(g, am, t * 2) : mix(am, r, (t - 0.5) * 2)
}

/** Thermal ramp for the car heat map: blue, cyan, green, yellow, orange, red, white-hot. */
export function thermal(t: number): [number, number, number] {
  const stops: [number, number, number][] = [[0.1, 0.2, 0.7], [0.05, 0.55, 0.95], [0.1, 0.8, 0.4], [1, 0.9, 0.1], [1, 0.45, 0.05], [0.95, 0.05, 0.05], [1, 0.8, 0.75]]
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1)
  const i = Math.min(Math.floor(x), stops.length - 2), f = x - i
  return stops[i].map((v, k) => v + (stops[i + 1][k] - v) * f) as [number, number, number]
}
