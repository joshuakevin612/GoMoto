import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  addYear,
  COVER_TYPES,
  quotePremium,
  TODAY,
  VEHICLE_TYPES,
  VEHICLES,
  type CoverType,
  type Policy,
  type VehicleType,
} from '../data/mock'
import { useData } from '../data/store'
import { CURRENCY_SYMBOL, fmtDate, fmtMoney } from '../format'
import { Button, Field, SavedLabel, fromInputDate, INPUT, Sheet, StatusTag, toInputDate } from '../ui'
import { reducedMotion, useAnimatedClose } from '../motion'
import { isMoney, useForm } from './useForm'

const MAX_YEAR = TODAY.getFullYear() + 1

type Values = {
  holder: string
  type: string
  make: string
  model: string
  year: string
  plate: string
  cover: string
  start: string
  premium: string
}

function validate(v: Values) {
  const e: Partial<Record<keyof Values, string>> = {}
  if (v.holder.trim().length < 2) e.holder = 'Enter the policyholder’s full name.'
  if (!v.make.trim()) e.make = 'Enter the make, for example Toyota.'
  if (!v.model.trim()) e.model = 'Enter the model, for example Corolla.'
  const y = Number(v.year)
  if (!Number.isInteger(y) || y < 1980 || y > MAX_YEAR) e.year = `Enter a year between 1980 and ${MAX_YEAR}.`
  if (v.plate.trim().length < 3) e.plate = 'Enter the number plate as it appears on the vehicle.'
  if (!fromInputDate(v.start)) e.start = 'Pick the date cover begins.'
  if (!isMoney(v.premium)) e.premium = 'Enter the annual premium in rupees, more than 0.'
  return e
}

function initial(p?: Policy): Values {
  if (p)
    return {
      holder: p.holder,
      type: p.vehicle.type,
      make: p.vehicle.make,
      model: p.vehicle.model,
      year: String(p.vehicle.year),
      plate: p.vehicle.plate,
      cover: p.cover,
      start: toInputDate(p.start),
      premium: String(p.premium),
    }
  return {
    holder: '',
    type: 'Car',
    make: '',
    model: '',
    year: String(TODAY.getFullYear() - 3),
    plate: '',
    cover: 'Comprehensive',
    start: toInputDate(TODAY),
    premium: '',
  }
}

