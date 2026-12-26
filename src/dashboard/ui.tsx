import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { type Car, type ClaimStatus, type PolicyStatus } from './data/mock'
import { useData } from './data/store'
import { reducedMotion, useSeen, useSlidingIndicator } from './motion'
import { useTheme } from './theme'

// ---------- buttons ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const BTN: Record<Variant, string> = {
  primary: 'btn-primary bg-accent text-on-accent font-medium hover:bg-accent-hover border border-transparent',
  secondary: 'bg-paper text-fg border border-line-strong hover:bg-canvas',
  ghost: 'bg-transparent text-fg-muted border border-transparent hover:bg-canvas hover:text-fg',
  danger: 'bg-transparent text-fg-muted border border-transparent hover:bg-canvas hover:text-fg',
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
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`${className}`}>
      {(title || action) && (
        <header className={`flex items-start justify-between gap-4 mb-8`}>
          <div>
            {title && <h2 className="t-heading text-[clamp(1.75rem,2.6vw,2.5rem)]"><Rise>{title}</Rise></h2>}
            {subtitle && <p className="mt-2 max-w-[62ch] text-sm text-fg-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

/**
 * A figure on an odometer: every digit is a reel that rolls to its number, units first, the way a car counts
 * kilometres. It rolls up from zero when it appears and on from the old reading when the data changes.
 */
export function Odometer({ text }: { text: string }) {
  const [on, setOn] = useState(reducedMotion)
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)))
    return () => cancelAnimationFrame(id)
  }, [])
  const chars = [...text]
  return (
    <span className="odo">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {chars.map((c, i) => {
          const place = chars.length - i // from the right, so a reel keeps its place when the figure grows
          return /\d/.test(c) ? (
            <span key={place} className="odo-window">
              <span className="odo-reel" style={{ '--d': on ? Number(c) : 0, '--p': place } as CSSProperties}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n}>{n}</span>)}
              </span>
            </span>
          ) : (
            <span key={place} className="whitespace-pre">{c}</span>
          )
        })}
      </span>
    </span>
  )
}

/** An Indian number plate, with the blue IND strip. */
export function Plate({ car, size = 'sm' }: { car: Car; size?: 'sm' | 'lg' }) {
  return (
    <span className={`plate ${size === 'lg' ? 'plate-lg' : ''}`}>
      <span aria-hidden className="plate-ind">IND</span>
      <span className="plate-no">{car.plate}</span>
    </span>
  )
}

/** A headline figure and what it counts, hung from a hairline. */
export function Stat({ label, value }: { label: string; value: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <div ref={ref} className="rule pt-7" data-on={seen || undefined}>
      <div className="figure min-h-[1em] text-[clamp(3.5rem,6vw,5.75rem)]">{seen && <Odometer text={value} />}</div>
      <div className="mt-6 text-fg-muted">{label}</div>
    </div>
  )
}

/** One line of a heading, coming up from behind its own baseline the first time it is seen. */
export function Rise({ children }: { children: ReactNode }) {
  const [ref, seen] = useSeen<HTMLSpanElement>()
  return <span ref={ref} className="rise" data-on={seen || undefined}><span>{children}</span></span>
}

