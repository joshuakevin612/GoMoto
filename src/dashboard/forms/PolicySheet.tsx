import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { claimsOfPolicy, customerPath, Trail } from '../links'
import { addYear, BODY_LABEL, carName, COVER_TYPES, findCar, LOCATIONS, MAKES, modelsOf, quotePremium, TODAY, type CoverType, type Customer, type Gender, type Policy } from '../data/mock'
import { cleanAadhaar, fmtAadhaar, isAadhaar, isPlate } from '../../shared/india'
import { useData } from '../data/store'
import { CURRENCY_SYMBOL, fmtDate, fmtMoney } from '../format'
import { Button, Field, SavedLabel, fromInputDate, INPUT, Sheet, StatusTag, toInputDate } from '../ui'
import { reducedMotion, useAnimatedClose } from '../motion'
import { isMoney, useForm } from './useForm'

const MAX_YEAR = TODAY.getFullYear() + 1

type Values = {
  aadhaar: string
  name: string
  gender: string
  age: string
  place: string
  make: string
  model: string
  year: string
  plate: string
  cover: string
  start: string
  premium: string
}

const placeName = (c: { city: string; state: string }) => `${c.city}, ${c.state}`
const findPlace = (s: string) => LOCATIONS.find((l) => placeName(l).toLowerCase() === s.trim().toLowerCase() || l.city.toLowerCase() === s.trim().toLowerCase())
const tidyPlate = (s: string) => s.replace(/\s/g, '').toUpperCase()

function makeValidate(customers: Map<string, Customer>, policies: Policy[], self?: string) {
  return (v: Values) => {
    const e: Partial<Record<keyof Values, string>> = {}
    const id = cleanAadhaar(v.aadhaar)
    if (!isAadhaar(v.aadhaar)) e.aadhaar = 'Enter the 12-digit Aadhaar number. It never starts with 0 or 1.'
    else if (!customers.has(id)) {
      if (v.name.trim().length < 2) e.name = 'Enter the customer’s full name.'
      const age = Number(v.age)
      if (!Number.isInteger(age) || age < 18 || age > 99) e.age = 'Enter an age from 18 to 99.'
      if (!findPlace(v.place)) e.place = 'Pick a city from the list.'
    }
    const y = Number(v.year)
    if (!Number.isInteger(y) || y < 1995 || y > MAX_YEAR) e.year = `Enter a year between 1995 and ${MAX_YEAR}.`
    if (!isPlate(v.plate)) e.plate = 'Enter a full Indian plate, like MH 12 AB 1234.'
    else {
      const taken = policies.find((p) => p.id !== self && p.aadhaar !== id && (p.status === 'Active' || p.status === 'Expiring soon') && tidyPlate(p.car.plate) === tidyPlate(v.plate))
      if (taken) e.plate = `This car is already insured by ${taken.holder} on ${taken.id}.`
    }
    if (!fromInputDate(v.start)) e.start = 'Pick the date cover begins.'
    if (!isMoney(v.premium)) e.premium = 'Enter the annual premium in rupees, more than 0.'
    return e
  }
}

function initial(p?: Policy): Values {
  const blank = { name: '', gender: 'F', age: '', place: '' }
  if (p)
    return {
      ...blank,
      aadhaar: fmtAadhaar(p.aadhaar),
      make: p.car.make,
      model: p.car.model,
      year: String(p.car.year),
      plate: p.car.plate,
      cover: p.cover,
      start: toInputDate(p.start),
      premium: String(p.premium),
    }
  return {
    ...blank,
    aadhaar: '',
    make: MAKES[0],
    model: modelsOf(MAKES[0])[0].model,
    year: String(TODAY.getFullYear() - 3),
    plate: '',
    cover: 'Comprehensive',
    start: toInputDate(TODAY),
    premium: '',
  }
}

