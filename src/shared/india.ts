// India, as GoMoto sees it: the cars it insures, where they are registered, who owns them and how they are
// identified. Shared by the dashboard's seed (src/dashboard/data/mock.ts) and the big Analytics dataset
// (scripts/generate-data.mjs, which Node runs directly), so the two can never disagree.
// Plain types only: Node strips them, it does not compile them.

export type Gender = 'M' | 'F'
export type Cohort = 'old' | 'mid' | 'young'

// ---------- cars ----------
export type Body = 'entry' | 'hatchback' | 'sedan' | 'compact' | 'suv' | 'mpv'
export const BODY_LABEL: Record<Body, string> = {
  entry: 'Entry hatchback', hatchback: 'Hatchback', sedan: 'Sedan', compact: 'Compact SUV', suv: 'SUV', mpv: 'MPV',
}
export type Fuel = 'Petrol' | 'Diesel' | 'CNG' | 'EV'
export interface Car { body: Body; make: string; model: string; fuels: Fuel[]; /** Ex-showroom, in lakh. */ price: number; cc: number; popularity: number }

const car = (body: Body, make: string, model: string, fuels: Fuel[], price: number, cc: number, popularity: number): Car => ({ body, make, model, fuels, price, cc, popularity })
/** Cars from India's own makers only: Maruti Suzuki, Tata and Mahindra. No two-wheelers, no commercial vehicles. */
export const CARS: Car[] = [
  car('entry', 'Maruti Suzuki', 'Alto K10', ['Petrol', 'CNG'], 4.2, 998, 6),
  car('entry', 'Maruti Suzuki', 'S-Presso', ['Petrol', 'CNG'], 4.6, 998, 2.4),
  car('entry', 'Maruti Suzuki', 'Celerio', ['Petrol', 'CNG'], 5.4, 998, 2),
  car('hatchback', 'Maruti Suzuki', 'WagonR', ['Petrol', 'CNG'], 5.6, 998, 7),
  car('hatchback', 'Maruti Suzuki', 'Swift', ['Petrol', 'CNG'], 6.5, 1197, 8),
  car('hatchback', 'Maruti Suzuki', 'Baleno', ['Petrol', 'CNG'], 7.0, 1197, 6),
  car('hatchback', 'Tata', 'Tiago', ['Petrol', 'CNG', 'EV'], 5.7, 1199, 3.6),
  car('hatchback', 'Tata', 'Altroz', ['Petrol', 'Diesel', 'CNG'], 7.0, 1199, 2.4),
  car('sedan', 'Maruti Suzuki', 'Dzire', ['Petrol', 'CNG'], 6.8, 1197, 8),
  car('sedan', 'Maruti Suzuki', 'Ciaz', ['Petrol'], 9.4, 1462, 2),
  car('sedan', 'Tata', 'Tigor', ['Petrol', 'CNG', 'EV'], 6.3, 1199, 2.6),
  car('compact', 'Maruti Suzuki', 'Brezza', ['Petrol', 'CNG'], 8.7, 1462, 6),
  car('compact', 'Maruti Suzuki', 'Fronx', ['Petrol', 'CNG'], 7.5, 1197, 3.6),
  car('compact', 'Tata', 'Nexon', ['Petrol', 'Diesel', 'EV'], 8.2, 1199, 6),
  car('compact', 'Tata', 'Punch', ['Petrol', 'CNG', 'EV'], 6.2, 1199, 5.5),
  car('compact', 'Mahindra', 'XUV 3XO', ['Petrol', 'Diesel'], 7.8, 1197, 2.8),
  car('suv', 'Mahindra', 'Scorpio-N', ['Diesel', 'Petrol'], 13.9, 2184, 4.5),
  car('suv', 'Mahindra', 'Thar', ['Diesel', 'Petrol'], 11.5, 2184, 3.4),
  car('suv', 'Mahindra', 'XUV700', ['Diesel', 'Petrol'], 14.0, 2184, 3.4),
  car('suv', 'Mahindra', 'Bolero', ['Diesel'], 9.8, 1493, 3.6),
  car('suv', 'Maruti Suzuki', 'Grand Vitara', ['Petrol', 'CNG'], 11.0, 1462, 3),
  car('suv', 'Tata', 'Harrier', ['Diesel', 'EV'], 15.0, 1956, 2),
  car('suv', 'Tata', 'Safari', ['Diesel'], 15.5, 1956, 1.6),
  car('mpv', 'Maruti Suzuki', 'Ertiga', ['Petrol', 'CNG'], 8.7, 1462, 7),
  car('mpv', 'Maruti Suzuki', 'XL6', ['Petrol'], 11.6, 1462, 1.8),
  car('mpv', 'Maruti Suzuki', 'Eeco', ['Petrol', 'CNG'], 5.3, 1197, 3),
]
/** Share of insured cars nationally (%). */
export const BODY_SHARE: Record<Body, number> = { entry: 12, hatchback: 29, sedan: 13, compact: 25, suv: 13, mpv: 8 }
export const BODIES = Object.keys(BODY_SHARE) as Body[]
/** Yearly own-damage rate on the insured value. */
export const OD_RATE: Record<Body, number> = { entry: 0.0235, hatchback: 0.0235, sedan: 0.0255, compact: 0.026, suv: 0.0285, mpv: 0.027 }
/** Repair cost relative to a sedan. */
export const COST_FACTOR: Record<Body, number> = { entry: 0.62, hatchback: 0.8, sedan: 1, compact: 1.05, suv: 1.4, mpv: 1.15 }
/** Third-party premium slabs (INR a year, close to the IRDAI schedule). */
export function tpPremium(cc: number, fuel: Fuel) {
  const t = cc <= 1000 ? 2094 : cc <= 1500 ? 3416 : 7897
  return fuel === 'EV' ? Math.round(t * 0.85) : t
}
/** The share of a car's price lost by this age, in years. */
export const depreciation = (age: number) => (age <= 0.5 ? 0.05 : age <= 1 ? 0.15 : age <= 2 ? 0.2 : age <= 3 ? 0.3 : age <= 4 ? 0.4 : age <= 5 ? 0.5 : age <= 6 ? 0.55 : age <= 7 ? 0.6 : age <= 8 ? 0.65 : age <= 10 ? 0.7 : 0.75)

