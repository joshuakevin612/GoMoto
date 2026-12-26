// Generated demo data for the GoMoto dashboard. NOT real customers or policies.
//
// Everything hangs off the customer. A customer IS their Aadhaar number; a policy carries that number and
// the one car it covers; a claim carries its policy number. One customer, any number of cars and policies.
//
// A seeded random generator keeps the seed identical on every load; dates are relative to today so the
// dashboard always looks current. The live, editable copy lives in ./store.tsx; this module holds the seed,
// the reference lists the forms use, and the pure calculations the Overview runs on whatever is in the store.
import { BODIES, BODY_LABEL, BODY_SHARE, CARS, CITIES, COST_FACTOR, depreciation, nameFor, OD_RATE, plateFor, sampleAadhaar, STATES, tpPremium, type Body, type Gender } from '../../shared/india'

export { BODIES, BODY_LABEL, CARS, type Body, type Gender }

export type CoverType = 'Comprehensive' | 'Third-party, fire & theft' | 'Third-party only'
export type PolicyStatus = 'Upcoming' | 'Active' | 'Expiring soon' | 'Lapsed'
export type ClaimStatus = 'Open' | 'In review' | 'Approved' | 'Paid' | 'Rejected'
export type IncidentType = 'Collision' | 'Theft' | 'Windscreen' | 'Flood damage' | 'Fire' | 'Third-party liability'

export interface Customer {
  /** The customer id: 12 digits, no spaces. */
  aadhaar: string
  name: string
  gender: Gender
  age: number
  city: string
  state: string
}

export interface Car { body: Body; make: string; model: string; year: number; plate: string }

/** What is stored for a policy: whose it is, and the car it covers. */
export interface PolicyRecord {
  id: string
  aadhaar: string
  car: Car
  cover: CoverType
  premium: number
  start: Date
  end: Date
  status: PolicyStatus
}
/** A policy with its customer's name looked up, as the pages show it. */
export interface Policy extends PolicyRecord { holder: string }

/** What is stored for a claim: the policy it was made on, and what happened. */
export interface ClaimRecord {
  id: string
  policyId: string
  incident: IncidentType
  reported: Date
  claimed: number
  /** Settled amount; 0 until approved, and for rejected claims. */
  approved: number
  paidOn?: Date
  status: ClaimStatus
  handler: string
}
/** A claim with its customer and car looked up through the policy. */
export interface Claim extends ClaimRecord { aadhaar: string; holder: string; vehicle: string }

export interface Records { customers: Customer[]; policies: PolicyRecord[]; claims: ClaimRecord[] }

export const carName = (c: Car) => `${c.make} ${c.model}`

/** Follows the links: customer to policy to claim. */
export function join({ customers, policies, claims }: Records): { policies: Policy[]; claims: Claim[] } {
  const who = new Map(customers.map((c) => [c.aadhaar, c.name]))
  const joined = policies.map((p) => ({ ...p, holder: who.get(p.aadhaar) ?? 'Unknown customer' }))
  const byId = new Map(joined.map((p) => [p.id, p]))
  return {
    policies: joined,
    claims: claims.map((c) => {
      const p = byId.get(c.policyId)
      return { ...c, aadhaar: p?.aadhaar ?? '', holder: p?.holder ?? 'Unknown customer', vehicle: p ? carName(p.car) : 'Unknown car' }
    }),
  }
}

// ---------- seeded randomness ----------
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261226)
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]
const between = (a: number, b: number) => a + rand() * (b - a)
const weighted = <T,>(pairs: [T, number][]) => {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0)
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v
  return pairs[pairs.length - 1][0]
}

const DAY = 86_400_000
export const TODAY = (() => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
})()
const daysAgo = (n: number) => new Date(TODAY.getTime() - n * DAY)
const addMonths = (d: Date, n: number) => {
  const x = new Date(d)
  x.setMonth(x.getMonth() + n)
  return x
}

// ---------- reference lists ----------
export const HANDLERS = ['A. Iyer', 'R. Khanna', 'S. Fernandes', 'M. Qureshi', 'P. Bhattacharya']

/** Makes and their models, for the policy form. */
export const MAKES = [...new Set(CARS.map((c) => c.make))]
export const modelsOf = (make: string) => CARS.filter((c) => c.make.toLowerCase() === make.trim().toLowerCase())
export const findCar = (make: string, model: string) => modelsOf(make).find((c) => c.model.toLowerCase() === model.trim().toLowerCase())
export const LOCATIONS = CITIES.map(([state, city]) => ({ city, state })).sort((a, b) => a.city.localeCompare(b.city))

/** How often a car of each kind claims in a year, tuned so the book runs near a realistic Indian motor loss ratio (about 75%). */
const CLAIM_RATE: Record<Body, number> = { entry: 0.125, hatchback: 0.125, sedan: 0.13, compact: 0.12, suv: 0.115, mpv: 0.13 }
/** Third-party payouts are capped and mostly small; the cheaper covers see smaller claims on average. */
const COVER_SIZE: Record<CoverType, number> = { Comprehensive: 1, 'Third-party, fire & theft': 0.8, 'Third-party only': 0.36 }
/** Repairs in the sample run at this share of the ranges below. */
const CLAIM_SCALE = 0.62
const INCIDENT_COST: Record<IncidentType, [number, number]> = {
  Collision: [18000, 260000],
  Theft: [90000, 900000],
  Windscreen: [6000, 32000],
  'Flood damage': [45000, 420000],
  Fire: [120000, 700000],
  'Third-party liability': [30000, 480000],
}

