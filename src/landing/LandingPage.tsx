import { ScrollControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Link } from 'react-router-dom'
import './landing.css'
import Loader from './Loader'
import Scene from './Scene'
import ScrollSync from './ScrollSync'
import { CAPTIONS, DAMPING, MAX_SPEED, PAGES } from './timeline'

/** One pinned caption. Scene.tsx sweeps its light on and off from the scroll position (see CAPTIONS). */
function Caption({ id, at, children }: { id: keyof typeof CAPTIONS; at: string; children: React.ReactNode }) {
  return (
    <section data-caption={id} className={`lp-caption ${at}`} style={id === 'hero' ? undefined : { visibility: 'hidden' }}>
      <div className="lp-words">{children}</div>
    </section>
  )
}

// Captions are pinned to the screen rather than scrolling past, so words and picture always arrive together,
// however fast the page is scrolled.
function Captions() {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <Caption id="hero" at="lp-low lp-left">
        <h1 className="t-display lp-title">Car insurance for Indian roads.</h1>
        <p className="t-lead lp-lead">Every customer, the cars they own and the claims they make, kept together and priced on what really happens out there.</p>
        <p className="lp-cue">Scroll to drive</p>
      </Caption>

      <Caption id="person" at="lp-high lp-left">
        <h2 className="t-display lp-head">It starts with a person.</h2>
        <p className="t-lead lp-lead">One Aadhaar number holds every car they own, and every policy on each car.</p>
        <div className="lp-record">
          <p><strong>Vandana Deshmukh</strong><span>8866 9632 9221</span></p>
          <ul>
            {[['Maruti Suzuki Baleno', 'MH 31 ME 5324'], ['Tata Safari', 'MH 49 FA 4201'], ['Maruti Suzuki Dzire', 'MH 31 ED 8693']].map(([car, plate]) => (
              <li key={plate}><span className="plate"><span aria-hidden className="plate-ind">IND</span><span className="plate-no">{plate}</span></span>{car}</li>
            ))}
          </ul>
        </div>
      </Caption>

      <Caption id="rain" at="lp-low lp-right">
        <h2 className="t-display lp-head">Then the rain comes.</h2>
        <p className="t-lead lp-lead">From October to December, 36 of every 100 claims in Chennai are for floods. The rest of the year, it is one.</p>
      </Caption>

      <Caption id="fog" at="lp-low lp-left">
        <h2 className="t-display lp-head">Then the fog.</h2>
        <p className="t-lead lp-lead">On a clear day, 18% of claims are for a car hit from behind. In fog, it is 32%.</p>
      </Caption>

      <Caption id="parts" at="lp-low lp-left">
        <h2 className="t-display lp-head">What gets broken.</h2>
        <p className="t-lead lp-lead">How often each part of an SUV turns up in a claim.</p>
      </Caption>

      <Caption id="end" at="lp-low lp-left">
        <h2 className="t-display lp-title">See the whole road.</h2>
        <div className="lp-go">
          <Link to="/dashboard" className="lp-button">Open the dashboard</Link>
          <Link to="/analytics" className="lp-link">Explore the analytics</Link>
        </div>
      </Caption>
    </div>
  )
}

export default function LandingPage() {
  return (
    <div id="landing-root" className="lp">
      <Canvas shadows="percentage" dpr={[1, 1.5]} camera={{ fov: 32, near: 0.1, far: 900, position: [3.4, 0.7, 6.6] }} gl={{ antialias: false }}>
        <ScrollControls pages={PAGES} damping={DAMPING} maxSpeed={MAX_SPEED}>
          <ScrollSync />
          <Scene />
        </ScrollControls>
      </Canvas>
      {/* Part names render here, not inside the scroll container, so they stay pinned to the car. */}
      <div id="label-layer" className="pointer-events-none absolute inset-0 z-[25] overflow-hidden" />
      <Captions />
      <header className="lp-top">
        <Link to="/" className="wordmark text-[1.375rem]" aria-label="GoMoto home"><span className="text-lamp">GO</span>MOTO</Link>
        <nav aria-label="Main">
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/analytics">Analytics</Link>
        </nav>
      </header>
      <Loader />
    </div>
  )
}
