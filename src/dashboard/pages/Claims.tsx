import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CLAIM_STATUSES, type ClaimStatus } from '../data/mock'
import { useData } from '../data/store'
import { ClaimSheet } from '../forms/ClaimSheet'
import { fmtDate, fmtMoney } from '../format'
import { Button, DataTable, Empty, Mono, Pager, Panel, SearchBox, Segmented, StatusTag } from '../ui'

const FILTERS = ['All', ...CLAIM_STATUSES] as const
const PAGE = 15

export default function Claims() {
  const { claims, flashId } = useData()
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
    return claims.filter(
      (c) =>
        (status === 'All' || c.status === (status as ClaimStatus)) &&
        (!s || [c.id, c.policyId, c.holder, c.vehicle, c.incident].some((x) => x.toLowerCase().includes(s))),
    )
  }, [claims, q, status])
  const pages = Math.ceil(rows.length / PAGE)
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const current = open && open !== 'new' ? claims.find((c) => c.id === open) : undefined

  return (
    <div className="cascade">
      <div style={{ '--i': 0 } as React.CSSProperties}>
      <Panel flush>
        <div className="flex flex-col gap-3 px-6 py-4 lg:flex-row lg:items-center">
          <Segmented label="Filter by status" options={FILTERS} value={status} onChange={(v) => update({ status: v, page: null })} />
          <div className="flex gap-2 lg:ml-auto">
            <SearchBox label="Search claims by number, policy, holder, vehicle or incident" value={q} onChange={(v) => update({ q: v, page: null })} />
            <Button variant="primary" onClick={() => update({ open: 'new', policy: null })}>New claim</Button>
          </div>
        </div>
        <DataTable
          setKey={`${status}|${page}`}
          flashId={flashId ?? undefined}
          rows={shown}
          rowKey={(c) => c.id}
          rowLabel={(c) => `claim ${c.id}`}
          onOpen={(c) => update({ open: c.id })}
          empty={
            <Empty
              title="No claims match"
              body="Try another status or search term, or file the claim if it is new."
              action={<Button onClick={() => update({ q: null, status: null })}>Clear filters</Button>}
            />
          }
          columns={[
            { header: 'Claim', cell: (c) => <Mono>{c.id}</Mono> },
            { header: 'Policyholder', cell: (c) => c.holder },
            { header: 'Vehicle', cell: (c) => c.vehicle, hideBelow: 'lg' },
            { header: 'Incident', cell: (c) => c.incident },
            { header: 'Reported', cell: (c) => fmtDate(c.reported), hideBelow: 'md' },
            { header: 'Claimed', cell: (c) => fmtMoney(c.claimed), numeric: true },
            { header: 'Settled', cell: (c) => (c.approved ? fmtMoney(c.approved) : <span className="text-fg-subtle">None</span>), numeric: true, hideBelow: 'xl' },
            { header: 'Handler', cell: (c) => c.handler, hideBelow: 'xl' },
            { header: 'Status', cell: (c) => <StatusTag status={c.status} /> },
          ]}
        />
        <Pager page={page} pages={pages} onPage={(n) => update({ page: String(n) })} total={rows.length} noun="claims" />
      </Panel>
      </div>
      {(open === 'new' || current) && (
        <ClaimSheet key={open} claim={current} policyId={sp.get('policy') ?? undefined} onClose={() => update({ open: null, policy: null })} />
      )}
    </div>
  )
}