export const COVER_TYPES = Object.keys(COVER_SIZE) as CoverType[]
export const INCIDENT_TYPES = Object.keys(INCIDENT_COST) as IncidentType[]

/** The standard annual premium for a car and cover, before any adjustment. */
export function quotePremium(make: string, model: string, cover: CoverType, year: number) {
  const c = findCar(make, model)
  if (!c) return null
  const age = Math.max(0, TODAY.getFullYear() - year)
  const own = c.price * 100_000 * (1 - depreciation(age)) * OD_RATE[c.body]
  const fuel = c.fuels[0]
  const base = cover === 'Third-party only' ? 0 : cover === 'Comprehensive' ? own : own * 0.45
  return Math.round(((base + tpPremium(c.cc, fuel) + 330) * 1.18) / 10) * 10
}

/** Status follows from the dates, so it is never stored by hand. */
export function policyStatus(start: Date, end: Date, today = TODAY): PolicyStatus {
  if (start > today) return 'Upcoming'
  const left = (end.getTime() - today.getTime()) / DAY
  return left < 0 ? 'Lapsed' : left <= 30 ? 'Expiring soon' : 'Active'
}

export const addYear = (d: Date) => addMonths(d, 12)

// ---------- the seed: customers, then the cars they own, then each car's run of yearly policies, then claims ----------
export const SEED: Records = (() => {
  const customers: Customer[] = [], policies: PolicyRecord[] = [], claims: ClaimRecord[] = []
  const taken = new Set<string>()
  const cityShare = new Map<string, number>()
  for (const [state, , , , w] of CITIES) cityShare.set(state, (cityShare.get(state) ?? 0) + w)
  const places = CITIES.map((c): [typeof c, number] => [c, (STATES[c[0]][0] * c[4]) / cityShare.get(c[0])!])

  for (let i = 0; i < 1150; i++) {
    const [state, city, rto, tier, , , region] = weighted(places)
    const gender = weighted<Gender>([['M', 66], ['F', 34]])
    const age = Math.floor(weighted<[number, number]>([[[21, 30], 26], [[30, 45], 40], [[45, 60], 24], [[60, 82], 10]]).reduce((a, b) => between(a, b)))
    let aadhaar = sampleAadhaar(rand)
    while (taken.has(aadhaar)) aadhaar = sampleAadhaar(rand)
    taken.add(aadhaar)
    customers.push({ aadhaar, name: nameFor(rand, gender, age, region), gender, age, city, state })

    const cars = weighted([[1, 64], [2, 26], [3, 8], [4, 2]])
    for (let k = 0; k < cars; k++) {
      const body = weighted(BODIES.map((b): [Body, number] => [b, BODY_SHARE[b]]))
      const c = weighted(CARS.filter((x) => x.body === body).map((x): [typeof x, number] => [x, x.popularity]))
      const year = Math.floor(TODAY.getFullYear() - Math.pow(rand(), 1.4) * 12)
      const plate = plateFor(rand, rto, year, tier === 1)
      const cover = weighted<CoverType>([['Comprehensive', 68], ['Third-party, fire & theft', 18], ['Third-party only', 14]])
      // The same car renews year after year, until someone lets it lapse.
      for (let start = daysAgo(Math.floor(Math.pow(rand(), 0.8) * 1095)); start <= TODAY; start = addMonths(start, 12)) {
        const end = addMonths(start, 12)
        policies.push({
          id: '', aadhaar, car: { body, make: c.make, model: c.model, year, plate }, cover,
          premium: Math.round((quotePremium(c.make, c.model, cover, year)! * between(0.85, 1.2)) / 10) * 10,
          start, end, status: policyStatus(start, end),
        })
        if (rand() > 0.84) break
      }
    }
  }
  // Numbered in the order they were written.
  policies.sort((a, b) => a.start.getTime() - b.start.getTime()).forEach((p, i) => (p.id = `GM-P-${100000 + i}`))

  for (const p of policies) {
    const termDays = Math.min((TODAY.getTime() - p.start.getTime()) / DAY, 365)
    if (termDays < 3 || rand() > CLAIM_RATE[p.car.body] * (termDays / 365)) continue
    const reported = new Date(p.start.getTime() + Math.floor(between(1, termDays)) * DAY)
    const incident = pickIncident(p.cover, rand)
    const claimed = sizeOf(incident, p, rand)
    const age = (TODAY.getTime() - reported.getTime()) / DAY

    let status: ClaimStatus
    if (age < 7) status = 'Open'
    else if (age < 25) status = weighted<ClaimStatus>([['In review', 70], ['Open', 15], ['Approved', 15]])
    else if (age < 45) status = weighted<ClaimStatus>([['Approved', 40], ['Paid', 35], ['In review', 15], ['Rejected', 10]])
    else status = weighted<ClaimStatus>([['Paid', 86], ['Rejected', 14]])

    const approved = status === 'Approved' || status === 'Paid' ? Math.round(claimed * between(0.7, 1)) : 0
    const paidOn = status === 'Paid' ? new Date(Math.min(reported.getTime() + between(18, 45) * DAY, TODAY.getTime())) : undefined
    claims.push({ id: '', policyId: p.id, incident, reported, claimed, approved, paidOn, status, handler: pick(HANDLERS) })
  }
  claims.sort((a, b) => a.reported.getTime() - b.reported.getTime()).forEach((c, i) => (c.id = `GM-C-${50000 + i}`))
  return { customers, policies: policies.reverse(), claims: claims.reverse() }
})()