// ---------- people ----------
export const FIRST: Record<Gender, Record<Cohort, string[]>> = {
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
export const REGION_NAMES: Record<string, { last: string[]; femaleLast?: string[]; first?: Record<Gender, string[]> }> = {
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
export const LAST_ANY = ['Khan', 'Ansari', 'Qureshi', 'Siddiqui', 'Sheikh', 'Fernandes']
export const cohortOf = (age: number): Cohort => (age >= 60 ? 'old' : age >= 35 ? 'mid' : 'young')

type Rand = () => number
const from = <T,>(rand: Rand, xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]

export function nameFor(rand: Rand, gender: Gender, age: number, region: string) {
  const r = REGION_NAMES[region]
  const first = r.first && rand() < 0.8 ? from(rand, r.first[gender]) : from(rand, FIRST[gender][cohortOf(age)])
  const last = rand() < 0.07 && region !== 'ne' && region !== 'ladakh' ? from(rand, LAST_ANY) : gender === 'F' && r.femaleLast ? from(rand, r.femaleLast) : from(rand, r.last)
  return `${first} ${last}`
}

// ---------- places ----------
// State: [share of insured vehicles (%), accident frequency, crash severity]. Names match the map.
export const STATES: Record<string, [share: number, frequency: number, severity: number]> = {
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
export const CITIES: [state: string, city: string, rto: string[], tier: number, weight: number, climate: string[], region: string, theft: number][] = [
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

// ---------- number plates ----------
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'.split('')
/** A state-series plate (MH 12 AB 1234), or now and then the Bharat series (23 BH 1234 AA) for people who move states. */
export function plateFor(rand: Rand, rto: string[], year: number, bigCity: boolean) {
  const n = String(1 + Math.floor(rand() * 9998)).padStart(4, '0')
  if (year >= 2022 && bigCity && rand() < 0.06) return `${String(year).slice(2)} BH ${n} ${from(rand, LETTERS)}${from(rand, LETTERS)}`
  return `${from(rand, rto)} ${from(rand, LETTERS)}${rand() < 0.15 ? '' : from(rand, LETTERS)} ${n}`
}
/** Accepts both plate styles, with or without spaces. */
export const isPlate = (s: string) => /^([A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{4}|\d{2}\s?BH\s?\d{4}\s?[A-Z]{1,2})$/.test(s.trim().toUpperCase())

// ---------- Aadhaar ----------
// The Aadhaar number is the customer id: 12 digits, the first never 0 or 1, the last a Verhoeff check digit.
const D = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
const P = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]]
export const checksumOk = (digits: string) => [...digits].reverse().reduce((c, d, i) => D[c][P[i % 8][Number(d)]], 0) === 0

/** A sample number. Its check digit is wrong on purpose, so it can never be a real person's Aadhaar. */
export function sampleAadhaar(rand: Rand) {
  let s = String(2 + Math.floor(rand() * 8))
  while (s.length < 12) s += Math.floor(rand() * 10)
  return checksumOk(s) ? s.slice(0, 11) + ((Number(s[11]) + 1) % 10) : s
}
export const cleanAadhaar = (s: string) => s.replace(/\D/g, '')
/** Twelve digits, not starting with 0 or 1. The check digit is not enforced: the sample numbers fail it by design. */
export const isAadhaar = (s: string) => /^[2-9]\d{11}$/.test(cleanAadhaar(s))
export const fmtAadhaar = (s: string) => s.replace(/(\d{4})(?=\d)/g, '$1 ')
