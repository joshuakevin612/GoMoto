import { useMemo, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CountBars, PremiumClaimsChart } from '../charts'
import { activeByVehicle, claimsByStatus, daysSince, kpis, monthly, OPEN_STATUSES } from '../data/mock'
import { useData } from '../data/store'
import { markDirection } from '../motion'
import { NAV } from '../nav'
import { fmtMoney, fmtMoneyShort, fmtNum, fmtPct } from '../format'
import { Panel, Stat, StatStrip, StatusTag } from '../ui'

/** Days a claim may wait before it is late. */
const TARGET_DAYS = 30
const at = (i: number) => ({ '--i': i }) as CSSProperties

export default function Overview() {
  const { policies, claims, flashId } = useData()
  const nav = useNavigate()
  const k = useMemo(() => kpis(policies, claims), [policies, claims])
  const months = useMemo(() => monthly(policies, claims), [policies, claims])
  // The timing tower: claims still waiting on us, longest wait first.
  const queue = useMemo(
    () => claims.filter((c) => OPEN_STATUSES.includes(c.status)).sort((a, b) => a.reported.getTime() - b.reported.getTime()),
    [claims],
  )
  const late = queue.filter((c) => daysSince(c.reported) > TARGET_DAYS).length
  const lrDiff = k.lossRatio - k.lossRatioPrior
  const sign = (n: number) => (n >= 0 ? '+' : '')

  return (
    <div className="cascade space-y-6">
      <div style={at(0)}>
        <StatStrip>
          <Stat
            label="Active policies"
            value={k.activeNow}
            format={(n) => fmtNum(Math.round(n))}
            change={`${sign(k.activeDelta)}${fmtNum(k.activeDelta)} vs 30 days ago`}
            good={k.activeDelta >= 0}
          />
          <Stat
            label="Premium written, last 12 months"
            value={k.gwp}
            format={fmtMoneyShort}
            change={`${sign(k.gwpChange)}${fmtPct(k.gwpChange)} vs prior year`}
            good={k.gwpChange >= 0}
          />
          <Stat label="Open claims" value={k.openClaims} format={(n) => fmtNum(Math.round(n))} change={`${fmtMoney(k.openValue)} outstanding`} />
          <Stat
            label="Loss ratio, last 12 months"
            value={k.lossRatio}
            format={(n) => fmtPct(n)}
            change={`${sign(lrDiff)}${(lrDiff * 100).toFixed(1)} pts vs prior year`}
            good={lrDiff <= 0}
          />
        </StatStrip>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" style={at(1)}>
        <Panel className="flex flex-col" title="Premium written vs claims paid" subtitle="Per month, last 12 completed months">
          <PremiumClaimsChart data={months} />
        </Panel>
        <div className="space-y-6">
          <Panel title="Claims by status" subtitle="Reported in the last 12 months">
            <CountBars data={claimsByStatus(claims)} unit="Claims" />
          </Panel>
          <Panel title="Policies by vehicle type" subtitle="Active and expiring soon">
            <CountBars data={activeByVehicle(policies)} unit="Policies" />
          </Panel>
        </div>
      </div>

      <div style={at(2)}>
        <Panel
          flush
          title="Claims waiting on us"
          subtitle={
            late
              ? `${fmtNum(queue.length)} waiting, ${late} past the ${TARGET_DAYS}-day target. Longest wait first.`
              : `${fmtNum(queue.length)} waiting, all inside the ${TARGET_DAYS}-day target. Longest wait first.`
          }
          action={
            <Link to="/dashboard/claims?status=Open" viewTransition onClick={() => markDirection('/dashboard/claims', NAV)} className="whitespace-nowrap text-sm font-medium text-accent underline-offset-2 hover:underline">
              Open claims
            </Link>
          }
        >
          <ol className="rows-enter border-t border-line">
            {queue.slice(0, 8).map((c, i) => {
              const days = daysSince(c.reported)
              const over = days > TARGET_DAYS
              return (
                <li key={c.id} style={{ '--r': i } as CSSProperties} className={flashId === c.id ? 'row-flash' : ''}>
                  <button
                    type="button"
                    onClick={() => {
                      markDirection('/dashboard/claims', NAV)
                      nav(`/dashboard/claims?open=${c.id}`, { viewTransition: true })
                    }}
                    className="grid w-full cursor-pointer grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line px-6 py-3 text-left text-sm last:border-b-0 hover:bg-canvas sm:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_10rem_6rem]"
                  >
                    <span className="font-display text-base font-bold italic tabular-nums text-fg-subtle">P{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.holder}</span>
                      <span className="block truncate text-[13px] text-fg-muted">
                        {c.incident}, {c.vehicle}
                      </span>
                    </span>
                    <span className="hidden tabular-nums sm:block">{fmtMoney(c.claimed)}</span>
                    <span className="hidden items-center gap-2 sm:flex" title={`${days} of ${TARGET_DAYS} days`}>
                      <span className="relative h-1 flex-1 overflow-hidden rounded-full bg-canvas">
                        <span
                          className={`wait-bar absolute inset-y-0 left-0 w-full rounded-full ${over ? 'bg-accent' : 'bg-fg-subtle'}`}
                          style={{ '--w': Math.min(1, days / TARGET_DAYS) } as CSSProperties}
                        />
                      </span>
                      <span className={`w-14 text-right tabular-nums ${over ? 'font-medium text-accent' : 'text-fg-muted'}`}>{days} days</span>
                    </span>
                    <span className="justify-self-end">
                      <StatusTag status={c.status} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
          {queue.length === 0 && <p className="fade-in px-6 py-12 text-center text-sm text-fg-muted">Nothing is waiting. Every claim is paid or closed.</p>}
        </Panel>
      </div>
    </div>
  )
}
