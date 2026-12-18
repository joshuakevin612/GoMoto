// Generates the Indian synthetic motor-insurance dataset used by the GoMoto Risk Atlas app.
// Deterministic (seeded). NOT real customers, policies or claims.
//
//   node scripts/generate-data.mjs [--policies 40000] [--out data]
//
// Writes policies.csv, claims.csv, claim_parts.csv and meta.json into the out folder,
// and prints a summary of the planted patterns so they can be checked.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []))
const N_POLICIES = Number(args.policies ?? 40000)
const OUT = args.out ?? 'data'
/** Weekly claim hazard before multipliers. Tuned so ~22-24% of policies claim. */
const BASE_HAZARD = Number(args.hazard ?? 0.0042)

// ---------- seeded randomness ----------
function mulberry32(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261215)
const pick = (xs) => xs[Math.floor(rand() * xs.length)]
const between = (a, b) => a + rand() * (b - a)
const weighted = (pairs) => {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0)
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v
  return pairs[pairs.length - 1][0]
}
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const round10 = (n) => Math.round(n / 10) * 10

// ---------- dates (day numbers, UTC) ----------
const DAY = 86_400_000
const TODAY = Date.UTC(2026, 11, 15) / DAY // fixed so the data never shifts between runs
const iso = (d) => new Date(d * DAY).toISOString().slice(0, 10)
const monthOf = (d) => new Date(d * DAY).getUTCMonth()
const addYear = (d) => {
  const x = new Date(d * DAY)
  x.setUTCFullYear(x.getUTCFullYear() + 1)
  return Math.round(x.getTime() / DAY)
}

// ---------- people ----------
const FIRST = {
  M: {
    old: ['Ramesh', 'Suresh', 'Mahesh', 'Rajendra', 'Mohan', 'Gopal', 'Krishnan', 'Venkatesh', 'Narayan', 'Harish', 'Dinesh', 'Prakash', 'Balwant', 'Jagdish', 'Shankar', 'Ashok', 'Vijay', 'Anil', 'Sanjay', 'Rajesh', 'Subramanian', 'Ravindra', 'Bhaskar', 'Kailash'],
    mid: ['Rahul', 'Amit', 'Sandeep', 'Manoj', 'Deepak', 'Sachin', 'Nitin', 'Pradeep', 'Vivek', 'Rohit', 'Ajay', 'Kunal', 'Arvind', 'Naveen', 'Karthik', 'Srinivas', 'Imran', 'Faisal', 'Gurpreet', 'Harpreet', 'Sameer', 'Girish', 'Tarun', 'Yogesh'],
    young: ['Aarav', 'Vihaan', 'Arjun', 'Reyansh', 'Ishaan', 'Kabir', 'Aditya', 'Rohan', 'Siddharth', 'Yash', 'Dhruv', 'Karan', 'Pranav', 'Aryan', 'Harsh', 'Atharv', 'Shivam', 'Mohammed', 'Zaid', 'Tanmay', 'Vedant', 'Nikhil', 'Aman', 'Jai'],
  },
  F: {
    old: ['Sunita', 'Kamala', 'Lakshmi', 'Savitri', 'Usha', 'Meena', 'Geeta', 'Sarla', 'Vimala', 'Padma', 'Radha', 'Shobha', 'Leela', 'Kusum', 'Indira', 'Parvati', 'Sushila', 'Asha', 'Nirmala', 'Jayanthi', 'Rukmini', 'Bhanu', 'Chandra', 'Mangala'],
    mid: ['Priya', 'Anita', 'Neha', 'Pooja', 'Kavita', 'Rekha', 'Smita', 'Deepa', 'Shweta', 'Anjali', 'Swati', 'Divya', 'Meera', 'Sangeeta', 'Rashmi', 'Lata', 'Seema', 'Nandini', 'Vandana', 'Jyoti', 'Shilpa', 'Farida', 'Revathi', 'Madhuri'],
    young: ['Ananya', 'Aadhya', 'Diya', 'Saanvi', 'Kiara', 'Myra', 'Ishita', 'Riya', 'Aditi', 'Tanvi', 'Sneha', 'Shreya', 'Kavya', 'Navya', 'Pari', 'Anika', 'Mahi', 'Zoya', 'Aisha', 'Nikita', 'Srishti', 'Simran', 'Mansi', 'Trisha'],
  },
}
const LAST = {
  north: ['Sharma', 'Verma', 'Singh', 'Gupta', 'Yadav', 'Chauhan', 'Kapoor', 'Malhotra', 'Khanna', 'Mehra', 'Bhatia', 'Sethi', 'Tiwari', 'Mishra', 'Pandey', 'Dubey', 'Saxena', 'Arora', 'Chopra', 'Gill'],
  west: ['Patil', 'Deshmukh', 'Kulkarni', 'Joshi', 'Shah', 'Patel', 'Mehta', 'Desai', 'Jadhav', 'Pawar', 'Naik', 'Gokhale', 'Bhosale', 'Thakkar', 'Trivedi', 'Parekh', 'Modi', 'Kamat', 'Shinde', 'Chavan'],
  south: ['Nair', 'Menon', 'Iyer', 'Iyengar', 'Reddy', 'Naidu', 'Rao', 'Pillai', 'Krishnan', 'Subramanian', 'Gowda', 'Shetty', 'Hegde', 'Kurup', 'Varma', 'Raghavan', 'Chandrasekhar', 'Venkatesh', 'Balaji', 'Murthy'],
  east: ['Banerjee', 'Chatterjee', 'Mukherjee', 'Das', 'Ghosh', 'Bose', 'Sen', 'Roy', 'Dutta', 'Sarkar', 'Bhattacharya', 'Mondal', 'Saha', 'Chakraborty', 'Barua', 'Hazarika', 'Mahapatra', 'Mohanty', 'Nayak', 'Behera'],
}
const LAST_ANY = ['Khan', 'Ansari', 'Qureshi', 'Siddiqui', 'Sheikh']
const HANDLERS = ['Priya Nair', 'Rahul Deshmukh', 'Anjali Verma', 'Vikram Reddy', 'Sunita Banerjee', 'Amit Joshi']

