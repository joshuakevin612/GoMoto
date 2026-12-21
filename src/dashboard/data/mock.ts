// Generated demo data for the GoMoto dashboard. NOT real customers or policies.
// A seeded random generator keeps the seed identical on every load; dates are
// relative to today so the dashboard always looks current. The live, editable
// copy lives in ./store.tsx; this module holds the seed, the reference lists the
// forms use, and the pure calculations the Overview runs on whatever is in the store.

export type CoverType = 'Comprehensive' | 'Third-party, fire & theft' | 'Third-party only'
export type VehicleType = 'Car' | 'SUV' | 'Two-wheeler' | 'Commercial'
export type PolicyStatus = 'Upcoming' | 'Active' | 'Expiring soon' | 'Lapsed'
export type ClaimStatus = 'Open' | 'In review' | 'Approved' | 'Paid' | 'Rejected'
export type IncidentType = 'Collision' | 'Theft' | 'Windscreen' | 'Flood damage' | 'Fire' | 'Third-party liability'

export interface Policy {
  id: string
  holder: string
  vehicle: { type: VehicleType; make: string; model: string; year: number; plate: string }
  cover: CoverType
  premium: number
  start: Date
  end: Date
  status: PolicyStatus
}

export interface Claim {
  id: string
  policyId: string
  holder: string
  vehicle: string
  incident: IncidentType
  reported: Date
  claimed: number
  /** Settled amount; 0 until approved, and for rejected claims. */
  approved: number
  paidOn?: Date
  status: ClaimStatus
  handler: string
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
const rand = mulberry32(20261211)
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
// Names, plates and places are drawn from across India; first and last names are paired by region.
const PEOPLE: [string[], string[], string[]][] = [
  // [first names, surnames, plate prefixes with their RTO numbers]
  [['Aarav', 'Rohan', 'Vikram', 'Ananya', 'Priya', 'Neha', 'Rahul', 'Pooja', 'Amit', 'Sneha'], ['Sharma', 'Verma', 'Gupta', 'Agarwal', 'Singh', 'Chauhan'], ['DL 3C', 'DL 8S', 'UP 16', 'UP 32', 'HR 26', 'RJ 14']],
  [['Aditya', 'Sanket', 'Omkar', 'Shruti', 'Rutuja', 'Tejas', 'Kavya', 'Yash', 'Isha', 'Pranav'], ['Patil', 'Deshmukh', 'Kulkarni', 'Joshi', 'Shah', 'Patel', 'Mehta'], ['MH 12', 'MH 02', 'MH 14', 'GJ 01', 'GJ 05']],
  [['Karthik', 'Divya', 'Arjun', 'Lakshmi', 'Siddharth', 'Meera', 'Vignesh', 'Keerthana', 'Harish', 'Anjali'], ['Iyer', 'Reddy', 'Nair', 'Menon', 'Rao', 'Krishnan', 'Pillai'], ['TN 09', 'TN 22', 'KA 03', 'KA 51', 'TS 09', 'KL 07', 'AP 39']],
  [['Arnab', 'Sourav', 'Riya', 'Debjani', 'Ankit', 'Puja', 'Subhajit', 'Tanya', 'Rakesh', 'Mousumi'], ['Banerjee', 'Das', 'Ghosh', 'Mukherjee', 'Sahu', 'Kumar', 'Bora'], ['WB 02', 'WB 74', 'OD 02', 'BR 01', 'AS 01', 'JH 01']],
  [['Gurpreet', 'Harleen', 'Manpreet', 'Jaspreet', 'Arshdeep', 'Simran'], ['Gill', 'Sandhu', 'Dhillon', 'Kaur', 'Grewal'], ['PB 10', 'PB 65', 'CH 01']],
]
export const HANDLERS = ['A. Iyer', 'R. Khanna', 'S. Fernandes', 'M. Qureshi', 'P. Bhattacharya']

export const VEHICLES: Record<VehicleType, [string, string[]][]> = {
  Car: [['Maruti Suzuki', ['Swift', 'Baleno', 'Dzire', 'WagonR', 'Alto K10']], ['Hyundai', ['i20', 'Verna', 'Grand i10 Nios']], ['Tata', ['Tiago', 'Altroz', 'Tigor EV']], ['Honda', ['City', 'Amaze']]],
  SUV: [['Mahindra', ['Scorpio-N', 'XUV700', 'Thar', 'XUV 3XO']], ['Tata', ['Nexon', 'Punch', 'Harrier']], ['Hyundai', ['Creta', 'Venue']], ['Maruti Suzuki', ['Brezza', 'Ertiga', 'Grand Vitara']], ['Kia', ['Seltos', 'Sonet']], ['Toyota', ['Innova Crysta', 'Fortuner']]],
  'Two-wheeler': [['Honda', ['Activa 6G', 'Shine 125']], ['Hero', ['Splendor Plus', 'HF Deluxe']], ['TVS', ['Jupiter', 'Apache RTR 160']], ['Bajaj', ['Pulsar 150', 'Platina']], ['Royal Enfield', ['Classic 350', 'Hunter 350']], ['Ola', ['S1 Pro']]],
  Commercial: [['Tata', ['Ace Gold', 'Intra V30']], ['Mahindra', ['Bolero Pickup', 'Supro']], ['Maruti Suzuki', ['Eeco Cargo']], ['Bajaj', ['RE Compact']]],
}

const BASE_PREMIUM: Record<VehicleType, number> = { Car: 14500, SUV: 23500, 'Two-wheeler': 2100, Commercial: 19000 }
const COVER_FACTOR: Record<CoverType, number> = { Comprehensive: 1, 'Third-party, fire & theft': 0.62, 'Third-party only': 0.38 }
const INCIDENT_COST: Record<IncidentType, [number, number]> = {
  Collision: [18000, 260000],
  Theft: [90000, 900000],
  Windscreen: [6000, 32000],
  'Flood damage': [45000, 420000],
  Fire: [120000, 700000],
  'Third-party liability': [30000, 480000],
}

export const VEHICLE_TYPES = Object.keys(VEHICLES) as VehicleType[]
export const COVER_TYPES = Object.keys(COVER_FACTOR) as CoverType[]
export const INCIDENT_TYPES = Object.keys(INCIDENT_COST) as IncidentType[]

/** The standard annual premium for a vehicle and cover, before any adjustment. */
export function quotePremium(type: VehicleType, cover: CoverType, year: number) {
  return Math.round((BASE_PREMIUM[type] * COVER_FACTOR[cover] * 1.18 * (1 + (year - 2014) * 0.02)) / 10) * 10
}

/** Status follows from the dates, so it is never stored by hand. */
export function policyStatus(start: Date, end: Date, today = TODAY): PolicyStatus {
  if (start > today) return 'Upcoming'
  const left = (end.getTime() - today.getTime()) / DAY
  return left < 0 ? 'Lapsed' : left <= 30 ? 'Expiring soon' : 'Active'
}

export const addYear = (d: Date) => addMonths(d, 12)

// ---------- policies ----------
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'
const plate = (prefix: string) => `${prefix} ${pick([...LETTERS])}${pick([...LETTERS])} ${String(Math.floor(between(1, 9999))).padStart(4, '0')}`

export const SEED_POLICIES: Policy[] = (() => {
  const out: Policy[] = []
  for (let i = 0; i < 2300; i++) {
    // Business is growing: recent start dates are more likely.
    const ago = Math.floor(Math.pow(rand(), 1.12) * 1095)
    const start = daysAgo(ago)
    const end = addMonths(start, 12)
    const type = weighted<VehicleType>([['Car', 36], ['SUV', 22], ['Two-wheeler', 34], ['Commercial', 8]])
    const [firsts, lasts, prefixes] = weighted(PEOPLE.map((r, k): [typeof r, number] => [r, [34, 24, 26, 11, 5][k]]))
    const [make, models] = pick(VEHICLES[type])
    const cover = weighted<CoverType>([['Comprehensive', 62], ['Third-party, fire & theft', 24], ['Third-party only', 14]])
    const year = Math.floor(between(2014, 2027))
    const premium = Math.round(BASE_PREMIUM[type] * COVER_FACTOR[cover] * between(0.8, 1.35) * (1 + (year - 2014) * 0.02))
    out.push({
      id: `GM-P-${String(100000 + i)}`,
      holder: `${pick(firsts)} ${pick(lasts)}`,
      vehicle: { type, make, model: pick(models), year, plate: plate(pick(prefixes)) },
      cover,
      premium,
      start,
      end,
      status: policyStatus(start, end),
    })
  }
  return out.sort((a, b) => b.start.getTime() - a.start.getTime())
})()

// ---------- claims ----------
export const SEED_CLAIMS: Claim[] = (() => {
  const out: Claim[] = []
  let n = 0
  for (const p of SEED_POLICIES) {
    if (rand() > 0.17) continue
    const termDays = Math.min((TODAY.getTime() - p.start.getTime()) / DAY, 365)
    if (termDays < 3) continue
    const reported = new Date(p.start.getTime() + Math.floor(between(1, termDays)) * DAY)
    const incident =
      p.cover === 'Third-party only'
        ? 'Third-party liability'
        : weighted<IncidentType>([['Collision', 45], ['Windscreen', 20], ['Third-party liability', 14], ['Theft', 9], ['Flood damage', 8], ['Fire', 4]])
    const [lo, hi] = INCIDENT_COST[incident]
    const claimed = Math.round((between(lo, hi) * (p.vehicle.type === 'Two-wheeler' ? 0.28 : 0.38)) / 100) * 100
    const age = (TODAY.getTime() - reported.getTime()) / DAY

    let status: ClaimStatus
    if (age < 7) status = 'Open'
    else if (age < 25) status = weighted<ClaimStatus>([['In review', 70], ['Open', 15], ['Approved', 15]])
    else if (age < 45) status = weighted<ClaimStatus>([['Approved', 40], ['Paid', 35], ['In review', 15], ['Rejected', 10]])
    else status = weighted<ClaimStatus>([['Paid', 86], ['Rejected', 14]])

    const approved = status === 'Approved' || status === 'Paid' ? Math.round(claimed * between(0.7, 1)) : 0
    const paidOn = status === 'Paid' ? new Date(Math.min(reported.getTime() + between(18, 45) * DAY, TODAY.getTime())) : undefined
    out.push({
      id: `GM-C-${String(50000 + n++)}`,
      policyId: p.id,
      holder: p.holder,
      vehicle: `${p.vehicle.make} ${p.vehicle.model}`,
      incident,
      reported,
      claimed,
      approved,
      paidOn,
      status,
      handler: pick(HANDLERS),
    })
  }
  return out.sort((a, b) => b.reported.getTime() - a.reported.getTime())
})()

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

export const claimsByStatus = (claims: Claim[]) =>
  CLAIM_STATUSES.map((status) => ({
    label: status,
    value: claims.filter((c) => c.status === status && inWindow(c.reported, 365, 0)).length,
  }))

export const activeByVehicle = (policies: Policy[]) =>
  VEHICLE_TYPES.map((type) => ({
    label: type,
    value: policies.filter((p) => p.status !== 'Lapsed' && p.status !== 'Upcoming' && p.vehicle.type === type).length,
  })).sort((a, b) => b.value - a.value)

export const daysSince = (d: Date) => Math.round((TODAY.getTime() - d.getTime()) / DAY)
