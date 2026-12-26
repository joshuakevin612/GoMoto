// Generates GoMoto's Indian car-insurance dataset. Deterministic (seeded).
// NOT real customers, policies or claims: names, Aadhaar numbers, plates and amounts are made up, but the
// mix of cars, places and risks follows published Indian patterns (see TRENDS below).
//
//   node scripts/generate-data.mjs [--people 48000] [--out data]
//
// Everything hangs off the customer, who is their Aadhaar number:
//   people.csv    aadhaar, who they are, where they live
//   policies.csv  policy_id, aadhaar -> the car on that policy, its cover and premium
//   claims.csv    claim_id, policy_id -> what happened and what it cost
//   claim_parts.csv  claim_id -> the parts it hit
// Cars, places, names and plates come from src/shared/india.ts, which the dashboard uses too.
//
// TRENDS this follows, roughly:
// - Cars only, from India's own makers. Hatchbacks and compact SUVs lead; SUVs sell best in the hills and Punjab.
// - About one customer in four insures more than one car.
// - Cars per state follow registrations: UP, Maharashtra, Tamil Nadu, Gujarat and Karnataka lead.
// - Accident frequency is highest in Tamil Nadu, Madhya Pradesh and Kerala; crashes are most severe
//   in the hills (Uttarakhand, Himachal, J&K, Ladakh, the North East) and in UP and Bihar.
// - Young men and the very old claim most; older drivers' crashes cost more.
// - Monsoon flooding in Mumbai, Kerala, Assam and Bihar; north-east monsoon floods in Chennai;
//   cyclones on the Odisha and Andhra coasts in October and November; winter fog across the north;
//   snow in Kashmir, Ladakh and Himachal; spring hail in Punjab, Haryana, MP and Vidarbha.
// - Theft is worst in Delhi NCR, and of popular models (Swift, WagonR, Dzire, Scorpio-N, Brezza).
// - EV repairs cost more.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BODIES, BODY_SHARE, CARS, CITIES, COST_FACTOR, depreciation as DEP, nameFor, OD_RATE, plateFor, sampleAadhaar, STATES, tpPremium } from '../src/shared/india.ts'

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []))
const N_PEOPLE = Number(args.people ?? 48000)
const OUT = args.out ?? 'data'
/** Weekly claim hazard before multipliers. */
const BASE_HAZARD = Number(args.hazard ?? 0.0046)

// ---------- seeded randomness ----------
function mulberry32(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261226)
const pick = (xs) => xs[Math.floor(rand() * xs.length)]
const between = (a, b) => a + rand() * (b - a)
const weighted = (pairs) => {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0)
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v
  return pairs[pairs.length - 1][0]
}
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const round10 = (n) => Math.round(n / 10) * 10

// ---------- dates (day numbers, UTC) ----------
const DAY = 86_400_000
const TODAY = Date.UTC(2026, 11, 15) / DAY // fixed so the data never shifts between runs
const iso = (d) => new Date(d * DAY).toISOString().slice(0, 10)
const monthOf = (d) => new Date(d * DAY).getUTCMonth()
const addYear = (d) => {
  const x = new Date(d * DAY)
  x.setUTCFullYear(x.getUTCFullYear() + 1)
  return Math.round(x.getTime() / DAY)
}

const HANDLERS = ['Priya Nair', 'Rahul Deshmukh', 'Anjali Verma', 'Vikram Reddy', 'Sunita Banerjee', 'Amit Joshi', 'Gurpreet Kaur', 'Tenzing Bhutia']

const AGE_BANDS = [[18, 24, '18-24', 11], [25, 34, '25-34', 28], [35, 44, '35-44', 24], [45, 54, '45-54', 17], [55, 64, '55-64', 11], [65, 74, '65-74', 6], [75, 79, '75-79', 1.6], [80, 90, '80-90', 1.4]]
const bandOf = (age) => AGE_BANDS.find(([lo, hi]) => age >= lo && age <= hi)[2]
function sampleAge() {
  const [lo, hi] = weighted(AGE_BANDS.map((b) => [b, b[3]]))
  return lo + Math.floor(Math.pow(rand(), 1.25) * (hi - lo + 1)) // within a band, later ages are rarer
}

