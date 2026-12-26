import { useMemo } from 'react'
import { useData } from '../data/store'
import { customerRows, matchesAadhaar } from '../data/derive'
import { CustomerSheet } from '../forms/CustomerSheet'
import { fmtAadhaar } from '../../shared/india'
import { fmtMoney, fmtNum } from '../format'
import { Button, DataTable, Empty, Lead, Pager, Panel, SearchBox, Segmented } from '../ui'
import { useUrlState } from '../useUrlState'

const FILTERS = ['All', 'On cover', 'More than one car', 'Has claimed', 'Lapsed'] as const
const PAGE = 12

export default function Customers() {
  const { customers, policies, claims } = useData()
  const { get, update } = useUrlState()
  const q = get('q') ?? ''
  const show = (get('show') ?? 'All') as (typeof FILTERS)[number]
  const page = Number(get('page') ?? 0)
  const open = get('open')

  const all = useMemo(() => customerRows(customers, policies, claims), [customers, policies, claims])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    const keep = {
      All: () => true,
      'On cover': (r: (typeof all)[number]) => r.live > 0,
      'More than one car': (r: (typeof all)[number]) => r.cars > 1,
      'Has claimed': (r: (typeof all)[number]) => r.claims > 0,
      Lapsed: (r: (typeof all)[number]) => r.live === 0,
    }[show]
    return all.filter((r) => keep(r) && (!t || r.name.toLowerCase().includes(t) || r.city.toLowerCase().includes(t) || matchesAadhaar(r.aadhaar, t) || r.policies.some((p) => p.car.plate.replace(/\s/g, '').toLowerCase().includes(t.replace(/\s/g, '')))))
  }, [all, q, show])
  const pages = Math.ceil(rows.length / PAGE)
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)


  return (
    <div className="space-y-10">
      <div>
        <Panel>
          <div className="flex flex-col mb-10 gap-4 lg:flex-row lg:items-center">
            <Segmented label="Show customers" options={FILTERS} value={show} onChange={(v) => update({ show: v, page: null })} />
            <div className="flex items-center gap-6 lg:ml-auto">
              <SearchBox label="Search customers by name, Aadhaar number, city or plate" value={q} onChange={(v) => update({ q: v, page: null })} />
            </div>
          </div>
          <DataTable
            setKey={`${show}|${page}`}
            rows={shown}
            rowKey={(r) => r.aadhaar}
            rowLabel={(r) => `the record for ${r.name}`}
            onOpen={(r) => update({ open: r.aadhaar })}
            empty={
              <Empty
                title="No customers match"
                body="Try another filter or search term. Customers are added with their first policy."
                action={<Button onClick={() => update({ q: null, show: null })}>Clear filters</Button>}
              />
            }
            columns={[
            { header: 'Customer', cell: (r) => <Lead sub={r.city}>{r.name}</Lead> },
            { header: 'Aadhaar number', cell: (r) => <span className="tabular-nums text-fg-muted">{fmtAadhaar(r.aadhaar)}</span>, hideBelow: 'md' },
            { header: 'Cars', cell: (r) => fmtNum(r.cars), numeric: true },
            { header: 'Claims', cell: (r) => (r.claims ? fmtNum(r.claims) : <span className="text-fg-subtle">None</span>), numeric: true, hideBelow: 'md' },
            { header: 'Annual premium', cell: (r) => (r.premium ? fmtMoney(r.premium) : <span className="text-fg-subtle">Lapsed</span>), numeric: true },
          ]}
          />
          <Pager page={page} pages={pages} onPage={(n) => update({ page: String(n) })} total={rows.length} noun="customers" />
        </Panel>
      </div>
      {open && <CustomerSheet key={open} aadhaar={open} onClose={() => update({ open: null })} />}
    </div>
  )
}
