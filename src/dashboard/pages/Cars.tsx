import { useMemo } from 'react'
import { BODIES, BODY_LABEL } from '../data/mock'
import { useData } from '../data/store'
import { customerPath, RecordLink } from '../links'
import { carRows, matchesAadhaar } from '../data/derive'
import { PolicySheet } from '../forms/PolicySheet'
import { fmtMoney } from '../format'
import { Button, DataTable, Empty, Lead, Pager, Panel, Plate, SearchBox, Segmented, StatusTag } from '../ui'
import { useUrlState } from '../useUrlState'

const FILTERS = ['All', ...BODIES.map((b) => BODY_LABEL[b])]
const PAGE = 12

export default function Cars() {
  const { policies, claims, flashId } = useData()
  const { get, update } = useUrlState()
  const q = get('q') ?? ''
  const type = get('type') ?? 'All'
  const page = Number(get('page') ?? 0)
  const open = get('open')

  const all = useMemo(() => carRows(policies, claims), [policies, claims])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return all.filter(
      (r) => (type === 'All' || BODY_LABEL[r.body] === type) && (!t || [r.plate, r.plate.replace(/\s/g, ''), r.name, r.owner, String(r.year)].some((x) => x.toLowerCase().includes(t)) || matchesAadhaar(r.aadhaar, t)),
    )
  }, [all, q, type])
  const pages = Math.ceil(rows.length / PAGE)
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const current = open ? policies.find((p) => p.id === open) : undefined

  return (
    <div className="space-y-10">
      <div>
        <Panel>
          <div className="flex flex-col mb-10 gap-4 lg:flex-row lg:items-center">
            <Segmented label="Filter by body type" options={FILTERS} value={type} onChange={(v) => update({ type: v, page: null })} />
            <div className="flex items-center gap-6 lg:ml-auto">
              <SearchBox label="Search cars by plate, make, model or owner" value={q} onChange={(v) => update({ q: v, page: null })} />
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
                title="No cars match"
                body="Try another type or search term. Cars are added with a new policy."
                action={<Button onClick={() => update({ q: null, type: null })}>Clear filters</Button>}
              />
            }
            columns={[
            { header: 'Car', cell: (r) => <Lead sub={r.year}>{r.name}</Lead> },
            { header: 'Plate', cell: (r) => <Plate car={r.policy.car} /> },
            { header: 'Owner', cell: (r) => <RecordLink to={customerPath(r.aadhaar)}>{r.owner}</RecordLink>, hideBelow: 'md' },
            { header: 'Paid in claims', cell: (r) => (r.paid ? fmtMoney(r.paid) : <span className="text-fg-subtle">None</span>), numeric: true, hideBelow: 'lg' },
            { header: 'Policy', cell: (r) => <StatusTag status={r.policy.status} />, numeric: true, hideBelow: 'md' },
          ]}
          />
          <Pager page={page} pages={pages} onPage={(n) => update({ page: String(n) })} total={rows.length} noun="cars" />
        </Panel>
      </div>
      {current && <PolicySheet key={open} policy={current} onClose={() => update({ open: null })} />}
    </div>
  )
}