// ---------- places ----------
const STATE_CITY_W = {}
for (const c of CITIES) STATE_CITY_W[c[0]] = (STATE_CITY_W[c[0]] ?? 0) + c[4]
const city = (c) => ({ state: c[0], name: c[1], rto: c[2], tier: c[3], tags: c[5], region: c[6], theft: c[7], freq: STATES[c[0]][1], sev: STATES[c[0]][2] })
const CITY_WEIGHTED = CITIES.map((c) => [city(c), (STATES[c[0]][0] * c[4]) / STATE_CITY_W[c[0]]])
for (const s of Object.keys(STATES)) if (!STATE_CITY_W[s]) throw new Error(`no city for ${s}`)

// ---------- weather (static climatology by city tags and month; 0 = Jan) ----------
function weatherDist(tags, m) {
  const w = { rain: 0, flood: 0, fog: 0, hail: 0, heat: 0, cyclone: 0, landslide: 0, snow: 0 }
  const has = (t) => tags.includes(t)
  const sw = m >= 5 && m <= 8
  const ne = m >= 9 && m <= 11
  if (has('sw') || has('swHeavy')) {
    if (sw) {
      const peak = m === 6 ? 1.4 : m === 7 ? 1.2 : 1
      w.rain += (has('swHeavy') ? 0.35 : 0.3) * peak
      w.flood += (has('swHeavy') ? 0.12 : 0.04) * peak
    } else w.rain += 0.03
  }
  if (has('ne') || has('neHeavy')) {
    if (ne) {
      const peak = m === 10 ? 1.3 : 1
      w.rain += (has('neHeavy') ? 0.35 : 0.28) * peak
      w.flood += (has('neHeavy') ? 0.18 : 0.05) * peak
    } else w.rain += 0.03
  }
  if (has('cycE') && (m === 9 || m === 10)) w.cyclone += 0.07
  if (has('cycE') && m === 4) w.cyclone += 0.03
  if (has('cycW') && (m === 4 || m === 5)) w.cyclone += 0.05
  if (has('hill') && (m === 6 || m === 7)) w.landslide += 0.08
  if (has('snow')) w.snow += m === 0 ? 0.35 : m === 11 || m === 1 ? 0.22 : m === 2 ? 0.06 : 0
  if (has('fog')) w.fog += m === 11 || m === 0 ? 0.3 : m === 10 || m === 1 ? 0.08 : 0
  if (has('hail')) w.hail += m >= 2 && m <= 4 ? 0.07 : 0
  if (has('heat')) w.heat += m >= 3 && m <= 5 ? 0.35 : m === 2 ? 0.15 : 0
  const sum = Object.values(w).reduce((a, b) => a + b, 0)
  return [['clear', Math.max(0.05, 1 - sum)], ...Object.entries(w)].filter(([, p]) => p > 0)
}

/** Higher = lower ground clearance, so more exposed to waterlogging. */
const LOW_CLEARANCE = { entry: 1, hatchback: 0.95, sedan: 1, compact: 0.55, suv: 0.3, mpv: 0.6 }
/** How often a car of this kind has an incident it claims for, relative to a hatchback. */
const BODY_FREQ = { entry: 0.92, hatchback: 1, sedan: 1, compact: 0.98, suv: 1.02, mpv: 1.1 }

