import { BODY_LABEL, claimCount, exposureIndex, groupStat, inr, MONTHS, partShare, SKIES, stateLevel, statePaid, TODS, topBody, wk, tk, type Agg, type Gender } from './data'
import type { AppState } from './store'
import { VEHICLES } from './store'

// The AI layer. Only aggregates (never names, plates or ids) are ever put into a prompt, and the model only
// chooses what the scene should show: nothing it returns is executed. With no key a local rule engine answers.

export interface Insight { headline: string; evidence: string; factor: string; segment: string; source: 'gemini' | 'local' }
export interface SceneConfig { mode: AppState['mode']; sky: AppState['sky']; tod: AppState['tod']; band?: number; gender?: Gender; body?: number; state?: string | null; month?: number }

const KEY = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || ''
export const hasKey = !!KEY
const MODEL = 'gemini-2.5-flash'

// ---------- local rule engine ----------
export function localInsight(agg: Agg, s: AppState): Insight {
  const cond = s.sky === 'clear' && s.tod === 'day' ? 'overall' : `in ${s.sky === 'clear' ? 'clear weather' : s.sky}, ${s.tod === 'day' ? 'by day' : 'at ' + s.tod}`
  if (s.mode === 'people') {
    const band = agg.bands[s.band], g = s.gender, who = `${g === 'M' ? 'Men' : 'Women'} ${band}`
    const st = groupStat(agg, band, g)
    const all = agg.bands.flatMap((b) => (['M', 'F'] as Gender[]).map((x) => ({ b, x, s: groupStat(agg, b, x) }))).filter((e) => e.s.policies >= 30)
    const avgFreq = all.reduce((a, e) => a + e.s.frequency, 0) / all.length
    if (s.sky === 'clear' && s.tod === 'day') {
      const ratio = st.frequency / avgFreq
      const worst = all.slice().sort((a, b) => b.s.cost - a.s.cost)[0]
      return {
        headline: `${who} claim ${ratio >= 1.1 ? 'more often' : ratio <= 0.9 ? 'less often' : 'about as often as average'} (${ratio.toFixed(1)}x the average).`,
        evidence: `${st.frequency.toFixed(1)} claims per 100 policies, median claim ${inr(st.severity)}. Highest cost per policy overall: ${worst.x === 'M' ? 'men' : 'women'} ${worst.b}.`,
        factor: 'Age and gender', segment: who, source: 'local',
      }
    }
    const e = exposureIndex(agg, band, g, s.sky, s.tod)
    return {
      headline: `${who} are ${e >= 1 ? `${e.toFixed(1)}x over-represented` : `${(1 / Math.max(e, 0.01)).toFixed(1)}x under-represented`} among claims ${cond}.`,
      evidence: `Their share of claims ${cond} versus their share of policies. 1.0x means exactly as expected.`,
      factor: s.sky === 'clear' ? 'Time of day' : 'Weather', segment: who, source: 'local',
    }
  }
  if (s.mode === 'car') {
    const body = VEHICLES[s.body], ps = partShare(agg, body, s.sky, s.tod)
    const top = Object.entries(ps.share).sort((a, b) => b[1] - a[1]).slice(0, 3)
    const name = BODY_LABEL[body]
    return {
      headline: top.length ? `${name} claims ${cond}: ${top[0][0].replace(/_/g, ' ')} takes ${Math.round(top[0][1] * 100)}% of the cost.` : `No claims for ${name} ${cond}.`,
      evidence: `${top.map(([k, v]) => `${k.replace(/_/g, ' ')} ${Math.round(v * 100)}%`).join(', ')}. Based on ${ps.claims.toLocaleString('en-IN')} claims${ps.widened ? ' (filter widened: too few claims for the exact slice)' : ''}.`,
      factor: s.sky === 'clear' ? 'Body type' : 'Weather x body type', segment: name, source: 'local',
    }
  }
  const m = s.allYear ? -1 : s.month
  const rows = agg.bands && Object.keys(agg.premium).map((st) => ({ st, lr: stateLevel(agg, st, m, s.sky, s.tod), paid: statePaid(agg, st, m, s.sky, s.tod) })).sort((a, b) => b.lr - a.lr)
  const over = rows.filter((r) => r.lr > 1)
  const when = s.allYear ? 'across the year' : `in ${MONTHS[s.month]}`
  const sel = s.state ? rows.find((r) => r.st === s.state) : null
  if (sel) return { headline: `${sel.st} paid out ${Math.round(sel.lr * 100)}% of its premium ${when} ${cond}.`, evidence: `${inr(sel.paid)} paid. ${sel.lr > 1 ? 'Its reservoir overflows: it paid more than it collected.' : 'Within its premium.'}`, factor: 'Region x season', segment: sel.st, source: 'local' }
  return {
    headline: over.length ? `${over.length} state${over.length > 1 ? 's' : ''} overflow ${when}, worst ${rows[0].st} at ${Math.round(rows[0].lr * 100)}%.` : `No state overflows ${when} ${cond}. Highest: ${rows[0].st} at ${Math.round(rows[0].lr * 100)}%.`,
    evidence: `Overflow means claims paid exceed the premium collected for ${s.allYear ? 'the year' : 'that month'}. ${over.slice(0, 5).map((r) => `${r.st} ${Math.round(r.lr * 100)}%`).join(', ')}`,
    factor: 'Region x season', segment: 'All states', source: 'local',
  }
}

