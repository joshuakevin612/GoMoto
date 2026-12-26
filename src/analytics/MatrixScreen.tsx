// The Matrix, as the page: choose a state on the map, choose what to compare, read a spot. The landscape itself is
// drawn by scene/Terrain.tsx underneath, which also moves the labels here so they stay on their ground.
import { useEffect, useMemo, useRef, useState } from 'react'
import { cellAt, COMPARES, describe, extremes, INDIA, labelsOf, shapeOf } from './matrix'
import { asset, rupees, SCALE as INKS, stateName, type Risk } from './risk'
import { labels as moved, spots } from './scene/figures'
import { setApp, useApp } from './store'

const count = (n: number) => n.toLocaleString('en-IN')
const nameOf = (place: string) => (place === INDIA ? 'All of India' : stateName(place))
const pickPlace = (place: string) => setApp({ place, cell: null })
/** Under this many claims a state mostly borrows India's pattern, and the page says so. */
const FEW = 120

const LON = 67.6, LAT = 37.4, SQUASH = Math.cos((22 * Math.PI) / 180), SCALE = 12
/** India, small and quiet: a way to choose a state, not a second chart. */
function Picker({ place, places }: { place: string; places: string[] }) {
  const [shapes, setShapes] = useState<{ name: string; d: string }[]>([])
  const [hover, setHover] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    fetch(asset('india.json')).then((r) => r.json()).then((j: { states: { name: string; rings: number[][] }[] }) => {
      if (!live) return
      setShapes(j.states.filter((s) => places.includes(s.name)).map((s) => ({
        name: s.name,
        d: s.rings.map((r) => {
          let d = ''
          for (let i = 0; i < r.length; i += 2) d += `${i ? 'L' : 'M'}${((r[i] - LON) * SQUASH * SCALE).toFixed(1)},${((LAT - r[i + 1]) * SCALE).toFixed(1)}`
          return d + 'Z'
        }).join(''),
        size: s.rings.reduce((n, r) => n + r.length, 0),
      })).sort((a, b) => b.size - a.size)) // small ones last, so they stay on top and can be clicked
    }).catch(() => { /* the list above the map does the same job */ })
    return () => { live = false }
  }, [places])
  return (
    <div className="mx-map" aria-hidden>
      <svg viewBox="0 0 340 376" preserveAspectRatio="xMinYMin" onPointerLeave={() => setHover(null)}>
        {shapes.map((s) => (
          <path key={s.name} d={s.d} data-on={s.name === place || undefined} data-all={place === INDIA || undefined}
            onPointerEnter={() => setHover(s.name)} onClick={() => pickPlace(s.name === place ? INDIA : s.name)} />
        ))}
      </svg>
      <p>{hover ? stateName(hover) : place === INDIA ? 'Choose a state' : 'Click again for all of India'}</p>
    </div>
  )
}

/** Under this many claims a figure is a hint, as elsewhere in Analytics. */
const ROUGH = 120

export default function MatrixScreen({ risk }: { risk: Risk }) {
  const place = useApp((s) => s.place), compare = useApp((s) => s.compare), cell = useApp((s) => s.cell)
  const m = risk.matrix, here = m.places[place], [nr, nc] = shapeOf(compare)
  const places = useMemo(() => Object.keys(m.places).filter((p) => p !== INDIA).sort((a, b) => stateName(a).localeCompare(stateName(b))), [m])
  const box = useRef<HTMLDivElement>(null)
  const [small, setSmall] = useState(innerWidth <= 820)
  useEffect(() => {
    const o = new ResizeObserver(() => box.current && setSmall(box.current.clientWidth <= 820))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  const labels = labelsOf(m, compare, small), { dear, cheap } = useMemo(() => extremes(m, place, compare), [m, place, compare])
  const [r, c] = cell ?? dear, read = cellAt(m, place, compare, r, c)

  /** The nearest value to the pointer. Sideways distance counts for more, since the rows lie close together. */
  const point = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top
    let best = 0, near = Infinity
    spots.forEach((s, i) => { const d = Math.hypot((s.x - x) * 0.8, s.y - y); if (d < near) { near = d; best = i } })
    const next: [number, number] = [Math.floor(best / nc), best % nc]
    if (!cell || cell[0] !== next[0] || cell[1] !== next[1]) setApp({ cell: next })
  }
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
    if (e.key === 'Escape') return setApp({ cell: null })
    if (!step) return
    e.preventDefault()
    setApp({ cell: [Math.min(nr - 1, Math.max(0, r + step[0])), Math.min(nc - 1, Math.max(0, c + step[1]))] })
  }

  return (
    <div className="mx" ref={box}>
      <div className="mx-board" role="group" tabIndex={0} aria-label="Landscape of costs. Use the arrow keys to move over it." onPointerMove={point} onPointerDown={point} onKeyDown={key} />

      <div className="mx-panel">
        <h1 className="mx-place">
          <span aria-hidden>{nameOf(place)}</span>
          <svg aria-hidden viewBox="0 0 16 16"><path d="m3.5 6 4.5 4.5L12.5 6" /></svg>
          <select aria-label="State" value={place} onChange={(e) => pickPlace(e.target.value)}>
            <option value={INDIA}>All of India</option>
            {places.map((p) => <option key={p} value={p}>{stateName(p)}</option>)}
          </select>
        </h1>
        <p className="mx-lead">{rupees(here.rate)} paid out for every ₹100 of premium.</p>
        <Picker place={place} places={places} />
      </div>

      <div className="mx-tabs" role="radiogroup" aria-label="Compare">
        {COMPARES.map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={compare === id} onClick={() => setApp({ compare: id, cell: null })}>{name}</button>
        ))}
      </div>

      <div className="mx-labels" aria-hidden>
        {labels.rows.map((t, i) => <span key={`r${i}`} className="mx-row" data-lit={i === r || undefined} ref={(el) => { moved.rows[i] = el }}><i>{t}</i></span>)}
        {labels.cols.map((t, i) => <span key={`c${i}`} className="mx-col" data-lit={i === c || undefined} ref={(el) => { moved.cols[i] = el }}><i>{t}</i></span>)}
        {labels.cols.map((_, i) => <span key={`f${i}`} className="mx-fig" data-lit={i === c || undefined} ref={(el) => { moved.figures[i] = el }}>₹0</span>)}
      </div>

      <div className="mx-foot">
        <p aria-live="polite">
          <b>{describe(m, compare, r, c)}{cell ? '' : ' cost the most'}</b>
          {rupees(read[0])} paid for every ₹100, from {count(read[1])} {read[1] === 1 ? 'claim' : 'claims'}{read[1] < ROUGH ? ', so take it as a rough guide' : ''}.
          {here.claims < FEW ? ` With only ${count(here.claims)} claims in the state, this leans on the pattern across India.` : cell ? '' : ` The least: ${describe(m, compare, cheap[0], cheap[1]).replace(/^\w/, (x) => x.toLowerCase())}.`}
        </p>
        <div className="mx-key">
          <i style={{ background: `linear-gradient(90deg, ${INKS.join(', ')})` }} />
          <span>₹50</span><span>₹95</span><span>₹140 and over</span>
        </div>
      </div>

      <table className="sr-only">
        <caption>Claims paid for every ₹100 of premium, {nameOf(place)}</caption>
        <thead><tr><td />{labels.cols.map((t) => <th key={t} scope="col">{t}</th>)}</tr></thead>
        <tbody>{labels.rows.map((t, y) => <tr key={t}><th scope="row">{t}</th>{labels.cols.map((k, x) => <td key={k}>{rupees(cellAt(m, place, compare, y, x)[0])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
