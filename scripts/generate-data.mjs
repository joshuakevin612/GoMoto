// Generates GoMoto's Indian synthetic motor-insurance dataset. Deterministic (seeded).
// NOT real customers, policies or claims: names, plates and amounts are made up, but the
// mix of vehicles, places and risks follows published Indian patterns (see TRENDS below).
//
//   node scripts/generate-data.mjs [--people 30000] [--out data]
//
// Writes people.csv, policies.csv, claims.csv, claim_parts.csv and meta.json into the out
// folder, and prints a summary of the patterns so they can be checked.
//
// TRENDS this follows, roughly:
// - Two-wheelers are most insured vehicles; cars about a third; auto-rickshaws a few per cent.
// - Many people insure a second vehicle, usually a two-wheeler next to a car.
// - Vehicles per state follow registrations: UP, Maharashtra, Tamil Nadu, Gujarat and Karnataka lead.
// - Accident frequency is highest in Tamil Nadu, Madhya Pradesh and Kerala; crashes are most severe
//   in the hills (Uttarakhand, Himachal, J&K, Ladakh, the North East) and in UP and Bihar.
// - Young men and the very old claim most; older riders' crashes cost more.
// - Monsoon flooding in Mumbai, Kerala, Assam and Bihar; north-east monsoon floods in Chennai;
//   cyclones on the Odisha and Andhra coasts in October and November; winter fog across the north;
//   snow in Kashmir, Ladakh and Himachal; spring hail in Punjab, Haryana, MP and Vidarbha.
// - Theft is worst in Delhi NCR, and of popular models (Swift, WagonR, Creta, Scorpio, Royal Enfield).
// - EV repairs cost more; auto-rickshaws run 30,000 km or more a year.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []))
const N_PEOPLE = Number(args.people ?? 30000)
const OUT = args.out ?? 'data'
/** Weekly claim hazard before multipliers. */
const BASE_HAZARD = Number(args.hazard ?? 0.0046)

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

// ---------- names ----------
const FIRST = {
  M: {
    old: ['Ramesh', 'Suresh', 'Mahesh', 'Rajendra', 'Mohan', 'Gopal', 'Krishnan', 'Venkatesh', 'Narayan', 'Harish', 'Dinesh', 'Prakash', 'Balwant', 'Jagdish', 'Shankar', 'Ashok', 'Vijay', 'Anil', 'Sanjay', 'Rajesh', 'Subramanian', 'Ravindra', 'Bhaskar', 'Kailash'],
    mid: ['Rahul', 'Amit', 'Sandeep', 'Manoj', 'Deepak', 'Sachin', 'Nitin', 'Pradeep', 'Vivek', 'Rohit', 'Ajay', 'Kunal', 'Arvind', 'Naveen', 'Karthik', 'Srinivas', 'Imran', 'Faisal', 'Sameer', 'Girish', 'Tarun', 'Yogesh', 'Abhishek', 'Varun'],
    young: ['Aarav', 'Vihaan', 'Arjun', 'Reyansh', 'Ishaan', 'Kabir', 'Aditya', 'Rohan', 'Siddharth', 'Yash', 'Dhruv', 'Karan', 'Pranav', 'Aryan', 'Harsh', 'Atharv', 'Shivam', 'Mohammed', 'Zaid', 'Tanmay', 'Vedant', 'Nikhil', 'Aman', 'Jai'],
  },
  F: {
    old: ['Sunita', 'Kamala', 'Lakshmi', 'Savitri', 'Usha', 'Meena', 'Geeta', 'Sarla', 'Vimala', 'Padma', 'Radha', 'Shobha', 'Leela', 'Kusum', 'Indira', 'Parvati', 'Sushila', 'Asha', 'Nirmala', 'Jayanthi', 'Rukmini', 'Bhanu', 'Chandra', 'Mangala'],
    mid: ['Priya', 'Anita', 'Neha', 'Pooja', 'Kavita', 'Rekha', 'Smita', 'Deepa', 'Shweta', 'Anjali', 'Swati', 'Divya', 'Meera', 'Sangeeta', 'Rashmi', 'Lata', 'Seema', 'Nandini', 'Vandana', 'Jyoti', 'Shilpa', 'Farida', 'Revathi', 'Madhuri'],
    young: ['Ananya', 'Aadhya', 'Diya', 'Saanvi', 'Kiara', 'Myra', 'Ishita', 'Riya', 'Aditi', 'Tanvi', 'Sneha', 'Shreya', 'Kavya', 'Navya', 'Pari', 'Anika', 'Mahi', 'Zoya', 'Aisha', 'Nikita', 'Srishti', 'Simran', 'Mansi', 'Trisha'],
  },
}
/** Regions with names of their own. Surnames for everyone; first names only where they differ from the national lists. */
const REGION_NAMES = {
  north: { last: ['Sharma', 'Verma', 'Gupta', 'Yadav', 'Chauhan', 'Kapoor', 'Malhotra', 'Khanna', 'Mehra', 'Tiwari', 'Mishra', 'Pandey', 'Dubey', 'Saxena', 'Agarwal', 'Rawat', 'Negi', 'Bisht', 'Thakur', 'Kumar'] },
  punjab: { last: ['Singh', 'Gill', 'Sandhu', 'Dhillon', 'Grewal', 'Sidhu', 'Bajwa', 'Arora', 'Chopra', 'Bhatia', 'Sethi', 'Ahluwalia'], femaleLast: ['Kaur', 'Kaur', 'Gill', 'Sandhu', 'Arora'] },
  kashmir: { last: ['Bhat', 'Dar', 'Lone', 'Mir', 'Wani', 'Shah', 'Malik', 'Raina', 'Kaul', 'Koul'] },
  ladakh: { last: ['Namgyal', 'Dorjay', 'Tsering', 'Angmo', 'Stanzin', 'Rigzin'], first: { M: ['Tsering', 'Stanzin', 'Rigzin', 'Jigmet', 'Tashi', 'Sonam'], F: ['Dolma', 'Padma', 'Deachen', 'Yangchen', 'Sonam', 'Diskit'] } },
  west: { last: ['Patil', 'Deshmukh', 'Kulkarni', 'Joshi', 'Shah', 'Patel', 'Mehta', 'Desai', 'Jadhav', 'Pawar', 'Gokhale', 'Bhosale', 'Thakkar', 'Trivedi', 'Parekh', 'Shinde', 'Chavan', 'Rathore', 'Shekhawat', 'Jain'] },
  goa: { last: ['DSouza', 'Fernandes', 'Pereira', 'Rodrigues', 'Naik', 'Kamat', 'Prabhu', 'Gomes', 'Dias', 'Sawant'] },
  south: { last: ['Nair', 'Menon', 'Iyer', 'Iyengar', 'Reddy', 'Naidu', 'Rao', 'Pillai', 'Krishnan', 'Gowda', 'Shetty', 'Hegde', 'Kurup', 'Varma', 'Raghavan', 'Murthy', 'Kumar', 'Chandran', 'Thomas', 'Mathew'] },
  east: { last: ['Banerjee', 'Chatterjee', 'Mukherjee', 'Das', 'Ghosh', 'Bose', 'Sen', 'Roy', 'Dutta', 'Sarkar', 'Mondal', 'Saha', 'Mahapatra', 'Mohanty', 'Nayak', 'Behera', 'Prasad', 'Sinha', 'Jha', 'Oraon'] },
  assam: { last: ['Barua', 'Hazarika', 'Gogoi', 'Bora', 'Saikia', 'Kalita', 'Deka', 'Baruah'] },
  ne: { last: ['Lalremruata', 'Sangma', 'Marak', 'Jamir', 'Ao', 'Lepcha', 'Bhutia', 'Tamang', 'Gurung', 'Debbarma', 'Singha', 'Kharkongor', 'Lyngdoh', 'Tado'], first: { M: ['Lalrinfela', 'Tenzing', 'Imna', 'Bijoy', 'Pema', 'Nima', 'Rohan', 'Dawa', 'Kenny', 'Wangchuk'], F: ['Lalrinpuii', 'Pema', 'Mary', 'Dechen', 'Banalari', 'Bina', 'Rinzi', 'Phurba', 'Grace', 'Diki'] } },
}
const LAST_ANY = ['Khan', 'Ansari', 'Qureshi', 'Siddiqui', 'Sheikh', 'Fernandes']
const HANDLERS = ['Priya Nair', 'Rahul Deshmukh', 'Anjali Verma', 'Vikram Reddy', 'Sunita Banerjee', 'Amit Joshi', 'Gurpreet Kaur', 'Tenzing Bhutia']

