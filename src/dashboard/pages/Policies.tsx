import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { carName, POLICY_STATUSES, type PolicyStatus } from '../data/mock'
import { useData } from '../data/store'
import { customerPath, RecordLink } from '../links'
import { PolicySheet } from '../forms/PolicySheet'
import { fmtDate, fmtMoney } from '../format'
import { matchesAadhaar } from '../data/derive'
import { Button, DataTable, Empty, Lead, Pager, Panel, SearchBox, Segmented, StatusTag } from '../ui'

const FILTERS = ['All', ...POLICY_STATUSES] as const
const PAGE = 12

export default function Policies() {
  const { policies, flashId } = useData()
  const [sp, setSp] = useSearchParams()
  const q = sp.get('q') ?? ''
  const status = (sp.get('status') ?? 'All') as (typeof FILTERS)[number]
  const page = Number(sp.get('page') ?? 0)
  const open = sp.get('open')
  const update = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) if (v === null || v === '' || v === 'All' || v === '0') n.delete(k); else n.set(k, v)
    setSp(n, { replace: true })
  }

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return policies.filter(
      (p) =>
        (status === 'All' || p.status === (status as PolicyStatus)) &&
        (!s || [p.id, p.holder, p.car.plate, p.car.plate.replace(/\s/g, ''), carName(p.car)].some((x) => x.toLowerCase().includes(s)) || matchesAadhaar(p.aadhaar, s)),
    )
  }, [policies, q, status])
  const pages = Math.ceil(rows.length / PAGE)
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const current = open && open !== 'new' ? policies.find((p) => p.id === open) : undefined

  return (
    <div className="">
      <div >
      <Panel>
        <div className="flex flex-col mb-10 gap-4 lg:flex-row lg:items-center">
          <Segmented label="Filter by status" options={FILTERS} value={status} onChange={(v) => update({ status: v, page: null })} />
          <div className="flex items-center gap-6 lg:ml-auto">
            <SearchBox label="Search policies by number, customer, Aadhaar number, plate or car" value={q} onChange={(v) => update({ q: v, page: null })} />
            <Button variant="primary" onClick={() => update({ open: 'new' })}>New policy</Button>
          </div>
        </div>
        <DataTable
          setKey={`${status}|${page}`}
          flashId={flashId ?? undefined}
          rows={shown}
          rowKey={(p) => p.id}
          rowLabel={(p) => `policy ${p.id}`}
          onOpen={(p) => update({ open: p.id })}
          empty={
            <Empty
              title="No policies match"
              body="Try another status or search term, or add the policy if it is new."
              action={<Button onClick={() => update({ q: null, status: null })}>Clear filters</Button>}
            />
          }
          columns={[
            { header: 'Policy', cell: (p) => <Lead sub={p.id}>{carName(p.car)}</Lead> },
            { header: 'Customer', cell: (p) => <RecordLink to={customerPath(p.aadhaar)}>{p.holder}</RecordLink>, hideBelow: 'md' },
            { header: 'Renews', cell: (p) => fmtDate(p.end), hideBelow: 'lg' },
            { header: 'Annual premium', cell: (p) => fmtMoney(p.premium), numeric: true },
            { header: 'Status', cell: (p) => <StatusTag status={p.status} />, numeric: true, hideBelow: 'md' },
          ]}
        />
        <Pager page={page} pages={pages} onPage={(n) => update({ page: String(n) })} total={rows.length} noun="policies" />
      </Panel>
      </div>
      {(open === 'new' || current) && <PolicySheet key={open} policy={current} onClose={() => update({ open: null })} />}
    </div>
  )
}
