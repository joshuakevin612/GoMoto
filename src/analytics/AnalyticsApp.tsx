import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { askData, getInsight, hasKey, type Insight, type SceneConfig } from './ai'
import { BODY_LABEL, loadAgg, MONTHS, SKIES, TODS, topBody, thermal, type Gender, type Metric } from './data'
import { getApp, setApp, useApp, VEHICLES, type Mode } from './store'

const Scene = lazy(() => import('./scene/Scene'))

const SKY_LABEL: Record<string, string> = { clear: 'Clear', rain: 'Rain', flood: 'Flood', fog: 'Fog', hail: 'Hail', heat: 'Heat' }
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'people', label: 'People', hint: 'Who claims' },
  { id: 'car', label: 'Cars', hint: 'What breaks' },
  { id: 'map', label: 'States', hint: 'Where it pours' },
]
const METRICS: { id: Metric; label: string }[] = [{ id: 'frequency', label: 'How often' }, { id: 'severity', label: 'How big' }, { id: 'cost', label: 'Cost per policy' }]

function Chip({ on, children, onClick, title }: { on?: boolean; children: React.ReactNode; onClick: () => void; title?: string }) {
  return (
    <button type="button" title={title} onClick={onClick} aria-pressed={on}
      className={`rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${on ? 'border-white bg-white text-black' : 'border-white/25 bg-black/35 text-white/85 hover:border-white/60 hover:bg-black/55'}`}>
      {children}
    </button>
  )
}

