// Builds public/analytics/risk.json: the few numbers the Analytics page shows, from data/*.csv.
// One measure everywhere: claims paid per Rs 100 of premium ("rate"). Over 100 loses money.
// Usage: node scripts/build-risk.mjs
import fs from 'node:fs'

const read = (f) => {
  const [head, ...rows] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/)
  const keys = head.split(',')
  return rows.map((l) => {
    const cells = l.split(',')
    if (cells.length !== keys.length) throw new Error(`${f}: unexpected quoting in "${l}"`)
    return Object.fromEntries(keys.map((k, i) => [k, cells[i]]))
  })
}
const policies = read('data/policies.csv')
const claims = read('data/claims.csv')
const parts = read('data/claim_parts.csv')
const policy = new Map(policies.map((p) => [p.policy_id, p]))

/** Groups with fewer claims than this are shown, but never chosen as "the most dangerous". */
const ENOUGH = 120
const WEATHER = { rain: 'rain', flood: 'flooding', fog: 'fog', hail: 'hail', heat: 'extreme heat' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function group(key) {
  const out = {}
  for (const p of policies) {
    const g = (out[key(p)] ??= { policies: 0, premium: 0, paid: 0, claims: [] })
    g.policies++
    g.premium += +p.premium
  }
  for (const c of claims) {
    const g = out[key(policy.get(c.policy_id))]
    g.paid += +c.approved
    g.claims.push(c)
  }
  return out
}
const top = (list, key, weight = () => 1) => {
  const t = {}
  for (const x of list) if (key(x)) t[key(x)] = (t[key(x)] ?? 0) + weight(x)
  const total = Object.values(t).reduce((a, b) => a + b, 0)
  const [name, v] = Object.entries(t).sort((a, b) => b[1] - a[1])[0] ?? [null, 0]
  return { name, share: total ? v / total : 0 }
}
const paid = (c) => +c.approved
const stat = (g) => ({
  rate: Math.round((100 * g.paid) / g.premium),
  claims: g.claims.length,
  policies: g.policies,
  average: Math.round(g.paid / g.claims.length),
  enough: g.claims.length >= ENOUGH,
})
const ranked = (o) => Object.values(o).sort((a, b) => b.rate - a.rate)

const people = ranked(
  Object.fromEntries(
    Object.entries(group((p) => `${p.gender}|${p.age_band}`)).map(([k, g]) => {
      const [gender, band] = k.split('|')
      return [k, { id: k, gender, band, ...stat(g), incident: top(g.claims, (c) => c.incident), vehicle: top(g.claims, (c) => c.body_type) }]
    }),
  ),
)

const partsOf = new Map()
for (const p of parts) (partsOf.get(p.claim_id) ?? partsOf.set(p.claim_id, []).get(p.claim_id)).push(p)
const vehicles = ranked(
  Object.fromEntries(
    Object.entries(group((p) => p.body_type)).map(([k, g]) => {
      const t = {}
      for (const c of g.claims)
        for (const p of partsOf.get(c.claim_id) ?? []) {
          const e = (t[p.part] ??= { claims: 0, cost: 0 })
          e.claims++
          e.cost += +p.cost
        }
      const list = Object.entries(t)
        .map(([part, e]) => ({ part, claims: e.claims, share: +(e.claims / g.claims.length).toFixed(3), cost: Math.round(e.cost) }))
        .sort((a, b) => b.claims - a.claims)
      return [k, { id: k, ...stat(g), parts: list }]
    }),
  ),
)

const allPremium = policies.reduce((a, p) => a + +p.premium, 0)
const overall = (100 * claims.reduce((a, c) => a + +c.approved, 0)) / allPremium
/** Small states have few claims, so their raw rate swings wildly. Blend it towards the national
 * rate by how much evidence there is (a standard actuarial credibility weight): 100 claims = half. */
const CREDIBLE = 100
const credible = (g) => {
  const z = g.claims.length / (g.claims.length + CREDIBLE)
  return Math.round(z * ((100 * g.paid) / g.premium) + (1 - z) * overall)
}
const states = ranked(
  Object.fromEntries(
    Object.entries(group((p) => p.state)).map(([k, g]) => {
      const months = MONTHS.map((_, m) => g.claims.filter((c) => +c.reported.slice(5, 7) === m + 1).reduce((a, c) => a + paid(c), 0))
      const worst = months.indexOf(Math.max(...months))
      const bad = top(g.claims.filter((c) => WEATHER[c.weather]), (c) => WEATHER[c.weather], paid)
      const badPaid = g.claims.filter((c) => c.weather !== 'clear').reduce((a, c) => a + paid(c), 0)
      // Riskiest vehicle in the state, among those with a fair number of claims there.
      const bodies = {}
      for (const p of policies) if (p.state === k) (bodies[p.body_type] ??= { premium: 0, paid: 0, n: 0 }).premium += +p.premium
      for (const c of g.claims) { bodies[c.body_type].paid += paid(c); bodies[c.body_type].n++ }
      const vehicle = Object.entries(bodies).filter(([, b]) => b.n >= 12).sort((a, b) => b[1].paid / b[1].premium - a[1].paid / a[1].premium)[0]
      return [k, {
        id: k, ...stat(g), rate: credible(g), raw: Math.round((100 * g.paid) / g.premium),
        month: MONTHS[worst], months: months.map((v) => Math.round((1200 * v) / g.premium)),
        weather: bad.name, weatherShare: +((bad.share * badPaid) / g.paid).toFixed(3),
        vehicle: vehicle?.[0] ?? null,
      }]
    }),
  ),
)

const all = policies.reduce((a, p) => a + +p.premium, 0)
const risk = { policies: policies.length, claims: claims.length, rate: Math.round((100 * claims.reduce((a, c) => a + paid(c), 0)) / all), enough: ENOUGH, people, vehicles, states }
fs.writeFileSync('public/analytics/risk.json', JSON.stringify(risk))
console.log('overall', risk.rate, (fs.statSync('public/analytics/risk.json').size / 1024).toFixed(0) + ' KB')
for (const k of ['people', 'vehicles', 'states']) console.log(k, risk[k].map((x) => `${x.id} ${x.rate}${x.enough ? '' : '*'}`).join(', '))
console.log(JSON.stringify(vehicles[0]), JSON.stringify(states[0]), JSON.stringify(people[0]))
