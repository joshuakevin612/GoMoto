// The Matrix: choose a state, then compare age, gender and car inside it. This file is the arithmetic both halves
// share: the page's words and labels (MatrixScreen.tsx) and the landscape itself (scene/Terrain.tsx).
import { BANDS, VEHICLE_NAME, type Cell, type Compare, type Matrix } from './risk'

export const INDIA = 'India'
export const COMPARES: [Compare, string][] = [['ageCar', 'Age and car'], ['genderCar', 'Gender and car'], ['ageGender', 'Age and gender']]

/** Rows run from the back of the landscape to the front, costliest kind first, so the high ground never hides the low. */
export const shapeOf = (compare: Compare): [rows: number, cols: number] => (compare === 'ageCar' ? [6, BANDS.length] : compare === 'genderCar' ? [2, 6] : [2, BANDS.length])
export const cellAt = (m: Matrix, place: string, compare: Compare, r: number, c: number): Cell =>
  compare === 'genderCar' ? m.places[place].genderCar[c * 2 + r] : m.places[place][compare][r * BANDS.length + c]

const SHORT: Record<string, string> = { entry: 'Entry', hatchback: 'Hatchback', sedan: 'Sedan', compact: 'Compact', suv: 'SUV', mpv: 'MPV' }
export function labelsOf(m: Matrix, compare: Compare, small: boolean): { rows: string[]; cols: string[] } {
  const cars = m.cars.map((c) => (small ? SHORT[c] : VEHICLE_NAME[c])), genders = ['Men', 'Women']
  const ages = BANDS.map((b) => (small ? `${b.split('-')[0]}+` : b.replace('-', ' to ')))
  return { rows: compare === 'ageCar' ? cars : genders, cols: compare === 'genderCar' ? cars : ages }
}
/** "Women aged 25 to 34", "Men in sedans". */
export function describe(m: Matrix, compare: Compare, r: number, c: number) {
  const car = (i: number) => VEHICLE_NAME[m.cars[i]].replace(/^(Entry|Hatch|Sedan|Compact)/, (x) => x.toLowerCase()), who = r ? 'Women' : 'Men'
  if (compare === 'genderCar') return `${who} in ${car(c)}`
  const age = BANDS[c].replace('-', ' to ')
  return compare === 'ageCar' ? `Drivers aged ${age} in ${car(r)}` : `${who} aged ${age}`
}
/** The costliest tile and the cheapest. */
export function extremes(m: Matrix, place: string, compare: Compare) {
  const [nr, nc] = shapeOf(compare)
  let dear = [0, 0, -1], cheap = [0, 0, Infinity]
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
    const rate = cellAt(m, place, compare, r, c)[0]
    if (rate > dear[2]) dear = [r, c, rate]
    if (rate < cheap[2]) cheap = [r, c, rate]
  }
  return { dear: [dear[0], dear[1]] as [number, number], cheap: [cheap[0], cheap[1]] as [number, number] }
}

/** Height goes by ratio, from ₹30 at the floor: ₹60 to ₹120 climbs as far as ₹120 to ₹240. */
export const RANGE = [30, 250] as const
export const shareOf = (rate: number) => Math.log(rate / RANGE[0]) / Math.log(RANGE[1] / RANGE[0])