// ---------- status ----------
/** The word carries the state. The Lamp picks out what is waiting on someone; what is finished steps back. */
const TONE: Record<ClaimStatus | PolicyStatus, string> = {
  Open: 'text-accent-ink',
  'In review': 'text-fg',
  Approved: 'text-fg',
  Paid: 'text-fg-muted',
  Rejected: 'text-fg-muted',
  Upcoming: 'text-fg-muted',
  Active: 'text-fg',
  'Expiring soon': 'text-accent-ink',
  Lapsed: 'text-fg-muted',
}
export function StatusTag({ status }: { status: ClaimStatus | PolicyStatus }) {
  return <span className={`whitespace-nowrap ${TONE[status]}`}>{status}</span>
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
    <div ref={ref} role="group" aria-label={label} className="relative flex max-w-full gap-7 overflow-x-auto [scrollbar-width:none]">
      <span aria-hidden className="seg-thumb" style={thumb} />
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={`relative h-10 shrink-0 cursor-pointer whitespace-nowrap ${
            value === o ? 'text-fg' : 'text-fg-muted hover:text-fg'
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
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-0 top-1/2 size-4 -translate-y-1/2 text-fg-muted" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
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
        className="h-10 w-full border-0 border-b border-line-strong bg-transparent pl-7 text-base text-fg placeholder:text-fg-muted hover:border-fg-muted focus:border-accent"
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
    <div className={`pb-2 ${className}`}>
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
  const theme = useTheme()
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
      data-theme={theme}
      aria-labelledby="sheet-title"
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pb-5 pt-6">
            <div className="min-w-0">
              <h2 id="sheet-title" className="t-heading text-[1.625rem]">
                {title}
              </h2>
              {meta && <div className="mt-2.5 text-sm text-fg-muted">{meta}</div>}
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
        <div key={notice.at} className="notice pointer-events-auto relative flex items-center gap-4 overflow-hidden rounded-lg bg-notice py-2 pl-4 pr-2 text-sm text-on-notice shadow-[0_8px_24px_rgb(0_0_0/0.18)]">
          {notice.undo && <span aria-hidden className="notice-timer absolute inset-x-0 bottom-0 h-0.5 bg-on-notice/40" style={{ animationDuration: `${NOTICE_MS}ms` }} />}
          <span>{notice.text}</span>
          <span className="flex gap-1">
            {notice.undo && (
              <button type="button" onClick={notice.undo} className="h-8 cursor-pointer rounded px-2.5 font-medium text-on-notice underline-offset-2 hover:underline">
                Undo
              </button>
            )}
            <button type="button" onClick={dismissNotice} className="h-8 cursor-pointer rounded px-2.5 text-on-notice/70 hover:text-on-notice">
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
  const pad = (i: number) => `${i === 0 ? '' : 'pl-6'}`
  return (
    <div className="list overflow-x-auto overflow-y-hidden">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-line text-left text-sm text-fg-muted">
            {columns.map((c, i) => (
              <th key={c.header} scope="col" className={`whitespace-nowrap pb-4 font-normal ${pad(i)} ${c.numeric ? 'text-right' : ''} ${c.hideBelow ? HIDE[c.hideBelow] : ''}`}>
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
              className={`border-b border-line ${onOpen ? 'cursor-pointer' : ''} ${flashId === rowKey(r) ? 'row-flash' : ''}`}
            >
              {columns.map((c, i) => (
                <td key={c.header} className={`py-5 align-middle ${pad(i)} ${c.numeric ? 'text-right tabular-nums' : ''} ${c.hideBelow ? HIDE[c.hideBelow] : ''}`}>
                  {i === 0 && onOpen ? (
                    <button
                      type="button"
                      onClick={(e) => (e.stopPropagation(), onOpen(r))}
                      aria-label={rowLabel ? `Open ${rowLabel(r)}` : undefined}
                      className="cursor-pointer rounded text-left"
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
    <div className="flex items-center justify-between gap-4 pt-8 text-sm text-fg-muted">
      <span className="tabular-nums">
        {total.toLocaleString('en-IN')} {total === 1 ? noun.replace(/ies$/, 'y').replace(/s$/, '') : noun}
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
  return <span className="whitespace-nowrap text-[13px] tabular-nums text-fg-muted">{children}</span>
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

/** What a row is about, with the detail that places it on a quieter line below. */
export function Lead({ children, sub }: { children: ReactNode; sub: ReactNode }) {
  return (
    <span className="block">
      <span className="block text-[1.125rem] leading-snug tracking-[-0.015em]">{children}</span>
      <span className="mt-0.5 block text-sm text-fg-muted">{sub}</span>
    </span>
  )
}