const AGE_BANDS = [[18, 24, '18-24', 11], [25, 34, '25-34', 28], [35, 44, '35-44', 24], [45, 54, '45-54', 17], [55, 64, '55-64', 11], [65, 74, '65-74', 6], [75, 79, '75-79', 1.6], [80, 90, '80-90', 1.4]]
const bandOf = (age) => AGE_BANDS.find(([lo, hi]) => age >= lo && age <= hi)[2]
function sampleAge() {
  const [lo, hi] = weighted(AGE_BANDS.map((b) => [b, b[3]]))
  return lo + Math.floor(Math.pow(rand(), 1.25) * (hi - lo + 1)) // within a band, later ages are rarer
}

// ---------- places ----------
// State: [share of insured vehicles (%), accident frequency, crash severity]. Names match the map.
const STATES = {
  'Uttar Pradesh': [11.5, 1.05, 1.2], Maharashtra: [10.5, 1.0, 1.0], 'Tamil Nadu': [9.5, 1.25, 1.0], Gujarat: [7.5, 0.92, 1.0],
  Karnataka: [8, 1.1, 1.0], Rajasthan: [6, 1.0, 1.15], 'Madhya Pradesh': [5.5, 1.2, 1.05], Kerala: [5, 1.2, 0.8],
  'Andhra Pradesh': [4.3, 1.05, 1.05], Telangana: [4.5, 1.05, 1.05], Delhi: [4.2, 0.95, 1.0], Haryana: [3.8, 1.0, 1.15],
  'West Bengal': [3.8, 0.85, 1.0], Punjab: [3.6, 0.95, 1.2], Bihar: [3.2, 0.9, 1.25], Odisha: [2.6, 0.95, 1.15],
  Chhattisgarh: [1.8, 1.05, 1.1], Jharkhand: [1.7, 0.95, 1.25], Assam: [1.5, 0.95, 1.05], Uttarakhand: [1.1, 0.85, 1.4],
  'Himachal Pradesh': [0.7, 0.85, 1.45], 'Jammu and Kashmir': [0.8, 0.9, 1.3], Goa: [0.55, 1.15, 1.0], Puducherry: [0.35, 1.15, 0.95],
  Chandigarh: [0.35, 0.9, 0.95], Tripura: [0.25, 0.8, 1.2], Meghalaya: [0.22, 0.75, 1.3], Manipur: [0.22, 0.75, 1.25],
  Nagaland: [0.2, 0.75, 1.3], Mizoram: [0.2, 0.65, 1.4], 'Arunachal Pradesh': [0.2, 0.75, 1.35], Sikkim: [0.2, 0.7, 1.45],
  Ladakh: [0.2, 0.7, 1.5], 'Dadra and Nagar Haveli and Daman and Diu': [0.22, 0.9, 1.0],
}
// City: [state, city, RTO codes, tier, weight within its state, climate, name region, theft factor].
// Climate tags: sw / swHeavy (south-west monsoon), ne / neHeavy (north-east monsoon), fog, heat, hail,
// cycE (east-coast cyclones), cycW (Arabian Sea cyclones), hill (landslides), snow.
const CITIES = [
  ['Uttar Pradesh', 'Lucknow', ['UP 32'], 2, 3, ['fog', 'heat', 'sw'], 'north', 1.2],
  ['Uttar Pradesh', 'Noida', ['UP 16'], 1, 2.5, ['fog', 'heat', 'sw'], 'north', 1.7],
  ['Uttar Pradesh', 'Ghaziabad', ['UP 14'], 1, 2, ['fog', 'heat', 'sw'], 'north', 1.8],
  ['Uttar Pradesh', 'Kanpur', ['UP 78'], 2, 1.8, ['fog', 'heat', 'sw'], 'north', 1.2],
  ['Uttar Pradesh', 'Varanasi', ['UP 65'], 2, 1.3, ['fog', 'heat', 'sw'], 'north', 1.1],
  ['Uttar Pradesh', 'Agra', ['UP 80'], 2, 1.2, ['fog', 'heat', 'sw'], 'north', 1.1],
  ['Maharashtra', 'Mumbai', ['MH 01', 'MH 02', 'MH 03', 'MH 47'], 1, 4, ['swHeavy', 'cycW'], 'west', 1.1],
  ['Maharashtra', 'Pune', ['MH 12', 'MH 14'], 1, 3, ['sw'], 'west', 1],
  ['Maharashtra', 'Nagpur', ['MH 31', 'MH 49'], 2, 1.3, ['sw', 'heat', 'hail'], 'west', 0.9],
  ['Maharashtra', 'Nashik', ['MH 15'], 2, 1, ['sw'], 'west', 0.9],
  ['Tamil Nadu', 'Chennai', ['TN 01', 'TN 07', 'TN 09', 'TN 22'], 1, 4, ['neHeavy', 'cycE'], 'south', 1],
  ['Tamil Nadu', 'Coimbatore', ['TN 38', 'TN 66'], 2, 1.6, ['ne'], 'south', 0.8],
  ['Tamil Nadu', 'Madurai', ['TN 58'], 2, 1.2, ['ne', 'heat'], 'south', 0.8],
  ['Tamil Nadu', 'Tiruchirappalli', ['TN 45'], 2, 0.9, ['ne', 'heat'], 'south', 0.8],
  ['Gujarat', 'Ahmedabad', ['GJ 01', 'GJ 27'], 1, 3, ['sw', 'heat'], 'west', 1],
  ['Gujarat', 'Surat', ['GJ 05'], 2, 2, ['swHeavy', 'cycW'], 'west', 0.9],
  ['Gujarat', 'Vadodara', ['GJ 06'], 2, 1.3, ['sw', 'heat'], 'west', 0.9],
  ['Gujarat', 'Rajkot', ['GJ 03'], 2, 1, ['sw', 'heat', 'cycW'], 'west', 0.9],
  ['Karnataka', 'Bengaluru', ['KA 01', 'KA 03', 'KA 05', 'KA 51', 'KA 53'], 1, 5, ['sw'], 'south', 1.1],
  ['Karnataka', 'Mysuru', ['KA 09'], 2, 0.9, ['sw'], 'south', 0.8],
  ['Karnataka', 'Mangaluru', ['KA 19'], 2, 0.8, ['swHeavy'], 'south', 0.7],
  ['Karnataka', 'Hubballi', ['KA 25'], 2, 0.7, ['sw', 'heat'], 'south', 0.8],
  ['Rajasthan', 'Jaipur', ['RJ 14'], 2, 3, ['heat', 'hail', 'sw'], 'west', 1.1],
  ['Rajasthan', 'Jodhpur', ['RJ 19'], 2, 1.2, ['heat'], 'west', 0.9],
  ['Rajasthan', 'Udaipur', ['RJ 27'], 2, 0.9, ['heat', 'sw'], 'west', 0.8],
  ['Madhya Pradesh', 'Indore', ['MP 09'], 2, 2.2, ['sw', 'hail', 'heat'], 'north', 1],
  ['Madhya Pradesh', 'Bhopal', ['MP 04'], 2, 1.8, ['sw', 'hail', 'heat'], 'north', 1],
  ['Madhya Pradesh', 'Jabalpur', ['MP 20'], 2, 0.9, ['sw', 'heat'], 'north', 0.9],
  ['Kerala', 'Kochi', ['KL 07'], 2, 2, ['swHeavy', 'ne'], 'south', 0.6],
  ['Kerala', 'Thiruvananthapuram', ['KL 01'], 2, 1.5, ['swHeavy', 'ne'], 'south', 0.6],
  ['Kerala', 'Kozhikode', ['KL 11'], 2, 1.1, ['swHeavy'], 'south', 0.6],
  ['Andhra Pradesh', 'Visakhapatnam', ['AP 31', 'AP 39'], 2, 1.6, ['ne', 'heat', 'cycE'], 'south', 0.9],
  ['Andhra Pradesh', 'Vijayawada', ['AP 16'], 2, 1.4, ['ne', 'heat', 'cycE'], 'south', 0.9],
  ['Andhra Pradesh', 'Tirupati', ['AP 03'], 2, 0.8, ['ne', 'heat'], 'south', 0.8],
  ['Telangana', 'Hyderabad', ['TG 07', 'TG 08', 'TG 09', 'TG 13'], 1, 4, ['sw', 'heat'], 'south', 1],
  ['Telangana', 'Warangal', ['TG 03'], 2, 0.7, ['sw', 'heat'], 'south', 0.8],
  ['Delhi', 'Delhi', ['DL 01', 'DL 03', 'DL 05', 'DL 08', 'DL 10', 'DL 12'], 1, 1, ['fog', 'heat', 'sw'], 'north', 2.2],
  ['Haryana', 'Gurugram', ['HR 26', 'HR 72'], 1, 2, ['fog', 'heat', 'hail', 'sw'], 'north', 1.8],
  ['Haryana', 'Faridabad', ['HR 51'], 1, 1.3, ['fog', 'heat', 'sw'], 'north', 1.7],
  ['Haryana', 'Ambala', ['HR 01'], 2, 0.6, ['fog', 'hail'], 'punjab', 1.1],
  ['West Bengal', 'Kolkata', ['WB 02', 'WB 06', 'WB 74'], 1, 3, ['swHeavy', 'cycE'], 'east', 1.1],
  ['West Bengal', 'Siliguri', ['WB 74'], 2, 0.8, ['swHeavy', 'hill'], 'east', 0.9],
  ['West Bengal', 'Durgapur', ['WB 38'], 2, 0.6, ['sw', 'heat'], 'east', 0.9],
  ['Punjab', 'Ludhiana', ['PB 10'], 2, 1.8, ['fog', 'hail', 'heat'], 'punjab', 1.4],
  ['Punjab', 'Amritsar', ['PB 02'], 2, 1.2, ['fog', 'hail', 'heat'], 'punjab', 1.3],
  ['Punjab', 'Jalandhar', ['PB 08'], 2, 0.9, ['fog', 'hail'], 'punjab', 1.3],
  ['Bihar', 'Patna', ['BR 01'], 2, 2, ['fog', 'swHeavy', 'heat'], 'east', 1.3],
  ['Bihar', 'Gaya', ['BR 02'], 2, 0.7, ['fog', 'sw', 'heat'], 'east', 1.1],
  ['Bihar', 'Muzaffarpur', ['BR 06'], 2, 0.7, ['fog', 'swHeavy'], 'east', 1.1],
  ['Odisha', 'Bhubaneswar', ['OD 02'], 2, 1.4, ['sw', 'heat', 'cycE'], 'east', 0.8],
  ['Odisha', 'Cuttack', ['OD 05'], 2, 0.8, ['sw', 'cycE'], 'east', 0.8],
  ['Chhattisgarh', 'Raipur', ['CG 04'], 2, 1.4, ['sw', 'heat'], 'east', 0.9],
  ['Chhattisgarh', 'Bilaspur', ['CG 10'], 2, 0.6, ['sw', 'heat'], 'east', 0.8],
  ['Jharkhand', 'Ranchi', ['JH 01'], 2, 1.2, ['sw', 'heat'], 'east', 1.1],
  ['Jharkhand', 'Jamshedpur', ['JH 05'], 2, 1, ['sw', 'heat'], 'east', 1],
  ['Assam', 'Guwahati', ['AS 01'], 2, 1.5, ['swHeavy'], 'assam', 0.9],
  ['Assam', 'Dibrugarh', ['AS 06'], 2, 0.5, ['swHeavy'], 'assam', 0.8],
  ['Uttarakhand', 'Dehradun', ['UK 07'], 2, 1.3, ['swHeavy', 'hill', 'fog'], 'north', 0.9],
  ['Uttarakhand', 'Haldwani', ['UK 04'], 2, 0.6, ['swHeavy', 'hill'], 'north', 0.8],
  ['Himachal Pradesh', 'Shimla', ['HP 03'], 2, 1, ['hill', 'snow', 'sw'], 'north', 0.6],
  ['Himachal Pradesh', 'Mandi', ['HP 33'], 2, 0.6, ['hill', 'sw'], 'north', 0.6],
  ['Jammu and Kashmir', 'Srinagar', ['JK 01'], 2, 1, ['snow', 'hill'], 'kashmir', 0.7],
  ['Jammu and Kashmir', 'Jammu', ['JK 02'], 2, 1, ['fog', 'heat', 'hill'], 'punjab', 0.8],
  ['Ladakh', 'Leh', ['LA 01'], 3, 1, ['snow', 'hill'], 'ladakh', 0.4],
  ['Goa', 'Panaji', ['GA 01', 'GA 07'], 2, 1, ['swHeavy'], 'goa', 0.9],
  ['Puducherry', 'Puducherry', ['PY 01'], 2, 1, ['neHeavy', 'cycE'], 'south', 0.8],
  ['Chandigarh', 'Chandigarh', ['CH 01'], 1, 1, ['fog', 'hail'], 'punjab', 1.2],
  ['Tripura', 'Agartala', ['TR 01'], 2, 1, ['swHeavy'], 'ne', 0.7],
  ['Meghalaya', 'Shillong', ['ML 05'], 2, 1, ['swHeavy', 'hill'], 'ne', 0.6],
  ['Manipur', 'Imphal', ['MN 01'], 2, 1, ['sw', 'hill'], 'ne', 0.9],
  ['Nagaland', 'Dimapur', ['NL 07'], 2, 0.6, ['sw', 'hill'], 'ne', 0.8],
  ['Nagaland', 'Kohima', ['NL 01'], 3, 0.4, ['sw', 'hill'], 'ne', 0.6],
  ['Mizoram', 'Aizawl', ['MZ 01'], 2, 1, ['swHeavy', 'hill'], 'ne', 0.3],
  ['Arunachal Pradesh', 'Itanagar', ['AR 01'], 3, 1, ['swHeavy', 'hill'], 'ne', 0.5],
  ['Sikkim', 'Gangtok', ['SK 01'], 3, 1, ['swHeavy', 'hill', 'snow'], 'ne', 0.4],
  ['Dadra and Nagar Haveli and Daman and Diu', 'Silvassa', ['DD 03'], 2, 0.6, ['swHeavy'], 'west', 0.8],
  ['Dadra and Nagar Haveli and Daman and Diu', 'Daman', ['DD 01'], 2, 0.4, ['swHeavy', 'cycW'], 'west', 0.8],
]
const STATE_CITY_W = {}
for (const c of CITIES) STATE_CITY_W[c[0]] = (STATE_CITY_W[c[0]] ?? 0) + c[4]
const city = (c) => ({ state: c[0], name: c[1], rto: c[2], tier: c[3], tags: c[5], region: c[6], theft: c[7], freq: STATES[c[0]][1], sev: STATES[c[0]][2] })
const CITY_WEIGHTED = CITIES.map((c) => [city(c), (STATES[c[0]][0] * c[4]) / STATE_CITY_W[c[0]]])
for (const s of Object.keys(STATES)) if (!STATE_CITY_W[s]) throw new Error(`no city for ${s}`)