const AGE_BANDS = [[18, 24, '18-24', 10], [25, 34, '25-34', 28], [35, 44, '35-44', 25], [45, 54, '45-54', 17], [55, 64, '55-64', 11], [65, 74, '65-74', 6], [75, 79, '75-79', 1.6], [80, 90, '80-90', 1.4]]
const bandOf = (age) => AGE_BANDS.find(([lo, hi]) => age >= lo && age <= hi)[2]
function sampleAge() {
  const [lo, hi] = weighted(AGE_BANDS.map((b) => [b, b[3]]))
  // Within a band, later ages are rarer.
  return lo + Math.floor(Math.pow(rand(), 1.25) * (hi - lo + 1))
}

// ---------- places: [state, city, RTO codes, tier, weight, climate tags, region, theft factor] ----------
const CITIES = [
  ['Maharashtra', 'Mumbai', ['MH 01', 'MH 02', 'MH 03', 'MH 47'], 1, 9, ['swHeavy'], 'west', 1.1],
  ['Maharashtra', 'Pune', ['MH 12', 'MH 14'], 1, 6, ['sw'], 'west', 1],
  ['Maharashtra', 'Nagpur', ['MH 31', 'MH 49'], 2, 2.2, ['sw', 'heat', 'hail'], 'west', 0.9],
  ['Delhi', 'Delhi', ['DL 01', 'DL 03', 'DL 05', 'DL 08', 'DL 10', 'DL 12'], 1, 8, ['fog', 'heat', 'sw'], 'north', 2.1],
  ['Haryana', 'Gurugram', ['HR 26', 'HR 51'], 1, 3, ['fog', 'heat', 'hail', 'sw'], 'north', 1.8],
  ['Uttar Pradesh', 'Noida', ['UP 16', 'UP 14'], 1, 3, ['fog', 'heat', 'sw'], 'north', 1.6],
  ['Uttar Pradesh', 'Lucknow', ['UP 32'], 2, 2.5, ['fog', 'heat', 'sw'], 'north', 1.2],
  ['Uttar Pradesh', 'Kanpur', ['UP 78'], 2, 1.6, ['fog', 'heat', 'sw'], 'north', 1.2],
  ['Karnataka', 'Bengaluru', ['KA 01', 'KA 03', 'KA 05', 'KA 51'], 1, 9, ['sw'], 'south', 1],
  ['Karnataka', 'Mysuru', ['KA 09'], 2, 1.2, ['sw'], 'south', 0.8],
  ['Tamil Nadu', 'Chennai', ['TN 01', 'TN 07', 'TN 09', 'TN 22'], 1, 6.5, ['neHeavy'], 'south', 1],
  ['Tamil Nadu', 'Coimbatore', ['TN 38'], 2, 2, ['ne'], 'south', 0.9],
  ['Tamil Nadu', 'Madurai', ['TN 58'], 2, 1.3, ['ne', 'heat'], 'south', 0.9],
  ['Telangana', 'Hyderabad', ['TS 07', 'TS 08', 'TS 09'], 1, 6.5, ['sw', 'heat'], 'south', 1],
  ['Gujarat', 'Ahmedabad', ['GJ 01'], 1, 4, ['sw', 'heat'], 'west', 1],
  ['Gujarat', 'Surat', ['GJ 05'], 2, 2.8, ['swHeavy'], 'west', 0.9],
  ['West Bengal', 'Kolkata', ['WB 02', 'WB 06', 'WB 74'], 1, 4.2, ['swHeavy'], 'east', 1.1],
  ['Rajasthan', 'Jaipur', ['RJ 14'], 2, 3, ['heat', 'hail', 'sw'], 'north', 1.1],
  ['Kerala', 'Kochi', ['KL 07'], 2, 2.6, ['swHeavy', 'ne'], 'south', 0.7],
  ['Kerala', 'Thiruvananthapuram', ['KL 01'], 2, 1.9, ['swHeavy', 'ne'], 'south', 0.7],
  ['Punjab', 'Ludhiana', ['PB 10'], 2, 2.2, ['fog', 'hail', 'heat'], 'north', 1.3],
  ['Chandigarh', 'Chandigarh', ['CH 01'], 1, 1.3, ['fog', 'hail'], 'north', 1.2],
  ['Madhya Pradesh', 'Indore', ['MP 09'], 2, 2.4, ['sw', 'hail', 'heat'], 'west', 1],
  ['Bihar', 'Patna', ['BR 01'], 2, 2.2, ['fog', 'swHeavy', 'heat'], 'east', 1.3],
  ['Odisha', 'Bhubaneswar', ['OD 02'], 2, 1.5, ['sw', 'heat'], 'east', 0.8],
  ['Assam', 'Guwahati', ['AS 01'], 2, 1.4, ['swHeavy'], 'east', 0.9],
  ['Andhra Pradesh', 'Visakhapatnam', ['AP 31'], 2, 1.8, ['ne', 'heat'], 'south', 0.9],
  ['Andhra Pradesh', 'Vijayawada', ['AP 39'], 2, 1.4, ['ne', 'heat'], 'south', 0.9],
]
const city = (c) => ({ state: c[0], name: c[1], rto: c[2], tier: c[3], tags: c[5], region: c[6], theft: c[7] })
const CITY_WEIGHTED = CITIES.map((c) => [city(c), c[4]])

