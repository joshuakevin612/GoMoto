import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CountBars, PremiumClaimsChart } from '../charts'
import { activeByVehicle, claimsByStatus, daysSince, kpis, monthly, OPEN_STATUSES, type Claim } from '../data/mock'
import { useData } from '../data/store'
import { markDirection, reducedMotion, useSeen } from '../motion'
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
  // Twelve months behind each headline figure, for the sparklines.
  const trends = useMemo(() => {
    const ends = months.map((m) => new Date(m.date.getFullYear(), m.date.getMonth() + 1, 1))
    const active = ends.map((e) => policies.filter((p) => p.start <= e && p.end > e).length)
    const reported = months.map((m, i) => claims.filter((c) => c.reported >= m.date && c.reported < ends[i]).length)
    // Loss ratio over the three months to each point: one month alone swings too much to read.
    const loss = months.map((_, i) => {
      const w = months.slice(Math.max(0, i - 2), i + 1)
      const prem = w.reduce((a, m) => a + m.premium, 0)
      return prem ? w.reduce((a, m) => a + m.claimsPaid, 0) / prem : 0
    })
    return { active, premium: months.map((m) => m.premium), reported, loss }
  }, [months, policies, claims])
  // The queue lines up as it scrolls into view, not unseen below the fold.
  const [queueRef, queueSeen] = useSeen<HTMLOListElement>()
  const latest = useMemo(() => [...claims].sort((a, b) => b.reported.getTime() - a.reported.getTime()).slice(0, 10), [claims])
  // The timing tower: claims still waiting on us, longest wait first.
  const queue = useMemo(
    () => claims.filter((c) => OPEN_STATUSES.includes(c.status)).sort((a, b) => a.reported.getTime() - b.reported.getTime()),
    [claims],
  )
  const late = queue.filter((c) => daysSince(c.reported) > TARGET_DAYS).length
  const lrDiff = k.lossRatio - k.lossRatioPrior
  const sign = (n: number) => (n >= 0 ? '+' : '')

  return (
    <div className="cascade space-y-8">
      <div style={at(0)}>
        <StatStrip>
          <Stat
            label="Active policies"
            value={k.activeNow}
            format={(n) => fmtNum(Math.round(n))}
            change={`${sign(k.activeDelta)}${fmtNum(k.activeDelta)} vs 30 days ago`}
            good={k.activeDelta >= 0}
            trend={trends.active}
          />
          <Stat
            label="Premium written, last 12 months"
            value={k.gwp}
            format={fmtMoneyShort}
            change={`${sign(k.gwpChange)}${fmtPct(k.gwpChange)} vs prior year`}
            good={k.gwpChange >= 0}
            trend={trends.premium}
          />
          <Stat label="Open claims" value={k.openClaims} format={(n) => fmtNum(Math.round(n))} change={`${fmtMoney(k.openValue)} outstanding`} trend={trends.reported} />
          <Stat
            label="Loss ratio, last 12 months"
            value={k.lossRatio}
            format={(n) => fmtPct(n)}
            change={`${sign(lrDiff)}${(lrDiff * 100).toFixed(1)} pts vs prior year`}
            good={lrDiff <= 0}
            trend={trends.loss}
          />
        </StatStrip>
      </div>

      <div style={at(1)}>
        <LatestClaims claims={latest} onOpen={(id) => {
          markDirection('/dashboard/claims', NAV)
          nav(`/dashboard/claims?open=${id}`, { viewTransition: true })
        }} />
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" style={at(2)}>
        <Panel className="flex flex-col" title="Premium written vs claims paid" subtitle="Per month, last 12 completed months">
          <PremiumClaimsChart data={months} />
        </Panel>
        <div className="space-y-8">
          <Panel title="Claims by status" subtitle="Reported in the last 12 months">
            <CountBars data={claimsByStatus(claims)} unit="Claims" />
          </Panel>
          <Panel title="Policies by vehicle type" subtitle="Active and expiring soon">
            <CountBars data={activeByVehicle(policies)} unit="Policies" />
          </Panel>
        </div>
      </div>

      <div style={at(3)}>
        <Panel
          flush
          title="Claims waiting on us"
          subtitle={
            late
              ? `${fmtNum(queue.length)} waiting, ${late} past the ${TARGET_DAYS}-day target. Longest wait first.`
              : `${fmtNum(queue.length)} waiting, all inside the ${TARGET_DAYS}-day target. Longest wait first.`
          }
          action={
            <Link to="/dashboard/claims?status=Open" viewTransition onClick={() => markDirection('/dashboard/claims', NAV)} className="whitespace-nowrap text-sm font-medium text-accent-ink underline-offset-2 hover:underline">
              Open claims
            </Link>
          }
        >
          <ol ref={queueRef} className="rows-enter border-t border-line" style={queueSeen ? undefined : { minHeight: Math.min(8, queue.length) * 62 }}>
            {queueSeen && queue.slice(0, 8).map((c, i) => {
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
                    <span className="text-[13px] font-medium tabular-nums text-fg-subtle">P{i + 1}</span>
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
                          className={`wait-bar absolute inset-y-0 left-0 w-full rounded-full ${over ? 'bg-risk' : 'bg-fg-subtle'}`}
                          style={{ '--w': Math.min(1, days / TARGET_DAYS) } as CSSProperties}
                        />
                      </span>
                      <span className={`w-14 text-right tabular-nums ${over ? 'font-medium text-risk-ink' : 'text-fg-muted'}`}>{days} days</span>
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

const ago = (d: number) => (d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`)
const TICK_MS = 4200

/**
 * The newest claims, one at a time: each slides up and out as the next arrives, so the page shows the book
 * moving. Pauses while the pointer or keyboard focus is on it, and stands still for reduced motion.
 */
function LatestClaims({ claims, onOpen }: { claims: Claim[]; onOpen: (id: string) => void }) {
  const [i, setI] = useState(0)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held || claims.length < 2 || reducedMotion()) return
    const t = setInterval(() => setI((n) => (n + 1) % claims.length), TICK_MS)
    return () => clearInterval(t)
  }, [held, claims.length])
  const c = claims[i % Math.max(1, claims.length)]
  if (!c) return null
  return (
    <div
      className="spot flex items-center gap-3 overflow-hidden rounded-lg sm:gap-4 border border-line bg-paper px-5 py-3 text-sm"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="flex shrink-0 items-center gap-2 font-medium text-fg">
        <span aria-hidden className="live-dot" />
        <span className="sr-only sm:not-sr-only">Latest claims</span>
      </span>
      <button
        type="button"
        key={c.id}
        onClick={() => onOpen(c.id)}
        aria-live="polite"
        className="ticker-in flex min-w-0 flex-1 cursor-pointer items-center gap-x-4 text-left"
      >
        <span className="min-w-0 truncate">
          <span className="font-medium text-fg">{c.incident}</span>
          <span className="text-fg-muted">, {c.vehicle}, {c.holder}</span>
        </span>
        <span className="ml-auto hidden shrink-0 tabular-nums text-fg sm:inline">{fmtMoney(c.claimed)}</span>
        <span className="hidden w-24 shrink-0 text-right text-fg-muted sm:inline">{ago(daysSince(c.reported))}</span>
        <StatusTag status={c.status} />
      </button>
      <span aria-hidden className="hidden shrink-0 gap-1 md:flex">
        {claims.map((x, n) => (
          <span key={x.id} className={`h-1 rounded-full transition-all duration-500 ${n === i ? 'w-4 bg-accent' : 'w-1 bg-line-strong'}`} />
        ))}
      </span>
    </div>
  )
}