/** Add a policy (no `policy`) or edit and delete an existing one. */
export function PolicySheet({ policy, onClose }: { policy?: Policy; onClose: () => void }) {
  const { customers, policies, addPolicy, updatePolicy, deletePolicy, claims } = useData()
  const [closing, close] = useAnimatedClose(onClose)
  const [saved, setSaved] = useState(false)
  const byId = useMemo(() => new Map(customers.map((c) => [c.aadhaar, c])), [customers])
  const f = useForm(initial(policy), makeValidate(byId, policies, policy?.id), 'policy')
  const v = f.values

  const known = byId.get(cleanAadhaar(v.aadhaar))
  const theirCars = known ? new Set(policies.filter((p) => p.aadhaar === known.aadhaar).map((p) => p.car.plate)).size : 0
  const model = findCar(v.make, v.model)
  const quote = Number(v.year) >= 1995 ? quotePremium(v.make, v.model, v.cover as CoverType, Number(v.year)) : null
  const start = fromInputDate(v.start)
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
    const place = findPlace(v.place)
    const who: Customer = known ?? { aadhaar: cleanAadhaar(v.aadhaar), name: v.name.trim(), gender: v.gender as Gender, age: Number(v.age), city: place!.city, state: place!.state }
    const draft = {
      aadhaar: who.aadhaar,
      car: { body: model!.body, make: v.make, model: v.model, year: Number(v.year), plate: v.plate.trim().toUpperCase().replace(/\s+/g, ' ') },
      cover: v.cover as CoverType,
      premium: Math.round(Number(v.premium)),
      start: start!,
    }
    if (policy) updatePolicy(policy.id, draft, who)
    else addPolicy(draft, who)
    // A beat to see the tick, then the sheet leaves.
    setSaved(true)
    setTimeout(close, reducedMotion() ? 0 : 520)
  }

  return (
    <Sheet
      open
      closing={closing}
      onClose={close}
      title={policy ? carName(policy.car) : 'New policy'}
      meta={
        policy ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Trail
              items={[
                { label: policy.holder, to: customerPath(policy.aadhaar) },
                { label: policy.id },
                ...(claimCount ? [{ label: `${claimCount} ${claimCount === 1 ? 'claim' : 'claims'}`, to: claimsOfPolicy(policy.id) }] : []),
              ]}
            />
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
        <fieldset>
          <legend className="t-heading mb-4 text-[1.25rem]">Customer</legend>
          <Field
            label="Aadhaar number"
            htmlFor="policy-aadhaar"
            error={f.errorFor('aadhaar')}
            hint={known ? undefined : 'Twelve digits. If we already insure this person, their details fill in.'}
          >
            <input
              {...f.bind('aadhaar')}
              onChange={(e) => f.set('aadhaar', fmtAadhaar(cleanAadhaar(e.target.value).slice(0, 12)))}
              inputMode="numeric"
              autoComplete="off"
              aria-required
              className={`${INPUT} tabular-nums`}
            />
          </Field>
          {known ? (
            <p key={known.aadhaar} className="fade-in -mt-3 mb-5 text-sm text-fg-muted">
              <Link to={customerPath(known.aadhaar)} className="font-medium text-fg underline underline-offset-2">{known.name}</Link>, {known.age}, {placeName(known)}. {theirCars} {theirCars === 1 ? 'car' : 'cars'} on record.
            </p>
          ) : (
            isAadhaar(v.aadhaar) && (
              <div className="fade-in grid grid-cols-2 gap-x-4">
                <Field label="Full name" htmlFor="policy-name" error={f.errorFor('name')} className="col-span-2">
                  <input {...f.bind('name')} autoComplete="off" aria-required className={INPUT} />
                </Field>
                <Field label="Gender" htmlFor="policy-gender">
                  <select {...f.bind('gender')} className={INPUT}>
                    <option value="F">Female</option>
                    <option value="M">Male</option>
                  </select>
                </Field>
                <Field label="Age" htmlFor="policy-age" error={f.errorFor('age')}>
                  <input {...f.bind('age')} inputMode="numeric" autoComplete="off" aria-required className={`${INPUT} tabular-nums`} />
                </Field>
                <Field label="City" htmlFor="policy-place" error={f.errorFor('place')} className="col-span-2">
                  <input {...f.bind('place')} list="policy-places" autoComplete="off" aria-required className={INPUT} />
                  <datalist id="policy-places">
                    {LOCATIONS.map((l) => <option key={placeName(l)} value={placeName(l)} />)}
                  </datalist>
                </Field>
              </div>
            )
          )}
        </fieldset>

        <fieldset>
          <legend className="t-heading mb-4 pt-8 text-[1.25rem]">Car</legend>
          <div className="grid grid-cols-2 gap-x-4">
            <Field label="Make" htmlFor="policy-make">
              <select
                {...f.bind('make')}
                onChange={(e) => {
                  f.set('make', e.target.value)
                  f.set('model', modelsOf(e.target.value)[0].model)
                }}
                className={INPUT}
              >
                {MAKES.map((m) => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Model" htmlFor="policy-model" hint={model && BODY_LABEL[model.body]}>
              <select {...f.bind('model')} className={INPUT}>
                {modelsOf(v.make).map((m) => <option key={m.model}>{m.model}</option>)}
              </select>
            </Field>
            <Field label="Year" htmlFor="policy-year" error={f.errorFor('year')}>
              <input {...f.bind('year')} inputMode="numeric" autoComplete="off" aria-required className={`${INPUT} tabular-nums`} />
            </Field>
            <Field label="Number plate" htmlFor="policy-plate" error={f.errorFor('plate')}>
              <input {...f.bind('plate')} autoComplete="off" placeholder="MH 12 AB 1234" aria-required className={`${INPUT} uppercase placeholder:normal-case`} />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend className="t-heading mb-4 pt-8 text-[1.25rem]">Cover</legend>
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