// ---------- weather (static climatology by city tags and month; 0 = Jan) ----------
function weatherDist(tags, m) {
  const w = { rain: 0, flood: 0, fog: 0, hail: 0, heat: 0 }
  const has = (t) => tags.includes(t)
  const sw = m >= 5 && m <= 8
  const ne = m >= 9 && m <= 11
  if (has('sw') || has('swHeavy')) {
    if (sw) {
      const peak = m === 6 ? 1.4 : m === 7 ? 1.2 : 1
      w.rain += (has('swHeavy') ? 0.35 : 0.3) * peak
      w.flood += (has('swHeavy') ? 0.12 : 0.04) * peak
    } else w.rain += 0.03
  }
  if (has('ne') || has('neHeavy')) {
    if (ne) {
      const peak = m === 10 ? 1.3 : 1
      w.rain += (has('neHeavy') ? 0.35 : 0.28) * peak
      w.flood += (has('neHeavy') ? 0.18 : 0.05) * peak
    } else w.rain += 0.03
  }
  if (has('fog')) w.fog += m === 11 || m === 0 ? 0.3 : m === 10 || m === 1 ? 0.08 : 0
  if (has('hail')) w.hail += m >= 2 && m <= 4 ? 0.07 : 0
  if (has('heat')) w.heat += m >= 3 && m <= 5 ? 0.35 : m === 2 ? 0.15 : 0
  const sum = w.rain + w.flood + w.fog + w.hail + w.heat
  return [['clear', Math.max(0.05, 1 - sum)], ['rain', w.rain], ['flood', w.flood], ['fog', w.fog], ['hail', w.hail], ['heat', w.heat]].filter(([, p]) => p > 0)
}

// ---------- vehicles: [body, make, model, fuels, ex-showroom price in lakh, cc, weight] ----------
const MODELS = [
  ['mini', 'Maruti Suzuki', 'Alto K10', ['Petrol', 'CNG'], 4.2, 998, 5],
  ['mini', 'Renault', 'Kwid', ['Petrol'], 4.7, 999, 3],
  ['mini', 'Maruti Suzuki', 'S-Presso', ['Petrol', 'CNG'], 4.6, 998, 3],
  ['mini', 'Tata', 'Tiago EV', ['EV'], 8.0, 0, 1],
  ['hatchback', 'Maruti Suzuki', 'Swift', ['Petrol', 'CNG'], 6.5, 1197, 8],
  ['hatchback', 'Maruti Suzuki', 'Baleno', ['Petrol', 'CNG'], 7.0, 1197, 6],
  ['hatchback', 'Hyundai', 'i20', ['Petrol', 'Diesel'], 8.0, 1197, 4],
  ['hatchback', 'Tata', 'Altroz', ['Petrol', 'Diesel', 'CNG'], 7.2, 1199, 3],
  ['hatchback', 'Tata', 'Punch', ['Petrol', 'CNG', 'EV'], 6.5, 1199, 4],
  ['hatchback', 'Hyundai', 'Grand i10 Nios', ['Petrol', 'CNG'], 6.0, 1197, 3],
  ['sedan', 'Honda', 'City', ['Petrol'], 12.0, 1498, 4],
  ['sedan', 'Hyundai', 'Verna', ['Petrol', 'Diesel'], 11.5, 1497, 3],
  ['sedan', 'Maruti Suzuki', 'Dzire', ['Petrol', 'CNG'], 6.8, 1197, 7],
  ['sedan', 'Skoda', 'Slavia', ['Petrol'], 11.5, 1498, 1.5],
  ['sedan', 'Toyota', 'Camry', ['Petrol'], 46.0, 2487, 0.4],
  ['suv', 'Hyundai', 'Creta', ['Petrol', 'Diesel'], 13.0, 1497, 7],
  ['suv', 'Tata', 'Nexon', ['Petrol', 'Diesel', 'EV'], 9.5, 1199, 7],
  ['suv', 'Maruti Suzuki', 'Brezza', ['Petrol', 'CNG'], 9.0, 1462, 5],
  ['suv', 'Mahindra', 'XUV700', ['Petrol', 'Diesel'], 17.0, 1999, 4],
  ['suv', 'Mahindra', 'Scorpio-N', ['Diesel'], 15.5, 2184, 4],
  ['suv', 'Toyota', 'Fortuner', ['Diesel'], 38.0, 2755, 1.5],
  ['suv', 'Kia', 'Seltos', ['Petrol', 'Diesel'], 13.0, 1497, 3.5],
  ['suv', 'MG', 'ZS EV', ['EV'], 19.0, 0, 0.8],
  ['jeep', 'Mahindra', 'Thar', ['Petrol', 'Diesel'], 13.0, 1997, 3],
  ['jeep', 'Force', 'Gurkha', ['Diesel'], 16.0, 2596, 0.6],
  ['jeep', 'Maruti Suzuki', 'Jimny', ['Petrol'], 12.7, 1462, 0.8],
  ['jeep', 'Jeep', 'Compass', ['Diesel', 'Petrol'], 22.0, 1956, 0.8],
  ['mpv', 'Toyota', 'Innova Crysta', ['Diesel', 'Petrol'], 20.0, 2393, 3.5],
  ['mpv', 'Maruti Suzuki', 'Ertiga', ['Petrol', 'CNG'], 9.0, 1462, 4],
  ['mpv', 'Kia', 'Carens', ['Petrol', 'Diesel'], 11.0, 1482, 1.5],
  ['limo', 'Mercedes-Benz', 'S-Class', ['Petrol', 'Diesel'], 180.0, 2999, 0.4],
  ['limo', 'BMW', '7 Series', ['Petrol', 'Diesel'], 190.0, 2998, 0.3],
  ['limo', 'Mercedes-Maybach', 'S 580', ['Petrol'], 270.0, 3982, 0.1],
  ['scooter', 'Honda', 'Activa 6G', ['Petrol'], 0.8, 110, 7],
  ['scooter', 'TVS', 'Jupiter', ['Petrol'], 0.8, 110, 3.5],
  ['scooter', 'Suzuki', 'Access 125', ['Petrol'], 0.85, 125, 2],
  ['scooter', 'Ola', 'S1 Pro', ['EV'], 1.3, 0, 1.2],
  ['motorcycle', 'Hero', 'Splendor Plus', ['Petrol'], 0.78, 97, 6],
  ['motorcycle', 'Honda', 'Shine', ['Petrol'], 0.85, 124, 4],
  ['motorcycle', 'Bajaj', 'Pulsar 150', ['Petrol'], 1.1, 149, 3],
  ['motorcycle', 'Bajaj', 'Pulsar NS200', ['Petrol'], 1.5, 199, 1.5],
  ['motorcycle', 'TVS', 'Apache RTR 160', ['Petrol'], 1.25, 160, 2],
  ['motorcycle', 'Royal Enfield', 'Classic 350', ['Petrol'], 1.95, 349, 3],
  ['motorcycle', 'Yamaha', 'R15 V4', ['Petrol'], 1.85, 155, 1.5],
  ['motorcycle', 'KTM', 'Duke 200', ['Petrol'], 2.0, 200, 1],
]
const BODY_BASE = { mini: 10, hatchback: 24, sedan: 14, suv: 18, jeep: 3, mpv: 7, limo: 0.6, scooter: 11, motorcycle: 12.4 }
const TWO_WHEELER = new Set(['scooter', 'motorcycle'])
const OD_RATE = { mini: 0.0235, hatchback: 0.0235, sedan: 0.0265, suv: 0.0285, jeep: 0.029, mpv: 0.027, limo: 0.032, scooter: 0.0175, motorcycle: 0.019 }
// Higher = lower ground clearance, so more exposed to waterlogging.
const LOW_CLEARANCE = { mini: 1, hatchback: 0.9, sedan: 1, limo: 1, suv: 0.35, jeep: 0.2, mpv: 0.6, scooter: 0.7, motorcycle: 0.6 }
const COST_FACTOR = { mini: 0.6, hatchback: 0.8, sedan: 1.1, suv: 1.4, jeep: 1.3, mpv: 1.2, limo: 2.4, scooter: 0.35, motorcycle: 0.5 }
// Approximate third-party premium slabs (INR, indicative of IRDAI schedules).
function tpPremium(body, cc, fuel) {
  if (TWO_WHEELER.has(body)) return fuel === 'EV' ? 457 : cc <= 75 ? 538 : cc <= 150 ? 714 : cc <= 350 ? 1366 : 2804
  const t = cc <= 1000 ? 2094 : cc <= 1500 ? 3416 : 7897
  return fuel === 'EV' ? t * 0.85 : t
}
const DEP = (age) => (age <= 0.5 ? 0.05 : age <= 1 ? 0.15 : age <= 2 ? 0.2 : age <= 3 ? 0.3 : age <= 4 ? 0.4 : age <= 5 ? 0.5 : age <= 6 ? 0.55 : age <= 7 ? 0.6 : age <= 8 ? 0.65 : age <= 10 ? 0.7 : 0.75)