/** `other` is the kind of car the person already has, for a second policy. */
function pickCar(age, gender, c, other) {
  const young = age < 26, old = age >= 60
  const body = weighted(BODIES.map((b) => {
    let x = BODY_SHARE[b]
    if (young) x *= { entry: 1.4, hatchback: 1.4, sedan: 0.6, suv: 0.7, mpv: 0.3 }[b] ?? 1
    if (old) x *= { entry: 1.4, sedan: 1.6, mpv: 1.3, suv: 0.6 }[b] ?? 1
    if (gender === 'F') x *= { hatchback: 1.3, entry: 1.2, suv: 0.6, mpv: 0.8 }[b] ?? 1
    if (c.tier === 1) x *= { sedan: 1.2, suv: 1.2, compact: 1.15, entry: 0.85 }[b] ?? 1
    if (c.tier === 3) x *= { suv: 1.7, sedan: 0.6 }[b] ?? 1
    if (c.tags.includes('hill')) x *= { suv: 1.7, sedan: 0.7 }[b] ?? 1
    if (c.region === 'punjab') x *= { suv: 1.4 }[b] ?? 1
    // A second car is usually of another kind: a small one for the city next to the family's big one.
    if (other === b) x *= 0.35
    return [b, x]
  }))
  const m = weighted(CARS.filter((x) => x.body === body).map((x) => [x, x.popularity]))
  // EVs are rarer outside the big cities.
  let fuel = pick(m.fuels)
  if (fuel === 'EV' && rand() < (c.tier > 1 ? 0.75 : 0.35)) fuel = m.fuels.find((f) => f !== 'EV')
  return { body, make: m.make, model: m.model, fuel, price: m.price * 100000 * (fuel === 'EV' ? 1.35 : 1), cc: m.cc }
}

// ---------- claims model ----------
const AGE_F = (age, g) => {
  if (age <= 24) return g === 'M' ? 2.0 : 1.45
  if (age <= 34) return g === 'M' ? 1.1 : 0.95
  if (age <= 54) return 0.8
  if (age <= 64) return 0.88
  if (age <= 74) return 1.08
  if (age <= 79) return 1.45
  return g === 'M' ? 2.1 : 1.65 // 80-90: the second hump
}
const NCB_F = { 0: 1.35, 20: 1.1, 25: 1.0, 35: 0.85, 45: 0.7, 50: 0.6 }
const INCIDENT_BASE = { // [lo, hi] INR before factors
  FRONT: [15000, 180000], REAR: [12000, 140000], SIDE: [12000, 110000], SCRAPE: [3000, 30000], THEFT: [15000, 60000],
  FLOOD: [25000, 400000], HAIL: [20000, 150000], FIRE: [40000, 600000], GLASS: [5000, 45000], TPL: [20000, 700000], STORM: [15000, 220000],
}
const INCIDENT_LABEL = { FRONT: 'Front collision', REAR: 'Rear-end collision', SIDE: 'Side impact', SCRAPE: 'Parking scrape', THEFT: 'Theft', FLOOD: 'Flood damage', HAIL: 'Hail damage', FIRE: 'Fire', GLASS: 'Glass damage', TPL: 'Third-party liability', STORM: 'Storm or falling tree' }
const KIND_BY_WEATHER = {
  clear: { FRONT: 24, REAR: 20, SIDE: 12, SCRAPE: 16, THEFT: 6, GLASS: 8, TPL: 10, FIRE: 2 },
  rain: { FRONT: 28, REAR: 24, SIDE: 12, SCRAPE: 6, THEFT: 3, GLASS: 5, TPL: 10, FIRE: 1, FLOOD: 9, STORM: 2 },
  flood: { FLOOD: 78, FRONT: 6, REAR: 6, TPL: 4, SIDE: 3, THEFT: 1, STORM: 2 },
  fog: { FRONT: 30, REAR: 38, SIDE: 10, TPL: 12, SCRAPE: 4, GLASS: 2, FIRE: 1, THEFT: 3 },
  hail: { HAIL: 72, GLASS: 12, FRONT: 5, REAR: 5, SCRAPE: 2, TPL: 4 },
  heat: { FIRE: 20, GLASS: 10, FRONT: 20, REAR: 18, SCRAPE: 12, TPL: 10, THEFT: 4, SIDE: 6 },
  cyclone: { FLOOD: 45, STORM: 45, GLASS: 6, TPL: 2, FRONT: 2 },
  landslide: { STORM: 35, FRONT: 25, SIDE: 20, TPL: 12, FLOOD: 8 },
  snow: { FRONT: 30, REAR: 25, SIDE: 25, TPL: 12, GLASS: 5, SCRAPE: 3 },
}
const WEATHER_HAZARD = { clear: 1, rain: 1.45, fog: 1.7, heat: 1.05, cyclone: 2.6, landslide: 1.9, snow: 1.8 }
const HOURS = {
  traffic: [1, 0.6, 0.5, 0.4, 0.5, 1, 2, 4, 6, 5, 3.5, 3, 3, 3, 3, 3.5, 4.5, 6, 6.5, 5.5, 4, 3, 2.2, 1.5],
  rear: [1.4, 1, 0.8, 0.7, 0.8, 1.2, 2, 4, 6, 5, 3.5, 3, 3, 3, 3, 3.5, 4.5, 6, 7, 7, 6.5, 5.5, 4, 2.5],
  theft: [5, 6, 6, 5, 4, 2, 1, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 4.5],
  fog: [1, 1, 1, 1.5, 2, 4, 6, 6, 5, 3, 2, 1, 1, 1, 1, 1, 1, 1.5, 2, 3, 4, 4.5, 4, 2],
  day: [0.2, 0.1, 0.1, 0.1, 0.2, 0.5, 1, 2, 4, 5, 5, 5, 5, 5, 5, 5, 5, 4, 3, 1.5, 1, 0.6, 0.4, 0.3],
  flat: Array(24).fill(1),
  fire: [0.5, 0.4, 0.4, 0.4, 0.5, 0.8, 1, 1.4, 2, 2.6, 3, 3.4, 3.6, 3.6, 3.4, 3, 2.6, 2.2, 1.8, 1.4, 1.2, 1, 0.8, 0.6],
}
const hourFor = (kind, weather) => {
  const p = kind === 'THEFT' ? HOURS.theft : kind === 'REAR' ? (weather === 'fog' ? HOURS.fog : HOURS.rear) : weather === 'fog' ? HOURS.fog : kind === 'GLASS' || kind === 'SCRAPE' ? HOURS.day : kind === 'FIRE' ? HOURS.fire : ['FLOOD', 'HAIL', 'STORM'].includes(kind) ? HOURS.flat : HOURS.traffic
  return weighted(p.map((w, h) => [h, w]))
}
const timeOfDay = (h) => (h >= 20 || h < 5 ? 'night' : h >= 18 || h === 5 ? 'dusk' : 'day')

