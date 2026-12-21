import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import './analytics.css'
import Credits from './Credits'
import { find, type Target } from './find'
import { BANDS, danger, loadRisk, partName, personName, rateDanger, rupees, stateDanger, VEHICLE_NAME, verdict, type Group, type Risk } from './risk'
import type { FrameInfo } from './scene/Stage'
import { getApp, setApp, useApp } from './store'
import { boot, chapterAt, CHAPTERS, PAGES, story, wordsAt, type Chapter, type Words } from './story'

const Stage = lazy(() => import('./scene/Stage'))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MENU: [Chapter, string][] = [['people', 'People'], ['vehicles', 'Vehicles'], ['states', 'States']]

// ---------- moving between subjects ----------
function stepPerson(d: 1 | -1) {
  const [g, band] = getApp().person.split('|')
  setApp({ person: `${g}|${BANDS[(BANDS.indexOf(band) + d + BANDS.length) % BANDS.length]}`, direction: d })
}
function stepVehicle(risk: Risk, d: 1 | -1) {
  const n = risk.vehicles.length, i = risk.vehicles.findIndex((v) => v.id === getApp().vehicle)
  setApp({ vehicle: risk.vehicles[(i + d + n) % n].id, direction: d, part: null })
}

function Arrow({ side, label, next, onClick }: { side: 'left' | 'right'; label: string; next: string; onClick: () => void }) {
  return (
    <button type="button" className={`an-arrow an-arrow-${side}`} aria-label={`${label}: ${next}`} onClick={onClick}>
      <svg width="22" height="44" viewBox="0 0 22 44" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={side === 'left' ? 'M19 3 3 22l16 19' : 'M3 3l16 19L3 41'} />
      </svg>
      <span>{next}</span>
    </button>
  )
}

/** Name, the one figure, and what it means. */
function Subject({ name, group, average }: { name: string; group: Group; average: number }) {
  return (
    <div key={name} className="an-subject">
      <h2>{name}</h2>
      <p className="an-figure">
        <strong>{rupees(group.rate)}</strong>
        <span>paid out in claims for every ₹100 of premium</span>
      </p>
      <p className="an-verdict">{verdict(group, average)}</p>
    </div>
  )
}

interface Bar { id: string; label: string; name: string; group: Group }
/** Every group side by side against the break-even line. Also the quickest way to jump to one. */
function Compare({ title, aside, bars, chosen, onPick }: { title: string; aside?: React.ReactNode; bars: Bar[]; chosen: string; onPick: (id: string) => void }) {
  const top = 230
  return (
    <section className="an-compare" aria-label={title}>
      <header><h3>{title}</h3>{aside}</header>
      <div className="an-bars" style={{ gridTemplateColumns: `repeat(${bars.length}, 1fr)` }}>
        <i className="an-even" data-mid={bars[0].group.rate < bars[bars.length - 1].group.rate || undefined} style={{ bottom: `${(100 / top) * 100}%` }}><span>₹100, break-even</span></i>
        {bars.map((b) => (
          <button key={b.id} type="button" aria-pressed={b.id === chosen} aria-label={`${b.name}, ${rupees(b.group.rate)} per ₹100`} title={`${b.name}: ${rupees(b.group.rate)}`} onClick={() => onPick(b.id)}>
            <i className={b.group.enough ? '' : 'an-rough'} style={{ height: `${(b.group.rate / top) * 100}%`, '--c': danger(rateDanger(b.group.rate)) } as React.CSSProperties}>
              <b>{b.group.rate}</b>
            </i>
          </button>
        ))}
      </div>
      <div className="an-ticks" style={{ gridTemplateColumns: `repeat(${bars.length}, 1fr)` }} aria-hidden>
        {bars.map((b) => <span key={b.id} data-on={b.id === chosen || undefined}>{b.label}</span>)}
      </div>
      {bars.some((b) => !b.group.enough) && <p className="an-note"><i className="an-rough" />Fewer than 300 claims, a rough figure</p>}
    </section>
  )
}

