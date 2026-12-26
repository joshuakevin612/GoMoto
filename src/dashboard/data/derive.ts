// Views over the store's policies and claims for the Cars, Customers and
// Reports pages. Pure functions: pass in whatever the store holds.
import { BODIES, BODY_LABEL, carName, COVER_TYPES, HANDLERS, INCIDENT_TYPES, OPEN_STATUSES, TODAY, type Body, type Claim, type CoverType, type Customer, type IncidentType, type Policy, type PolicyStatus } from './mock'
import { fmtAadhaar } from '../../shared/india'

const DAY = 86_400_000
const yearAgo = TODAY.getTime() - 365 * DAY
const isLive = (s: PolicyStatus) => s === 'Active' || s === 'Expiring soon'

/** Whether a typed search is part of an Aadhaar number, with or without its spaces. */
export function matchesAadhaar(aadhaar: string, typed: string) {
  const d = typed.replace(/\s/g, '')
  return /^\d{2,12}$/.test(d) && aadhaar.includes(d)
}

function claimsByPolicy(claims: Claim[]) {
  const m = new Map<string, Claim[]>()
  for (const c of claims) {
    const xs = m.get(c.policyId)
    if (xs) xs.push(c)
    else m.set(c.policyId, [c])
  }
  return m
}

// ---------- cars ----------
export interface CarRow {
  plate: string
  body: Body
  name: string
  year: number
  owner: string
  aadhaar: string
  /** The car's latest policy. */
  policy: Policy
  claims: number
  paid: number
}

/** One row per plate, from its most recent policy; claims count across all its policies. */
export function carRows(policies: Policy[], claims: Claim[]): CarRow[] {
  const byPolicy = claimsByPolicy(claims)
  const rows = new Map<string, CarRow>()
  for (const p of policies) {
    const cs = byPolicy.get(p.id) ?? []
    const paid = cs.reduce((s, c) => s + (c.status === 'Paid' ? c.approved : 0), 0)
    const key = p.car.plate.toUpperCase()
    const latest = { plate: p.car.plate, body: p.car.body, name: carName(p.car), year: p.car.year, owner: p.holder, aadhaar: p.aadhaar, policy: p }
    const row = rows.get(key)
    if (!row) rows.set(key, { ...latest, claims: cs.length, paid })
    else {
      row.claims += cs.length
      row.paid += paid
      if (p.start > row.policy.start) Object.assign(row, latest)
    }
  }
  return [...rows.values()].sort((a, b) => b.policy.start.getTime() - a.policy.start.getTime())
}

// ---------- customers ----------
export interface CustomerRow extends Customer {
  policies: Policy[]
  live: number
  cars: number
  premium: number
  claims: number
  paid: number
  since: Date
}

/** One row per customer, keyed by Aadhaar number, with every policy they have held. */
export function customerRows(customers: Customer[], policies: Policy[], claims: Claim[]): CustomerRow[] {
  const byPolicy = claimsByPolicy(claims)
  const rows = new Map(customers.map((c): [string, CustomerRow] => [c.aadhaar, { ...c, policies: [], live: 0, cars: 0, premium: 0, claims: 0, paid: 0, since: TODAY }]))
  for (const p of policies) {
    const r = rows.get(p.aadhaar)
    if (!r) continue
    r.policies.push(p)
    if (isLive(p.status)) {
      r.live++
      r.premium += p.premium
    }
    if (p.start < r.since) r.since = p.start
    const cs = byPolicy.get(p.id) ?? []
    r.claims += cs.length
    r.paid += cs.reduce((s, c) => s + (c.status === 'Paid' ? c.approved : 0), 0)
  }
  for (const r of rows.values()) r.cars = new Set(r.policies.map((p) => p.car.plate.toUpperCase())).size
  return [...rows.values()].filter((r) => r.policies.length).sort((a, b) => b.premium - a.premium || a.name.localeCompare(b.name))
}

// ---------- reports ----------
/** Claims paid over premium written, for policies that started in the last 12 months. */
/** Claims paid in the last 12 months over premium written in them: the Overview's figure, split by group. */
function lossRatioBy<K extends string>(keys: readonly K[], keyOf: (p: Policy) => K, policies: Policy[], claims: Claim[]) {
  const byPolicy = claimsByPolicy(claims)
  const acc = new Map(keys.map((k) => [k, { premium: 0, paid: 0 }]))
  const recent = (d: Date | undefined) => !!d && d.getTime() > yearAgo && d <= TODAY
  for (const p of policies) {
    const a = acc.get(keyOf(p))!
    if (recent(p.start)) a.premium += p.premium
    for (const c of byPolicy.get(p.id) ?? []) if (recent(c.paidOn)) a.paid += c.approved
  }
  return keys.map((k) => ({ label: k, value: acc.get(k)!.premium ? acc.get(k)!.paid / acc.get(k)!.premium : 0 }))
}
export const lossRatioByCover = (p: Policy[], c: Claim[]) => lossRatioBy<CoverType>(COVER_TYPES, (x) => x.cover, p, c)
export const lossRatioByBody = (p: Policy[], c: Claim[]) => lossRatioBy<Body>(BODIES, (x) => x.car.body, p, c).map((r) => ({ ...r, label: BODY_LABEL[r.label] }))

