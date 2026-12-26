// Builds public/analytics/risk.json: the few numbers the Analytics page shows, from data/*.csv.
// One measure everywhere: claims paid per Rs 100 of premium ("rate"). Over 100 loses money.
// Usage: node scripts/build-risk.mjs [data folder, default data]
import fs from 'node:fs'
const DATA = process.argv[2] ?? 'data'

const read = (f) => {
  const [head, ...rows] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/)
  const keys = head.split(',')
  return rows.map((l) => {
    const cells = l.split(',')
    if (cells.length !== keys.length) throw new Error(`${f}: unexpected quoting in "${l}"`)
    return Object.fromEntries(keys.map((k, i) => [k, cells[i]]))
  })
}
// Each policy hangs off its customer (Aadhaar), each claim off its policy: join them back up here.
const customer = new Map(read(`${DATA}/people.csv`).map((p) => [p.aadhaar, p]))
const policies = read(`${DATA}/policies.csv`).map((p) => ({ ...customer.get(p.aadhaar), ...p }))
const policy = new Map(policies.map((p) => [p.policy_id, p]))
const claims = read(`${DATA}/claims.csv`).map((c) => ({ ...c, body_type: policy.get(c.policy_id).body_type }))
const parts = read(`${DATA}/claim_parts.csv`)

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

// ---------- the Matrix: age, gender and type of car against each other, inside one state or all of India ----------
const rateIn = (o) => (100 * o.paid) / o.premium
const GENDERS = ['M', 'F'], BANDS = ['18-24', '25-34', '35-44', '45-54', '55-64', '65-74', '75-79', '80-90']
const AXES = {
  age: { ids: BANDS, of: (p) => p.age_band },
  gender: { ids: GENDERS, of: (p) => p.gender },
  // Costliest type first, the same order everywhere, so states can be compared by eye.
  car: { ids: vehicles.map((v) => v.id), of: (p) => p.body_type },
}
/** Row by row. Few claims in a tile say little, so its rate is blended with what we would
 * expect: for India, from its row and column; for a state, India's figure for the same people scaled to the state. This many claims count half and half. */
const CELL_CREDIBLE = 40
const COMPARES = { ageCar: ['car', 'age'], genderCar: ['car', 'gender'], ageGender: ['gender', 'age'] }
const places = { India: { rate: Math.round(overall), claims: claims.length } }
for (const s of states) places[s.id] = { rate: s.rate, claims: s.claims }
for (const [name, [rows, cols]] of Object.entries(COMPARES)) {
  const of = (p) => `${AXES[rows].of(p)}|${AXES[cols].of(p)}`
  const byRow = group(AXES[rows].of), byCol = group(AXES[cols].of)
  const india = group(of), local = group((p) => `${p.state}|${of(p)}`)
  for (const place of Object.keys(places))
    places[place][name] = AXES[rows].ids.flatMap((r) => AXES[cols].ids.map((c) => {
      const all = india[`${r}|${c}`]
      const m = all.claims.length / (all.claims.length + CELL_CREDIBLE), usual = m * rateIn(all) + ((1 - m) * rateIn(byRow[r]) * rateIn(byCol[c])) / overall
      if (place === 'India') return [Math.round(usual), all.claims.length]
      const o = local[`${place}|${r}|${c}`], n = o?.claims.length ?? 0, z = n / (n + CELL_CREDIBLE)
      return [Math.round((o ? z * rateIn(o) : 0) + (1 - z) * usual * (places[place].rate / overall)), n]
    }))
}
const matrix = { cars: AXES.car.ids, places }

const all = policies.reduce((a, p) => a + +p.premium, 0)
const risk = { policies: policies.length, claims: claims.length, rate: Math.round((100 * claims.reduce((a, c) => a + paid(c), 0)) / all), enough: ENOUGH, people, vehicles, states, matrix }
fs.writeFileSync('public/analytics/risk.json', JSON.stringify(risk))
console.log('overall', risk.rate, (fs.statSync('public/analytics/risk.json').size / 1024).toFixed(0) + ' KB')
for (const k of ['people', 'vehicles', 'states']) console.log(k, risk[k].map((x) => `${x.id} ${x.rate}${x.enough ? '' : '*'}`).join(', '))
console.log(JSON.stringify(vehicles[0]), JSON.stringify(states[0]), JSON.stringify(people[0]))

// Facts the landing page's words lean on.
const mean = (f) => { const x = claims.filter(f); return [x.length, Math.round(x.reduce((a, c) => a + +c.claimed, 0) / x.length)] }
for (const k of [...new Set(claims.map((c) => c.incident))]) console.log(k, mean((c) => c.incident === k).join(' claims, average Rs '))
console.log('rear-end share in fog', (claims.filter((c) => c.weather === 'fog' && /Rear/.test(c.incident)).length / claims.filter((c) => c.weather === 'fog').length).toFixed(2), 'in clear', (claims.filter((c) => c.weather === 'clear' && /Rear/.test(c.incident)).length / claims.filter((c) => c.weather === 'clear').length).toFixed(2))
console.log('suv parts', vehicles.find((v) => v.id === 'suv').parts.map((p) => `${p.part} ${p.share}`).join(', '))
for (const [place, m] of Object.entries(places)) console.log(place, m.claims, 'claims,', Object.keys(COMPARES).map((k) => { const r = m[k].map((c) => c[0]); return `${k} ${Math.min(...r)} to ${Math.max(...r)}` }).join(', '))