function pickVehicle(age, gender, c) {
  const young = age < 26
  const old = age >= 60
  const bodyW = Object.entries(BODY_BASE).map(([b, w]) => {
    let x = w
    if (young) x *= { scooter: 1.6, motorcycle: 2, hatchback: 1.1, sedan: 0.5, suv: 0.6, mpv: 0.3, limo: 0, jeep: 1.3 }[b] ?? 1
    if (old) x *= { scooter: 0.7, motorcycle: 0.3, sedan: 1.6, mpv: 1.3, limo: 1.3, jeep: 0.4 }[b] ?? 1
    if (age < 45 && b === 'limo') x = 0
    if (gender === 'F') x *= { motorcycle: 0.35, scooter: 1.5, jeep: 0.5 }[b] ?? 1
    if (c.tier === 1 && (b === 'sedan' || b === 'suv')) x *= 1.15
    return [b, x]
  })
  const body = weighted(bodyW)
  const m = weighted(MODELS.filter((x) => x[0] === body).map((x) => [x, x[6]]))
  const fuel = pick(m[3])
  return { body, make: m[1], model: m[2], fuel, price: m[4] * 100000, cc: m[5] }
}

// ---------- claims model ----------
const AGE_F = (age, g) => {
  if (age <= 24) return g === 'M' ? 2.0 : 1.5
  if (age <= 34) return g === 'M' ? 1.1 : 0.95
  if (age <= 54) return 0.8
  if (age <= 64) return 0.9
  if (age <= 74) return 1.1
  if (age <= 79) return 1.45
  return g === 'M' ? 2.1 : 1.65 // 80-90: the second hump
}
const NCB_F = { 0: 1.35, 20: 1.1, 25: 1.0, 35: 0.85, 45: 0.7, 50: 0.6 }
const INCIDENT_BASE = { // [lo, hi] INR before factors
  FRONT: [15000, 180000], REAR: [12000, 140000], SIDE: [12000, 110000], SCRAPE: [3000, 30000], THEFT: [15000, 60000],
  FLOOD: [25000, 400000], HAIL: [20000, 150000], FIRE: [40000, 600000], GLASS: [5000, 45000], TPL: [20000, 500000],
}
const INCIDENT_LABEL = { FRONT: 'Front collision', REAR: 'Rear-end collision', SIDE: 'Side impact', SCRAPE: 'Parking scrape', THEFT: 'Theft', FLOOD: 'Flood damage', HAIL: 'Hail damage', FIRE: 'Fire', GLASS: 'Glass damage', TPL: 'Third-party liability' }
const KIND_BY_WEATHER = {
  clear: { FRONT: 24, REAR: 20, SIDE: 12, SCRAPE: 16, THEFT: 6, GLASS: 8, TPL: 10, FIRE: 2 },
  rain: { FRONT: 28, REAR: 24, SIDE: 12, SCRAPE: 6, THEFT: 3, GLASS: 5, TPL: 10, FIRE: 1, FLOOD: 11 },
  flood: { FLOOD: 78, FRONT: 6, REAR: 6, TPL: 4, SIDE: 3, THEFT: 1 },
  fog: { FRONT: 30, REAR: 38, SIDE: 10, TPL: 12, SCRAPE: 4, GLASS: 2, FIRE: 1, THEFT: 3 },
  hail: { HAIL: 72, GLASS: 12, FRONT: 5, REAR: 5, SCRAPE: 2, TPL: 4 },
  heat: { FIRE: 20, GLASS: 10, FRONT: 20, REAR: 18, SCRAPE: 12, TPL: 10, THEFT: 4, SIDE: 6 },
}
const HOURS = {
  traffic: [1, 0.6, 0.5, 0.4, 0.5, 1, 2, 4, 6, 5, 3.5, 3, 3, 3, 3, 3.5, 4.5, 6, 6.5, 5.5, 4, 3, 2.2, 1.5],
  rear: [1.4, 1, 0.8, 0.7, 0.8, 1.2, 2, 4, 6, 5, 3.5, 3, 3, 3, 3, 3.5, 4.5, 6, 7, 7, 6.5, 5.5, 4, 2.5],
  theft: [5, 6, 6, 5, 4, 2, 1, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 4.5],
  fog: [1, 1, 1, 1.5, 2, 4, 6, 6, 5, 3, 2, 1, 1, 1, 1, 1, 1, 1.5, 2, 3, 4, 4.5, 4, 2],
  day: [0.2, 0.1, 0.1, 0.1, 0.2, 0.5, 1, 2, 4, 5, 5, 5, 5, 5, 5, 5, 5, 4, 3, 1.5, 1, 0.6, 0.4, 0.3],
  flat: Array(24).fill(1),
  fire: [0.5, 0.4, 0.4, 0.4, 0.5, 0.8, 1, 1.4, 2, 2.6, 3, 3.4, 3.6, 3.6, 3.4, 3, 2.6, 2.2, 1.8, 1.4, 1.2, 1, 0.8, 0.6],
}
const hourFor = (kind, weather) => {
  const p = kind === 'THEFT' ? HOURS.theft : kind === 'REAR' ? (weather === 'fog' ? HOURS.fog : HOURS.rear) : weather === 'fog' ? HOURS.fog : kind === 'GLASS' || kind === 'SCRAPE' ? HOURS.day : kind === 'FIRE' ? HOURS.fire : kind === 'FLOOD' || kind === 'HAIL' ? HOURS.flat : HOURS.traffic
  return weighted(p.map((w, h) => [h, w]))
}
const timeOfDay = (h) => (h >= 20 || h < 5 ? 'night' : h >= 18 || h === 5 ? 'dusk' : 'day')

