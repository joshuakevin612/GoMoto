import { BANDS, type Risk } from './risk'

// "Find": turns a few words into one of the things the page can show. Gemini helps with loose
// wording when a key is set; only the list of names is ever sent, and only a listed name is accepted.
export type Target = { person: string } | { vehicle: string } | { state: string }

const KEY = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || ''
const VEHICLE_WORDS: [RegExp, string][] = [
  [/auto(rick|s\b|\b)|rickshaw|tuk|three.?wheel/, 'auto'], [/scooter|scooty|activa|jupiter|moped|ola/, 'scooter'],
  [/enfield|bullet|cruiser|classic 350/, 'cruiser'], [/motor ?cycle|bike|pulsar|splendor|apache/, 'motorcycle'],
  [/alto|entry|kwid|small car|budget car/, 'entry'], [/hatch|wagon ?r|swift|tiago|i10|i20/, 'hatchback'], [/sedan|saloon|dzire|amaze|city\b/, 'sedan'],
  [/compact suv|brezza|nexon|venue|sonet|punch/, 'compact'], [/suv|scorpio|xuv|creta|thar|fortuner/, 'suv'], [/mpv|ertiga|innova|van|people carrier|family car/, 'mpv'],
]
const CITY: [RegExp, string][] = [
  [/mumbai|pune|nagpur/, 'Maharashtra'], [/chennai|coimbatore|madurai/, 'Tamil Nadu'], [/kolkata/, 'West Bengal'], [/bengaluru|bangalore|mysuru/, 'Karnataka'],
  [/hyderabad/, 'Telangana'], [/ahmedabad|surat/, 'Gujarat'], [/jaipur/, 'Rajasthan'], [/lucknow|kanpur|noida/, 'Uttar Pradesh'], [/kochi|thiruvananthapuram/, 'Kerala'],
  [/gurugram|gurgaon/, 'Haryana'], [/patna/, 'Bihar'], [/indore|bhopal/, 'Madhya Pradesh'], [/guwahati/, 'Assam'], [/bhubaneswar/, 'Odisha'], [/ludhiana/, 'Punjab'],
]

export function findLocal(q: string, risk: Risk): Target | null {
  const t = q.toLowerCase()
  const state = risk.states.find((s) => t.includes(s.id.toLowerCase()))?.id ?? CITY.find(([re]) => re.test(t))?.[1]
  if (state) return { state }
  const vehicle = VEHICLE_WORDS.find(([re]) => re.test(t))?.[1]
  if (vehicle) return { vehicle }
  const female = /\b(women|woman|female|girls?|lad(y|ies)|her|she)\b/.test(t), male = /\b(men|man|male|boys?|he|his)\b/.test(t)
  const age = t.match(/\b(\d{2})\b/)
  let band = age ? BANDS.find((b) => { const [lo, hi] = b.split('-').map(Number); return +age[1] >= lo && +age[1] <= hi }) : undefined
  if (!band && /\byoung|teen|student/.test(t)) band = BANDS[0]
  if (!band && /\bold|elderly|senior/.test(t)) band = BANDS[7]
  if (!band && !female && !male) return null
  const fits = risk.people.filter((p) => (!band || p.band === band) && (female === male || p.gender === (female ? 'F' : 'M')))
  const best = fits.find((p) => p.enough) ?? fits[0]
  return best ? { person: best.id } : null
}

export async function find(q: string, risk: Risk): Promise<Target | null> {
  const local = findLocal(q, risk)
  if (local || !KEY) return local
  try {
    const names = { person: risk.people.map((p) => p.id), vehicle: risk.vehicles.map((v) => v.id), state: risk.states.map((s) => s.id) }
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `Pick the one item that best answers the question. Reply with JSON holding exactly one key (person, vehicle or state) and one value from this list: ${JSON.stringify(names)}. Reply {} if nothing fits.` }] },
        contents: [{ role: 'user', parts: [{ text: q }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    })
    if (!r.ok) return null
    const out = JSON.parse((await r.json()).candidates[0].content.parts[0].text) as Record<string, string>
    for (const k of ['person', 'vehicle', 'state'] as const) if (names[k].includes(out[k])) return { [k]: out[k] } as Target
  } catch { /* nothing found */ }
  return null
}
