// The Analytics page has one measure: claims paid for every ₹100 of premium ("rate").
// The numbers come from public/analytics/risk.json, built by scripts/build-risk.mjs.

export interface Group { id: string; rate: number; claims: number; policies: number; average: number; enough: boolean }
export interface PersonRisk extends Group { gender: 'M' | 'F'; band: string }
export interface VehicleRisk extends Group { parts: { part: string; claims: number; share: number; cost: number }[] }
export interface StateRisk extends Group { month: string; months: number[]; weather: string | null; weatherShare: number; vehicle: string | null }
export interface Risk { policies: number; claims: number; rate: number; people: PersonRisk[]; vehicles: VehicleRisk[]; states: StateRisk[] }

export const asset = (path: string) => `${import.meta.env.BASE_URL}analytics/${path}`

export async function loadRisk(): Promise<Risk> {
  const r = await fetch(asset('risk.json'))
  if (!r.ok) throw new Error(`risk.json: ${r.status}`)
  return r.json()
}

export const BANDS = ['18-24', '25-34', '35-44', '45-54', '55-64', '65-74', '75-79', '80-90']
export const modelOf = (p: PersonRisk) => `${p.gender}${BANDS.indexOf(p.band)}`
export const personName = (p: PersonRisk) => `${p.gender === 'M' ? 'Men' : 'Women'} aged ${p.band.replace('-', ' to ')}`

export const VEHICLE_NAME: Record<string, string> = {
  scooter: 'Scooters', motorcycle: 'Motorcycles', mini: 'City cars', hatchback: 'Hatchbacks', sedan: 'Sedans',
  suv: 'SUVs', jeep: 'Off-roaders', mpv: 'Vans', limo: 'Limousines',
}
const PART: Record<string, string> = {
  bonnet: 'Bonnet', boot: 'Boot', rear_glass: 'Rear glass', side_mirrors: 'Side mirrors', fender_left: 'Left fender', fender_right: 'Right fender',
  door_left: 'Left doors', door_right: 'Right doors', undercarriage: 'Underbody', front_fork: 'Front fork', rear_cowl: 'Tail',
}
export const partName = (id: string) => PART[id] ?? (id[0].toUpperCase() + id.slice(1)).replace(/_/g, ' ')

const count = (n: number) => n.toLocaleString('en-IN')
export const rupees = (n: number) => `₹${count(n)}`

/** What the rate means for the insurer, in one sentence. */
export function verdict(g: Group, average: number): string {
  if (!g.enough) return `Based on only ${count(g.claims)} claims, so treat it as a rough figure.`
  const diff = g.rate - 100
  if (diff >= 5) return `GoMoto loses ₹${diff} on every ₹100 it collects from them.`
  if (Math.abs(diff) < 5) return 'GoMoto only just breaks even on them.'
  if (g.rate > average + 8) return `They cover their own cost, but run above the ₹${average} average.`
  if (g.rate < average - 8) return `They cost well under the ₹${average} average.`
  return `That is close to the ₹${average} average.`
}

// ---------- the danger scale: slate, stone, ochre, red ----------
export const SCALE = ['#7896a0', '#cbc3ad', '#e0a038', '#c92a1c']
const rgb = SCALE.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))
/** 0 = calm, 1 = worst. */
export function danger(x: number): string {
  const v = Math.min(1, Math.max(0, x)) * 3, i = Math.min(2, Math.floor(v)), k = v - i
  return `rgb(${rgb[i].map((c, q) => Math.round(c + (rgb[i + 1][q] - c) * k)).join(', ')})`
}
/** People and vehicles share a scale: ₹50 is calm, ₹190 and over is the worst. */
export const rateDanger = (rate: number) => (rate - 50) / 140
/** States sit in a narrow band, so their scale runs from the lowest to the highest state. */
export const stateDanger = (rate: number, all: StateRisk[]) => {
  const lo = Math.min(...all.map((s) => s.rate)), hi = Math.max(...all.map((s) => s.rate))
  return (rate - lo) / (hi - lo)
}