function pickIncident(cover: CoverType, r: () => number): IncidentType {
  if (cover === 'Third-party only') return 'Third-party liability'
  const w: [IncidentType, number][] = [['Collision', 45], ['Windscreen', 20], ['Third-party liability', 14], ['Theft', 9], ['Flood damage', 8], ['Fire', 4]]
  let x = r() * 100
  for (const [k, n] of w) if ((x -= n) < 0) return k
  return 'Collision'
}
function sizeOf(incident: IncidentType, p: PolicyRecord, r: () => number) {
  const [lo, hi] = INCIDENT_COST[incident]
  return Math.max(1500, Math.round(((lo + r() * (hi - lo)) * CLAIM_SCALE * COST_FACTOR[p.car.body] * COVER_SIZE[p.cover]) / 100) * 100)
}

// ---------- aggregates (pure: pass in whatever the store holds) ----------
const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`

/** Last 12 completed months (the current, partial month is left out): premium written vs claims paid. */
export function monthly(policies: Policy[], claims: Claim[]) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(TODAY.getFullYear(), TODAY.getMonth() - 12 + i, 1)
    return { key: monthKey(d), date: d, premium: 0, claimsPaid: 0 }
  })
  const byKey = new Map(months.map((m) => [m.key, m]))
  for (const p of policies) {
    const m = byKey.get(monthKey(p.start))
    if (m) m.premium += p.premium
  }
  for (const c of claims) {
    if (!c.paidOn) continue
    const m = byKey.get(monthKey(c.paidOn))
    if (m) m.claimsPaid += c.approved
  }
  return months
}

function sumWhere<T>(xs: T[], f: (x: T) => number, keep: (x: T) => boolean) {
  return xs.reduce((s, x) => (keep(x) ? s + f(x) : s), 0)
}
const inWindow = (d: Date | undefined, fromDaysAgo: number, toDaysAgo: number) =>
  !!d && d.getTime() > daysAgo(fromDaysAgo).getTime() && d.getTime() <= daysAgo(toDaysAgo).getTime()

export const OPEN_STATUSES: ClaimStatus[] = ['Open', 'In review', 'Approved']

export function kpis(policies: Policy[], claims: Claim[]) {
  const live = (p: Policy, at: Date) => p.start <= at && p.end > at
  const activeNow = policies.filter((p) => live(p, TODAY)).length
  const active30 = policies.filter((p) => live(p, daysAgo(30))).length

  const gwp = sumWhere(policies, (p) => p.premium, (p) => inWindow(p.start, 365, 0))
  const gwpPrior = sumWhere(policies, (p) => p.premium, (p) => inWindow(p.start, 730, 365))

  const open = claims.filter((c) => OPEN_STATUSES.includes(c.status))
  const openValue = open.reduce((s, c) => s + (c.approved || c.claimed), 0)

  const paid12 = sumWhere(claims, (c) => c.approved, (c) => inWindow(c.paidOn, 365, 0))
  const paidPrior = sumWhere(claims, (c) => c.approved, (c) => inWindow(c.paidOn, 730, 365))

  return {
    activeNow,
    activeDelta: activeNow - active30,
    gwp,
    gwpChange: gwpPrior ? gwp / gwpPrior - 1 : 0,
    openClaims: open.length,
    openValue,
    lossRatio: gwp ? paid12 / gwp : 0,
    lossRatioPrior: gwpPrior ? paidPrior / gwpPrior : 0,
  }
}

export const CLAIM_STATUSES: ClaimStatus[] = ['Open', 'In review', 'Approved', 'Paid', 'Rejected']
export const POLICY_STATUSES: PolicyStatus[] = ['Upcoming', 'Active', 'Expiring soon', 'Lapsed']

export const daysSince = (d: Date) => Math.round((TODAY.getTime() - d.getTime()) / DAY)

/**
 * A claim as it would arrive today on one of the policies on cover, for the Dashboard's live demo.
 * Uses Math.random, not the seeded generator, so the seed stays the same however long the page is open.
 */
export function freshClaim(p: Policy, id: string): ClaimRecord {
  const incident = pickIncident(p.cover, Math.random)
  return {
    id, policyId: p.id, incident, reported: new Date(), claimed: sizeOf(incident, p, Math.random), approved: 0, status: 'Open',
    handler: HANDLERS[Math.floor(Math.random() * HANDLERS.length)],
  }
}
