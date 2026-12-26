// Ctrl+K (or /) finds anything on the book: a policy or claim number, a person, a plate, a model,
// a page, or an action. Type, move with the arrow keys, Enter to go.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from './data/store'
import { fmtDate, fmtMoney } from './format'
import { fmtAadhaar } from '../shared/india'
import { carName } from './data/mock'
import { claimPath, customerPath, policyPath } from './links'
import { NAV } from './nav'
import { setTheme, useTheme } from './theme'

type Item = { id: string; group: string; label: string; hint?: string; hay: string; go: () => void }

const GROUPS = ['Go to', 'Actions', 'Customers', 'Policies', 'Claims'] as const
const PER_GROUP = 5
const squash = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '')

/** Opens on Ctrl/Cmd+K anywhere, or / when not typing. */
export function usePaletteKeys(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        open()
      } else if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
}

export function Palette({ onClose }: { onClose: () => void }) {
  const { customers, policies, claims, live, setLive, edited, reset } = useData()
  const theme = useTheme()
  const nav = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const go = (to: string) => () => nav(to, { viewTransition: true })

  const items = useMemo<Item[]>(() => {
    const out: Item[] = []
    for (const n of NAV) out.push({ id: `nav:${n.to}`, group: 'Go to', label: n.label, hay: n.label, go: go(n.to) })
    out.push({ id: 'nav:/', group: 'Go to', label: 'Home', hint: 'The landing page', hay: 'home landing', go: go('/') })
    out.push(
      { id: 'act:policy', group: 'Actions', label: 'New policy', hay: 'new policy add create', go: go('/dashboard/policies?open=new') },
      { id: 'act:claim', group: 'Actions', label: 'New claim', hay: 'new claim file log create', go: go('/dashboard/claims?open=new') },
      {
        id: 'act:theme',
        group: 'Actions',
        label: theme === 'light' ? 'Switch to the night theme' : 'Switch to the light theme',
        hay: 'theme dark light night colour mode',
        go: () => setTheme(theme === 'light' ? 'night' : 'light'),
      },
      {
        id: 'act:live',
        group: 'Actions',
        label: live ? 'Pause new claims' : 'Let new claims arrive',
        hay: 'live demo pause resume stop start simulate activity',
        go: () => setLive(!live),
      },
    )
    if (edited) out.push({ id: 'act:reset', group: 'Actions', label: 'Reset sample data', hay: 'reset sample data restore demo original', go: reset })
    const plates = new Map<string, string[]>()
    const held = new Map<string, number>()
    for (const p of policies) {
      held.set(p.aadhaar, (held.get(p.aadhaar) ?? 0) + 1)
      const own = plates.get(p.aadhaar) ?? plates.set(p.aadhaar, []).get(p.aadhaar)!
      if (!own.includes(p.car.plate)) own.push(p.car.plate)
      out.push({
        id: `p:${p.id}`,
        group: 'Policies',
        label: `${carName(p.car)}, ${p.holder}`,
        hint: `${p.id}, ${p.car.plate}, ${p.status}`,
        hay: `${p.id} ${p.holder} ${carName(p.car)} ${p.car.plate} ${squash(p.car.plate)} ${p.aadhaar} ${p.cover}`,
        go: go(policyPath(p.id)),
      })
    }
    for (const c of customers) {
      const cars = plates.get(c.aadhaar) ?? []
      out.push({
        id: `c:${c.aadhaar}`,
        group: 'Customers',
        label: c.name,
        hint: `${fmtAadhaar(c.aadhaar)}, ${cars.length} ${cars.length === 1 ? 'car' : 'cars'}`,
        hay: `${c.name} ${c.aadhaar} ${c.city} ${cars.map(squash).join(' ')}`,
        go: go(customerPath(c.aadhaar)),
      })
    }
    for (const c of claims)
      out.push({
        id: `cl:${c.id}`,
        group: 'Claims',
        label: `${c.incident}, ${c.holder}`,
        hint: `${c.id}, ${fmtMoney(c.claimed)}, ${fmtDate(c.reported)}, ${c.status}`,
        hay: `${c.id} ${c.policyId} ${c.holder} ${c.vehicle} ${c.incident} ${c.status}`,
        go: go(claimPath(c.id)),
      })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, policies, claims, theme, live, edited])

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const pool = words.length
      ? items.filter((it) => {
          const h = it.hay.toLowerCase()
          return words.every((w) => h.includes(w) || h.includes(squash(w)))
        })
      : items.filter((it) => it.group === 'Go to' || it.group === 'Actions')
    // Matches at the start of a word or id rank first.
    const first = words[0] ?? ''
    const score = (it: Item) => (it.hay.toLowerCase().startsWith(first) ? 0 : it.label.toLowerCase().split(/[\s,]+/).some((w) => w.startsWith(first)) ? 1 : 2)
    return GROUPS.flatMap((g) =>
      pool
        .filter((it) => it.group === g)
        .sort((a, b) => score(a) - score(b))
        .slice(0, PER_GROUP),
    )
  }, [items, q])

  useEffect(() => setAt(0), [q])
  useEffect(() => {
    list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const pick = (it: Item | undefined) => {
    if (!it) return
    onClose()
    it.go()
  }

  let last = ''
  const rows: ReactNode[] = []
  shown.forEach((it, i) => {
    if (it.group !== last) {
      rows.push(
        <li key={`h:${it.group}`} role="presentation" className="px-3 pb-1.5 pt-4 text-[12px] font-medium text-fg-subtle first:pt-2">
          {it.group}
        </li>,
      )
      last = it.group
    }
    rows.push(
      <li
        key={it.id}
        id={`pal-${i}`}
        data-i={i}
        role="option"
        aria-selected={i === at}
        onMouseMove={() => setAt(i)}
        onClick={() => pick(it)}
        className={`flex cursor-pointer items-baseline justify-between gap-4 rounded-md px-3 py-2 ${i === at ? 'bg-accent-soft text-fg' : 'text-fg'}`}
      >
        <span className="truncate">{it.label}</span>
        {it.hint && <span className="shrink-0 text-[13px] tabular-nums text-fg-muted">{it.hint}</span>}
      </li>,
    )
  })

  return (
    <dialog
      ref={ref}
      className="palette dash"
      data-theme={theme}
      aria-label="Find anything"
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0 text-fg-muted" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.2 13.2 3.3 3.3" strokeLinecap="round" />
        </svg>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setAt((a) => Math.min(a + 1, shown.length - 1)))
            else if (e.key === 'ArrowUp') (e.preventDefault(), setAt((a) => Math.max(a - 1, 0)))
            else if (e.key === 'Enter') (e.preventDefault(), pick(shown[at]))
          }}
          role="combobox"
          aria-expanded
          aria-controls="pal-list"
          aria-activedescendant={shown.length ? `pal-${at}` : undefined}
          placeholder="Find a name, Aadhaar number, plate, policy or claim"
          className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-fg outline-none placeholder:text-fg-subtle"
        />
        <kbd className="hidden rounded border border-line px-1.5 py-0.5 font-sans text-[12px] text-fg-muted sm:inline">Esc</kbd>
      </div>
      <ul ref={list} id="pal-list" role="listbox" className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
        {rows}
        {!shown.length && <li className="px-3 py-8 text-center text-fg-muted">Nothing matches “{q.trim()}”. Try a surname, an Aadhaar number, or a plate like MH 12.</li>}
      </ul>
      <div className="flex gap-5 border-t border-line px-4 py-2.5 text-[12px] text-fg-subtle">
        <span>Arrow keys to move</span>
        <span>Enter to open</span>
        <span className="ml-auto">Ctrl K or / from anywhere</span>
      </div>
    </dialog>
  )
}