const CAR_PARTS = {
  FRONT: { front_bumper: 30, bonnet: 18, headlights: 14, grille: 8, fender_left: 8, fender_right: 8, engine: 6, windscreen: 4, wheels: 4 },
  REAR: { rear_bumper: 38, boot: 22, tail_lights: 16, rear_glass: 8, undercarriage: 8, wheels: 4, fender_left: 2, fender_right: 2 },
  SIDE: { door_left: 22, door_right: 22, fender_left: 14, fender_right: 14, side_mirrors: 12, wheels: 8, undercarriage: 4, roof: 4 },
  SCRAPE: { front_bumper: 20, rear_bumper: 20, door_left: 16, door_right: 16, side_mirrors: 14, fender_left: 7, fender_right: 7 },
  THEFT: { wheels: 25, headlights: 15, interior: 30, side_mirrors: 8, engine: 17, tail_lights: 5 },
  FLOOD: { engine: 36, interior: 30, undercarriage: 14, wheels: 6, boot: 6, door_left: 4, door_right: 4 },
  HAIL: { roof: 34, bonnet: 24, windscreen: 14, boot: 10, door_left: 4, door_right: 4, rear_glass: 6, headlights: 2, side_mirrors: 2 },
  FIRE: { engine: 38, bonnet: 14, interior: 26, headlights: 6, front_bumper: 6, undercarriage: 10 },
  GLASS: { windscreen: 80, rear_glass: 14, side_mirrors: 6 },
  TPL: { front_bumper: 34, bonnet: 16, headlights: 12, grille: 8, fender_left: 8, fender_right: 8, windscreen: 6, wheels: 8 },
}
const BIKE_PARTS = {
  FRONT: { front_fork: 28, headlight: 20, handlebar: 16, mirrors: 10, fuel_tank: 8, engine: 8, wheels: 10 },
  REAR: { rear_cowl: 40, exhaust: 20, side_panels: 18, wheels: 12, engine: 10 },
  SIDE: { side_panels: 30, exhaust: 20, handlebar: 14, mirrors: 12, fuel_tank: 12, wheels: 12 },
  SCRAPE: { side_panels: 28, mirrors: 22, handlebar: 20, exhaust: 16, fuel_tank: 14 },
  THEFT: { wheels: 30, engine: 30, headlight: 20, handlebar: 20 },
  FLOOD: { engine: 50, exhaust: 20, wheels: 15, side_panels: 15 },
  HAIL: { fuel_tank: 35, headlight: 25, mirrors: 20, side_panels: 20 },
  FIRE: { engine: 40, fuel_tank: 30, side_panels: 20, exhaust: 10 },
  GLASS: { headlight: 70, mirrors: 30 },
  TPL: { front_fork: 28, headlight: 20, handlebar: 16, mirrors: 10, fuel_tank: 8, engine: 8, wheels: 10 },
}
function partBreakdown(kind, body, claimed) {
  const table = { ...(TWO_WHEELER.has(body) ? BIKE_PARTS : CAR_PARTS)[kind] }
  if (kind === 'HAIL' && ['suv', 'mpv', 'jeep'].includes(body) && table.roof) table.roof *= 1.35
  if (kind === 'FLOOD' && LOW_CLEARANCE[body] >= 0.9) {
    if (table.engine) table.engine *= 1.25
    if (table.interior) table.interior *= 1.2
  }
  if (kind === 'FLOOD' && ['suv', 'jeep'].includes(body) && table.undercarriage) table.undercarriage *= 0.5
  if (body === 'sedan' || body === 'limo') if (table.boot) table.boot *= 1.15
  let entries = Object.entries(table)
  const k = kind === 'GLASS' ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 4)
  const chosen = []
  // Hail always hits the roof on a car, so the roof share reflects body type, not luck.
  if (kind === 'HAIL' && table.roof) {
    chosen.push('roof')
    entries = entries.filter(([q]) => q !== 'roof')
  }
  while (chosen.length < k && entries.length) {
    const [p] = weighted(entries.map((e) => [e, e[1]]))
    chosen.push(p)
    entries = entries.filter(([q]) => q !== p)
  }
  const parts = chosen.map((p) => [p, table[p] * between(0.6, 1.4)])
  const total = parts.reduce((s, [, w]) => s + w, 0)
  return parts.map(([p, w]) => [p, round10((claimed * w) / total)])
}

