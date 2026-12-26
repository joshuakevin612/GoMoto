// One place to change currency / locale for the whole dashboard.
export const CURRENCY = 'INR'
export const LOCALE = 'en-IN'
/** Shown inside money inputs. */
export const CURRENCY_SYMBOL = '₹'

const money = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 })
const short = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })
const num = new Intl.NumberFormat(LOCALE)
const date = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
const month = new Intl.DateTimeFormat(LOCALE, { month: 'short' })

export const fmtMoney = (v: number) => money.format(v)
/** "₹1.97 crore", "₹15.46 lakh". */
export const fmtMoneyShort = (v: number) => {
  const size = Math.abs(v)
  return size >= 1e7 ? `${CURRENCY_SYMBOL}${short.format(v / 1e7)} crore` : size >= 1e5 ? `${CURRENCY_SYMBOL}${short.format(v / 1e5)} lakh` : money.format(v)
}
export const fmtNum = (v: number) => num.format(v)
export const fmtDate = (d: Date) => date.format(d)
export const fmtMonth = (d: Date) => month.format(d)
export const fmtPct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`