// Part ids match the names of the model's pieces (scripts/vehicle-parts.mjs).
const CAR_PARTS = {
  FRONT: { front_bumper: 30, bonnet: 18, headlights: 14, grille: 8, fender_left: 8, fender_right: 8, engine: 6, windscreen: 4, wheels: 4 },
  REAR: { rear_bumper: 38, boot: 22, tail_lights: 16, rear_glass: 8, undercarriage: 8, wheels: 4, fender_left: 2, fender_right: 2 },
  SIDE: { door_left: 22, door_right: 22, fender_left: 14, fender_right: 14, side_mirrors: 12, wheels: 8, undercarriage: 4, roof: 4 },
  SCRAPE: { front_bumper: 20, rear_bumper: 20, door_left: 16, door_right: 16, side_mirrors: 14, fender_left: 7, fender_right: 7 },
  THEFT: { wheels: 25, headlights: 15, interior: 30, side_mirrors: 8, engine: 17, tail_lights: 5 },
  FLOOD: { engine: 36, interior: 30, undercarriage: 14, wheels: 6, boot: 6, door_left: 4, door_right: 4 },
  HAIL: { roof: 34, bonnet: 24, windscreen: 14, boot: 10, door_left: 4, door_right: 4, rear_glass: 6, headlights: 2, side_mirrors: 2 },
  FIRE: { engine: 38, bonnet: 14, interior: 26, headlights: 6, front_bumper: 6, undercarriage: 10 },
  GLASS: { windscreen: 80, rear_glass: 14, side_mirrors: 6 },
  TPL: { front_bumper: 34, bonnet: 16, headlights: 12, grille: 8, fender_left: 8, fender_right: 8, windscreen: 6, wheels: 8 },
  STORM: { roof: 30, windscreen: 22, bonnet: 20, boot: 8, side_mirrors: 6, door_left: 7, door_right: 7 },
}
function partBreakdown(kind, body, claimed) {
  const table = { ...CAR_PARTS[kind] }
  if (kind === 'HAIL' && ['suv', 'mpv', 'compact'].includes(body) && table.roof) table.roof *= 1.35
  if (kind === 'FLOOD' && LOW_CLEARANCE[body] >= 0.9) {
    if (table.engine) table.engine *= 1.25
    if (table.interior) table.interior *= 1.2
  }
  if (kind === 'FLOOD' && body === 'suv' && table.undercarriage) table.undercarriage *= 0.5
  if (body === 'sedan' && table.boot) table.boot *= 1.15
  let entries = Object.entries(table)
  const k = kind === 'GLASS' ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 4)
  const chosen = []
  // Hail always hits the roof on a car, so the roof share reflects body type, not luck.
  if (kind === 'HAIL' && table.roof) {
    chosen.push('roof')
    entries = entries.filter(([q]) => q !== 'roof')
  }
  while (chosen.length < k && entries.length) {
    const [p] = weighted(entries.map((e) => [e, e[1]]))
    chosen.push(p)
    entries = entries.filter(([q]) => q !== p)
  }
  const parts = chosen.map((p) => [p, table[p] * between(0.6, 1.4)])
  const total = parts.reduce((s, [, w]) => s + w, 0)
  return parts.map(([p, w]) => [p, round10((claimed * w) / total)])
}

