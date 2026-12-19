import { useRef } from 'react'

const CC = 'https://creativecommons.org/licenses/by/4.0/'
const VEHICLES: [string, string, string][] = [
  ['City car', 'Tata Nano', 'BumpkinCZ'],
  ['Hatchback', 'Honda Civic Type R -98', 'tiedtke'],
  ['Sedan', 'Volvo S90 Recharge', 'lazercar'],
  ['SUV', 'Mercedes G-class W263', 'Lexyc16'],
  ['Off-roader', 'Jeep Wrangler (free)', 'Dfuxxc'],
  ['Van', 'Suzuki Carry Minivan', 'ProPolyModels'],
  ['Limousine', 'Mercedes S-class', 'sipanbareyan'],
  ['Scooter', 'VESPA', 'sa3d'],
  ['Motorcycle', 'Honda CB 750 F Super Sport 1970', 'Alex.Ka.'],
]

export default function Credits() {
  const box = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()}>Credits</button>
      <dialog ref={box} className="an-credits" aria-label="Credits" onClick={(e) => e.target === box.current && box.current.close()}>
        <div>
          <h2>Credits</h2>
          <p>Vehicle models are from Sketchfab, used under <a href={CC} target="_blank" rel="noreferrer">CC BY 4.0</a>. They were simplified and cut into parts. The engines, the scooter's mirrors, tank and exhaust were added, and the SUV, van and limousine borrow the Volvo's cabin.</p>
          <dl>
            {VEHICLES.map(([type, title, by]) => <div key={type}><dt>{type}</dt><dd>{title} by {by}</dd></div>)}
          </dl>
          <p>People are from the Microsoft Rocketbox library (MIT licence), with hair greyed on the oldest.</p>
          <p>The people, policies and claims behind the figures are generated demo data.</p>
          <button type="button" onClick={() => box.current?.close()}>Close</button>
        </div>
      </dialog>
    </>
  )
}
