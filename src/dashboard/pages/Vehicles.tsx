import { useMemo, type CSSProperties } from 'react'
import { VEHICLE_TYPES, type VehicleType } from '../data/mock'
import { useData } from '../data/store'
import { vehicleRows, vehicleStats } from '../data/derive'
import { PolicySheet } from '../forms/PolicySheet'
import { fmtMoney, fmtNum, fmtPct } from '../format'
import { Button, DataTable, Empty, Mono, Pager, Panel, SearchBox, Segmented, Stat, StatStrip, StatusTag } from '../ui'
import { useUrlState } from '../useUrlState'

const FILTERS = ['All', ...VEHICLE_TYPES] as const
const PAGE = 15
const at = (i: number) => ({ '--i': i }) as CSSProperties

export default function Vehicles() {
  const { policies, claims, flashId } = useData()
  const { get, update } = useUrlState()
  const q = get('q') ?? ''
  const type = (get('type') ?? 'All') as (typeof FILTERS)[number]
  const page = Number(get('page') ?? 0)
  const open = get('open')

  const all = useMemo(() => vehicleRows(policies, claims), [policies, claims])
  const s = useMemo(() => vehicleStats(all), [all])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return all.filter(
      (r) => (type === 'All' || r.type === (type as VehicleType)) && (!t || [r.plate, r.name, r.owner, String(r.year)].some((x) => x.toLowerCase().includes(t))),
    )
  }, [all, q, type])
  const pages = Math.ceil(rows.length / PAGE)
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const current = open ? policies.find((p) => p.id === open) : undefined

  return (
    <div className="cascade space-y-8">
      <div style={at(0)}>
        <StatStrip>
          <Stat label="Vehicles on cover" value={s.onCover} format={(n) => fmtNum(Math.round(n))} change="Active and expiring soon" />
          <Stat label="Average vehicle age" value={s.avgAge} format={(n) => `${n.toFixed(1)} years`} change="Across vehicles on cover" />
          <Stat label="Vehicles with a claim" value={s.claimRate} format={(n) => fmtPct(n)} change="Of vehicles on cover, ever claimed" />
          <Stat label="Most insured make" value={s.topMakeCount} format={(n) => `${s.topMake}`} change={`${fmtNum(s.topMakeCount)} vehicles on cover`} />
        </StatStrip>
      </div>
      <div style={at(1)}>
        <Panel flush>
          <div className="flex flex-col gap-3 px-6 py-4 lg:flex-row lg:items-center">
            <Segmented label="Filter by vehicle type" options={FILTERS} value={type} onChange={(v) => update({ type: v, page: null })} />
            <div className="flex gap-2 lg:ml-auto">
              <SearchBox label="Search vehicles by plate, make, model or owner" value={q} onChange={(v) => update({ q: v, page: null })} />
            </div>
          </div>
          <DataTable
            setKey={`${type}|${page}`}
            flashId={flashId ?? undefined}
            rows={shown}
            rowKey={(r) => r.policy.id}
            rowLabel={(r) => `the policy for ${r.plate}`}
            onOpen={(r) => update({ open: r.policy.id })}
            empty={
              <Empty
                title="No vehicles match"
                body="Try another type or search term. Vehicles are added with a new policy."
                action={<Button onClick={() => update({ q: null, type: null })}>Clear filters</Button>}
              />
            }
            columns={[
              { header: 'Plate', cell: (r) => <Mono>{r.plate}</Mono> },
              { header: 'Vehicle', cell: (r) => <>{r.name} <span className="text-fg-muted">{r.year}</span></> },
              { header: 'Type', cell: (r) => r.type, hideBelow: 'lg' },
              { header: 'Owner', cell: (r) => r.owner, hideBelow: 'md' },
              { header: 'Cover', cell: (r) => r.policy.cover, hideBelow: 'xl' },
              { header: 'Claims', cell: (r) => (r.claims ? fmtNum(r.claims) : <span className="text-fg-subtle">None</span>), numeric: true },
              { header: 'Paid out', cell: (r) => (r.paid ? fmtMoney(r.paid) : <span className="text-fg-subtle">None</span>), numeric: true, hideBelow: 'lg' },
              { header: 'Policy', cell: (r) => <StatusTag status={r.policy.status} /> },
            ]}
          />
          <Pager page={page} pages={pages} onPage={(n) => update({ page: String(n) })} total={rows.length} noun="vehicles" />
        </Panel>
      </div>
      {current && <PolicySheet key={open} policy={current} onClose={() => update({ open: null })} />}
    </div>
  )
}