// Most-stolen models, by city. Delhi NCR is the national hotspot.
const NCR = ['Delhi', 'Gurugram', 'Noida', 'Ghaziabad', 'Faridabad']
const HOT_MODELS = new Set(['Swift', 'WagonR', 'Dzire', 'Brezza', 'Scorpio-N'])

// ---------- build people, policies and claims ----------
const MONTH_START_W = [0.9, 0.9, 1.5, 1.1, 0.9, 0.9, 0.9, 0.9, 1.0, 1.25, 1.25, 1.0] // March year-end and the festive season
function sampleStartDay() {
  for (;;) {
    const ago = Math.floor(Math.pow(rand(), 1.1) * 1095)
    const d = TODAY - ago
    if (rand() * 1.5 < MONTH_START_W[monthOf(d)]) return d
  }
}
const ncbFor = () => weighted([[0, 22], [20, 16], [25, 14], [35, 14], [45, 14], [50, 20]])
const people = []
const policies = []
const claims = []
const claimParts = []
let claimSeq = 0

function insure(person, c, v) {
  const body = v.body
  const { age, gender } = person
  const start = sampleStartDay()
  const end = addYear(start)
  const year = clamp(2026 - Math.floor(Math.pow(rand(), 1.4) * 14), 2012, 2026)
  const vAgeAtStart = Math.max(0, new Date(start * DAY).getUTCFullYear() - year + 0.3)
  const idv = Math.round((v.price * (1 - DEP(vAgeAtStart))) / 500) * 500
  // Older cars are often kept on the legal minimum.
  const tpOnly = vAgeAtStart > 7 ? 0.28 : 0.1
  const cover = weighted([['Comprehensive', 1 - tpOnly - 0.05], ['Third-party only', tpOnly], ['Own damage only', 0.05]])
  const ncb = cover === 'Third-party only' ? 0 : ncbFor()
  const parking = rand() < (c.tier === 1 ? 0.3 : 0.45) ? 'Garage' : 'Street'
  const typical = 8500
  const km = Math.round(clamp(Math.exp(Math.log(typical) + (rand() + rand() + rand() - 1.5) * 0.9), 1500, 60000) / 100) * 100
  const channel = weighted([['Agent', 30], ['Online', 20], ['Aggregator', 24], ['Dealer', 26]])
  const addons = []
  if (cover !== 'Third-party only') {
    if (rand() < (vAgeAtStart < 5 ? 0.55 : 0.15)) addons.push('Zero depreciation')
    if (rand() < 0.3) addons.push('Engine protect')
    if (rand() < 0.35) addons.push('Roadside assistance')
    if (rand() < 0.2) addons.push('Consumables')
    if (rand() < 0.12) addons.push('Return to invoice')
  }
  const od = cover === 'Third-party only' ? 0 : idv * OD_RATE[body] * (c.tier === 1 ? 1.1 : 1) * (v.fuel === 'EV' ? 1.1 : 1) * (1 - ncb / 100)
  const tp = cover === 'Own damage only' ? 0 : tpPremium(v.cc, v.fuel)
  const pa = rand() < (0.4) ? 330 : 0 // compulsory personal-accident cover for the owner-driver
  const premium = Math.round(((od * (1 + addons.length * 0.06) + tp + pa) * 1.18) / 10) * 10

  const policy = {
    id: `GM-P-${100000 + policies.length}`, aadhaar: person.aadhaar, person, city: c.name,
    plate: plateFor(rand, c.rto, year, c.tier === 1), body, make: v.make, model: v.model, fuel: v.fuel, year, idv, cover, addons: addons.join('|'), ncb, parking, km, channel, premium, start, end,
  }
  policies.push(policy)

  // Weekly hazard walk across the elapsed part of the term.
  const hFixed =
    BASE_HAZARD * BODY_FREQ[body] * AGE_F(age, gender) * c.freq * (NCB_F[ncb] ?? 1) * (parking === 'Street' ? 1.2 : 0.8) * Math.pow(km / typical, 0.45) * (c.tier === 1 ? 1.08 : 0.95) *
    (cover === 'Third-party only' ? 0.22 : 1)
  const last_ = Math.min(end, TODAY)
  for (let s = start; s < last_; s += 7) {
    const m = monthOf(s)
    const weather = weighted(weatherDist(c.tags, m))
    const wh = weather === 'flood' ? 1.2 + 3.5 * LOW_CLEARANCE[body] : weather === 'hail' ? 1 + 1.5 * (parking === 'Street' ? 1 : 0.2) : WEATHER_HAZARD[weather]
    if (rand() >= hFixed * wh) continue
    const day = Math.min(s + Math.floor(rand() * 7), last_)

    // What happened.
    let kind
    if (cover === 'Third-party only') kind = 'TPL'
    else {
      const w = { ...KIND_BY_WEATHER[weather] }
      if (cover === 'Own damage only') delete w.TPL
      if (w.THEFT) {
        w.THEFT *= c.theft * (parking === 'Street' ? 1.4 : 0.7)
        if (HOT_MODELS.has(v.model)) w.THEFT *= NCR.includes(c.name) ? 4 : 1.6
      }
      if (w.HAIL && parking === 'Garage') w.HAIL *= 0.3
      kind = weighted(Object.entries(w))
    }

    // How much.
    const [lo, hi] = INCIDENT_BASE[kind]
    let claimed = Math.exp(Math.log(lo) + Math.pow(rand(), kind === 'TPL' ? 2.4 : 1.5) * Math.log(hi / lo)) * (kind === 'TPL' ? 1 : COST_FACTOR[body])
    if (kind === 'TPL') claimed *= c.sev // court awards: bodily injury dominates
    else claimed *= Math.sqrt(c.sev)
    if (kind === 'THEFT' && rand() < 0.18) claimed = idv * between(0.8, 0.95) // total theft
    if (v.fuel === 'EV') claimed *= 1.4 // EV repairs cost more
    if (age >= 80) claimed *= 1.7
    else if (age >= 75) claimed *= 1.5
    else if (age <= 24 && gender === 'M') claimed *= 1.1
    if (2026 - year > 10) claimed *= 0.8
    if (kind === 'HAIL' && ['suv', 'mpv', 'compact'].includes(body)) claimed *= 1.2
    // Old diesel SUVs in Chennai suffer expensive flood engine damage.
    if (kind === 'FLOOD' && body === 'suv' && v.fuel === 'Diesel' && 2026 - year >= 8 && c.name === 'Chennai') claimed *= 1.8
    claimed = round10(kind === 'TPL' ? Math.min(claimed, 1500000) : Math.min(claimed, idv))

    const hour = hourFor(kind, weather)
    const garage = kind === 'THEFT' || kind === 'TPL' ? 'Reimbursement' : rand() < 0.7 ? 'Cashless' : 'Reimbursement'
    const delay = kind === 'THEFT' ? Math.floor(between(0, 2)) : Math.floor(Math.pow(rand(), 2.2) * 12)
    const reported = Math.min(day + delay, TODAY)
    const daysToSettle = kind === 'THEFT' ? Math.round(between(40, 90)) : kind === 'TPL' ? Math.round(between(60, 240)) : garage === 'Cashless' ? Math.round(between(7, 24)) : Math.round(between(18, 50))
    const age_ = TODAY - reported
    const rejP = 0.06 + (delay > 7 ? 0.08 : 0) + (garage === 'Reimbursement' ? 0.03 : 0)
    let status
    if (rand() < rejP && age_ > 10) status = 'Rejected'
    else if (reported + daysToSettle <= TODAY) status = 'Paid'
    else if (age_ < 5) status = 'Open'
    else status = age_ < daysToSettle * 0.6 ? 'In review' : 'Approved'
    const ratio = kind === 'TPL' ? between(0.85, 1) : addons.includes('Zero depreciation') ? between(0.92, 1) : between(0.72, 0.95)
    const approved = status === 'Paid' || status === 'Approved' ? round10(claimed * ratio) : 0
    const paidOn = status === 'Paid' ? reported + daysToSettle : ''
    const id = `GM-C-${50000 + claimSeq++}`
    claims.push({
      id, policyId: policy.id, policy, city: c.name, fuel: v.fuel,
      incident: INCIDENT_LABEL[kind], kind, weather, hour, tod: timeOfDay(hour), reported, claimed, approved, status, garage, days: status === 'Paid' ? daysToSettle : '',
      handler: pick(HANDLERS), paidOn, month: monthOf(day),
    })
    for (const [part, cost] of partBreakdown(kind, body, claimed)) claimParts.push({ id, part, cost })
  }
}

