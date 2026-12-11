import { useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import type { ClaimStatus, PolicyStatus } from './data/mock'
import { useData } from './data/store'
import { useCountUp, useSlidingIndicator } from './motion'

/**
 * Chart colours. Recharts writes these into SVG attributes, where CSS variables
 * are not reliable, so they mirror the tokens in index.css by hand.
 * Red/steel pair validated for colour-vision deficiency on #ffffff.
 */
export const VIZ = {
  surface: '#ffffff',
  ink: '#1a1a1c',
  inkMuted: '#5f5f66',
  grid: '#eeede9',
  axis: '#c9c8c2',
  premium: '#c8102e',
  claims: '#2f6fb3',
  bar: '#3d3d43',
  good: '#18632d',
  bad: '#912018',
}

// ---------- buttons ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const BTN: Record<Variant, string> = {
  primary: 'btn-primary bg-accent text-white hover:bg-accent-hover border border-transparent',
  secondary: 'bg-paper text-fg border border-line-strong hover:bg-canvas',
  ghost: 'bg-transparent text-fg-muted border border-transparent hover:bg-canvas hover:text-fg',
  danger: 'bg-paper text-error border border-line-strong hover:bg-st-red-bg',
}
export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-55 ${BTN[variant]} ${className}`}
      {...rest}
    />
  )
}

// ---------- containers ----------
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
  flush = false,
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  /** Let a table run to the panel edges. */
  flush?: boolean
}) {
  return (
    <section className={`rounded-lg border border-line bg-paper ${flush ? '' : 'p-6'} ${className}`}>
      {(title || action) && (
        <header className={`flex items-start justify-between gap-4 ${flush ? 'px-6 pb-4 pt-5' : 'mb-5'}`}>
          <div>
            {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[13px] text-fg-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

/** A row of headline figures in one panel, split by hairlines. */
export function StatStrip({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">{children}</div>
}

export function Stat({
  label,
  value,
  format,
  change,
  good,
}: {
  label: string
  value: number
  format: (n: number) => string
  change: string
  good?: boolean
}) {
  const shown = useCountUp(value)
  return (
    <div className="bg-paper px-6 py-5">
      <div className="text-[13px] text-fg-muted">{label}</div>
      <div className="mt-1.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums" aria-label={format(value)}>
        {format(shown)}
      </div>
      <div className="mt-1 text-[13px] tabular-nums text-fg-muted">
        {good === undefined ? (
          change
        ) : (
          <>
            <span className="font-medium" style={{ color: good ? VIZ.good : VIZ.bad }}>
              {change.split(' ')[0]}
            </span>{' '}
            {change.split(' ').slice(1).join(' ')}
          </>
        )}
      </div>
    </div>
  )
}

// ---------- status ----------
const TONE: Record<ClaimStatus | PolicyStatus, string> = {
  Open: 'bg-st-amber-bg text-st-amber-fg',
  'In review': 'bg-st-grey-bg text-st-grey-fg',
  Approved: 'bg-st-blue-bg text-st-blue-fg',
  Paid: 'bg-st-green-bg text-st-green-fg',
  Rejected: 'bg-st-red-bg text-st-red-fg',
  Upcoming: 'bg-st-violet-bg text-st-violet-fg',
  Active: 'bg-st-green-bg text-st-green-fg',
  'Expiring soon': 'bg-st-amber-bg text-st-amber-fg',
  Lapsed: 'bg-st-grey-bg text-st-grey-fg',
}
export function StatusTag({ status }: { status: ClaimStatus | PolicyStatus }) {
  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-px text-[13px] font-medium ${TONE[status]}`}>{status}</span>
}

// ---------- filters ----------
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const thumb = useSlidingIndicator(ref, '[aria-pressed="true"]', [value], 'width')
  return (
    <div ref={ref} role="group" aria-label={label} className="relative flex max-w-full gap-0.5 overflow-x-auto [scrollbar-width:none] rounded-md bg-canvas p-0.5">
      <span aria-hidden className="seg-thumb" style={thumb} />
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={`relative h-8 shrink-0 cursor-pointer whitespace-nowrap rounded px-3 text-sm ${
            value === o ? 'font-medium text-fg' : 'text-fg-muted hover:text-fg'
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="9" cy="9" r="6" />
        <path d="m14 14 4 4" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        name="q"
        aria-label={label}
        placeholder="Search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${INPUT} pl-9`}
      />
    </div>
  )
}

// ---------- form fields ----------
export const INPUT =
  'h-9 w-full rounded-md border border-line-strong bg-paper px-3 text-base text-fg placeholder:text-fg-subtle hover:bg-canvas/60 aria-[invalid=true]:border-error disabled:cursor-not-allowed disabled:opacity-55 sm:text-[15px]'

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  children,
  className = '',
}: {
  label: string
  htmlFor: string
  hint?: ReactNode
  error?: string
  optional?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-fg-muted"> (optional)</span>}
      </label>
      {children}
      <p key={error ? `e:${error}` : 'hint'} id={`${htmlFor}-msg`} className={`mt-1 min-h-[1lh] text-[13px] ${error ? 'msg-in text-error' : 'text-fg-muted'}`}>
        {error ?? hint}
      </p>
    </div>
  )
}