// ---------- build policies and claims ----------
const MONTH_START_W = [0.9, 0.9, 1.5, 1.1, 0.9, 0.9, 0.9, 0.9, 1.0, 1.2, 1.2, 1.0] // March fiscal-year-end and festive bumps
function sampleStartDay() {
  for (;;) {
    const ago = Math.floor(Math.pow(rand(), 1.1) * 1095)
    const d = TODAY - ago
    if (rand() * 1.5 < MONTH_START_W[monthOf(d)]) return d
  }
}
const ncbFor = () => weighted([[0, 22], [20, 16], [25, 14], [35, 14], [45, 14], [50, 20]])

const policies = []
const claims = []
const claimParts = []
let claimSeq = 0

for (let i = 0; i < N_POLICIES; i++) {
  const gender = rand() < 0.72 ? 'M' : 'F'
  const age = sampleAge()
  const c = weighted(CITY_WEIGHTED)
  const v = pickVehicle(age, gender, c)
  const body = v.body
  const two = TWO_WHEELER.has(body)

  const cohort = age >= 60 ? 'old' : age >= 35 ? 'mid' : 'young'
  const region = rand() < 0.88 ? c.region : pick(Object.keys(LAST))
  const last = rand() < 0.08 ? pick(LAST_ANY) : pick(LAST[region])
  const holder = `${pick(FIRST[gender][cohort])} ${last}`

  const start = sampleStartDay()
  const end = addYear(start)
  const year = clamp(2026 - Math.floor(Math.pow(rand(), 1.4) * 14), 2012, 2026)
  const vAgeAtStart = Math.max(0, new Date(start * DAY).getUTCFullYear() - year + 0.3)
  const idv = Math.round((v.price * (1 - DEP(vAgeAtStart))) / 500) * 500
  const cover = weighted([['Comprehensive', 80], ['Third-party only', 14], ['Own damage only', 6]])
  const ncb = cover === 'Third-party only' ? 0 : ncbFor()
  const parking = rand() < (c.tier === 1 ? 0.3 : 0.45) ? 'Garage' : 'Street'
  const km = Math.round(clamp(Math.exp(Math.log(two ? 6000 : 8500) + (rand() + rand() + rand() - 1.5) * 0.9), 1500, 40000) / 100) * 100
  const channel = weighted([['Agent', 30], ['Online', 22], ['Aggregator', 24], ['Dealer', 24]])
  const addons = []
  if (cover !== 'Third-party only') {
    if (rand() < (vAgeAtStart < 5 ? 0.55 : 0.2)) addons.push('Zero depreciation')
    if (rand() < 0.3) addons.push('Engine protect')
    if (rand() < 0.35) addons.push('Roadside assistance')
    if (rand() < 0.2) addons.push('Consumables')
    if (rand() < 0.12) addons.push('Return to invoice')
  }
  const od = cover === 'Third-party only' ? 0 : idv * OD_RATE[body] * (c.tier === 1 ? 1.1 : 1) * (v.fuel === 'EV' ? 1.1 : 1) * (1 - ncb / 100)
  const tp = cover === 'Own damage only' ? 0 : tpPremium(body, v.cc, v.fuel)
  const premium = Math.round(((od * (1 + addons.length * 0.06) + tp) * 1.18) / 10) * 10
  const plate = `${pick(c.rto)} ${pick('ABCDEFGHJKLMNPRSTUVWXYZ')}${pick('ABCDEFGHJKLMNPRSTUVWXYZ')} ${Math.floor(between(1000, 9999))}`

  const policy = {
    id: `GM-P-${100000 + i}`, holder, gender, age, ageBand: bandOf(age), state: c.state, city: c.name, tier: c.tier, plate, body,
    make: v.make, model: v.model, fuel: v.fuel, year, idv, cover, addons: addons.join('|'), ncb, parking, km, channel, premium, start, end,
  }
  policies.push(policy)

  // Weekly hazard walk across the elapsed part of the term.
  const hFixed =
    BASE_HAZARD * AGE_F(age, gender) * (NCB_F[ncb] ?? 1) * (parking === 'Street' ? 1.2 : 0.8) * Math.pow(km / 8000, 0.4) * (c.tier === 1 ? 1.08 : 0.95) *
    // Planted: young men on 150cc+ bikes in Pune/Bengaluru claim far more often.
    (body === 'motorcycle' && v.cc >= 150 && age <= 24 && gender === 'M' && (c.name === 'Pune' || c.name === 'Bengaluru') ? 2.2 : 1)
  const last_ = Math.min(end, TODAY)
  for (let s = start; s < last_; s += 7) {
    const m = monthOf(s)
    const weather = weighted(weatherDist(c.tags, m))
    const wh =
      weather === 'clear' ? 1 : weather === 'rain' ? 1.45 : weather === 'fog' ? 1.7 : weather === 'heat' ? 1.05
        : weather === 'flood' ? 1.2 + 3.5 * LOW_CLEARANCE[body] : 1 + 1.5 * (parking === 'Street' ? 1 : 0.2)
    if (rand() >= hFixed * wh) continue
    const day = Math.min(s + Math.floor(rand() * 7), last_)

    // What happened.
    let kind
    if (cover === 'Third-party only') kind = 'TPL'
    else {
      const w = { ...KIND_BY_WEATHER[weather] }
      if (cover === 'Own damage only') delete w.TPL
      if (w.THEFT) w.THEFT *= c.theft * (parking === 'Street' ? 1.4 : 0.7)
      // Planted: older hatchbacks and minis are stolen at night in the Delhi region.
      if (w.THEFT && ['Delhi', 'Gurugram', 'Noida'].includes(c.name) && (body === 'hatchback' || body === 'mini') && 2026 - year >= 7) w.THEFT *= 6
      if (two && w.GLASS) w.GLASS *= 0.3
      if (w.HAIL && parking === 'Garage') w.HAIL *= 0.3
      kind = weighted(Object.entries(w))
    }

    // How much.
    const [lo, hi] = INCIDENT_BASE[kind]
    let claimed = Math.exp(Math.log(lo) + Math.pow(rand(), 1.5) * Math.log(hi / lo)) * COST_FACTOR[body]
    if (kind === 'THEFT' && rand() < (body === 'limo' ? 0.04 : 0.18)) claimed = idv * between(0.8, 0.95) // total theft
    if (v.fuel === 'EV') claimed *= 1.4 // planted: EV repairs cost more
    if (age >= 80) claimed *= 1.7
    else if (age >= 75) claimed *= 1.5
    else if (age <= 24 && gender === 'M') claimed *= 1.1
    if (2026 - year > 10) claimed *= 0.8
    if (kind === 'HAIL' && ['suv', 'mpv', 'jeep'].includes(body)) claimed *= 1.2
    // Planted: old diesel SUVs in Chennai suffer expensive flood engine damage.
    if (kind === 'FLOOD' && body === 'suv' && v.fuel === 'Diesel' && 2026 - year >= 8 && c.name === 'Chennai') claimed *= 1.8
    claimed = round10(Math.min(claimed, idv))

    const hour = hourFor(kind, weather)
    const garage = kind === 'THEFT' || kind === 'TPL' ? 'Reimbursement' : rand() < 0.7 ? 'Cashless' : 'Reimbursement'
    const delay = kind === 'THEFT' ? Math.floor(between(0, 2)) : Math.floor(Math.pow(rand(), 2.2) * 12)
    const reported = Math.min(day + delay, TODAY)
    const daysToSettle = kind === 'THEFT' ? Math.round(between(40, 90)) : kind === 'TPL' ? Math.round(between(35, 120)) : garage === 'Cashless' ? Math.round(between(7, 24)) : Math.round(between(18, 50))
    const age_ = TODAY - reported
    const rejP = 0.06 + (delay > 7 ? 0.08 : 0) + (garage === 'Reimbursement' ? 0.03 : 0)
    let status
    if (rand() < rejP && age_ > 10) status = 'Rejected'
    else if (reported + daysToSettle <= TODAY) status = 'Paid'
    else if (age_ < 5) status = 'Open'
    else status = age_ < daysToSettle * 0.6 ? 'In review' : 'Approved'
    const ratio = addons.includes('Zero depreciation') ? between(0.92, 1) : between(0.72, 0.95)
    const approved = status === 'Paid' || status === 'Approved' ? round10(claimed * ratio) : 0
    const paidOn = status === 'Paid' ? reported + daysToSettle : ''
    const id = `GM-C-${50000 + claimSeq++}`
    claims.push({
      id, policyId: policy.id, holder, gender, age, ageBand: policy.ageBand, state: c.state, city: c.name, body, make: v.make, model: v.model, fuel: v.fuel,
      incident: INCIDENT_LABEL[kind], kind, weather, hour, tod: timeOfDay(hour), reported, claimed, approved, status, garage, days: status === 'Paid' ? daysToSettle : '',
      handler: pick(HANDLERS), paidOn, month: monthOf(day),
    })
    for (const [part, cost] of partBreakdown(kind, body, claimed)) claimParts.push({ id, body, part, cost })
  }
}

