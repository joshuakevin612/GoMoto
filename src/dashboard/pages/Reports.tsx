import { useMemo, type CSSProperties } from 'react'
import { danger, rateDanger } from '../../analytics/risk'
import { CountBars } from '../charts'
import { claimsCsv, downloadCsv, handlerRows, incidentRows, lossRatioByCover, lossRatioByVehicle, policiesCsv } from '../data/derive'
import { TODAY } from '../data/mock'
import { useData } from '../data/store'
import { fmtMoney, fmtNum, fmtPct } from '../format'
import { Button, Panel } from '../ui'

/** Days a claim may wait before it is late (same target as the Overview). */
const TARGET_DAYS = 30
const at = (i: number) => ({ '--i': i }) as CSSProperties
const stamp = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, '0')}-${String(TODAY.getDate()).padStart(2, '0')}`

function Table({ head, children }: { head: { label: string; numeric?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-line bg-canvas text-left text-[13px] text-fg-muted">
            {head.map((h, i) => (
              <th key={h.label} scope="col" className={`whitespace-nowrap py-2 font-medium ${i === 0 ? 'pl-6' : 'pl-4'} ${i === head.length - 1 ? 'pr-6' : ''} ${h.numeric ? 'text-right' : ''}`}>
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

/** The Analytics scale: a loss ratio of 93% is ₹93 paid per ₹100, so the same green to red applies. */
const lossTone = (ratio: number) => danger(rateDanger(ratio * 100))

export default function Reports() {
  const { policies, claims } = useData()
  const byCover = useMemo(() => lossRatioByCover(policies, claims), [policies, claims])
  const byVehicle = useMemo(() => lossRatioByVehicle(policies, claims), [policies, claims])
  const incidents = useMemo(() => incidentRows(claims), [claims])
  const handlers = useMemo(() => handlerRows(claims, TARGET_DAYS), [claims])
  const pct = (n: number) => fmtPct(n, 0)

  return (
    <div className="cascade space-y-8">
      <div style={at(0)}>
        <Panel
          flush
          title="Download the data"
          subtitle="Everything on the book as it stands now, including your edits. Opens in Excel, Numbers or Google Sheets."
          action={
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
              <Button onClick={() => downloadCsv(`gomoto-policies-${stamp}.csv`, policiesCsv(policies))}>Policies CSV ({fmtNum(policies.length)})</Button>
              <Button onClick={() => downloadCsv(`gomoto-claims-${stamp}.csv`, claimsCsv(claims))}>Claims CSV ({fmtNum(claims.length)})</Button>
            </div>
          }
        >
          {null}
        </Panel>
      </div>

      <div className="grid gap-8 lg:grid-cols-2" style={at(1)}>
        <Panel title="Loss ratio by cover" subtitle="Claims paid over premium written, policies started in the last 12 months">
          <CountBars data={byCover} unit="Loss ratio" format={pct} labelWidth={170} tone={lossTone} />
        </Panel>
        <Panel title="Loss ratio by vehicle type" subtitle="Claims paid over premium written, policies started in the last 12 months">
          <CountBars data={byVehicle} unit="Loss ratio" format={pct} tone={lossTone} />
        </Panel>
      </div>

      <div style={at(2)}>
        <Panel flush title="Claims by incident" subtitle="Reported in the last 12 months. Rejection rate is of claims already decided.">
          <Table head={[{ label: 'Incident' }, { label: 'Claims', numeric: true }, { label: 'Average claimed', numeric: true }, { label: 'Average paid', numeric: true }, { label: 'Rejected', numeric: true }]}>
            {incidents.map((r, i) => (
              <tr key={r.incident} style={{ '--r': i } as CSSProperties} className="border-b border-line last:border-b-0">
                <td className="py-2.5 pl-6">{r.incident}</td>
                <td className="py-2.5 pl-4 text-right tabular-nums">{fmtNum(r.count)}</td>
                <td className="py-2.5 pl-4 text-right tabular-nums">{r.count ? fmtMoney(r.avgClaimed) : 'None'}</td>
                <td className="py-2.5 pl-4 text-right tabular-nums">{r.avgPaid ? fmtMoney(r.avgPaid) : <span className="text-fg-subtle">None paid</span>}</td>
                <td className="py-2.5 pl-4 pr-6 text-right tabular-nums">{pct(r.rejected)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>

      <div style={at(3)}>
        <Panel flush title="Claims team" subtitle={`Open claims per handler, and how fast they paid over the last 12 months. Late means waiting more than ${TARGET_DAYS} days.`}>
          <Table head={[{ label: 'Handler' }, { label: 'Open claims', numeric: true }, { label: 'Late', numeric: true }, { label: 'Paid, last 12 months', numeric: true }, { label: 'Average days to pay', numeric: true }]}>
            {handlers.map((h, i) => (
              <tr key={h.handler} style={{ '--r': i } as CSSProperties} className="border-b border-line last:border-b-0">
                <td className="py-2.5 pl-6 font-medium">{h.handler}</td>
                <td className="py-2.5 pl-4 text-right tabular-nums">{fmtNum(h.open)}</td>
                <td className={`py-2.5 pl-4 text-right tabular-nums ${h.late ? 'font-medium text-risk-ink' : 'text-fg-muted'}`}>{h.late ? fmtNum(h.late) : 'None'}</td>
                <td className="py-2.5 pl-4 text-right tabular-nums">{fmtNum(h.paid12)}</td>
                <td className="py-2.5 pl-4 pr-6 text-right tabular-nums">{h.paid12 ? `${h.avgDaysToPay.toFixed(1)} days` : 'None'}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
    </div>
  )
}