export interface IncidentRow {
  incident: IncidentType
  count: number
  avgClaimed: number
  avgPaid: number
  rejected: number
}

/** Claims reported in the last 12 months, by what happened. */
export function incidentRows(claims: Claim[]): IncidentRow[] {
  return INCIDENT_TYPES.map((incident) => {
    const cs = claims.filter((c) => c.incident === incident && c.reported.getTime() > yearAgo)
    const paid = cs.filter((c) => c.status === 'Paid')
    const decided = cs.filter((c) => c.status === 'Paid' || c.status === 'Rejected' || c.status === 'Approved')
    return {
      incident,
      count: cs.length,
      avgClaimed: cs.length ? cs.reduce((s, c) => s + c.claimed, 0) / cs.length : 0,
      avgPaid: paid.length ? paid.reduce((s, c) => s + c.approved, 0) / paid.length : 0,
      rejected: decided.length ? cs.filter((c) => c.status === 'Rejected').length / decided.length : 0,
    }
  }).sort((a, b) => b.count - a.count)
}

export interface HandlerRow {
  handler: string
  open: number
  late: number
  paid12: number
  avgDaysToPay: number
}

/** Workload and speed per claims handler. "Late" means waiting more than `target` days. */
export function handlerRows(claims: Claim[], target: number): HandlerRow[] {
  const names = [...new Set([...HANDLERS, ...claims.map((c) => c.handler)])]
  return names
    .map((handler) => {
      const cs = claims.filter((c) => c.handler === handler)
      const open = cs.filter((c) => OPEN_STATUSES.includes(c.status))
      const paid = cs.filter((c) => c.paidOn && c.paidOn.getTime() > yearAgo)
      return {
        handler,
        open: open.length,
        late: open.filter((c) => (TODAY.getTime() - c.reported.getTime()) / DAY > target).length,
        paid12: paid.length,
        avgDaysToPay: paid.length ? paid.reduce((s, c) => s + (c.paidOn!.getTime() - c.reported.getTime()) / DAY, 0) / paid.length : 0,
      }
    })
    .filter((h) => h.open + h.paid12 > 0)
    .sort((a, b) => b.open - a.open)
}

// ---------- CSV ----------
const iso = (d?: Date) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')
const cell = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCsv = (header: string[], rows: (string | number)[][]) => [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')

export const policiesCsv = (ps: Policy[]) =>
  toCsv(
    ['Policy', 'Aadhaar', 'Policyholder', 'Body', 'Make', 'Model', 'Year', 'Plate', 'Cover', 'Annual premium', 'Start', 'End', 'Status'],
    ps.map((p) => [p.id, fmtAadhaar(p.aadhaar), p.holder, BODY_LABEL[p.car.body], p.car.make, p.car.model, p.car.year, p.car.plate, p.cover, p.premium, iso(p.start), iso(p.end), p.status]),
  )

export const claimsCsv = (cs: Claim[]) =>
  toCsv(
    ['Claim', 'Policy', 'Aadhaar', 'Policyholder', 'Car', 'Incident', 'Reported', 'Claimed', 'Settled', 'Paid on', 'Status', 'Handler'],
    cs.map((c) => [c.id, c.policyId, fmtAadhaar(c.aadhaar), c.holder, c.vehicle, c.incident, iso(c.reported), c.claimed, c.approved, iso(c.paidOn), c.status, c.handler]),
  )

export const customersCsv = (rs: CustomerRow[]) =>
  toCsv(
    ['Aadhaar', 'Name', 'Gender', 'Age', 'City', 'State', 'Cars', 'Policies on cover', 'Annual premium', 'Claims', 'Paid out', 'Customer since'],
    rs.map((r) => [fmtAadhaar(r.aadhaar), r.name, r.gender === 'M' ? 'Male' : 'Female', r.age, r.city, r.state, r.cars, r.live, r.premium, r.claims, r.paid, iso(r.since)]),
  )

/** Saves a CSV in the browser (nothing leaves the machine). */
export function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