// ---------- write ----------
const esc = (v) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csv = (head, rows) => [head.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n') + '\n'
mkdirSync(OUT, { recursive: true })
writeFileSync(
  join(OUT, 'policies.csv'),
  csv(
    ['policy_id', 'holder', 'gender', 'age', 'age_band', 'state', 'city', 'tier', 'plate', 'body_type', 'make', 'model', 'fuel', 'vehicle_year', 'idv', 'cover', 'addons', 'ncb_pct', 'parking', 'annual_km', 'channel', 'premium', 'start', 'end'],
    policies.map((p) => [p.id, p.holder, p.gender, p.age, p.ageBand, p.state, p.city, p.tier, p.plate, p.body, p.make, p.model, p.fuel, p.year, p.idv, p.cover, p.addons, p.ncb, p.parking, p.km, p.channel, p.premium, iso(p.start), iso(p.end)]),
  ),
)
writeFileSync(
  join(OUT, 'claims.csv'),
  csv(
    ['claim_id', 'policy_id', 'holder', 'gender', 'age', 'age_band', 'state', 'city', 'body_type', 'make', 'model', 'fuel', 'incident', 'weather', 'hour', 'time_of_day', 'reported', 'claimed', 'approved', 'status', 'garage', 'days_to_settle', 'handler', 'paid_on'],
    claims.map((c) => [c.id, c.policyId, c.holder, c.gender, c.age, c.ageBand, c.state, c.city, c.body, c.make, c.model, c.fuel, c.incident, c.weather, c.hour, c.tod, iso(c.reported), c.claimed, c.approved, c.status, c.garage, c.days, c.handler, c.paidOn === '' ? '' : iso(c.paidOn)]),
  ),
)
writeFileSync(join(OUT, 'claim_parts.csv'), csv(['claim_id', 'body_type', 'part', 'cost'], claimParts.map((p) => [p.id, p.body, p.part, p.cost])))
writeFileSync(join(OUT, 'meta.json'), JSON.stringify({ generated: 'seeded (20261215)', today: iso(TODAY), policies: policies.length, claims: claims.length, claimParts: claimParts.length }, null, 2))

// ---------- summary: do the planted patterns show up? ----------
const pct = (x) => `${(x * 100).toFixed(1)}%`
const inr = (x) => `₹${Math.round(x).toLocaleString('en-IN')}`
console.log(`policies ${policies.length}, claims ${claims.length} (${pct(claims.length / policies.length)} of policies), part rows ${claimParts.length}, total rows ${policies.length + claims.length}`)

const byBandGender = {}
for (const p of policies) (byBandGender[`${p.ageBand} ${p.gender}`] ??= { n: 0, c: 0, sev: 0 }).n++
for (const c of claims) {
  const b = byBandGender[`${c.ageBand} ${c.gender}`]
  b.c++
  b.sev += c.claimed
}
console.log('\nAge band x gender: claims per 100 policies | average claim')
for (const [lo, , band] of AGE_BANDS) {
  const f = (g) => {
    const b = byBandGender[`${band} ${g}`]
    return b ? `${((b.c / b.n) * 100).toFixed(0).padStart(3)} | ${inr(b.sev / Math.max(1, b.c)).padStart(9)} (n=${b.n})` : 'n/a'
  }
  console.log(`  ${band.padEnd(6)} M ${f('M')}   F ${f('F')}`)
}

const share = (rows, pred) => rows.filter(pred).length / Math.max(1, rows.length)
const chennaiFlood = claims.filter((c) => c.city === 'Chennai')
console.log(`\nChennai claims that are flood: Oct-Dec ${pct(share(chennaiFlood.filter((c) => c.month >= 9), (c) => c.kind === 'FLOOD'))} vs Jan-Sep ${pct(share(chennaiFlood.filter((c) => c.month < 9), (c) => c.kind === 'FLOOD'))}`)
const mumbai = claims.filter((c) => c.city === 'Mumbai')
console.log(`Mumbai flood share: Jul ${pct(share(mumbai.filter((c) => c.month === 6), (c) => c.kind === 'FLOOD'))} vs rest ${pct(share(mumbai.filter((c) => c.month !== 6), (c) => c.kind === 'FLOOD'))}`)
const avg = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length)
console.log(`EV vs non-EV average claim: ${inr(avg(claims.filter((c) => c.fuel === 'EV').map((c) => c.claimed)))} vs ${inr(avg(claims.filter((c) => c.fuel !== 'EV').map((c) => c.claimed)))}`)
const delhiTheft = claims.filter((c) => ['Delhi', 'Gurugram', 'Noida'].includes(c.city) && c.kind === 'THEFT')
console.log(`Delhi-region theft: ${delhiTheft.length} claims, ${pct(share(delhiTheft, (c) => c.tod === 'night'))} at night`)
const hail = claim_parts_for('HAIL')
function claim_parts_for(kind) {
  const ids = new Map(claims.filter((c) => c.kind === kind).map((c) => [c.id, c.body]))
  const roof = {}
  const all = {}
  for (const p of claimParts) {
    const b = ids.get(p.id)
    if (!b) continue
    all[b] = (all[b] ?? 0) + p.cost
    if (p.part === 'roof') roof[b] = (roof[b] ?? 0) + p.cost
  }
  return Object.fromEntries(Object.keys(all).map((b) => [b, (roof[b] ?? 0) / all[b]]))
}
console.log('Hail roof share of cost by body:', Object.entries(hail).map(([b, v]) => `${b} ${pct(v)}`).join(', '))
console.log(`\nbody-type mix: ${Object.keys(BODY_BASE).map((b) => `${b} ${pct(policies.filter((p) => p.body === b).length / policies.length)}`).join(', ')}`)
