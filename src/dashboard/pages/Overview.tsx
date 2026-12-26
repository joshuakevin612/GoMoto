import { useMemo, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Year } from '../charts'
import { daysSince, kpis, monthly, OPEN_STATUSES } from '../data/mock'
import { useData } from '../data/store'
import { fmtMoney, fmtMoneyShort, fmtNum, LOCALE } from '../format'
import { markDirection, useSeen } from '../motion'
import { NAV } from '../nav'
import { Odometer, Rise, Stat } from '../ui'

/** Days a claim may wait before it is late. */
const TARGET_DAYS = 30
const SHOWN = 5

export default function Overview() {
  const { policies, claims, flashId } = useData()
  const nav = useNavigate()
  const [month, setMonth] = useState<number | null>(null)
  const k = useMemo(() => kpis(policies, claims), [policies, claims])
  const months = useMemo(() => monthly(policies, claims), [policies, claims])
  const [queueRef, queueSeen] = useSeen<HTMLOListElement>()
  // Claims still waiting on us, longest wait first.
  const queue = useMemo(
    () => claims.filter((c) => OPEN_STATUSES.includes(c.status)).sort((a, b) => a.reported.getTime() - b.reported.getTime()),
    [claims],
  )
  const renewals = useMemo(() => policies.filter((p) => { const left = -daysSince(p.end); return left > 0 && left <= 30 }).length, [policies])
  // The figure is the whole year until a month is picked on the chart below it.
  const m = month === null ? null : months[month]
  const ratio = m ? (m.premium ? m.claimsPaid / m.premium : 0) : k.lossRatio
  const year = months.reduce((s, x) => ({ premium: s.premium + x.premium, claims: s.claims + x.claimsPaid }), { premium: 0, claims: 0 })

  return (
    <div>
      <section>
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <p className="figure -ml-[0.055em] text-[clamp(7rem,19vw,18rem)]">
            <Odometer text={`₹${Math.round(ratio * 100)}`} />
          </p>
          <div className="w-full max-w-[23rem] pb-[1.5vw]">
            <p className="text-[1.375rem] leading-[1.35] tracking-[-0.015em]">
              paid in claims for every ₹100 of premium{m ? `, ${m.date.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })}` : ', over the last 12 months'}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-6 text-fg-muted">
              <div><dt className="key key-warm">Premium</dt><dd className="mt-1 tabular-nums text-fg">{fmtMoneyShort(m ? m.premium : year.premium)}</dd></div>
              <div><dt className="key key-cool">Claims</dt><dd className="mt-1 tabular-nums text-fg">{fmtMoneyShort(m ? m.claimsPaid : year.claims)}</dd></div>
            </dl>
          </div>
        </div>
        <Year data={months} month={month} onMonth={setMonth} />
      </section>

      <section aria-label="The book today" className="mt-36 grid gap-x-10 gap-y-14 sm:grid-cols-3">
        <Stat label="Policies on cover" value={fmtNum(k.activeNow)} />
        <Stat label="Up for renewal in 30 days" value={fmtNum(renewals)} />
        <Stat label="Claims still open" value={fmtNum(k.openClaims)} />
      </section>

      <section className="mt-36">
        <header className="mb-10 flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="t-heading text-[clamp(2.25rem,4vw,3.75rem)]"><Rise>Waiting longest</Rise></h2>
          <Link to="/dashboard/claims?status=Open" viewTransition onClick={() => markDirection('/dashboard/claims', NAV)} className="line-link">See open claims</Link>
        </header>
        <ol ref={queueRef} className="queue rows-enter" style={queueSeen ? undefined : { minHeight: Math.min(SHOWN, queue.length) * 96 }}>
          {queueSeen && queue.slice(0, SHOWN).map((c, i) => {
            const days = daysSince(c.reported)
            return (
              <li key={c.id} style={{ '--r': i } as CSSProperties} className={flashId === c.id ? 'row-flash' : ''}>
                <button type="button" onClick={() => { markDirection('/dashboard/claims', NAV); nav(`/dashboard/claims?open=${c.id}`, { viewTransition: true }) }}>
                  <span className="queue-name">{c.holder}</span>
                  <span className="queue-what">{c.incident}, {c.vehicle}</span>
                  <span className="queue-sum">{fmtMoney(c.claimed)}</span>
                  <span className={`queue-days ${days > TARGET_DAYS ? 'text-accent-ink' : 'text-fg-muted'}`}>{days} days</span>
                </button>
              </li>
            )
          })}
        </ol>
        {queue.length === 0 && <p className="fade-in py-6 text-fg-muted">Nothing is waiting. Every claim is paid or closed.</p>}
      </section>
    </div>
  )
}
