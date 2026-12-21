import { useRef } from 'react'

const CC = 'https://creativecommons.org/licenses/by/4.0/'
/** Every model is from Sketchfab under CC BY 4.0. Keep in step with ASSETS.md. */
const VEHICLES: [string, string, string][] = [
  ['Scooter', 'OLA Electric Activa', 'nijjar creative'],
  ['Motorcycle', 'Pulsar 135 LS 2', 'e-restrepo1114'],
  ['Cruiser bike', 'Royal Enfield', 'rohitart3d'],
  ['Entry car', '2024 Maruti Suzuki Alto K10 VXI', 'BHP3D'],
  ['Hatchback', '2013 Suzuki WagonR', 'BHP3D'],
  ['Compact sedan', '2022 Maruti Suzuki Swift Dzire', 'BHP3D'],
  ['Compact SUV', '2022 Maruti Suzuki Vitara Brezza', 'BHP3D'],
  ['SUV', '2022 Mahindra Scorpio-N', 'BHP3D'],
  ['People carrier', '2022 Suzuki Ertiga', 'BHP3D'],
  ['Autorickshaw', 'Autorikshaw, Indian Tuk Tuk', 'bhagathartworks'],
]
const PEOPLE: [string, string][] = [
  ['Pixel_Monster (ar.jethin)', 'Indian Teen In Shorts, Modern Indian Woman 1 and 2, Indian Office Woman, Indian Man In Tshirt, in Pattern Shirt, in Casuals, Overweight Man Striped Shirt'],
  ['abhiaimer', 'Indian woman in traditional saree outfit'],
  ['Sorojithaldar98', 'Indian women'],
  ['sunnykhude', 'Indian aunty models 3 and red saree'],
  ['saksham12x', 'Indian Village Old Man'],
  ['pankhkhan', 'Old Man 1 and 2'],
  ['Yash.', 'Indian Old man'],
]

export default function Credits() {
  const box = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()}>Credits</button>
      <dialog ref={box} className="an-credits" aria-label="Credits" onClick={(e) => e.target === box.current && box.current.close()}>
        <div>
          <h2>Credits</h2>
          <p>All people and vehicles are models from Sketchfab, used under <a href={CC} target="_blank" rel="noreferrer">CC BY 4.0</a>. They were simplified, posed, and the vehicles cut into parts. Engines, and the paint on the Royal Enfield and the scooter, were added.</p>
          <dl>
            {VEHICLES.map(([type, title, by]) => <div key={type}><dt>{type}</dt><dd>{title} by {by}</dd></div>)}
          </dl>
          <dl>
            {PEOPLE.map(([by, what]) => <div key={by}><dt>{by}</dt><dd>{what}</dd></div>)}
          </dl>
          <p>The 30,000 people, their policies and claims behind the figures are generated demo data.</p>
          <button type="button" onClick={() => box.current?.close()}>Close</button>
        </div>
      </dialog>
    </>
  )
}
