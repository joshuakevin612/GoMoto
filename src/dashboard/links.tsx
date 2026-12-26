// Every record links to the ones around it: a claim to its policy and customer, a policy to its
// customer and claims. The paths open the record's sheet on its own page, so Back walks the chain.
import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

const enc = encodeURIComponent
/** A customer is their Aadhaar number. */
export const customerPath = (aadhaar: string) => `/dashboard/customers?open=${enc(aadhaar)}`
export const policyPath = (id: string) => `/dashboard/policies?open=${enc(id)}`
export const claimPath = (id: string) => `/dashboard/claims?open=${enc(id)}`
export const claimsOfPolicy = (id: string) => `/dashboard/claims?q=${enc(id)}`

/** A link inside a clickable table row: follows the link instead of opening the row. */
export function RecordLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      onClick={(e) => e.stopPropagation()}
      className="rounded-sm decoration-1 underline-offset-4 transition-colors hover:text-accent-ink hover:underline"
    >
      {children}
    </Link>
  )
}

/** Where this record sits: customer, then policy, then claim. The last item is the record itself. */
export function Trail({ items }: { items: { label: ReactNode; to?: string }[] }) {
  return (
    <nav aria-label="Related records" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px]">
      {items.map((it, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <svg viewBox="0 0 12 12" className="size-3 text-fg-subtle" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="m4.5 2.5 3.5 3.5-3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {it.to ? (
            <Link to={it.to} className="text-fg-muted underline decoration-line-strong underline-offset-[3px] hover:text-accent-ink hover:decoration-current">
              {it.label}
            </Link>
          ) : (
            <span aria-current="page" className="tabular-nums text-fg">
              {it.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  )
}
