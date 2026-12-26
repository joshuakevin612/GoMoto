import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { fmtMoneyShort, fmtMonth, LOCALE } from './format'
import { useSeen } from './motion'

export interface MonthPoint { date: Date; premium: number; claimsPaid: number }

const THREADS = 16
/** A smooth path through the points that never overshoots them. */
function smooth(pts: [number, number][]) {
  const n = pts.length, d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]))
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return pts.map(([x, y], i) => {
    if (!i) return `M${x.toFixed(1)},${y.toFixed(1)}`
    const [a, b] = pts[i - 1], h = (x - a) / 3
    return `C${(a + h).toFixed(1)},${(b + m[i - 1] * h).toFixed(1)} ${(x - h).toFixed(1)},${(y - m[i] * h).toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`
  }).join('')
}

/**
 * The year from edge to edge: premium and claims as two lines, with threads of light strung between them, so the
 * eye reads the gap (what is left) before either line. Moving along it picks a month, which the page's big figure follows.
 */
export function Year({ data, month, onMonth }: { data: MonthPoint[]; month: number | null; onMonth: (i: number | null) => void }) {
  const box = useRef<HTMLDivElement>(null), [seenRef, seen] = useSeen<HTMLDivElement>()
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  const { w, h } = size, n = data.length, foot = 44
  const { paths, at } = useMemo(() => {
    const top = Math.max(...data.flatMap((d) => [d.premium, d.claimsPaid])) * 1.06
    // Each month sits in the middle of its share of the width; the lines run on to both edges.
    const x = (i: number) => ((i + 0.5) / n) * w, y = (v: number) => 8 + (1 - v / top) * (h - foot - 8)
    const line = (k: number) => {
      const v = data.map((d) => d.claimsPaid + (d.premium - d.claimsPaid) * k)
      return smooth([[-2, y(v[0])], ...v.map((q, i): [number, number] => [x(i), y(q)]), [w + 2, y(v[n - 1])]])
    }
    return { paths: w ? Array.from({ length: THREADS + 1 }, (_, i) => line(i / THREADS)) : [], at: (i: number) => ({ x: x(i), premium: y(data[i].premium), claims: y(data[i].claimsPaid) }) }
  }, [data, w, h, n])
  const now = month !== null && w ? at(month) : null
  const pick = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect()
    onMonth(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - b.left) / b.width) * n))))
  }
  const long = (d: Date) => d.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })
  return (
    <div ref={seenRef} className="year" data-on={seen || undefined}>
      <div
        ref={box} className="size-full" tabIndex={0} role="slider" aria-label="Month" aria-valuemin={1} aria-valuemax={n} aria-valuenow={(month ?? n - 1) + 1}
        aria-valuetext={month === null ? 'The last 12 months' : `${long(data[month].date)}: ${fmtMoneyShort(data[month].premium)} premium, ${fmtMoneyShort(data[month].claimsPaid)} claims`}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && onMonth(null)} onBlur={() => onMonth(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
          if (e.key === 'Escape') onMonth(null)
          if (step) { e.preventDefault(); onMonth(month === null ? (step > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, month + step))) }
        }}
      >
        <svg width={w} height={h} aria-hidden className="block overflow-visible">
          {paths.map((d, i) => (
            <path key={i} d={d} pathLength={1} className="year-thread" data-edge={i === THREADS ? 'premium' : i === 0 ? 'claims' : undefined}
              style={{ '--k': i / THREADS, '--mix': `${(i / THREADS) * 100}%` } as CSSProperties} />
          ))}
          {now && (
            <g className="year-now" style={{ transform: `translateX(${now.x}px)` }}>
              <line y1={0} y2={h - foot + 8} />
              <circle className="year-dot" r={5} style={{ transform: `translateY(${now.premium}px)`, fill: 'var(--color-accent)' }} />
              <circle className="year-dot" r={5} style={{ transform: `translateY(${now.claims}px)`, fill: 'var(--color-cool)' }} />
            </g>
          )}
        </svg>
        <div className="year-months" aria-hidden style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {data.map((d, i) => <span key={i} data-on={month === i || undefined}>{fmtMonth(d.date)}</span>)}
        </div>
      </div>
    </div>
  )
}

/** A short list of amounts: the figure does the talking, the line under it gives the proportion. `past` lights what is over it. */
export function Bars({ data, format, past }: { data: { label: string; value: number }[]; format: (n: number) => string; past?: number }) {
  const [ref, seen] = useSeen<HTMLDListElement>(), top = Math.max(...data.map((d) => d.value), 1e-9)
  return (
    <dl ref={ref} className="bars" data-on={seen || undefined}>
      {data.map((d, i) => (
        <div key={d.label} data-lit={(past !== undefined && d.value > past) || undefined} style={{ '--w': d.value / top, '--r': i } as CSSProperties}>
          <dt>{d.label}</dt>
          <dd>{format(d.value)}</dd>
          <i aria-hidden />
        </div>
      ))}
    </dl>
  )
}
