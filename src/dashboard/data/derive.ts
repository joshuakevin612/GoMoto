// Views over the store's policies and claims for the Vehicles, Customers and
// Reports pages. Pure functions: pass in whatever the store holds.
import { COVER_TYPES, HANDLERS, INCIDENT_TYPES, OPEN_STATUSES, TODAY, VEHICLE_TYPES, type Claim, type CoverType, type IncidentType, type Policy, type PolicyStatus, type VehicleType } from './mock'

const DAY = 86_400_000
const yearAgo = TODAY.getTime() - 365 * DAY
const isLive = (s: PolicyStatus) => s === 'Active' || s === 'Expiring soon'

function claimsByPolicy(claims: Claim[]) {
  const m = new Map<string, Claim[]>()
  for (const c of claims) {
    const xs = m.get(c.policyId)
    if (xs) xs.push(c)
    else m.set(c.policyId, [c])
  }
  return m
}

// ---------- vehicles ----------
export interface VehicleRow {
  plate: string
  type: VehicleType
  name: string
  year: number
  owner: string
  /** The vehicle's latest policy. */
  policy: Policy
  claims: number
  paid: number
}

/** One row per plate, from its most recent policy; claims count across all its policies. */
export function vehicleRows(policies: Policy[], claims: Claim[]): VehicleRow[] {
  const byPolicy = claimsByPolicy(claims)
  const rows = new Map<string, VehicleRow>()
  for (const p of policies) {
    const cs = byPolicy.get(p.id) ?? []
    const paid = cs.reduce((s, c) => s + (c.status === 'Paid' ? c.approved : 0), 0)
    const key = p.vehicle.plate.toUpperCase()
    const row = rows.get(key)
    if (!row) {
      rows.set(key, { plate: p.vehicle.plate, type: p.vehicle.type, name: `${p.vehicle.make} ${p.vehicle.model}`, year: p.vehicle.year, owner: p.holder, policy: p, claims: cs.length, paid })
    } else {
      row.claims += cs.length
      row.paid += paid
      if (p.start > row.policy.start) Object.assign(row, { owner: p.holder, policy: p, name: `${p.vehicle.make} ${p.vehicle.model}`, year: p.vehicle.year, type: p.vehicle.type })
    }
  }
  return [...rows.values()].sort((a, b) => b.policy.start.getTime() - a.policy.start.getTime())
}

export function vehicleStats(rows: VehicleRow[]) {
  const live = rows.filter((r) => isLive(r.policy.status))
  const age = live.length ? live.reduce((s, r) => s + (TODAY.getFullYear() - r.year), 0) / live.length : 0
  const claimed = live.filter((r) => r.claims > 0).length
  const makes = new Map<string, number>()
  for (const r of live) {
    const make = r.name.split(' ')[0]
    makes.set(make, (makes.get(make) ?? 0) + 1)
  }
  const top = [...makes.entries()].sort((a, b) => b[1] - a[1])[0]
  return { onCover: live.length, avgAge: age, claimRate: live.length ? claimed / live.length : 0, topMake: top?.[0] ?? 'None', topMakeCount: top?.[1] ?? 0 }
}

// ---------- customers ----------
export interface CustomerRow {
  name: string
  policies: Policy[]
  live: number
  vehicles: number
  premium: number
  claims: number
  paid: number
  since: Date
}

/** Customers are grouped by name (the demo data has no customer id). */
export function customerRows(policies: Policy[], claims: Claim[]): CustomerRow[] {
  const byPolicy = claimsByPolicy(claims)
  const rows = new Map<string, CustomerRow>()
  for (const p of policies) {
    const key = p.holder.trim().toLowerCase()
    let r = rows.get(key)
    if (!r) {
      r = { name: p.holder, policies: [], live: 0, vehicles: 0, premium: 0, claims: 0, paid: 0, since: p.start }
      rows.set(key, r)
    }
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
  for (const r of rows.values()) r.vehicles = new Set(r.policies.map((p) => p.vehicle.plate.toUpperCase())).size
  return [...rows.values()].sort((a, b) => b.premium - a.premium || a.name.localeCompare(b.name))
}

export function customerStats(rows: CustomerRow[]) {
  const live = rows.filter((r) => r.live > 0)
  return {
    customers: live.length,
    multi: live.length ? live.filter((r) => r.live > 1).length / live.length : 0,
    avgPremium: live.length ? live.reduce((s, r) => s + r.premium, 0) / live.length : 0,
    lapsed: rows.length - live.length,
  }
}

// ---------- reports ----------
/** Claims paid over premium written, for policies that started in the last 12 months. */
function lossRatioBy<K extends string>(keys: readonly K[], keyOf: (p: Policy) => K, policies: Policy[], claims: Claim[]) {
  const byPolicy = claimsByPolicy(claims)
  const acc = new Map(keys.map((k) => [k, { premium: 0, paid: 0 }]))
  for (const p of policies) {
    if (p.start.getTime() <= yearAgo || p.start > TODAY) continue
    const a = acc.get(keyOf(p))!
    a.premium += p.premium
    for (const c of byPolicy.get(p.id) ?? []) if (c.status === 'Paid') a.paid += c.approved
  }
  return keys.map((k) => ({ label: k, value: acc.get(k)!.premium ? acc.get(k)!.paid / acc.get(k)!.premium : 0 }))
}

export const lossRatioByCover = (p: Policy[], c: Claim[]) => lossRatioBy<CoverType>(COVER_TYPES, (x) => x.cover, p, c)
export const lossRatioByVehicle = (p: Policy[], c: Claim[]) => lossRatioBy<VehicleType>(VEHICLE_TYPES, (x) => x.vehicle.type, p, c)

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
    ['Policy', 'Policyholder', 'Vehicle type', 'Make', 'Model', 'Year', 'Plate', 'Cover', 'Annual premium', 'Start', 'End', 'Status'],
    ps.map((p) => [p.id, p.holder, p.vehicle.type, p.vehicle.make, p.vehicle.model, p.vehicle.year, p.vehicle.plate, p.cover, p.premium, iso(p.start), iso(p.end), p.status]),
  )

export const claimsCsv = (cs: Claim[]) =>
  toCsv(
    ['Claim', 'Policy', 'Policyholder', 'Vehicle', 'Incident', 'Reported', 'Claimed', 'Settled', 'Paid on', 'Status', 'Handler'],
    cs.map((c) => [c.id, c.policyId, c.holder, c.vehicle, c.incident, iso(c.reported), c.claimed, c.approved, iso(c.paidOn), c.status, c.handler]),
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
