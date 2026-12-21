// One place to change currency / locale for the whole dashboard.
export const CURRENCY = 'INR'
export const LOCALE = 'en-IN'
/** Shown inside money inputs. */
export const CURRENCY_SYMBOL = '₹'

const money = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 })
const moneyCompact = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
})
const num = new Intl.NumberFormat(LOCALE)
const date = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
const month = new Intl.DateTimeFormat(LOCALE, { month: 'short' })

export const fmtMoney = (v: number) => money.format(v)
export const fmtMoneyShort = (v: number) => moneyCompact.format(v)
export const fmtNum = (v: number) => num.format(v)
export const fmtDate = (d: Date) => date.format(d)
export const fmtMonth = (d: Date) => month.format(d)
export const fmtPct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`