// ---------- weather (static climatology by city tags and month; 0 = Jan) ----------
function weatherDist(tags, m) {
  const w = { rain: 0, flood: 0, fog: 0, hail: 0, heat: 0, cyclone: 0, landslide: 0, snow: 0 }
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
  if (has('cycE') && (m === 9 || m === 10)) w.cyclone += 0.07
  if (has('cycE') && m === 4) w.cyclone += 0.03
  if (has('cycW') && (m === 4 || m === 5)) w.cyclone += 0.05
  if (has('hill') && (m === 6 || m === 7)) w.landslide += 0.08
  if (has('snow')) w.snow += m === 0 ? 0.35 : m === 11 || m === 1 ? 0.22 : m === 2 ? 0.06 : 0
  if (has('fog')) w.fog += m === 11 || m === 0 ? 0.3 : m === 10 || m === 1 ? 0.08 : 0
  if (has('hail')) w.hail += m >= 2 && m <= 4 ? 0.07 : 0
  if (has('heat')) w.heat += m >= 3 && m <= 5 ? 0.35 : m === 2 ? 0.15 : 0
  const sum = Object.values(w).reduce((a, b) => a + b, 0)
  return [['clear', Math.max(0.05, 1 - sum)], ...Object.entries(w)].filter(([, p]) => p > 0)
}