// ---------- Gemini ----------
function context(agg: Agg, s: AppState): string {
  const base = { selection: { mode: s.mode, weather: s.sky, time: s.tod, month: s.allYear ? 'all' : MONTHS[s.month] } } as Record<string, unknown>
  if (s.mode === 'people') {
    base.groups = agg.bands.flatMap((b) => (['M', 'F'] as Gender[]).map((g) => { const st = groupStat(agg, b, g); return { band: b, gender: g, claims_per_100: +st.frequency.toFixed(1), median_claim_inr: st.severity, exposure_index: +exposureIndex(agg, b, g, s.sky, s.tod).toFixed(2) } }))
  } else if (s.mode === 'car') {
    const body = VEHICLES[s.body]; const ps = partShare(agg, body, s.sky, s.tod)
    base.vehicle = { body, claims: claimCount(agg, body, s.sky, s.tod), part_cost_share: Object.fromEntries(Object.entries(ps.share).map(([k, v]) => [k, +v.toFixed(3)])) }
  } else {
    base.states = Object.keys(agg.premium).map((st) => ({ state: st, loss_ratio: +stateLevel(agg, st, s.allYear ? -1 : s.month, s.sky, s.tod).toFixed(2) }))
  }
  return JSON.stringify(base)
}

async function gemini(prompt: string, system: string): Promise<unknown> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } }),
  })
  if (!r.ok) throw new Error(`Gemini ${r.status}`)
  const j = await r.json()
  return JSON.parse(j.candidates[0].content.parts[0].text)
}

export async function getInsight(agg: Agg, s: AppState): Promise<Insight> {
  const local = localInsight(agg, s)
  if (!hasKey) return local
  try {
    const out = (await gemini(`Aggregates for the current view:\n${context(agg, s)}`, 'You are an insurance analyst. From the aggregates given, return JSON {"headline": one plain sentence under 22 words naming the single most important pattern, "evidence": one or two sentences with the specific numbers, "factor": the main risk factor in 1-3 words, "segment": the group it applies to in 1-4 words}. Use only the numbers provided. Never mention individuals.')) as Partial<Insight>
    if (typeof out.headline === 'string' && typeof out.evidence === 'string') return { headline: out.headline, evidence: out.evidence, factor: String(out.factor ?? local.factor), segment: String(out.segment ?? local.segment), source: 'gemini' }
  } catch { /* fall back to the local engine */ }
  return local
}

// ---------- "Ask your data": the model (or the keyword fallback) only picks a scene configuration ----------
const BODY_WORDS: [string, string][] = [['limousine', 'limo'], ['limo', 'limo'], ['hatch', 'hatchback'], ['sedan', 'sedan'], ['suv', 'suv'], ['jeep', 'jeep'], ['thar', 'jeep'], ['mpv', 'mpv'], ['minivan', 'mpv'], ['alto', 'mini'], ['mini', 'mini'], ['scooter', 'scooter'], ['motorcycle', 'motorcycle'], ['bike', 'motorcycle']]

