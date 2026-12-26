// A customer's record, found by Aadhaar number: the cars they own, every policy each car has had, and what
// has happened, newest first. Read-only; each line links to the policy or claim, where the editing happens.
import { useMemo, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BODY_LABEL, carName, TODAY, type Car, type ClaimStatus, type Policy } from '../data/mock'
import { useData } from '../data/store'
import { fmtDate, fmtMoney, fmtNum } from '../format'
import { claimPath, policyPath } from '../links'
import { useAnimatedClose } from '../motion'
import { Button, Plate, Sheet, StatusTag } from '../ui'
import { fmtAadhaar } from '../../shared/india'

type Event = { at: Date; kind: 'policy' | 'ended' | 'renews' | 'claim'; to: string; title: string; detail: string; status?: ClaimStatus }

export function CustomerSheet({ aadhaar, onClose }: { aadhaar: string; onClose: () => void }) {
  const { customers, policies, claims } = useData()
  const [closing, close] = useAnimatedClose(onClose)
  const nav = useNavigate()
  const who = customers.find((c) => c.aadhaar === aadhaar)

  const { cars, events, totals } = useMemo(() => {
    const held = policies.filter((p) => p.aadhaar === aadhaar).sort((a, b) => b.start.getTime() - a.start.getTime())
    const ids = new Set(held.map((p) => p.id))
    const theirs = claims.filter((c) => ids.has(c.policyId))
    const cars = new Map<string, { car: Car; policies: (Policy & { claims: number })[] }>()
    for (const p of held) {
      const entry = cars.get(p.car.plate) ?? cars.set(p.car.plate, { car: p.car, policies: [] }).get(p.car.plate)!
      entry.policies.push({ ...p, claims: theirs.filter((c) => c.policyId === p.id).length })
    }
    const events: Event[] = []
    for (const { car, policies: run } of cars.values())
      run.forEach((p, i) => {
        // The run is newest first: the policy before this one in time is the next in the list.
        const first = i === run.length - 1
        events.push({ at: p.start, kind: 'policy', to: policyPath(p.id), title: `${first ? 'Insured' : 'Renewed'} the ${carName(car)}`, detail: `${p.cover}, ${fmtMoney(p.premium)} a year.` })
        if (i > 0) return
        if (p.end <= TODAY) events.push({ at: p.end, kind: 'ended', to: policyPath(p.id), title: `Cover ended on the ${carName(car)}`, detail: 'Not renewed.' })
        else events.push({ at: p.end, kind: 'renews', to: policyPath(p.id), title: `Renewal due on the ${carName(car)}`, detail: `Policy ${p.id}.` })
      })
    for (const c of theirs)
      events.push({
        at: c.reported,
        kind: 'claim',
        to: claimPath(c.id),
        title: `${c.incident} claim on the ${c.vehicle}`,
        detail: c.approved ? `${fmtMoney(c.claimed)} claimed, ${fmtMoney(c.approved)} approved.` : `${fmtMoney(c.claimed)} claimed.`,
        status: c.status,
      })
    events.sort((a, b) => b.at.getTime() - a.at.getTime())
    const live = held.filter((p) => p.status === 'Active' || p.status === 'Expiring soon')
    return {
      cars: [...cars.values()],
      events,
      totals: {
        premium: live.reduce((s, p) => s + p.premium, 0),
        claims: theirs.length,
        paid: theirs.reduce((s, c) => s + (c.status === 'Paid' ? c.approved : 0), 0),
        since: held.reduce((d, p) => (p.start < d ? p.start : d), TODAY),
      },
    }
  }, [policies, claims, aadhaar])

  const facts = [
    ['Annual premium', totals.premium ? fmtMoney(totals.premium) : 'None'],
    ['Claims', totals.claims ? fmtNum(totals.claims) : 'None'],
    ['Paid out', totals.paid ? fmtMoney(totals.paid) : 'None'],
  ]

  return (
    <Sheet
      open
      closing={closing}
      onClose={close}
      title={who?.name ?? 'No such customer'}
      meta={
        who ? (
          <>
            <span className="block text-base tabular-nums text-fg">Aadhaar {fmtAadhaar(who.aadhaar)}</span>
            <span className="mt-1 block">
              {who.gender === 'M' ? 'Male' : 'Female'}, {who.age}. {who.city}, {who.state}. Customer since {fmtDate(totals.since)}.
            </span>
          </>
        ) : (
          'Nobody on the book has this Aadhaar number.'
        )
      }
      footer={
        <>
          {who && totals.claims > 0 && <Button onClick={() => nav(`/dashboard/claims?q=${who.aadhaar}`)}>See their claims</Button>}
          <Button className="ml-auto" onClick={close}>
            Close
          </Button>
        </>
      }
    >
      <dl className="flex flex-wrap gap-x-10 gap-y-4">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-fg-muted">{k}</dt>
            <dd className="t-heading mt-1.5 text-[1.375rem] tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <h3 className="t-heading mb-4 mt-10 text-[1.25rem]">{cars.length === 1 ? 'Car' : `${cars.length} cars`}</h3>
      <ul className="space-y-8">
        {cars.map(({ car, policies: run }) => (
          <li key={car.plate}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div>
                <p className="text-base font-medium">{carName(car)}</p>
                <p className="text-sm text-fg-muted">{BODY_LABEL[car.body]}, {car.year}</p>
              </div>
              <Plate car={car} size="lg" />
            </div>
            <ul className="mt-3 border-t border-line">
              {run.map((p) => (
                <li key={p.id}>
                  <Link to={policyPath(p.id)} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 border-b border-line py-2.5 text-sm hover:text-accent-ink">
                    <span className="min-w-0">
                      <span className="block font-medium tabular-nums">{p.id}</span>
                      <span className="block truncate text-fg-muted">
                        {fmtDate(p.start)} to {fmtDate(p.end)}{p.claims ? `, ${p.claims} ${p.claims === 1 ? 'claim' : 'claims'}` : ''}
                      </span>
                    </span>
                    <span className="tabular-nums">{fmtMoney(p.premium)}</span>
                    <StatusTag status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <h3 className="t-heading mb-4 mt-10 text-[1.25rem]">History</h3>
      <ol className="timeline">
        {events.map((e, i) => (
          <li key={i} data-kind={e.kind} style={{ '--r': Math.min(i, 12) } as CSSProperties}>
            <Link to={e.to} className="group block rounded-md py-2 pl-1 pr-2 hover:bg-canvas">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium group-hover:text-accent-ink">{e.title}</span>
                <time className="shrink-0 text-sm tabular-nums text-fg-muted">{fmtDate(e.at)}</time>
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                {e.detail}
                {e.status && <StatusTag status={e.status} />}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Sheet>
  )
}
