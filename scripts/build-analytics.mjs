// Builds public/analytics/agg.json (small aggregates) from data/*.csv, and copies the India state outlines.
// Usage: node scripts/build-analytics.mjs
import fs from 'node:fs'

const read = (f) => {
  const text = fs.readFileSync(f, 'utf8')
  const rows = []
  let row = [], cur = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { row.push(cur); cur = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1) rows.push(row); row = [] }
    else cur += ch
  }
  if (cur || row.length) { row.push(cur); if (row.length > 1) rows.push(row) }
  const head = rows.shift()
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}

const policies = read('data/policies.csv')
const claims = read('data/claims.csv')
const parts = read('data/claim_parts.csv')

const WEATHERS = ['clear', 'rain', 'flood', 'fog', 'hail', 'heat']
const TODS = ['day', 'dusk', 'night']
const BANDS = ['18-24', '25-34', '35-44', '45-54', '55-64', '65-74', '75-79', '80-90']
const BODIES = ['mini', 'hatchback', 'sedan', 'suv', 'jeep', 'mpv', 'limo', 'scooter', 'motorcycle']

const polCount = {}, premium = {}, polBody = {}
for (const p of policies) {
  const k = `${p.age_band}|${p.gender}`
  polCount[k] = (polCount[k] || 0) + 1
  premium[p.state] = (premium[p.state] || 0) + Number(p.premium)
}
const claimById = new Map(claims.map((c) => [c.claim_id, c]))
// Filters: weather key / tod key, 'all' means no filter.
const wks = ['all', ...WEATHERS], tks = ['all', ...TODS]
const hit = (c, w, t) => (w === 'all' || c.weather === w) && (t === 'all' || c.time_of_day === t)

// People: claim count and total claimed per band|gender|w|t, median claim (all filters only)
const people = {}, med = {}
const amounts = {}
for (const c of claims) {
  const month = Number(c.reported.slice(5, 7)) - 1
  c._m = month
  const g = `${c.age_band}|${c.gender}`
  ;(amounts[g] ||= []).push(Number(c.claimed))
  for (const w of wks) for (const t of tks) if (hit(c, w, t)) {
    const k = `${g}|${w}|${t}`
    const e = (people[k] ||= [0, 0])
    e[0]++; e[1] += Number(c.claimed)
  }
}
for (const [g, a] of Object.entries(amounts)) { a.sort((x, y) => x - y); med[g] = a[Math.floor(a.length / 2)] }

// Car parts: cost by body|w|t|part and claim count by body|w|t
const partCost = {}, bodyClaims = {}
for (const c of claims) for (const w of wks) for (const t of tks) if (hit(c, w, t)) {
  const k = `${c.body_type}|${w}|${t}`
  bodyClaims[k] = (bodyClaims[k] || 0) + 1
}
for (const p of parts) {
  const c = claimById.get(p.claim_id); if (!c) continue
  for (const w of wks) for (const t of tks) if (hit(c, w, t)) {
    const k = `${p.body_type}|${w}|${t}`
    const o = (partCost[k] ||= {})
    o[p.part] = (o[p.part] || 0) + Number(p.cost)
  }
}

// States: approved INR by state|month(-1 = all year)|w|t
const stateApproved = {}
for (const c of claims) for (const w of wks) for (const t of tks) if (hit(c, w, t)) {
  for (const m of [c._m, -1]) { const k = `${c.state}|${m}|${w}|${t}`; stateApproved[k] = (stateApproved[k] || 0) + Number(c.approved) }
}
// Night claims per city and month
const cityNight = {}
const cityState = {}
for (const c of claims) {
  cityState[c.city] = c.state
  if (c.time_of_day !== 'night') continue
  for (const m of [c._m, -1]) { const k = `${c.city}|${m}`; cityNight[k] = (cityNight[k] || 0) + 1 }
}
// Most-claimed body type per band|gender and per state
const topBody = {}
const tally = {}
for (const c of claims) for (const k of [`${c.age_band}|${c.gender}`, c.state, 'all']) { const o = (tally[k] ||= {}); o[c.body_type] = (o[c.body_type] || 0) + 1 }
for (const [k, o] of Object.entries(tally)) topBody[k] = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0]

const agg = {
  generated: new Date().toISOString().slice(0, 10),
  policies: policies.length, claims: claims.length,
  bands: BANDS, bodies: BODIES, weathers: WEATHERS, tods: TODS,
  polCount, median: med, people, premium, partCost, bodyClaims, stateApproved, cityNight, cityState, topBody,
}
fs.mkdirSync('public/analytics', { recursive: true })
fs.writeFileSync('public/analytics/agg.json', JSON.stringify(agg))
console.log('agg.json', (fs.statSync('public/analytics/agg.json').size / 1024).toFixed(0) + ' KB')

// India state outlines (prepared once from open district boundaries, see ASSETS.md)
const geo = '../GoMotoApp/Assets/StreamingAssets/data/india_states.json'
if (fs.existsSync(geo)) {
  const g = JSON.parse(fs.readFileSync(geo, 'utf8'))
  const states = g.states.map((s) => ({ name: s.name, centroid: s.centroid, rings: s.rings.map((r) => r.pts) }))
  fs.writeFileSync('public/analytics/india.json', JSON.stringify({ states }))
  console.log('india.json', states.length, 'states')
}
