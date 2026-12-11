import { useMemo, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { customerRows, customerStats } from '../data/derive'
import { markDirection } from '../motion'
import { NAV } from '../nav'
import { fmtDate, fmtMoney, fmtNum, fmtPct } from '../format'
import { Button, DataTable, Empty, Pager, Panel, SearchBox, Segmented, Stat, StatStrip, StatusTag } from '../ui'
import { useUrlState } from '../useUrlState'

const FILTERS = ['All', 'On cover', 'More than one policy', 'Has claimed', 'Lapsed'] as const
const PAGE = 15
const at = (i: number) => ({ '--i': i }) as CSSProperties

export default function Customers() {
  const { policies, claims } = useData()
  const nav = useNavigate()
  const { get, update } = useUrlState()
  const q = get('q') ?? ''
  const show = (get('show') ?? 'All') as (typeof FILTERS)[number]
  const page = Number(get('page') ?? 0)

  const all = useMemo(() => customerRows(policies, claims), [policies, claims])
  const s = useMemo(() => customerStats(all), [all])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    const keep = {
      All: () => true,
      'On cover': (r: (typeof all)[number]) => r.live > 0,
      'More than one policy': (r: (typeof all)[number]) => r.live > 1,
      'Has claimed': (r: (typeof all)[number]) => r.claims > 0,
      Lapsed: (r: (typeof all)[number]) => r.live === 0,
    }[show]
    return all.filter((r) => keep(r) && (!t || r.name.toLowerCase().includes(t) || r.policies.some((p) => p.vehicle.plate.toLowerCase().includes(t))))
  }, [all, q, show])
  const pages = Math.ceil(rows.length / PAGE)
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)

  const openCustomer = (name: string) => {
    markDirection('/dashboard/policies', NAV)
    nav(`/dashboard/policies?q=${encodeURIComponent(name)}`, { viewTransition: true })
  }

  return (
    <div className="cascade space-y-6">
      <div style={at(0)}>
        <StatStrip>
          <Stat label="Customers on cover" value={s.customers} format={(n) => fmtNum(Math.round(n))} change={`${fmtNum(s.lapsed)} more with lapsed cover only`} />
          <Stat label="With more than one policy" value={s.multi} format={(n) => fmtPct(n)} change="Of customers on cover" />
          <Stat label="Average annual premium" value={s.avgPremium} format={(n) => fmtMoney(n)} change="Per customer on cover" />
          <Stat label="Customers ever" value={all.length} format={(n) => fmtNum(Math.round(n))} change="Everyone who has held a policy" />
        </StatStrip>
      </div>
      <div style={at(1)}>
        <Panel flush>
          <div className="flex flex-col gap-3 px-6 py-4 lg:flex-row lg:items-center">
            <Segmented label="Show customers" options={FILTERS} value={show} onChange={(v) => update({ show: v, page: null })} />
            <div className="flex gap-2 lg:ml-auto">
              <SearchBox label="Search customers by name or plate" value={q} onChange={(v) => update({ q: v, page: null })} />
            </div>
          </div>
          <DataTable
            setKey={`${show}|${page}`}
            rows={shown}
            rowKey={(r) => r.name.toLowerCase()}
            rowLabel={(r) => `policies held by ${r.name}`}
            onOpen={(r) => openCustomer(r.name)}
            empty={
              <Empty
                title="No customers match"
                body="Try another filter or search term. Customers are added with their first policy."
                action={<Button onClick={() => update({ q: null, show: null })}>Clear filters</Button>}
              />
            }
            columns={[
              { header: 'Customer', cell: (r) => <span className="font-medium">{r.name}</span> },
              { header: 'Policies on cover', cell: (r) => fmtNum(r.live), numeric: true },
              { header: 'Vehicles', cell: (r) => fmtNum(r.vehicles), numeric: true, hideBelow: 'lg' },
              { header: 'Annual premium', cell: (r) => (r.premium ? fmtMoney(r.premium) : <span className="text-fg-subtle">None</span>), numeric: true },
              { header: 'Claims', cell: (r) => (r.claims ? fmtNum(r.claims) : <span className="text-fg-subtle">None</span>), numeric: true, hideBelow: 'md' },
              { header: 'Paid out', cell: (r) => (r.paid ? fmtMoney(r.paid) : <span className="text-fg-subtle">None</span>), numeric: true, hideBelow: 'xl' },
              { header: 'Customer since', cell: (r) => fmtDate(r.since), hideBelow: 'lg' },
              { header: 'Cover', cell: (r) => <StatusTag status={r.live ? 'Active' : 'Lapsed'} /> },
            ]}
          />
          <Pager page={page} pages={pages} onPage={(n) => update({ page: String(n) })} total={rows.length} noun="customers" />
        </Panel>
      </div>
    </div>
  )
}
