import { useMemo, type CSSProperties } from 'react'
import { Bars } from '../charts'
import { claimsCsv, downloadCsv, handlerRows, customerRows, customersCsv, incidentRows, lossRatioByCover, lossRatioByBody, policiesCsv } from '../data/derive'
import { TODAY } from '../data/mock'
import { useData } from '../data/store'
import { fmtMoney, fmtNum, fmtPct } from '../format'
import { Button, Panel } from '../ui'

/** Days a claim may wait before it is late (same target as the Overview). */
const TARGET_DAYS = 30
const stamp = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, '0')}-${String(TODAY.getDate()).padStart(2, '0')}`

function Table({ head, children }: { head: { label: string; numeric?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="list overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-line text-left text-sm text-fg-muted">
            {head.map((h, i) => (
              <th key={h.label} scope="col" className={`whitespace-nowrap pb-4 font-normal ${i === 0 ? '' : 'pl-6'} ${h.numeric ? 'text-right' : ''}`}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="rows-enter">{children}</tbody>
      </table>
    </div>
  )
}

export default function Reports() {
  const { customers, policies, claims } = useData()
  const byCover = useMemo(() => lossRatioByCover(policies, claims), [policies, claims])
  const byBody = useMemo(() => lossRatioByBody(policies, claims), [policies, claims])
  const incidents = useMemo(() => incidentRows(claims), [claims])
  const handlers = useMemo(() => handlerRows(claims, TARGET_DAYS), [claims])
  const pct = (n: number) => fmtPct(n, 0), per100 = (n: number) => `₹${Math.round(n * 100)}`

  return (
    <div className="space-y-32">
      <div className="grid gap-x-20 gap-y-24 lg:grid-cols-2">
        <Panel title="Claims paid per ₹100, by cover">
          <Bars data={byCover} format={per100} past={1} />
        </Panel>
        <Panel title="Claims paid per ₹100, by car">
          <Bars data={byBody} format={per100} past={1} />
        </Panel>
      </div>

      <div>
        <Panel title="Claims by incident">
          <Table head={[{ label: 'Incident' }, { label: 'Claims', numeric: true }, { label: 'Average claimed', numeric: true }, { label: 'Average paid', numeric: true }, { label: 'Rejected', numeric: true }]}>
            {incidents.map((r, i) => (
              <tr key={r.incident} style={{ '--r': i } as CSSProperties} className="border-b border-line">
                <td className="py-5">{r.incident}</td>
                <td className="py-5 pl-6 text-right tabular-nums">{fmtNum(r.count)}</td>
                <td className="py-5 pl-6 text-right tabular-nums">{r.count ? fmtMoney(r.avgClaimed) : 'None'}</td>
                <td className="py-5 pl-6 text-right tabular-nums">{r.avgPaid ? fmtMoney(r.avgPaid) : <span className="text-fg-subtle">None paid</span>}</td>
                <td className="py-5 pl-6 text-right tabular-nums">{pct(r.rejected)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>

      <div>
        <Panel title="Claims team">
          <Table head={[{ label: 'Handler' }, { label: 'Open claims', numeric: true }, { label: `Over ${TARGET_DAYS} days`, numeric: true }, { label: 'Average days to pay', numeric: true }]}>
            {handlers.map((h, i) => (
              <tr key={h.handler} style={{ '--r': i } as CSSProperties} className="border-b border-line">
                <td className="py-5 font-medium">{h.handler}</td>
                <td className="py-5 pl-6 text-right tabular-nums">{fmtNum(h.open)}</td>
                <td className={`py-5 pl-6 text-right tabular-nums ${h.late ? 'text-accent-ink' : 'text-fg-muted'}`}>{h.late ? fmtNum(h.late) : 'None'}</td>
                <td className="py-5 pl-6 text-right tabular-nums">{h.paid12 ? `${h.avgDaysToPay.toFixed(1)} days` : 'None'}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-2 text-fg-muted">Download as a spreadsheet</span>
        <Button onClick={() => downloadCsv(`gomoto-customers-${stamp}.csv`, customersCsv(customerRows(customers, policies, claims)))}>Customers</Button>
        <Button onClick={() => downloadCsv(`gomoto-policies-${stamp}.csv`, policiesCsv(policies))}>Policies</Button>
        <Button onClick={() => downloadCsv(`gomoto-claims-${stamp}.csv`, claimsCsv(claims))}>Claims</Button>
      </div>
    </div>
  )
}
