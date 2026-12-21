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
  scooter: 'Scooters', motorcycle: 'Motorcycles', cruiser: 'Cruiser bikes', entry: 'Entry cars', hatchback: 'Hatchbacks',
  sedan: 'Compact sedans', compact: 'Compact SUVs', suv: 'SUVs', mpv: 'People carriers', auto: 'Autorickshaws',
}
/** The model on stage for each type. */
export const VEHICLE_SHOWN: Record<string, string> = {
  scooter: 'an Ola-style electric scooter', motorcycle: 'a Bajaj Pulsar', cruiser: 'a Royal Enfield', entry: 'a Maruti Suzuki Alto K10',
  hatchback: 'a Suzuki WagonR', sedan: 'a Maruti Suzuki Dzire', compact: 'a Maruti Suzuki Brezza', suv: 'a Mahindra Scorpio-N',
  mpv: 'a Suzuki Ertiga', auto: 'a three-wheeler autorickshaw',
}
const PART: Record<string, string> = {
  bonnet: 'Bonnet', boot: 'Boot', rear_glass: 'Rear glass', side_mirrors: 'Side mirrors', fender_left: 'Left fender', fender_right: 'Right fender',
  door_left: 'Left doors', door_right: 'Right doors', undercarriage: 'Underbody', front_fork: 'Front fork', rear_cowl: 'Tail',
  front_panel: 'Front panel', rear_body: 'Rear body', side_panels: 'Side panels', fuel_tank: 'Fuel tank',
}
const SHORT: Record<string, string> = { 'Dadra and Nagar Haveli and Daman and Diu': 'Dadra, Daman and Diu', 'Jammu and Kashmir': 'Jammu & Kashmir' }
export const stateName = (id: string) => SHORT[id] ?? id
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

// ---------- the danger scale: green (cheap to cover), amber, red (a liability) ----------
export const SCALE = ['#2e9e58', '#a3bd3c', '#e8a531', '#d1352a']
const rgb = SCALE.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))
/** 0 = calm, 1 = worst. */
export function danger(x: number): string {
  const v = Math.min(1, Math.max(0, x)) * 3, i = Math.min(2, Math.floor(v)), k = v - i
  return `rgb(${rgb[i].map((c, q) => Math.round(c + (rgb[i + 1][q] - c) * k)).join(', ')})`
}
/** People and vehicles share a scale: ₹50 and under is green, ₹100 (break-even) amber, ₹140 and over red. */
export const rateDanger = (rate: number) => (rate - 50) / 90
/** States sit in a narrow band, so their scale runs from the lowest to the highest state. */
export const stateDanger = (rate: number, all: StateRisk[]) => {
  const lo = Math.min(...all.map((s) => s.rate)), hi = Math.max(...all.map((s) => s.rate))
  return (rate - lo) / (hi - lo)
}
