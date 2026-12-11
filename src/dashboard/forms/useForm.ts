import { useState } from 'react'
import { shake } from '../motion'

type Errors<V> = Partial<Record<keyof V, string>>

/**
 * Text-valued form state. A field shows its error once it has been left
 * (blur), then updates as the user types; submit shows every error and moves
 * focus to the first one.
 */
export function useForm<V extends Record<string, string>>(initial: V, validate: (v: V) => Errors<V>, idPrefix: string) {
  const [values, setValues] = useState(initial)
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({})
  const errors = validate(values)

  const set = (k: keyof V, v: string) => setValues((s) => ({ ...s, [k]: v }))

  /** Props for an <input>/<select> bound to field k. */
  const bind = (k: keyof V & string) => ({
    id: `${idPrefix}-${k}`,
    name: k,
    value: values[k],
    onChange: (e: { target: { value: string } }) => set(k, e.target.value),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
    'aria-invalid': touched[k] && errors[k] ? true : undefined,
    'aria-describedby': `${idPrefix}-${k}-msg`,
  })

  const errorFor = (k: keyof V) => (touched[k] ? errors[k] : undefined)

  function submit(): boolean {
    const keys = Object.keys(errors) as (keyof V & string)[]
    if (keys.length === 0) return true
    setTouched(Object.fromEntries(Object.keys(values).map((k) => [k, true])) as Record<keyof V, boolean>)
    const first = Object.keys(values).find((k) => errors[k as keyof V])
    if (first) document.getElementById(`${idPrefix}-${first}`)?.focus()
    shake(document.getElementById(`${idPrefix}-form`))
    return false
  }

  return { values, set, bind, errorFor, submit }
}

export const isMoney = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim()) && Number(s) > 0