const taken = new Set()
function newAadhaar() {
  let a
  do a = sampleAadhaar(rand)
  while (taken.has(a))
  taken.add(a)
  return a
}
for (let i = 0; i < N_PEOPLE; i++) {
  const gender = rand() < 0.68 ? 'M' : 'F'
  const age = sampleAge()
  const c = weighted(CITY_WEIGHTED)
  const region = rand() < 0.88 ? c.region : pick(['north', 'west', 'south', 'east'])
  const person = { aadhaar: newAadhaar(), name: nameFor(rand, gender, age, region), gender, age, ageBand: bandOf(age), state: c.state, city: c.name, tier: c.tier }
  people.push(person)
  // One customer, any number of cars: about one in four insures a second, a few a third or fourth.
  const cars = weighted([[1, 75], [2, 19], [3, 4.8], [4, 1.2]])
  for (let k = 0, had; k < cars; k++) {
    const v = pickCar(age, gender, c, had)
    insure(person, c, v)
    had = v.body
  }
}

// ---------- write ----------
const esc = (v) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csv = (head, rows) => [head.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n') + '\n'
mkdirSync(OUT, { recursive: true })
const owned = new Map()
for (const p of policies) owned.set(p.aadhaar, (owned.get(p.aadhaar) ?? 0) + 1)
writeFileSync(
  join(OUT, 'people.csv'),
  csv(['aadhaar', 'name', 'gender', 'age', 'age_band', 'state', 'city', 'tier', 'policies'], people.map((p) => [p.aadhaar, p.name, p.gender, p.age, p.ageBand, p.state, p.city, p.tier, owned.get(p.aadhaar)])),
)
writeFileSync(
  join(OUT, 'policies.csv'),
  csv(
    ['policy_id', 'aadhaar', 'plate', 'body_type', 'make', 'model', 'fuel', 'car_year', 'idv', 'cover', 'addons', 'ncb_pct', 'parking', 'annual_km', 'channel', 'premium', 'start', 'end'],
    policies.map((p) => [p.id, p.aadhaar, p.plate, p.body, p.make, p.model, p.fuel, p.year, p.idv, p.cover, p.addons, p.ncb, p.parking, p.km, p.channel, p.premium, iso(p.start), iso(p.end)]),
  ),
)
writeFileSync(
  join(OUT, 'claims.csv'),
  csv(
    ['claim_id', 'policy_id', 'incident', 'weather', 'hour', 'time_of_day', 'reported', 'claimed', 'approved', 'status', 'garage', 'days_to_settle', 'handler', 'paid_on'],
    claims.map((c) => [c.id, c.policyId, c.incident, c.weather, c.hour, c.tod, iso(c.reported), c.claimed, c.approved, c.status, c.garage, c.days, c.handler, c.paidOn === '' ? '' : iso(c.paidOn)]),
  ),
)
writeFileSync(join(OUT, 'claim_parts.csv'), csv(['claim_id', 'part', 'cost'], claimParts.map((p) => [p.id, p.part, p.cost])))
writeFileSync(join(OUT, 'meta.json'), JSON.stringify({ generated: 'seeded (20261226)', today: iso(TODAY), people: people.length, policies: policies.length, claims: claims.length, claimParts: claimParts.length }, null, 2))

// ---------- summary: do the patterns show up? ----------
const pct = (x) => `${(x * 100).toFixed(1)}%`
const inr = (x) => `₹${Math.round(x).toLocaleString('en-IN')}`
const paidOf = (rows) => rows.reduce((s, c) => s + c.approved, 0)
const rateOf = (ps, cs) => Math.round((100 * paidOf(cs)) / ps.reduce((s, p) => s + p.premium, 0))
console.log(`people ${people.length}, policies ${policies.length}, claims ${claims.length} (${pct(claims.length / policies.length)} of policies), part rows ${claimParts.length}`)
console.log(`customers with 2+ cars: ${pct([...owned.values()].filter((n) => n > 1).length / people.length)}, overall rate ${rateOf(policies, claims)}`)
const by = (key) => {
  const g = {}
  for (const p of policies) (g[key(p)] ??= { p: [], c: [] }).p.push(p)
  const pol = new Map(policies.map((p) => [p.id, p]))
  for (const c of claims) g[key(pol.get(c.policyId))].c.push(c)
  return Object.entries(g).map(([k, v]) => [k, v.p.length, v.c.length, rateOf(v.p, v.c)]).sort((a, b) => b[3] - a[3])
}
const show = (title, rows) => console.log(`\n${title}\n` + rows.map(([k, n, c, r]) => `  ${k.padEnd(28)} ${String(n).padStart(6)} policies ${String(c).padStart(5)} claims  rate ${r}`).join('\n'))
show('By car type', by((p) => p.body))
show('By person', by((p) => `${p.person.gender} ${p.person.ageBand}`))
show('By state', by((p) => p.person.state))
const share = (rows, pred) => rows.filter(pred).length / Math.max(1, rows.length)
const chennai = claims.filter((c) => c.city === 'Chennai')
console.log(`\nChennai flood share of claims: Oct-Dec ${pct(share(chennai.filter((c) => c.month >= 9), (c) => c.kind === 'FLOOD'))} vs Jan-Sep ${pct(share(chennai.filter((c) => c.month < 9), (c) => c.kind === 'FLOOD'))}`)
const avg = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length)
console.log(`EV vs non-EV average claim: ${inr(avg(claims.filter((c) => c.fuel === 'EV').map((c) => c.claimed)))} vs ${inr(avg(claims.filter((c) => c.fuel !== 'EV').map((c) => c.claimed)))}`)
const ncrTheft = claims.filter((c) => NCR.includes(c.city) && c.kind === 'THEFT')
console.log(`NCR theft: ${ncrTheft.length} claims, ${pct(share(ncrTheft, (c) => c.tod === 'night'))} at night, ${pct(ncrTheft.length / Math.max(1, claims.filter((c) => c.kind === 'THEFT').length))} of all thefts`)
console.log(`Hill-state average claim vs rest: ${inr(avg(claims.filter((c) => STATES[c.policy.person.state][2] >= 1.3).map((c) => c.claimed)))} vs ${inr(avg(claims.filter((c) => STATES[c.policy.person.state][2] < 1.3).map((c) => c.claimed)))}`)
console.log(`Body mix: ${BODIES.map((b) => `${b} ${pct(policies.filter((p) => p.body === b).length / policies.length)}`).join(', ')}`)