// ---------- vehicles: [body, make, model, fuels, ex-showroom price in lakh, cc, popularity] ----------
const MODELS = [
  ['scooter', 'Honda', 'Activa 6G', ['Petrol'], 0.8, 110, 10],
  ['scooter', 'TVS', 'Jupiter', ['Petrol'], 0.78, 110, 4],
  ['scooter', 'Suzuki', 'Access 125', ['Petrol'], 0.85, 125, 3.5],
  ['scooter', 'TVS', 'Ntorq 125', ['Petrol'], 0.9, 125, 1.5],
  ['scooter', 'Ola', 'S1 Pro', ['EV'], 1.3, 0, 2],
  ['scooter', 'Ather', 'Rizta', ['EV'], 1.25, 0, 1],
  ['scooter', 'TVS', 'iQube', ['EV'], 1.2, 0, 1.3],
  ['motorcycle', 'Hero', 'Splendor Plus', ['Petrol'], 0.78, 97, 10],
  ['motorcycle', 'Honda', 'Shine', ['Petrol'], 0.85, 124, 5],
  ['motorcycle', 'Bajaj', 'Platina', ['Petrol'], 0.7, 102, 2.5],
  ['motorcycle', 'Hero', 'HF Deluxe', ['Petrol'], 0.65, 97, 3.5],
  ['motorcycle', 'Bajaj', 'Pulsar 150', ['Petrol'], 1.1, 149, 3.5],
  ['motorcycle', 'TVS', 'Apache RTR 160', ['Petrol'], 1.25, 160, 2],
  ['motorcycle', 'Yamaha', 'FZ-S', ['Petrol'], 1.2, 149, 1.5],
  ['motorcycle', 'Yamaha', 'R15 V4', ['Petrol'], 1.85, 155, 0.8],
  ['motorcycle', 'KTM', 'Duke 200', ['Petrol'], 2.0, 200, 0.6],
  ['cruiser', 'Royal Enfield', 'Classic 350', ['Petrol'], 1.95, 349, 6],
  ['cruiser', 'Royal Enfield', 'Bullet 350', ['Petrol'], 1.75, 349, 2.5],
  ['cruiser', 'Royal Enfield', 'Hunter 350', ['Petrol'], 1.6, 349, 2.5],
  ['cruiser', 'Royal Enfield', 'Himalayan 450', ['Petrol'], 2.9, 452, 1],
  ['cruiser', 'Jawa', '42', ['Petrol'], 1.9, 294, 0.8],
  ['cruiser', 'Honda', 'H\'ness CB350', ['Petrol'], 2.1, 348, 0.8],
  ['entry', 'Maruti Suzuki', 'Alto K10', ['Petrol', 'CNG'], 4.2, 998, 6],
  ['entry', 'Renault', 'Kwid', ['Petrol'], 4.7, 999, 2],
  ['entry', 'Maruti Suzuki', 'S-Presso', ['Petrol', 'CNG'], 4.6, 998, 2],
  ['entry', 'Maruti Suzuki', 'Celerio', ['Petrol', 'CNG'], 5.4, 998, 1.5],
  ['entry', 'Tata', 'Tiago EV', ['EV'], 8.0, 0, 0.8],
  ['hatchback', 'Maruti Suzuki', 'WagonR', ['Petrol', 'CNG'], 5.6, 998, 7],
  ['hatchback', 'Maruti Suzuki', 'Swift', ['Petrol', 'CNG'], 6.5, 1197, 8],
  ['hatchback', 'Maruti Suzuki', 'Baleno', ['Petrol', 'CNG'], 7.0, 1197, 6],
  ['hatchback', 'Hyundai', 'Grand i10 Nios', ['Petrol', 'CNG'], 6.0, 1197, 3],
  ['hatchback', 'Hyundai', 'i20', ['Petrol'], 7.5, 1197, 3],
  ['hatchback', 'Tata', 'Tiago', ['Petrol', 'CNG'], 5.7, 1199, 3],
  ['hatchback', 'Tata', 'Altroz', ['Petrol', 'Diesel', 'CNG'], 7.0, 1199, 2],
  ['sedan', 'Maruti Suzuki', 'Dzire', ['Petrol', 'CNG'], 6.8, 1197, 8],
  ['sedan', 'Honda', 'Amaze', ['Petrol'], 7.2, 1199, 3],
  ['sedan', 'Honda', 'City', ['Petrol'], 12.0, 1498, 3.5],
  ['sedan', 'Hyundai', 'Verna', ['Petrol'], 11.5, 1497, 2.5],
  ['sedan', 'Hyundai', 'Aura', ['Petrol', 'CNG'], 6.6, 1197, 1.5],
  ['sedan', 'Skoda', 'Slavia', ['Petrol'], 11.5, 1498, 1],
  ['sedan', 'Maruti Suzuki', 'Ciaz', ['Petrol'], 9.4, 1462, 1],
  ['compact', 'Maruti Suzuki', 'Brezza', ['Petrol', 'CNG'], 8.7, 1462, 6],
  ['compact', 'Tata', 'Nexon', ['Petrol', 'Diesel', 'EV'], 8.2, 1199, 6],
  ['compact', 'Tata', 'Punch', ['Petrol', 'CNG', 'EV'], 6.2, 1199, 5],
  ['compact', 'Hyundai', 'Venue', ['Petrol', 'Diesel'], 8.0, 1197, 3.5],
  ['compact', 'Kia', 'Sonet', ['Petrol', 'Diesel'], 8.0, 1197, 3],
  ['compact', 'Maruti Suzuki', 'Fronx', ['Petrol', 'CNG'], 7.5, 1197, 3],
  ['compact', 'Mahindra', 'XUV 3XO', ['Petrol', 'Diesel'], 7.8, 1197, 2],
  ['suv', 'Hyundai', 'Creta', ['Petrol', 'Diesel'], 11.0, 1497, 6],
  ['suv', 'Mahindra', 'Scorpio-N', ['Diesel', 'Petrol'], 13.9, 2184, 4],
  ['suv', 'Mahindra', 'Scorpio Classic', ['Diesel'], 13.6, 2184, 2.5],
  ['suv', 'Mahindra', 'Thar', ['Diesel', 'Petrol'], 11.5, 2184, 3],
  ['suv', 'Mahindra', 'XUV700', ['Diesel', 'Petrol'], 14.0, 2184, 3],
  ['suv', 'Kia', 'Seltos', ['Petrol', 'Diesel'], 11.0, 1497, 3],
  ['suv', 'Maruti Suzuki', 'Grand Vitara', ['Petrol', 'CNG'], 11.0, 1462, 2.5],
  ['suv', 'Tata', 'Harrier', ['Diesel'], 15.0, 1956, 1.2],
  ['suv', 'Tata', 'Safari', ['Diesel'], 15.5, 1956, 1],
  ['suv', 'Toyota', 'Fortuner', ['Diesel'], 34.0, 2755, 1],
  ['suv', 'MG', 'Windsor EV', ['EV'], 14.0, 0, 0.8],
  ['mpv', 'Maruti Suzuki', 'Ertiga', ['Petrol', 'CNG'], 8.7, 1462, 7],
  ['mpv', 'Toyota', 'Innova Crysta', ['Diesel'], 19.9, 2393, 3],
  ['mpv', 'Toyota', 'Innova Hycross', ['Petrol'], 19.8, 1987, 2],
  ['mpv', 'Kia', 'Carens', ['Petrol', 'Diesel'], 10.5, 1482, 2],
  ['mpv', 'Renault', 'Triber', ['Petrol'], 6.0, 999, 1.5],
  ['mpv', 'Maruti Suzuki', 'Eeco', ['Petrol', 'CNG'], 5.3, 1197, 2.5],
  ['mpv', 'Maruti Suzuki', 'XL6', ['Petrol'], 11.6, 1462, 1],
  ['auto', 'Bajaj', 'RE Compact', ['CNG', 'LPG', 'Petrol'], 2.6, 236, 7],
  ['auto', 'Piaggio', 'Ape City', ['CNG', 'Diesel'], 2.4, 230, 3],
  ['auto', 'Mahindra', 'Treo', ['EV'], 3.0, 0, 1.6],
  ['auto', 'TVS', 'King', ['CNG', 'Petrol'], 2.4, 199, 1.5],
]
const TWO_WHEELER = new Set(['scooter', 'motorcycle', 'cruiser'])
/** Share of insured vehicles nationally. */
const BODY_BASE = { scooter: 18, motorcycle: 32, cruiser: 6.5, entry: 4.2, hatchback: 12, sedan: 5.5, compact: 8.5, suv: 5.5, mpv: 4, auto: 3.8 }
const OD_RATE = { scooter: 0.0175, motorcycle: 0.019, cruiser: 0.0195, entry: 0.0235, hatchback: 0.0235, sedan: 0.0255, compact: 0.026, suv: 0.0285, mpv: 0.027, auto: 0.024 }
/** Higher = lower ground clearance, so more exposed to waterlogging. */
const LOW_CLEARANCE = { scooter: 0.8, motorcycle: 0.6, cruiser: 0.55, entry: 1, hatchback: 0.95, sedan: 1, compact: 0.55, suv: 0.3, mpv: 0.6, auto: 0.9 }
/** Repair cost relative to a hatchback. */
const COST_FACTOR = { scooter: 0.32, motorcycle: 0.36, cruiser: 0.6, entry: 0.62, hatchback: 0.8, sedan: 1, compact: 1.05, suv: 1.4, mpv: 1.15, auto: 0.45 }
/** How often a vehicle of this kind has an incident it claims for, relative to a hatchback. */
const BODY_FREQ = { scooter: 0.4, motorcycle: 0.44, cruiser: 0.47, entry: 0.92, hatchback: 1, sedan: 1, compact: 0.98, suv: 1.02, mpv: 1.1, auto: 1.7 }
// Third-party premium slabs (INR, close to the IRDAI schedule).
function tpPremium(body, cc, fuel) {
  if (body === 'auto') return fuel === 'EV' ? 2300 : 2539 + 3 * 1214
  if (TWO_WHEELER.has(body)) return fuel === 'EV' ? 457 : cc <= 75 ? 538 : cc <= 150 ? 714 : cc <= 350 ? 1366 : 2804
  const t = cc <= 1000 ? 2094 : cc <= 1500 ? 3416 : 7897
  return fuel === 'EV' ? Math.round(t * 0.85) : t
}
const DEP = (age) => (age <= 0.5 ? 0.05 : age <= 1 ? 0.15 : age <= 2 ? 0.2 : age <= 3 ? 0.3 : age <= 4 ? 0.4 : age <= 5 ? 0.5 : age <= 6 ? 0.55 : age <= 7 ? 0.6 : age <= 8 ? 0.65 : age <= 10 ? 0.7 : 0.75)