function Glass({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-white/15 bg-black/45 backdrop-blur-md ${className}`}>{children}</div>
}

function applyConfig(c: SceneConfig) {
  setApp({
    mode: c.mode, sky: c.sky, tod: c.tod,
    ...(c.band !== undefined ? { band: c.band } : {}), ...(c.gender ? { gender: c.gender } : {}), ...(c.body !== undefined ? { body: c.body, split: c.mode === 'car' ? true : getApp().split } : {}),
    ...(c.state !== undefined ? { state: c.state } : {}), ...(c.month !== undefined ? { month: c.month, allYear: false, autoplay: false } : {}),
  })
}

export default function AnalyticsApp() {
  const data = useApp((a) => a.data)
  const mode = useApp((a) => a.mode)
  const sky = useApp((a) => a.sky)
  const tod = useApp((a) => a.tod)
  const [error, setError] = useState('')

  useEffect(() => { loadAgg().then((d) => setApp({ data: d })).catch((e) => setError(String(e))) }, [])

  // Keyboard: arrows move the selection, space splits / plays, W and T cycle weather and time.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      const a = getApp(); if (!a.data) return
      const n = a.data.agg.bands.length
      const k = e.key.toLowerCase()
      if (k === '1') setApp({ mode: 'people' }); else if (k === '2') setApp({ mode: 'car' }); else if (k === '3') setApp({ mode: 'map' })
      else if (k === 'w') setApp({ sky: SKIES[(SKIES.indexOf(a.sky) + 1) % SKIES.length] })
      else if (k === 't') setApp({ tod: TODS[(TODS.indexOf(a.tod) + 1) % TODS.length] })
      else if (k === 'arrowright' || k === 'd') { if (a.mode === 'people') setApp({ band: (a.band + 1) % n }); else if (a.mode === 'car') setApp({ body: (a.body + 1) % VEHICLES.length }); else setApp({ month: (a.month + 1) % 12, autoplay: false, allYear: false }) }
      else if (k === 'arrowleft' || k === 'a') { if (a.mode === 'people') setApp({ band: (a.band + n - 1) % n }); else if (a.mode === 'car') setApp({ body: (a.body + VEHICLES.length - 1) % VEHICLES.length }); else setApp({ month: (a.month + 11) % 12, autoplay: false, allYear: false }) }
      else if (k === ' ') { e.preventDefault(); if (a.mode === 'car') setApp({ split: !a.split }); else if (a.mode === 'map') setApp({ autoplay: !a.autoplay }) }
      else if (k === 'g' && a.mode === 'people') setApp({ gender: a.gender === 'M' ? 'F' : 'M' })
      else if (k === 'm' && a.mode === 'people') { const o: Metric[] = ['frequency', 'severity', 'cost']; setApp({ metric: o[(o.indexOf(a.metric) + 1) % 3] }) }
      else if (k === 'enter') handOff()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (error) return <div className="grid h-full place-items-center bg-black p-8 text-center text-white/80">Could not load the analytics data. Run <code className="mx-1 rounded bg-white/10 px-1">node scripts/build-analytics.mjs</code> first.<br />{error}</div>

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white" style={{ fontFamily: 'var(--font-ui)' }}>
      <Suspense fallback={null}><Scene /></Suspense>
      {!data && <div className="absolute inset-0 grid place-items-center bg-black text-white/70">Loading the data…</div>}
      {data && <>
        <TopBar mode={mode} />
        <Controls />
        <Insight key={`${mode}`} />
        <Legend mode={mode} />
        <div className="pointer-events-none absolute bottom-3 right-4 hidden text-[11px] text-white/45 md:block">Arrow keys: next · Space: split / play · W weather · T time · 1 2 3 pieces · Enter: drill in</div>
      </>}
      <span className="sr-only" aria-live="polite">{`${mode} view, ${sky}, ${tod}`}</span>
    </div>
  )
}

/** One click jumps to the cars of whoever or wherever is selected. */
function handOff() {
  const a = getApp(); if (!a.data) return
  const agg = a.data.agg
  if (a.mode === 'people') { const key = `${agg.bands[a.band]}|${a.gender}`; setApp({ mode: 'car', body: Math.max(0, VEHICLES.indexOf(topBody(agg, key) as (typeof VEHICLES)[number])) }) }
  else if (a.mode === 'map' && a.state) setApp({ mode: 'car', body: Math.max(0, VEHICLES.indexOf(topBody(agg, a.state) as (typeof VEHICLES)[number])) })
}

function TopBar({ mode }: { mode: Mode }) {
  return (
    <div className="pointer-events-none absolute left-0 right-0 top-0 flex items-start justify-between p-4">
      <div className="pointer-events-auto flex items-center gap-3">
        <Link to="/dashboard" className="rounded-full border border-white/25 bg-black/35 px-3 py-1.5 text-[13px] text-white/85 hover:border-white/60">← Dashboard</Link>
        <Glass className="flex p-1">
          {MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => setApp({ mode: m.id })} aria-pressed={mode === m.id}
              className={`rounded-lg px-4 py-1.5 text-left transition-colors ${mode === m.id ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10'}`}>
              <div className="text-sm font-semibold leading-tight">{m.label}</div>
              <div className={`text-[11px] leading-tight ${mode === m.id ? 'text-black/60' : 'text-white/50'}`}>{m.hint}</div>
            </button>
          ))}
        </Glass>
      </div>
      <Headline />
    </div>
  )
}

function Headline() {
  const mode = useApp((a) => a.mode), gender = useApp((a) => a.gender), band = useApp((a) => a.band), body = useApp((a) => a.body), month = useApp((a) => a.month), allYear = useApp((a) => a.allYear), data = useApp((a) => a.data)
  const sky = useApp((a) => a.sky), tod = useApp((a) => a.tod), state = useApp((a) => a.state)
  const cond = sky === 'clear' && tod === 'day' ? '' : `${SKY_LABEL[sky]} · ${tod}`
  const main = mode === 'people' ? `${gender === 'M' ? 'Men' : 'Women'}, ${data?.agg.bands[band]}` : mode === 'car' ? BODY_LABEL[VEHICLES[body]] : allYear ? 'All year' : MONTHS[month]
  return (
    <div className="text-right drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
      <div className="text-3xl font-semibold tracking-tight">{main}</div>
      <div className="text-sm text-white/70">{[cond, mode === 'map' && state ? state : ''].filter(Boolean).join(' · ') || 'All weather, any time'}</div>
    </div>
  )
}