/** Add a policy (no `policy`) or edit and delete an existing one. */
export function PolicySheet({ policy, onClose }: { policy?: Policy; onClose: () => void }) {
  const { addPolicy, updatePolicy, deletePolicy, claims } = useData()
  const [closing, close] = useAnimatedClose(onClose)
  const [saved, setSaved] = useState(false)
  const f = useForm(initial(policy), validate, 'policy')
  const v = f.values

  const quote = Number(v.year) >= 1980 ? quotePremium(v.type as VehicleType, v.cover as CoverType, Number(v.year)) : null
  const start = fromInputDate(v.start)
  const makes = VEHICLES[v.type as VehicleType]
  const models = makes.find(([m]) => m.toLowerCase() === v.make.trim().toLowerCase())?.[1] ?? []
  const claimCount = policy ? claims.filter((c) => c.policyId === policy.id).length : 0

  // New policies take the standard rate until someone types their own premium.
  const [ownPremium, setOwnPremium] = useState(!!policy)
  useEffect(() => {
    if (!ownPremium && quote !== null) f.set('premium', String(quote))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, ownPremium])

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (saved || !f.submit()) return
    const draft = {
      holder: v.holder.trim(),
      vehicle: {
        type: v.type as VehicleType,
        make: v.make.trim(),
        model: v.model.trim(),
        year: Number(v.year),
        plate: v.plate.trim().toUpperCase(),
      },
      cover: v.cover as CoverType,
      premium: Math.round(Number(v.premium)),
      start: start!,
    }
    if (policy) updatePolicy(policy.id, draft)
    else addPolicy(draft)
    // A beat to see the tick, then the sheet leaves.
    setSaved(true)
    setTimeout(close, reducedMotion() ? 0 : 520)
  }

  return (
    <Sheet
      open
      closing={closing}
      onClose={close}
      title={policy ? policy.holder : 'New policy'}
      meta={
        policy ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{policy.id}</span>
            <StatusTag status={policy.status} />
          </span>
        ) : (
          'Cover runs for 12 months from the start date.'
        )
      }
      footer={
        <>
          <Button variant="primary" type="submit" form="policy-form">
            {saved ? <SavedLabel /> : policy ? 'Save changes' : 'Add policy'}
          </Button>
          <Button onClick={close}>Cancel</Button>
          {policy && (
            <Button
              variant="danger"
              className="ml-auto"
              onClick={() => {
                deletePolicy(policy.id)
                close()
              }}
            >
              Delete policy
            </Button>
          )}
        </>
      }
    >
      <form id="policy-form" onSubmit={save} noValidate className="space-y-1">
        <Field label="Policyholder" htmlFor="policy-holder" error={f.errorFor('holder')}>
          <input {...f.bind('holder')} autoComplete="off" aria-required className={INPUT} />
        </Field>

        <fieldset className="pt-2">
          <legend className="mb-3 text-[15px] font-semibold">Vehicle</legend>
          <div className="grid grid-cols-2 gap-x-4">
            <Field label="Type" htmlFor="policy-type" className="col-span-2">
              <select {...f.bind('type')} className={INPUT}>
                {VEHICLE_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Make" htmlFor="policy-make" error={f.errorFor('make')}>
              <input {...f.bind('make')} list="policy-makes" autoComplete="off" aria-required className={INPUT} />
              <datalist id="policy-makes">
                {makes.map(([m]) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            <Field label="Model" htmlFor="policy-model" error={f.errorFor('model')}>
              <input {...f.bind('model')} list="policy-models" autoComplete="off" aria-required className={INPUT} />
              <datalist id="policy-models">
                {models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            <Field label="Year" htmlFor="policy-year" error={f.errorFor('year')}>
              <input {...f.bind('year')} inputMode="numeric" autoComplete="off" aria-required className={`${INPUT} tabular-nums`} />
            </Field>
            <Field label="Number plate" htmlFor="policy-plate" error={f.errorFor('plate')}>
              <input {...f.bind('plate')} autoComplete="off" placeholder="B 1234 ABC" aria-required className={`${INPUT} uppercase placeholder:normal-case`} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="pt-2">
          <legend className="mb-3 text-[15px] font-semibold">Cover</legend>
          <Field label="Cover type" htmlFor="policy-cover">
            <select {...f.bind('cover')} className={INPUT}>
              {COVER_TYPES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-x-4">
            <Field
              label="Starts on"
              htmlFor="policy-start"
              error={f.errorFor('start')}
              hint={start ? `Renews ${fmtDate(addYear(start))}` : undefined}
            >
              <input {...f.bind('start')} type="date" aria-required className={INPUT} />
            </Field>
            <Field
              label="Annual premium"
              htmlFor="policy-premium"
              error={f.errorFor('premium')}
              hint={
                quote !== null && (
                  <>
                    Standard rate {fmtMoney(quote)}.{' '}
                    {String(quote) !== v.premium && (
                      <button type="button" onClick={() => f.set('premium', String(quote))} className="cursor-pointer font-medium text-fg underline underline-offset-2">
                        Use it
                      </button>
                    )}
                  </>
                )
              }
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">{CURRENCY_SYMBOL}</span>
                <input {...f.bind('premium')} onInput={() => setOwnPremium(true)} inputMode="decimal" autoComplete="off" aria-required className={`${INPUT} pl-7 tabular-nums`} />
              </div>
            </Field>
          </div>
        </fieldset>

        {policy && (
          <div className="mt-2 border-t border-line pt-4 text-sm text-fg-muted">
            {claimCount === 0 ? 'No claims on this policy.' : `${claimCount} ${claimCount === 1 ? 'claim' : 'claims'} on this policy.`}{' '}
            {claimCount > 0 && (
              <>
                <Link to={`/dashboard/claims?q=${policy.id}`} className="font-medium text-fg underline underline-offset-2">
                  See claims
                </Link>{' '}
                or{' '}
              </>
            )}
            <Link to={`/dashboard/claims?open=new&policy=${policy.id}`} className="font-medium text-fg underline underline-offset-2">
              {claimCount ? 'file another' : 'File a claim'}
            </Link>
            {claimCount > 0 && <p className="mt-2">Deleting the policy also deletes its claims. You can undo it for 10 seconds.</p>}
          </div>
        )}
      </form>
    </Sheet>
  )
}
