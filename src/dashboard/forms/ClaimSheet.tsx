import { useState } from 'react'
import { Link } from 'react-router-dom'
import { carName, CLAIM_STATUSES, HANDLERS, INCIDENT_TYPES, TODAY, type Claim, type ClaimStatus, type IncidentType, type Policy } from '../data/mock'
import { useData } from '../data/store'
import { customerPath, policyPath, Trail } from '../links'
import { CURRENCY_SYMBOL, fmtDate, fmtMoney } from '../format'
import { Button, Field, SavedLabel, fromInputDate, INPUT, Sheet, StatusTag, toInputDate } from '../ui'
import { reducedMotion, useAnimatedClose } from '../motion'
import { isMoney, useForm } from './useForm'

type Values = {
  policyId: string
  incident: string
  reported: string
  claimed: string
  handler: string
  status: string
  approved: string
}

const settles = (s: string) => s === 'Approved' || s === 'Paid'

function makeValidate(policies: Map<string, Policy>) {
  return (v: Values) => {
    const e: Partial<Record<keyof Values, string>> = {}
    const p = policies.get(v.policyId.trim().toUpperCase())
    const reported = fromInputDate(v.reported)
    if (!v.policyId.trim()) e.policyId = 'Enter the policy number, for example GM-P-100123.'
    else if (!p) e.policyId = 'No policy has that number. Check it on the Policies page.'
    if (!reported) e.reported = 'Pick the date the incident was reported.'
    else if (reported > TODAY) e.reported = 'The reported date can’t be in the future.'
    else if (p && (reported < p.start || reported >= p.end))
      e.reported = `The policy only covers ${fmtDate(p.start)} to ${fmtDate(p.end)}.`
    if (p && p.cover === 'Third-party only' && v.incident !== 'Third-party liability')
      e.incident = 'This policy is third-party only, so it covers third-party liability alone.'
    if (!isMoney(v.claimed)) e.claimed = 'Enter the amount claimed in rupees, more than 0.'
    if (settles(v.status)) {
      if (!isMoney(v.approved)) e.approved = 'Enter the amount agreed in rupees.'
      else if (isMoney(v.claimed) && Number(v.approved) > Number(v.claimed)) e.approved = 'The settlement can’t be more than the amount claimed.'
    }
    return e
  }
}