/** `other` is the kind of vehicle the person already has, for a second policy. */
function pickVehicle(age, gender, c, other) {
  const young = age < 26
  const old = age >= 60
  const south = c.region === 'south' || c.region === 'goa'
  const bodyW = Object.entries(BODY_BASE).map(([b, w]) => {
    let x = w
    if (young) x *= { scooter: 1.5, motorcycle: 1.5, cruiser: 1.6, entry: 0.6, sedan: 0.4, suv: 0.5, mpv: 0.2, auto: 0.3 }[b] ?? 1
    if (old) x *= { scooter: 0.8, motorcycle: 0.6, cruiser: 0.3, sedan: 1.7, mpv: 1.5, entry: 1.3, auto: 0.4 }[b] ?? 1
    if (gender === 'F') x *= { motorcycle: 0.2, cruiser: 0.15, scooter: 2.6, auto: 0.03, suv: 0.7 }[b] ?? 1
    if (south) x *= { scooter: 1.35, motorcycle: 0.85 }[b] ?? 1
    if (c.tier === 1) x *= { sedan: 1.3, suv: 1.25, compact: 1.25, motorcycle: 0.8, auto: 1.2 }[b] ?? 1
    if (c.tier === 3) x *= { motorcycle: 1.3, suv: 1.4, sedan: 0.6, auto: 0.6 }[b] ?? 1
    if (c.tags.includes('hill')) x *= { suv: 1.4, scooter: 0.6, entry: 0.8 }[b] ?? 1
    if (c.region === 'punjab') x *= { suv: 1.3, cruiser: 1.4 }[b] ?? 1
    // A second vehicle is usually of the other kind: a scooter next to the car, or a first car.
    if (other) {
      const otherTwo = TWO_WHEELER.has(other)
      x *= TWO_WHEELER.has(b) === otherTwo ? 0.45 : 1.6
      if (b === 'auto') x = 0
    }
    return [b, x]
  })
  const body = weighted(bodyW)
  const m = weighted(MODELS.filter((x) => x[0] === body).map((x) => [x, x[6]]))
  // EVs are rarer outside the big cities.
  let fuel = pick(m[3])
  if (fuel === 'EV' && m[3].length > 1 && c.tier > 1 && rand() < 0.6) fuel = m[3].find((f) => f !== 'EV')
  return { body, make: m[1], model: m[2], fuel, price: m[4] * 100000, cc: m[5] }
}