function Controls() {
  const mode = useApp((a) => a.mode), sky = useApp((a) => a.sky), tod = useApp((a) => a.tod)
  const gender = useApp((a) => a.gender), metric = useApp((a) => a.metric), split = useApp((a) => a.split)
  const month = useApp((a) => a.month), allYear = useApp((a) => a.allYear), autoplay = useApp((a) => a.autoplay)
  const body = useApp((a) => a.body), band = useApp((a) => a.band), state = useApp((a) => a.state), data = useApp((a) => a.data)!
  const n = data.agg.bands.length
  return (
    <div className="absolute bottom-10 left-0 right-0 flex flex-col items-center gap-2 px-4">
      {mode === 'people' && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Chip onClick={() => setApp({ band: (band + n - 1) % n })} title="Previous">◀</Chip>
          <Chip on={gender === 'M'} onClick={() => setApp({ gender: 'M' as Gender })}>Men</Chip>
          <Chip on={gender === 'F'} onClick={() => setApp({ gender: 'F' as Gender })}>Women</Chip>
          <Chip onClick={() => setApp({ band: (band + 1) % n })} title="Next">▶</Chip>
          <span className="mx-1 h-5 w-px bg-white/25" />
          {METRICS.map((m) => <Chip key={m.id} on={metric === m.id && sky === 'clear' && tod === 'day'} onClick={() => setApp({ metric: m.id, sky: 'clear', tod: 'day' })}>{m.label}</Chip>)}
          <span className="mx-1 h-5 w-px bg-white/25" />
          <Chip onClick={handOff}>Their cars →</Chip>
        </div>
      )}
      {mode === 'car' && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Chip onClick={() => setApp({ body: (body + VEHICLES.length - 1) % VEHICLES.length })}>◀</Chip>
          {VEHICLES.map((v, i) => <Chip key={v} on={body === i} onClick={() => setApp({ body: i })}>{BODY_LABEL[v].split(' ')[0]}</Chip>)}
          <Chip onClick={() => setApp({ body: (body + 1) % VEHICLES.length })}>▶</Chip>
          <span className="mx-1 h-5 w-px bg-white/25" />
          <Chip on={split} onClick={() => setApp({ split: !split })}>{split ? 'Put back together' : 'Split apart'}</Chip>
        </div>
      )}
      {mode === 'map' && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <Chip on={autoplay && !allYear} onClick={() => setApp({ autoplay: !autoplay, allYear: false })}>{autoplay && !allYear ? 'Pause' : 'Play'}</Chip>
          {MONTHS.map((m, i) => <Chip key={m} on={!allYear && month === i} onClick={() => setApp({ month: i, allYear: false, autoplay: false })}>{m.slice(0, 3)}</Chip>)}
          <Chip on={allYear} onClick={() => setApp({ allYear: !allYear })}>All year</Chip>
          {state && <Chip onClick={handOff}>{state} cars →</Chip>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {SKIES.map((s) => <Chip key={s} on={sky === s} onClick={() => setApp({ sky: s })}>{SKY_LABEL[s]}</Chip>)}
        <span className="mx-1 h-5 w-px bg-white/25" />
        {TODS.map((t) => <Chip key={t} on={tod === t} onClick={() => setApp({ tod: t })}>{t[0].toUpperCase() + t.slice(1)}</Chip>)}
      </div>
    </div>
  )
}