/** File a claim (no `claim`) or update and delete an existing one. */
export function ClaimSheet({ claim, policyId, onClose }: { claim?: Claim; policyId?: string; onClose: () => void }) {
  const { policies, addClaim, updateClaim, deleteClaim } = useData()
  const [closing, close] = useAnimatedClose(onClose)
  const [saved, setSaved] = useState(false)
  const byId = new Map(policies.map((p) => [p.id, p]))
  const f = useForm<Values>(
    claim
      ? {
          policyId: claim.policyId,
          incident: claim.incident,
          reported: toInputDate(claim.reported),
          claimed: String(claim.claimed),
          handler: claim.handler,
          status: claim.status,
          approved: claim.approved ? String(claim.approved) : '',
        }
      : { policyId: policyId ?? '', incident: 'Collision', reported: toInputDate(TODAY), claimed: '', handler: HANDLERS[0], status: 'Open', approved: '' },
    makeValidate(byId),
    'claim',
  )
  const v = f.values
  const policy = byId.get(v.policyId.trim().toUpperCase())

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (saved || !f.submit()) return
    const draft = {
      policyId: policy!.id,
      incident: v.incident as IncidentType,
      reported: fromInputDate(v.reported)!,
      claimed: Math.round(Number(v.claimed)),
      approved: settles(v.status) ? Math.round(Number(v.approved)) : 0,
      handler: v.handler,
      status: v.status as ClaimStatus,
    }
    if (claim) updateClaim(claim.id, draft)
    else addClaim(draft)
    // A beat to see the tick, then the sheet leaves.
    setSaved(true)
    setTimeout(close, reducedMotion() ? 0 : 520)
  }

  return (
    <Sheet
      open
      closing={closing}
      onClose={close}
      title={claim ? `${claim.incident}, ${claim.holder}` : 'New claim'}
      meta={
        claim ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Trail
              items={[
                { label: claim.holder, to: customerPath(claim.aadhaar) },
                { label: claim.policyId, to: policyPath(claim.policyId) },
                { label: claim.id },
              ]}
            />
            <StatusTag status={claim.status} />
            {claim.paidOn && <span>Paid {fmtDate(claim.paidOn)}</span>}
          </span>
        ) : (
          undefined
        )
      }
      footer={
        <>
          <Button variant="primary" type="submit" form="claim-form">
            {saved ? <SavedLabel /> : claim ? 'Save changes' : 'File claim'}
          </Button>
          <Button onClick={close}>Cancel</Button>
          {claim && (
            <Button
              variant="danger"
              className="ml-auto"
              onClick={() => {
                deleteClaim(claim.id)
                close()
              }}
            >
              Delete claim
            </Button>
          )}
        </>
      }
    >
      <form id="claim-form" onSubmit={save} noValidate className="space-y-1">
        <Field
          label="Policy number"
          htmlFor="claim-policyId"
          error={f.errorFor('policyId')}
          hint={
            policy ? (
              <>
                {policy.holder}, {carName(policy.car)} ({policy.car.plate}). {policy.cover}.{' '}
                <Link to={`/dashboard/policies?open=${policy.id}`} className="font-medium text-fg underline underline-offset-2">
                  Open policy
                </Link>
              </>
            ) : (
              'Type a number or a customer’s name to pick from the list.'
            )
          }
        >
          <input {...f.bind('policyId')} list="claim-policies" autoComplete="off" aria-required className={`${INPUT}`} />
          <datalist id="claim-policies">
            {policies
              .filter((p) => p.status !== 'Upcoming')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.holder}, {carName(p.car)}, {p.car.plate}
                </option>
              ))}
          </datalist>
        </Field>

        <div className="grid grid-cols-2 gap-x-4">
          <Field label="Incident" htmlFor="claim-incident" error={f.errorFor('incident')}>
            <select {...f.bind('incident')} className={INPUT}>
              {INCIDENT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Reported on" htmlFor="claim-reported" error={f.errorFor('reported')}>
            <input {...f.bind('reported')} type="date" max={toInputDate(TODAY)} aria-required className={INPUT} />
          </Field>
          <Field label="Amount claimed" htmlFor="claim-claimed" error={f.errorFor('claimed')}>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">{CURRENCY_SYMBOL}</span>
              <input {...f.bind('claimed')} inputMode="decimal" autoComplete="off" aria-required className={`${INPUT} pl-7 tabular-nums`} />
            </div>
          </Field>
          <Field label="Handler" htmlFor="claim-handler">
            <select {...f.bind('handler')} className={INPUT}>
              {HANDLERS.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </Field>
        </div>

        <fieldset>
          <legend className="t-heading mb-4 pt-8 text-[1.25rem]">Decision</legend>
          <div className="grid grid-cols-2 gap-x-4">
            <Field
              label="Status"
              htmlFor="claim-status"
              hint={v.status === 'Paid' && !claim?.paidOn ? 'Saving marks it paid today.' : undefined}
            >
              <select {...f.bind('status')} className={INPUT}>
                {CLAIM_STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            {settles(v.status) && (
              <Field
                label="Settlement"
                htmlFor="claim-approved"
                error={f.errorFor('approved')}
                hint={isMoney(v.claimed) ? `Up to ${fmtMoney(Number(v.claimed))}` : undefined}
              >
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">{CURRENCY_SYMBOL}</span>
                  <input {...f.bind('approved')} inputMode="decimal" autoComplete="off" aria-required className={`${INPUT} pl-7 tabular-nums`} />
                </div>
              </Field>
            )}
          </div>
        </fieldset>
      </form>
    </Sheet>
  )
}