// ---------- claims model ----------
const AGE_F = (age, g) => {
  if (age <= 24) return g === 'M' ? 2.0 : 1.45
  if (age <= 34) return g === 'M' ? 1.1 : 0.95
  if (age <= 54) return 0.8
  if (age <= 64) return 0.88
  if (age <= 74) return 1.08
  if (age <= 79) return 1.45
  return g === 'M' ? 2.1 : 1.65 // 80-90: the second hump
}
const NCB_F = { 0: 1.35, 20: 1.1, 25: 1.0, 35: 0.85, 45: 0.7, 50: 0.6 }
const INCIDENT_BASE = { // [lo, hi] INR before factors
  FRONT: [15000, 180000], REAR: [12000, 140000], SIDE: [12000, 110000], SCRAPE: [3000, 30000], THEFT: [15000, 60000],
  FLOOD: [25000, 400000], HAIL: [20000, 150000], FIRE: [40000, 600000], GLASS: [5000, 45000], TPL: [20000, 700000], STORM: [15000, 220000],
}
const INCIDENT_LABEL = { FRONT: 'Front collision', REAR: 'Rear-end collision', SIDE: 'Side impact', SCRAPE: 'Parking scrape', THEFT: 'Theft', FLOOD: 'Flood damage', HAIL: 'Hail damage', FIRE: 'Fire', GLASS: 'Glass damage', TPL: 'Third-party liability', STORM: 'Storm or falling tree' }
const KIND_BY_WEATHER = {
  clear: { FRONT: 24, REAR: 20, SIDE: 12, SCRAPE: 16, THEFT: 6, GLASS: 8, TPL: 10, FIRE: 2 },
  rain: { FRONT: 28, REAR: 24, SIDE: 12, SCRAPE: 6, THEFT: 3, GLASS: 5, TPL: 10, FIRE: 1, FLOOD: 9, STORM: 2 },
  flood: { FLOOD: 78, FRONT: 6, REAR: 6, TPL: 4, SIDE: 3, THEFT: 1, STORM: 2 },
  fog: { FRONT: 30, REAR: 38, SIDE: 10, TPL: 12, SCRAPE: 4, GLASS: 2, FIRE: 1, THEFT: 3 },
  hail: { HAIL: 72, GLASS: 12, FRONT: 5, REAR: 5, SCRAPE: 2, TPL: 4 },
  heat: { FIRE: 20, GLASS: 10, FRONT: 20, REAR: 18, SCRAPE: 12, TPL: 10, THEFT: 4, SIDE: 6 },
  cyclone: { FLOOD: 45, STORM: 45, GLASS: 6, TPL: 2, FRONT: 2 },
  landslide: { STORM: 35, FRONT: 25, SIDE: 20, TPL: 12, FLOOD: 8 },
  snow: { FRONT: 30, REAR: 25, SIDE: 25, TPL: 12, GLASS: 5, SCRAPE: 3 },
}
const WEATHER_HAZARD = { clear: 1, rain: 1.45, fog: 1.7, heat: 1.05, cyclone: 2.6, landslide: 1.9, snow: 1.8 }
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
  const p = kind === 'THEFT' ? HOURS.theft : kind === 'REAR' ? (weather === 'fog' ? HOURS.fog : HOURS.rear) : weather === 'fog' ? HOURS.fog : kind === 'GLASS' || kind === 'SCRAPE' ? HOURS.day : kind === 'FIRE' ? HOURS.fire : ['FLOOD', 'HAIL', 'STORM'].includes(kind) ? HOURS.flat : HOURS.traffic
  return weighted(p.map((w, h) => [h, w]))
}
const timeOfDay = (h) => (h >= 20 || h < 5 ? 'night' : h >= 18 || h === 5 ? 'dusk' : 'day')