export function localAsk(agg: Agg, q: string, s: AppState, states: string[]): SceneConfig {
  const t = q.toLowerCase()
  const cfg: SceneConfig = { mode: s.mode, sky: s.sky, tod: s.tod }
  for (const k of SKIES) if (t.includes(k) || (k === 'rain' && /monsoon|wet/.test(t)) || (k === 'heat' && /hot|summer/.test(t))) cfg.sky = k
  for (const k of TODS) if (t.includes(k) || (k === 'night' && /dark|late/.test(t))) cfg.tod = k
  const bw = BODY_WORDS.find(([w]) => t.includes(w)); if (bw) { cfg.body = VEHICLES.indexOf(bw[1] as (typeof VEHICLES)[number]); cfg.mode = 'car' }
  if (/\b(women|woman|female|girl|ladies)\b/.test(t)) { cfg.gender = 'F'; cfg.mode = 'people' } else if (/\b(men|man|male|boys?)\b/.test(t)) { cfg.gender = 'M'; cfg.mode = 'people' }
  const num = t.match(/\b(\d{2})\b/); if (num) { const age = +num[1]; const bi = agg.bands.findIndex((b) => { const [lo, hi] = b.split('-').map(Number); return age >= lo && age <= hi }); if (bi >= 0) { cfg.band = bi; cfg.mode = 'people' } }
  const st = states.find((x) => t.includes(x.toLowerCase())) ?? (t.includes('mumbai') ? 'Maharashtra' : t.includes('chennai') ? 'Tamil Nadu' : t.includes('delhi') ? 'Delhi' : t.includes('kolkata') ? 'West Bengal' : t.includes('bengaluru') || t.includes('bangalore') ? 'Karnataka' : null)
  if (st) { cfg.state = st; cfg.mode = 'map' }
  const mi = MONTHS.findIndex((m) => t.includes(m.toLowerCase())); if (mi >= 0) { cfg.month = mi; cfg.mode = 'map' }
  if (/\b(map|state|states|region|overflow)\b/.test(t)) cfg.mode = 'map'
  else if (/\b(part|parts|damage|bumper|roof|bonnet|windscreen|car|cars|vehicle)\b/.test(t) && !st) cfg.mode = 'car'
  else if (/\b(age|young|old|elderly|driver|drivers|people)\b/.test(t) && !bw) cfg.mode = 'people'
  return cfg
}

export async function askData(agg: Agg, q: string, s: AppState, states: string[]): Promise<{ cfg: SceneConfig; source: 'gemini' | 'local' }> {
  const local = localAsk(agg, q, s, states)
  if (!hasKey) return { cfg: local, source: 'local' }
  try {
    const out = (await gemini(`Question: ${q}`, `You choose what an insurance analytics scene should show. Return JSON with optional fields: mode ("people"|"car"|"map"), sky (one of ${SKIES.join(', ')}), tod (one of ${TODS.join(', ')}), band (index 0-${agg.bands.length - 1} into ${JSON.stringify(agg.bands)}), gender ("M"|"F"), body (index 0-${VEHICLES.length - 1} into ${JSON.stringify(VEHICLES)}), state (one of ${JSON.stringify(states)}), month (0-11). Pick the view that best answers the question. No other text.`)) as Record<string, unknown>
    const cfg: SceneConfig = { mode: s.mode, sky: s.sky, tod: s.tod }
    if (out.mode === 'people' || out.mode === 'car' || out.mode === 'map') cfg.mode = out.mode
    if (SKIES.includes(out.sky as never)) cfg.sky = out.sky as never
    if (TODS.includes(out.tod as never)) cfg.tod = out.tod as never
    if (typeof out.band === 'number' && out.band >= 0 && out.band < agg.bands.length) cfg.band = out.band
    if (out.gender === 'M' || out.gender === 'F') cfg.gender = out.gender
    if (typeof out.body === 'number' && out.body >= 0 && out.body < VEHICLES.length) cfg.body = out.body
    if (typeof out.state === 'string' && states.includes(out.state)) cfg.state = out.state
    if (typeof out.month === 'number' && out.month >= 0 && out.month < 12) cfg.month = out.month
    return { cfg, source: 'gemini' }
  } catch { return { cfg: local, source: 'local' } }
}
void wk; void tk; void topBody
