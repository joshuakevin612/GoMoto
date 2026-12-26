// The live demo: a switch at the foot of the page, and a notice when a claim arrives.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useData } from './data/store'
import { fmtMoney } from './format'
import { claimPath } from './links'

const SHOW_MS = 7000

/** Says the data is a sample, puts it back as it was after a demo, and lets new claims arrive as they would on a working day. */
export function LiveSwitch() {
  const { live, setLive, edited, reset } = useData()
  return (
    <footer className="mx-auto flex max-w-[92rem] flex-wrap gap-x-5 gap-y-2 whitespace-nowrap px-6 pb-10 text-sm text-fg-muted md:px-14">
      Sample data
      <button type="button" onClick={() => setLive(!live)} aria-pressed={live} className="cursor-pointer underline decoration-line-strong underline-offset-4 hover:text-fg">
        {live ? 'Pause new claims' : 'Let new claims arrive'}
      </button>
      {edited && (
        <button type="button" onClick={reset} className="cursor-pointer underline decoration-line-strong underline-offset-4 hover:text-fg">
          Reset sample data
        </button>
      )}
    </footer>
  )
}

export function ArrivalNotice() {
  const { arrived, dismissArrived } = useData()
  useEffect(() => {
    if (!arrived) return
    const t = setTimeout(dismissArrived, SHOW_MS)
    return () => clearTimeout(t)
  }, [arrived, dismissArrived])
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-5 left-5 right-5 z-40 flex sm:right-auto">
      {arrived && (
        <Link
          key={arrived.at}
          to={claimPath(arrived.claim.id)}
          onClick={dismissArrived}
          className="arrival pointer-events-auto flex w-full items-center gap-4 rounded-lg border border-line bg-paper py-3 pl-4 pr-5 shadow-[0_16px_40px_rgb(0_0_0/0.35)] hover:border-line-strong sm:w-[22rem]"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-fg-muted">New claim</span>
            <span className="block truncate font-medium text-fg">
              {arrived.claim.incident}, {arrived.claim.vehicle}
            </span>
            <span className="block truncate text-[13px] text-fg-muted">{arrived.claim.holder}</span>
          </span>
          <span className="t-heading text-[1.125rem] tabular-nums text-fg">{fmtMoney(arrived.claim.claimed)}</span>
          <span aria-hidden className="arrival-timer" style={{ animationDuration: `${SHOW_MS}ms` }} />
        </Link>
      )}
    </div>
  )
}