function Parts({ risk, id }: { risk: Risk; id: string }) {
  const v = risk.vehicles.find((x) => x.id === id)!, part = useApp((s) => s.part)
  const most = v.parts[0].claims, least = v.parts[v.parts.length - 1].claims
  return (
    <section className="an-parts" aria-label="Damage by part">
      <h3>What gets damaged</h3>
      <p className="an-note">Share of {v.claims.toLocaleString('en-IN')} claims that hit each part</p>
      <ol onMouseLeave={() => setApp({ part: null })}>
        {v.parts.slice(0, 8).map((p) => (
          <li key={p.part}>
            <button
              type="button" aria-pressed={part === p.part} data-quiet={(part && part !== p.part) || undefined}
              onMouseEnter={() => setApp({ part: p.part })} onFocus={() => setApp({ part: p.part })} onBlur={() => setApp({ part: null })} onClick={() => setApp({ part: p.part })}
            >
              <span>{partName(p.part)}</span>
              <b>{Math.round(p.share * 100)}%</b>
              <i style={{ width: `${(p.claims / most) * 100}%`, background: danger((p.claims - least) / Math.max(1, most - least)) }} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

function States({ risk }: { risk: Risk }) {
  const id = useApp((s) => s.state), hover = useApp((s) => s.hover)
  const open = risk.states.find((s) => s.id === id)
  if (id) {
    const months = open?.months ?? [], peak = Math.max(1, ...months), worst = months.indexOf(Math.max(...months))
    return (
      <section className="an-state" key={id} aria-label={id}>
        <button type="button" className="an-back" onClick={() => setApp({ state: null })}>All states</button>
        <h2>{id}</h2>
        {!open ? <p className="an-verdict">There are no policies here in the demo data.</p> : (
          <>
            <p className="an-figure"><strong>{rupees(open.rate)}</strong><span>paid out in claims for every ₹100 of premium</span></p>
            <p className="an-verdict">{verdict(open, risk.rate)}</p>
            <div className="an-months" role="img" aria-label={`Claims paid by month. ${open.month} is the worst.`}>
              {months.map((m, i) => <i key={i} data-on={i === worst || undefined} style={{ height: `${Math.max(3, (m / peak) * 100)}%` }}><span>{i === worst || ((i === 0 || i === 11) && Math.abs(i - worst) > 1) ? MONTHS[i] : ''}</span></i>)}
            </div>
            <p>{open.month} is the worst month.{open.vehicle && ` ${VEHICLE_NAME[open.vehicle]} cost the most to cover here.`}</p>
            {open.weather && <p>{open.weather[0].toUpperCase() + open.weather.slice(1)} is the costliest weather, behind {Math.round(open.weatherShare * 100)}% of what was paid.</p>}
          </>
        )}
      </section>
    )
  }
  const first = risk.states[0], second = risk.states[1]
  return (
    <section className="an-states" aria-label="States, most expensive first">
      <h2>Where claims run highest</h2>
      <p className="an-verdict">
        {first.id} leads at {rupees(first.rate)}{first.rate - second.rate <= 3 ? `, though ${second.id} is too close to call` : ''}. Higher hills and more grains mean more paid out.
      </p>
      <ol>
        {risk.states.map((s) => (
          <li key={s.id}>
            <button type="button" data-on={hover === s.id || undefined} onClick={() => setApp({ state: s.id, hover: null })} onMouseEnter={() => setApp({ hover: s.id })} onMouseLeave={() => setApp({ hover: null })}>
              <i style={{ background: danger(stateDanger(s.rate, risk.states)) }} />
              <span>{s.id}</span>
              <b>{rupees(s.rate)}</b>
            </button>
          </li>
        ))}
      </ol>
      <p className="an-note">No state reaches the ₹100 break-even line. The flat states have no policies in the demo data.</p>
    </section>
  )
}

function Finder({ risk, go }: { risk: Risk; go: (t: Target) => void }) {
  const [q, setQ] = useState(''), [miss, setMiss] = useState(false)
  return (
    <form
      className="an-find" role="search"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!q.trim()) return
        const t = await find(q, risk)
        setMiss(!t)
        if (t) { go(t); setQ(''); (document.activeElement as HTMLElement | null)?.blur() }
      }}
    >
      <input value={q} onChange={(e) => { setQ(e.target.value); setMiss(false) }} placeholder="Find women 30, vans, Kerala" aria-label="Find an age, a vehicle or a state" />
      {miss && <p role="status">Nothing matches that. Try an age, a vehicle or a state.</p>}
    </form>
  )
}

export default function AnalyticsApp() {
  const risk = useApp((s) => s.risk), failed = useApp((s) => s.failed), ready = useApp((s) => s.ready), part = useApp((s) => s.part)
  const person = useApp((s) => s.person), shownPerson = useApp((s) => s.shownPerson), vehicle = useApp((s) => s.vehicle), shownVehicle = useApp((s) => s.shownVehicle)
  const hover = useApp((s) => s.hover), state = useApp((s) => s.state)
  const [chapter, setChapter] = useState<Chapter>(() => chapterAt(story.t))
  const [dark, setDark] = useState(false)
  const scroller = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null)

  useEffect(() => { if (!risk) loadRisk().then((r) => setApp({ risk: r })).catch(() => setApp({ failed: 'The figures could not be loaded. Check your connection and reload the page.' })) }, [risk])

  useEffect(() => {
    const el = scroller.current!
    let room = 0
    const read = () => {
      const now = Math.max(1, el.scrollHeight - el.clientHeight)
      // The page changed size (window resized, phone turned): keep the place in the story, not the pixels.
      if (room && now !== room) el.scrollTop = story.target * now
      else story.target = el.scrollTop / now
      room = now
    }
    el.scrollTop = 0
    story.t = story.target = 0
    // Coming back from another page builds the scene afresh.
    Object.assign(boot, { person: false, vehicle: false, land: false, frames: 10, waited: 0 })
    setApp({ ready: false, shownPerson: null, shownVehicle: null, hover: null, state: null })
    el.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    const title = document.title
    document.title = 'GoMoto analytics'
    return () => { el.removeEventListener('scroll', read); window.removeEventListener('resize', read); document.title = title }
  }, [])

  /** The menu cuts to a chapter through a short blackout instead of replaying everything in between. */
  const cutTo = useCallback((c: Chapter) => {
    const el = scroller.current!
    setDark(true)
    window.setTimeout(() => {
      el.scrollTop = CHAPTERS[c] * (el.scrollHeight - el.clientHeight)
      story.t = story.target = CHAPTERS[c]
      window.setTimeout(() => setDark(false), 90)
    }, 260)
  }, [])
  const go = useCallback((t: Target) => {
    if ('person' in t) setApp({ person: t.person })
    else if ('vehicle' in t) setApp({ vehicle: t.vehicle, part: null })
    else setApp({ state: t.state, hover: null })
    const c: Chapter = 'person' in t ? 'people' : 'vehicle' in t ? 'vehicles' : 'states'
    const w = c === 'people' ? wordsAt('person') : c === 'vehicles' ? wordsAt('vehicle') : wordsAt('states')
    if (w < 0.9) cutTo(c)
  }, [cutTo])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const r = getApp().risk
      if (!r || (e.target as HTMLElement).closest('input')) return
      if (e.key === 'Escape') setApp({ state: null })
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!d) return
      if (wordsAt('person') > 0.5) stepPerson(d)
      else if (wordsAt('vehicle') > 0.5) stepVehicle(r, d)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  // Every frame: fade the words, turn the ink from light to dark, and keep the labels on their parts.
  const onFrame = useCallback(({ project, studio, anchors, spot }: FrameInfo) => {
    const el = page.current
    if (!el) return
    el.style.setProperty('--studio', `${(studio * 100).toFixed(1)}%`)
    el.querySelectorAll<HTMLElement>('[data-words]').forEach((n) => {
      const o = wordsAt(n.dataset.words as Words), s = o.toFixed(3)
      if (n.style.opacity === s) return
      n.style.opacity = s
      n.style.visibility = o < 0.01 ? 'hidden' : 'visible'
      n.inert = o < 0.5
    })
    setChapter((c) => (c === chapterAt(story.t) ? c : chapterAt(story.t)))

    const on = wordsAt('parts'), taken: number[] = [], middle = el.clientWidth / 2
    el.querySelectorAll<HTMLElement>('.an-tag').forEach((n, i) => {
      const a = anchors[i], line = n.previousElementSibling as HTMLElement
      const show = a && on > 0.01 ? on : 0
      n.style.opacity = line.style.opacity = `${show}`
      if (!a || !show) return
      const row = getApp().risk!.vehicles.find((v) => v.id === getApp().shownVehicle)!.parts.find((p) => p.part === a.part)!
      const text = `${partName(a.part)} ${Math.round(row.share * 100)}%`
      if (n.textContent !== text) n.textContent = text
      const p = project(a.at), left = p.x < middle - el.clientWidth * 0.07
      const wide = n.offsetWidth + 16
      // Labels rise above their part, unless that would put them on the arrow at the edge.
      const low = left && el.clientWidth > 820 && p.x - 64 - wide < el.clientWidth * 0.14 && Math.abs(p.y - 54 - el.clientHeight * 0.39) < 60
      let y = p.y + (low ? 60 : -54)
      while (taken.some((t) => Math.abs(t - y) < 34)) y += low ? 34 : -34
      taken.push(y)
      const x = low ? Math.max(wide, p.x + 20) : left ? Math.max(wide, p.x - 64) : Math.min(el.clientWidth - wide, p.x + 64)
      n.style.transform = `translate(${x}px, ${y}px) translate(${left ? '-100%' : '0'}, -50%)`
      const dx = x - p.x, dy = y - p.y
      line.style.width = `${Math.hypot(dx, dy)}px`
      line.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${Math.atan2(dy, dx)}rad)`
    })
    const pin = el.querySelector<HTMLElement>('.an-pin')
    if (pin) { const p = project(spot); pin.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)` }
  }, [])

  const p = risk?.people.find((x) => x.id === (shownPerson ?? person)), v = risk?.vehicles.find((x) => x.id === (shownVehicle ?? vehicle))
  const gender = person.split('|')[0]
  const ages = useMemo<Bar[]>(() => (risk ? BANDS.map((b) => { const g = risk.people.find((x) => x.id === `${gender}|${b}`)!; return { id: g.id, label: b.split('-')[0], name: personName(g), group: g } }) : []), [risk, gender])
  const types = useMemo<Bar[]>(() => (risk ? risk.vehicles.map((g) => ({ id: g.id, label: '', name: VEHICLE_NAME[g.id], group: g })) : []), [risk])
  const near = (list: string[], at: string, d: number) => list[(list.indexOf(at) + d + list.length) % list.length]
  const bandAt = (d: number) => near(BANDS, person.split('|')[1], d).replace('-', ' to ')
  const typeAt = (d: number) => (risk ? VEHICLE_NAME[near(risk.vehicles.map((x) => x.id), vehicle, d)] : '')
  const pinned = risk && (hover ?? state ?? risk.states[0].id), pinnedRow = risk?.states.find((s) => s.id === pinned)

  return (
    <div className="an" ref={scroller} tabIndex={-1}>
      <div className="an-track" style={{ height: `${PAGES * 100}vh` }}>
        <div className="an-page" ref={page}>
          <Suspense fallback={null}>{risk && <Stage onFrame={onFrame} />}</Suspense>

          <div className="an-labels" aria-hidden>
            {[0, 1, 2].map((i) => <div key={i}><i className="an-lead" /><span className="an-tag" data-first={(i === 0 && !part) || undefined} /></div>)}
            <div data-words="states"><span className="an-pin">{pinned}{pinnedRow ? <b>{rupees(pinnedRow.rate)}</b> : <b>No data</b>}</span></div>
          </div>

          <header className="an-top">
            <Link to="/" className="an-logo">GoMoto</Link>
            <nav aria-label="Chapters">
              {MENU.map(([id, label]) => <button key={id} type="button" aria-current={chapter === id || undefined} onClick={() => cutTo(id)}>{label}</button>)}
            </nav>
            <div className="an-tools">
              {risk && <Finder risk={risk} go={go} />}
              <Link to="/dashboard">Dashboard</Link>
            </div>
          </header>

          {risk && p && v && (
            <>
              <div className="an-intro" data-words="intro">
                <h1>Who costs the most to insure?</h1>
                <p>{risk.policies.toLocaleString('en-IN')} demo policies, measured one way: how much is paid out in claims for every ₹100 of premium.</p>
                <p className="an-cue">Scroll to raise the lights</p>
              </div>

              <div data-words="person">
                <Arrow side="left" label="Younger" next={bandAt(-1)} onClick={() => stepPerson(-1)} />
                <Arrow side="right" label="Older" next={bandAt(1)} onClick={() => stepPerson(1)} />
                <div className="an-left"><Subject name={personName(p)} group={p} average={risk.rate} /></div>
                <div className="an-right">
                  <Compare
                    title="By age" bars={ages} chosen={person} onPick={(id) => setApp({ person: id })}
                    aside={
                      <div className="an-switch" role="group" aria-label="Gender">
                        {(['M', 'F'] as const).map((g) => <button key={g} type="button" aria-pressed={gender === g} onClick={() => setApp({ person: `${g}|${person.split('|')[1]}` })}>{g === 'M' ? 'Men' : 'Women'}</button>)}
                      </div>
                    }
                  />
                </div>
              </div>

              <div data-words="vehicle">
                <Arrow side="left" label="Previous vehicle" next={typeAt(-1)} onClick={() => stepVehicle(risk, -1)} />
                <Arrow side="right" label="Next vehicle" next={typeAt(1)} onClick={() => stepVehicle(risk, 1)} />
                <div className="an-left"><Subject name={VEHICLE_NAME[v.id]} group={v} average={risk.rate} /></div>
              </div>
              <div data-words="compare"><div className="an-right"><Compare title="All nine types" bars={types} chosen={vehicle} onPick={(id) => setApp({ vehicle: id, part: null })} /></div></div>
              <div data-words="parts"><div className="an-right"><Parts risk={risk} id={v.id} /></div></div>

              <div data-words="states">
                <div className="an-scrim" />
                <div className="an-right an-right-full"><States risk={risk} /></div>
                <div className="an-foot">{!state && <span>Drag to turn the map. Click a state to open it.</span>}<Credits /></div>
              </div>
            </>
          )}

          <div className="an-cover" data-on={!ready || dark || undefined} aria-hidden={ready && !dark}>
            {!ready && <p role="status">{failed ?? 'Setting the stage'}</p>}
          </div>
          {failed && ready && <p className="an-failed" role="alert">{failed}</p>}
        </div>
      </div>
    </div>
  )
}