// ---------- side sheet ----------
/** A native modal dialog on the right edge: focus trap, Escape and backdrop come with it. */
export function Sheet({
  open,
  onClose,
  title,
  meta,
  children,
  footer,
  closing = false,
}: {
  closing?: boolean
  open: boolean
  onClose: () => void
  title: string
  meta?: ReactNode
  children: ReactNode
  footer: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={`sheet dash ${closing ? 'closing' : ''}`}
      aria-labelledby="sheet-title"
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <h2 id="sheet-title" className="text-lg font-semibold">
                {title}
              </h2>
              {meta && <div className="mt-0.5 text-[13px] text-fg-muted">{meta}</div>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-muted hover:bg-canvas hover:text-fg"
            >
              <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          <div className="sheet-body flex-1 overflow-y-auto px-6 py-5">{children}</div>
          <footer className="flex items-center gap-2 border-t border-line px-6 py-3.5">{footer}</footer>
        </div>
      )}
    </dialog>
  )
}

// ---------- undo bar ----------
const NOTICE_MS = 10_000
export function NoticeBar() {
  const { notice, dismissNotice } = useData()
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(dismissNotice, NOTICE_MS)
    return () => clearTimeout(t)
  }, [notice, dismissNotice])
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
      {notice && (
        <div key={notice.at} className="notice pointer-events-auto relative flex items-center gap-4 overflow-hidden rounded-lg bg-fg py-2 pl-4 pr-2 text-sm text-white shadow-[0_8px_24px_rgb(0_0_0/0.18)]">
          {notice.undo && <span aria-hidden className="notice-timer absolute inset-x-0 bottom-0 h-0.5 bg-white/40" style={{ animationDuration: `${NOTICE_MS}ms` }} />}
          <span>{notice.text}</span>
          <span className="flex gap-1">
            {notice.undo && (
              <button type="button" onClick={notice.undo} className="h-8 cursor-pointer rounded px-2.5 font-medium text-white underline-offset-2 hover:underline">
                Undo
              </button>
            )}
            <button type="button" onClick={dismissNotice} className="h-8 cursor-pointer rounded px-2.5 text-white/70 hover:text-white">
              Dismiss
            </button>
          </span>
        </div>
      )}
    </div>
  )
}

// ---------- table ----------
export interface Column<T> {
  header: string
  cell: (r: T) => ReactNode
  numeric?: boolean
  /** Hide below this width to keep the row readable on small screens. */
  hideBelow?: 'md' | 'lg' | 'xl'
}
const HIDE = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' }

/**
 * Rows open on click; the first cell is also a real button so the keyboard
 * reaches every record.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowLabel,
  onOpen,
  empty,
  setKey,
  flashId,
}: {
  /** Changing this replays the row cascade (new filter or page, not every keystroke). */
  setKey?: string
  /** The record just saved; its row glows once. */
  flashId?: string
  rows: T[]
  columns: Column<T>[]
  rowKey: (r: T) => string
  rowLabel?: (r: T) => string
  onOpen?: (r: T) => void
  empty: ReactNode
}) {
  const pad = (i: number) => `${i === 0 ? 'pl-6' : 'pl-4'} ${i === columns.length - 1 ? 'pr-6' : 'pr-4'}`
  return (
    <div className="overflow-x-auto overflow-y-hidden">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-line bg-canvas text-left text-[13px] text-fg-muted">
            {columns.map((c, i) => (
              <th key={c.header} scope="col" className={`whitespace-nowrap py-2 font-medium ${pad(i)} ${c.numeric ? 'text-right' : ''} ${c.hideBelow ? HIDE[c.hideBelow] : ''}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody key={setKey} className="rows-enter">
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="fade-in px-6 py-14">
                {empty}
              </td>
            </tr>
          )}
          {rows.map((r, n) => (
            <tr
              key={flashId === rowKey(r) ? `${rowKey(r)}*` : rowKey(r)}
              onClick={onOpen ? () => onOpen(r) : undefined}
              style={{ '--r': Math.min(n, 14) } as CSSProperties}
              className={`border-b border-line last:border-b-0 ${onOpen ? 'cursor-pointer hover:bg-canvas' : ''} ${flashId === rowKey(r) ? 'row-flash' : ''}`}
            >
              {columns.map((c, i) => (
                <td key={c.header} className={`py-2.5 align-middle ${pad(i)} ${c.numeric ? 'text-right tabular-nums' : ''} ${c.hideBelow ? HIDE[c.hideBelow] : ''}`}>
                  {i === 0 && onOpen ? (
                    <button
                      type="button"
                      onClick={(e) => (e.stopPropagation(), onOpen(r))}
                      aria-label={rowLabel ? `Open ${rowLabel(r)}` : undefined}
                      className="cursor-pointer rounded text-left hover:underline"
                    >
                      {c.cell(r)}
                    </button>
                  ) : (
                    c.cell(r)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-sm text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-fg-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Pager({ page, pages, onPage, total, noun }: { page: number; pages: number; onPage: (p: number) => void; total: number; noun: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line px-6 py-3 text-[13px] text-fg-muted">
      <span className="tabular-nums">
        {total.toLocaleString()} {noun}
      </span>
      <div className="flex items-center gap-2">
        <span className="mr-1 tabular-nums">
          Page {pages === 0 ? 0 : page + 1} of {pages}
        </span>
        <Button disabled={page <= 0} onClick={() => onPage(page - 1)} className="h-8">
          Previous
        </Button>
        <Button disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="h-8">
          Next
        </Button>
      </div>
    </div>
  )
}

export function Mono({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap font-mono text-[13px] text-fg-muted">{children}</span>
}

// ---------- dates for <input type="date"> (local time, no UTC shift) ----------
export const toInputDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const fromInputDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : null
}

/** The primary button's label right after a save went through. */
export function SavedLabel() {
  return (
    <span className="saved-pop inline-flex items-center gap-1.5">
      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
        <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Saved
    </span>
  )
}