// Part ids match the names of the model's pieces (scripts/vehicle-parts.mjs).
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
  STORM: { roof: 30, windscreen: 22, bonnet: 20, boot: 8, side_mirrors: 6, door_left: 7, door_right: 7 },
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
  STORM: { fuel_tank: 25, side_panels: 25, mirrors: 20, headlight: 15, handlebar: 15 },
}
const AUTO_PARTS = {
  FRONT: { front_panel: 34, headlight: 16, windscreen: 14, handlebar: 12, wheels: 12, side_panels: 12 },
  REAR: { rear_body: 44, engine: 20, tail_lights: 16, wheels: 12, roof: 8 },
  SIDE: { side_panels: 36, roof: 18, wheels: 16, front_panel: 14, rear_body: 16 },
  SCRAPE: { side_panels: 34, front_panel: 22, rear_body: 22, roof: 12, headlight: 10 },
  THEFT: { engine: 40, wheels: 34, headlight: 26 },
  FLOOD: { engine: 50, seats: 26, wheels: 12, rear_body: 12 },
  HAIL: { roof: 60, windscreen: 26, headlight: 14 },
  FIRE: { engine: 40, seats: 24, roof: 20, rear_body: 16 },
  GLASS: { windscreen: 80, headlight: 20 },
  TPL: { front_panel: 34, headlight: 16, windscreen: 14, handlebar: 12, wheels: 12, side_panels: 12 },
  STORM: { roof: 50, windscreen: 26, side_panels: 24 },
}
function partBreakdown(kind, body, claimed) {
  const table = { ...(body === 'auto' ? AUTO_PARTS : TWO_WHEELER.has(body) ? BIKE_PARTS : CAR_PARTS)[kind] }
  if (kind === 'HAIL' && ['suv', 'mpv', 'compact'].includes(body) && table.roof) table.roof *= 1.35
  if (kind === 'FLOOD' && LOW_CLEARANCE[body] >= 0.9) {
    if (table.engine) table.engine *= 1.25
    if (table.interior) table.interior *= 1.2
  }
  if (kind === 'FLOOD' && body === 'suv' && table.undercarriage) table.undercarriage *= 0.5
  if (body === 'sedan' && table.boot) table.boot *= 1.15
  if (body === 'scooter' && table.side_panels) table.side_panels *= 1.4 // a scooter's body is its side panels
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

// Most-stolen models, by city. Delhi NCR is the national hotspot.
const NCR = ['Delhi', 'Gurugram', 'Noida', 'Ghaziabad', 'Faridabad']
const HOT_MODELS = new Set(['Swift', 'WagonR', 'Creta', 'Scorpio-N', 'Scorpio Classic', 'Classic 350', 'Bullet 350', 'Splendor Plus', 'Activa 6G', 'Fortuner'])

// ---------- build people, policies and claims ----------
const MONTH_START_W = [0.9, 0.9, 1.5, 1.1, 0.9, 0.9, 0.9, 0.9, 1.0, 1.25, 1.25, 1.0] // March year-end and the festive season
function sampleStartDay() {
  for (;;) {
    const ago = Math.floor(Math.pow(rand(), 1.1) * 1095)
    const d = TODAY - ago
    if (rand() * 1.5 < MONTH_START_W[monthOf(d)]) return d
  }
}
const ncbFor = () => weighted([[0, 22], [20, 16], [25, 14], [35, 14], [45, 14], [50, 20]])
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'
function plateFor(c, body, year) {
  const n = String(Math.floor(between(1, 9999))).padStart(4, '0')
  // Since 2021, people who move between states for work can take a Bharat (BH) series plate.
  if (!TWO_WHEELER.has(body) && body !== 'auto' && year >= 2022 && c.tier === 1 && rand() < 0.06) return `${String(year).slice(2)} BH ${n} ${pick(LETTERS)}${pick(LETTERS)}`
  const series = body === 'auto' ? `${pick('RTUW')}` : rand() < 0.15 ? pick(LETTERS) : `${pick(LETTERS)}${pick(LETTERS)}`
  return `${pick(c.rto)} ${series} ${n}`
}
const nameFor = (gender, age, region) => {
  const r = REGION_NAMES[region]
  const cohort = age >= 60 ? 'old' : age >= 35 ? 'mid' : 'young'
  const first = r.first && rand() < 0.8 ? pick(r.first[gender]) : pick(FIRST[gender][cohort])
  const last = rand() < 0.07 && region !== 'ne' && region !== 'ladakh' ? pick(LAST_ANY) : gender === 'F' && r.femaleLast ? pick(r.femaleLast) : pick(r.last)
  return `${first} ${last}`
}

const people = []
const policies = []
const claims = []
const claimParts = []
let claimSeq = 0

function insure(person, c, v) {
  const body = v.body
  const two = TWO_WHEELER.has(body)
  const commercial = body === 'auto'
  const { age, gender } = person
  const start = sampleStartDay()
  const end = addYear(start)
  const year = clamp(2026 - Math.floor(Math.pow(rand(), commercial ? 1.2 : 1.4) * 14), 2012, 2026)
  const vAgeAtStart = Math.max(0, new Date(start * DAY).getUTCFullYear() - year + 0.3)
  const idv = Math.round((v.price * (1 - DEP(vAgeAtStart))) / 500) * 500
  // Older two-wheelers are often kept on the legal minimum.
  const tpOnly = two ? (vAgeAtStart > 5 ? 0.45 : 0.18) : commercial ? 0.35 : vAgeAtStart > 7 ? 0.28 : 0.1
  const cover = weighted([['Comprehensive', 1 - tpOnly - 0.05], ['Third-party only', tpOnly], ['Own damage only', 0.05]])
  const ncb = cover === 'Third-party only' ? 0 : ncbFor()
  const parking = rand() < (commercial ? 0.1 : c.tier === 1 ? 0.3 : 0.45) ? 'Garage' : 'Street'
  const typical = commercial ? 32000 : two ? 6000 : 8500
  const km = Math.round(clamp(Math.exp(Math.log(typical) + (rand() + rand() + rand() - 1.5) * (commercial ? 0.4 : 0.9)), 1500, 60000) / 100) * 100
  const channel = weighted(two ? [['Agent', 26], ['Online', 30], ['Aggregator', 22], ['Dealer', 22]] : [['Agent', 30], ['Online', 20], ['Aggregator', 24], ['Dealer', 26]])
  const addons = []
  if (cover !== 'Third-party only') {
    if (rand() < (vAgeAtStart < 5 ? (two ? 0.25 : 0.55) : 0.15)) addons.push('Zero depreciation')
    if (!two && rand() < 0.3) addons.push('Engine protect')
    if (rand() < 0.35) addons.push('Roadside assistance')
    if (!two && rand() < 0.2) addons.push('Consumables')
    if (!two && rand() < 0.12) addons.push('Return to invoice')
    if (two && rand() < 0.2) addons.push('Pillion cover')
  }
  const od = cover === 'Third-party only' ? 0 : idv * OD_RATE[body] * (c.tier === 1 ? 1.1 : 1) * (v.fuel === 'EV' ? 1.1 : 1) * (1 - ncb / 100)
  const tp = cover === 'Own damage only' ? 0 : tpPremium(body, v.cc, v.fuel)
  const pa = rand() < (two ? 0.55 : 0.4) ? 330 : 0 // compulsory personal-accident cover for the owner-driver
  const premium = Math.round(((od * (1 + addons.length * 0.06) + tp + pa) * 1.18) / 10) * 10

  const policy = {
    id: `GM-P-${100000 + policies.length}`, personId: person.id, holder: person.name, gender, age, ageBand: person.ageBand, state: c.state, city: c.name, tier: c.tier,
    plate: plateFor(c, body, year), body, make: v.make, model: v.model, fuel: v.fuel, year, idv, cover, addons: addons.join('|'), ncb, parking, km, channel, premium, start, end,
  }
  policies.push(policy)

  // Weekly hazard walk across the elapsed part of the term.
  const hFixed =
    BASE_HAZARD * BODY_FREQ[body] * AGE_F(age, gender) * c.freq * (NCB_F[ncb] ?? 1) * (parking === 'Street' ? 1.2 : 0.8) * Math.pow(km / typical, 0.45) * (c.tier === 1 ? 1.08 : 0.95) *
    // Small two-wheeler damage often goes unclaimed; third-party cover only pays for others.
    (two && cover !== 'Third-party only' ? 0.85 : 1) * (cover === 'Third-party only' ? 0.22 : 1) *
    // Young men on 150cc+ bikes in the big cities claim far more often.
    (TWO_WHEELER.has(body) && v.cc >= 150 && age <= 24 && gender === 'M' && c.tier === 1 ? 1.9 : 1)
  const last_ = Math.min(end, TODAY)
  for (let s = start; s < last_; s += 7) {
    const m = monthOf(s)
    const weather = weighted(weatherDist(c.tags, m))
    const wh = weather === 'flood' ? 1.2 + 3.5 * LOW_CLEARANCE[body] : weather === 'hail' ? 1 + 1.5 * (parking === 'Street' ? 1 : 0.2) : WEATHER_HAZARD[weather]
    if (rand() >= hFixed * wh) continue
    const day = Math.min(s + Math.floor(rand() * 7), last_)

    // What happened.
    let kind
    if (cover === 'Third-party only') kind = 'TPL'
    else {
      const w = { ...KIND_BY_WEATHER[weather] }
      if (cover === 'Own damage only') delete w.TPL
      if (w.THEFT) {
        w.THEFT *= c.theft * (parking === 'Street' ? 1.4 : 0.7) * (two ? 1.5 : 1)
        if (HOT_MODELS.has(v.model)) w.THEFT *= NCR.includes(c.name) ? 4 : 1.6
      }
      if (two && w.GLASS) w.GLASS *= 0.3
      if (w.HAIL && parking === 'Garage') w.HAIL *= 0.3
      if (v.fuel === 'EV' && two && w.FIRE) w.FIRE *= 2.5 // battery fires on electric scooters
      kind = weighted(Object.entries(w))
    }

    // How much.
    const [lo, hi] = INCIDENT_BASE[kind]
    let claimed = Math.exp(Math.log(lo) + Math.pow(rand(), kind === 'TPL' ? 2.4 : 1.5) * Math.log(hi / lo)) * (kind === 'TPL' ? 1 : COST_FACTOR[body])
    if (kind === 'TPL') claimed *= c.sev * (two ? 0.7 : body === 'auto' ? 1.1 : 1) // court awards: bodily injury dominates
    else claimed *= Math.sqrt(c.sev)
    if (kind === 'THEFT' && rand() < 0.18) claimed = idv * between(0.8, 0.95) // total theft
    if (v.fuel === 'EV') claimed *= 1.4 // EV repairs cost more
    if (age >= 80) claimed *= 1.7
    else if (age >= 75) claimed *= 1.5
    else if (age <= 24 && gender === 'M') claimed *= 1.1
    if (2026 - year > 10) claimed *= 0.8
    if (kind === 'HAIL' && ['suv', 'mpv', 'compact'].includes(body)) claimed *= 1.2
    // Old diesel SUVs in Chennai suffer expensive flood engine damage.
    if (kind === 'FLOOD' && body === 'suv' && v.fuel === 'Diesel' && 2026 - year >= 8 && c.name === 'Chennai') claimed *= 1.8
    claimed = round10(kind === 'TPL' ? Math.min(claimed, 1500000) : Math.min(claimed, idv))

    const hour = hourFor(kind, weather)
    const garage = kind === 'THEFT' || kind === 'TPL' ? 'Reimbursement' : rand() < 0.7 ? 'Cashless' : 'Reimbursement'
    const delay = kind === 'THEFT' ? Math.floor(between(0, 2)) : Math.floor(Math.pow(rand(), 2.2) * 12)
    const reported = Math.min(day + delay, TODAY)
    const daysToSettle = kind === 'THEFT' ? Math.round(between(40, 90)) : kind === 'TPL' ? Math.round(between(60, 240)) : garage === 'Cashless' ? Math.round(between(7, 24)) : Math.round(between(18, 50))
    const age_ = TODAY - reported
    const rejP = 0.06 + (delay > 7 ? 0.08 : 0) + (garage === 'Reimbursement' ? 0.03 : 0)
    let status
    if (rand() < rejP && age_ > 10) status = 'Rejected'
    else if (reported + daysToSettle <= TODAY) status = 'Paid'
    else if (age_ < 5) status = 'Open'
    else status = age_ < daysToSettle * 0.6 ? 'In review' : 'Approved'
    const ratio = kind === 'TPL' ? between(0.85, 1) : addons.includes('Zero depreciation') ? between(0.92, 1) : between(0.72, 0.95)
    const approved = status === 'Paid' || status === 'Approved' ? round10(claimed * ratio) : 0
    const paidOn = status === 'Paid' ? reported + daysToSettle : ''
    const id = `GM-C-${50000 + claimSeq++}`
    claims.push({
      id, policyId: policy.id, holder: person.name, gender, age, ageBand: person.ageBand, state: c.state, city: c.name, body, make: v.make, model: v.model, fuel: v.fuel,
      incident: INCIDENT_LABEL[kind], kind, weather, hour, tod: timeOfDay(hour), reported, claimed, approved, status, garage, days: status === 'Paid' ? daysToSettle : '',
      handler: pick(HANDLERS), paidOn, month: monthOf(day),
    })
    for (const [part, cost] of partBreakdown(kind, body, claimed)) claimParts.push({ id, body, part, cost })
  }
}

for (let i = 0; i < N_PEOPLE; i++) {
  const gender = rand() < 0.72 ? 'M' : 'F'
  const age = sampleAge()
  const c = weighted(CITY_WEIGHTED)
  const region = rand() < 0.88 ? c.region : pick(['north', 'west', 'south', 'east'])
  const person = { id: `GM-U-${200000 + i}`, name: nameFor(gender, age, region), gender, age, ageBand: bandOf(age), state: c.state, city: c.name }
  people.push(person)
  const first = pickVehicle(age, gender, c)
  insure(person, c, first)
  // About one person in eight insures a second vehicle with us, and a few a third.
  const more = first.body === 'auto' ? 0 : weighted([[0, 86], [1, 12.5], [2, 1.5]])
  let had = first.body
  for (let k = 0; k < more; k++) {
    const v = pickVehicle(age, gender, c, had)
    insure(person, c, v)
    had = v.body
  }
}

// ---------- write ----------
const esc = (v) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csv = (head, rows) => [head.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n') + '\n'
mkdirSync(OUT, { recursive: true })
const owned = new Map()
for (const p of policies) owned.set(p.personId, (owned.get(p.personId) ?? 0) + 1)
writeFileSync(
  join(OUT, 'people.csv'),
  csv(['person_id', 'name', 'gender', 'age', 'age_band', 'state', 'city', 'policies'], people.map((p) => [p.id, p.name, p.gender, p.age, p.ageBand, p.state, p.city, owned.get(p.id)])),
)
writeFileSync(
  join(OUT, 'policies.csv'),
  csv(
    ['policy_id', 'person_id', 'holder', 'gender', 'age', 'age_band', 'state', 'city', 'tier', 'plate', 'body_type', 'make', 'model', 'fuel', 'vehicle_year', 'idv', 'cover', 'addons', 'ncb_pct', 'parking', 'annual_km', 'channel', 'premium', 'start', 'end'],
    policies.map((p) => [p.id, p.personId, p.holder, p.gender, p.age, p.ageBand, p.state, p.city, p.tier, p.plate, p.body, p.make, p.model, p.fuel, p.year, p.idv, p.cover, p.addons, p.ncb, p.parking, p.km, p.channel, p.premium, iso(p.start), iso(p.end)]),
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
writeFileSync(join(OUT, 'meta.json'), JSON.stringify({ generated: 'seeded (20261215)', today: iso(TODAY), people: people.length, policies: policies.length, claims: claims.length, claimParts: claimParts.length }, null, 2))

// ---------- summary: do the patterns show up? ----------
const pct = (x) => `${(x * 100).toFixed(1)}%`
const inr = (x) => `₹${Math.round(x).toLocaleString('en-IN')}`
const paidOf = (rows) => rows.reduce((s, c) => s + c.approved, 0)
const rateOf = (ps, cs) => Math.round((100 * paidOf(cs)) / ps.reduce((s, p) => s + p.premium, 0))
console.log(`people ${people.length}, policies ${policies.length}, claims ${claims.length} (${pct(claims.length / policies.length)} of policies), part rows ${claimParts.length}`)
console.log(`people with 2+ vehicles: ${pct([...owned.values()].filter((n) => n > 1).length / people.length)}, overall rate ${rateOf(policies, claims)}`)
const by = (key) => {
  const g = {}
  for (const p of policies) (g[key(p)] ??= { p: [], c: [] }).p.push(p)
  const pol = new Map(policies.map((p) => [p.id, p]))
  for (const c of claims) g[key(pol.get(c.policyId))].c.push(c)
  return Object.entries(g).map(([k, v]) => [k, v.p.length, v.c.length, rateOf(v.p, v.c)]).sort((a, b) => b[3] - a[3])
}
const show = (title, rows) => console.log(`\n${title}\n` + rows.map(([k, n, c, r]) => `  ${k.padEnd(28)} ${String(n).padStart(6)} policies ${String(c).padStart(5)} claims  rate ${r}`).join('\n'))
show('By vehicle type', by((p) => p.body))
show('By person', by((p) => `${p.gender} ${p.ageBand}`))
show('By state', by((p) => p.state))
const share = (rows, pred) => rows.filter(pred).length / Math.max(1, rows.length)
const chennai = claims.filter((c) => c.city === 'Chennai')
console.log(`\nChennai flood share of claims: Oct-Dec ${pct(share(chennai.filter((c) => c.month >= 9), (c) => c.kind === 'FLOOD'))} vs Jan-Sep ${pct(share(chennai.filter((c) => c.month < 9), (c) => c.kind === 'FLOOD'))}`)
const avg = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length)
console.log(`EV vs non-EV average claim: ${inr(avg(claims.filter((c) => c.fuel === 'EV').map((c) => c.claimed)))} vs ${inr(avg(claims.filter((c) => c.fuel !== 'EV').map((c) => c.claimed)))}`)
const ncrTheft = claims.filter((c) => NCR.includes(c.city) && c.kind === 'THEFT')
console.log(`NCR theft: ${ncrTheft.length} claims, ${pct(share(ncrTheft, (c) => c.tod === 'night'))} at night, ${pct(ncrTheft.length / Math.max(1, claims.filter((c) => c.kind === 'THEFT').length))} of all thefts`)
console.log(`Hill-state average claim vs rest: ${inr(avg(claims.filter((c) => STATES[c.state][2] >= 1.3).map((c) => c.claimed)))} vs ${inr(avg(claims.filter((c) => STATES[c.state][2] < 1.3).map((c) => c.claimed)))}`)
console.log(`Body mix: ${Object.keys(BODY_BASE).map((b) => `${b} ${pct(policies.filter((p) => p.body === b).length / policies.length)}`).join(', ')}`)