function Legend({ mode }: { mode: Mode }) {
  const stops = useMemo(() => Array.from({ length: 8 }, (_, i) => thermal(i / 7).map((v) => Math.round(v * 255)).join(',')), [])
  const split = useApp((a) => a.split)
  if (mode === 'car' && split) return (
    <Glass className="absolute left-4 top-24 w-48 p-3 text-xs">
      <div className="mb-1.5 text-white/80">Share of claim cost</div>
      <div className="h-2.5 rounded-full" style={{ background: `linear-gradient(90deg, ${stops.map((c) => `rgb(${c})`).join(',')})` }} />
      <div className="mt-1 flex justify-between text-white/55"><span>low</span><span>high</span></div>
    </Glass>
  )
  if (mode === 'people') return (
    <Glass className="absolute left-4 top-24 w-48 p-3 text-xs">
      <div className="mb-1.5 text-white/80">Spotlight = risk</div>
      <div className="h-2.5 rounded-full" style={{ background: 'linear-gradient(90deg, rgb(31,217,128), rgb(255,184,20), rgb(255,20,26))' }} />
      <div className="mt-1 flex justify-between text-white/55"><span>low</span><span>high</span></div>
    </Glass>
  )
  if (mode === 'map') return (
    <Glass className="absolute left-4 top-24 w-56 p-3 text-xs text-white/75">
      <div className="mb-1 font-medium text-white/90">Reservoir = claims paid ÷ premium</div>
      <div className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-[#0e6fa8]" /> filling</div>
      <div className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-[#ff3b2a]" /> overflow: paid more than collected</div>
    </Glass>
  )
  return null
}

function Insight() {
  const data = useApp((a) => a.data)!
  const mode = useApp((a) => a.mode), sky = useApp((a) => a.sky), tod = useApp((a) => a.tod), gender = useApp((a) => a.gender), band = useApp((a) => a.band)
  const metric = useApp((a) => a.metric), body = useApp((a) => a.body), month = useApp((a) => a.month), allYear = useApp((a) => a.allYear), state = useApp((a) => a.state)
  const [ins, setIns] = useState<Insight | null>(null)
  const [open, setOpen] = useState(true)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const states = useMemo(() => data.geo.map((g) => g.name).filter((n) => (data.agg.premium[n] ?? 0) > 0), [data])

  useEffect(() => {
    let live = true
    const id = setTimeout(() => { getInsight(data.agg, getApp()).then((r) => { if (live) setIns(r) }) }, 250)
    return () => { live = false; clearTimeout(id) }
  }, [data, mode, sky, tod, gender, band, metric, body, month, allYear, state])

  const ask = useCallback(async () => {
    if (!q.trim()) return
    setBusy(true); setNote('')
    const r = await askData(data.agg, q, getApp(), states)
    applyConfig(r.cfg); setNote(`Showing: ${r.cfg.mode}${r.source === 'gemini' ? ' (Gemini)' : ''}`); setBusy(false)
  }, [q, data, states])

  return (
    <div className="pointer-events-auto absolute right-4 top-28 w-[340px] max-w-[calc(100vw-2rem)]">
      <Glass className="p-3.5">
        <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left text-[11px] uppercase tracking-wider text-white/55">
          <span>Insight {ins ? `· ${ins.source === 'gemini' ? 'Gemini' : 'built-in'}` : ''}</span><span>{open ? '–' : '+'}</span>
        </button>
        {open && ins && (
          <div className="mt-2">
            <div className="text-[15px] font-semibold leading-snug">{ins.headline}</div>
            <div className="mt-1.5 text-[13px] leading-snug text-white/70">{ins.evidence}</div>
            <div className="mt-2 flex gap-2 text-[11px]"><span className="rounded bg-white/10 px-2 py-0.5">{ins.factor}</span><span className="rounded bg-white/10 px-2 py-0.5">{ins.segment}</span></div>
          </div>
        )}
        {open && (
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask() }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask: SUVs in hail, women 25 at night…" aria-label="Ask your data"
              className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black/40 px-3 py-1.5 text-[13px] text-white outline-none placeholder:text-white/35 focus:border-white/60" />
            <button type="submit" disabled={busy} className="rounded-lg bg-white px-3 py-1.5 text-[13px] font-semibold text-black disabled:opacity-50">{busy ? '…' : 'Show'}</button>
          </form>
        )}
        {open && note && <div className="mt-1.5 text-[11px] text-white/50">{note}{!hasKey ? ' · set VITE_GEMINI_API_KEY for Gemini' : ''}</div>}
      </Glass>
    </div>
  )
}
