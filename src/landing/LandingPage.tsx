import { ScrollControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Link } from 'react-router-dom'
import Loader from './Loader'
import Scene from './Scene'
import ScrollSync from './ScrollSync'
import { CAPTIONS, DAMPING, MAX_SPEED, PAGES } from './timeline'

function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`font-black italic tracking-tight ${className}`}>
      <span className="text-race transition-colors duration-300 [[data-finish]_&]:text-white">GO</span>MOTO
    </span>
  )
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-white">
      <span className="h-0.5 w-8 bg-race" />
      {children}
    </div>
  )
}

/** One pinned caption. Scene.tsx fades and slides it from the scroll position (see CAPTIONS). */
function Caption({ id, className, children }: { id: keyof typeof CAPTIONS; className: string; children: React.ReactNode }) {
  return (
    <section
      data-caption={id}
      className={`absolute inset-0 flex px-6 will-change-transform [text-shadow:0_2px_24px_rgb(0_0_0/0.55)] md:px-16 ${className}`}
      style={id === 'hero' ? undefined : { opacity: 0, visibility: 'hidden' }}
    >
      {children}
    </section>
  )
}

// The captions are pinned to the screen rather than scrolling past, so text and
// scene always arrive together, however fast the page is scrolled.
function Captions() {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none overflow-hidden">
      <Caption id="hero" className="flex-col items-center justify-center text-center">
        <p className="mb-4 text-xs font-bold uppercase tracking-[0.4em] text-white">Motor insurance · by GoDB</p>
        <h1 className="text-7xl leading-none md:text-[10rem]">
          <Logo />
        </h1>
        <p className="mt-6 max-w-xl text-lg text-white/90 md:text-2xl">
          Motor insurance built like a race car. Fast, precise, every part accounted for.
        </p>
        <div className="absolute bottom-10 flex flex-col items-center gap-2 text-xs uppercase tracking-[0.3em] text-white/70">
          Scroll to start
          <span className="h-10 w-px animate-pulse bg-gradient-to-b from-race to-transparent" />
        </div>
      </Caption>

      <Caption id="drive" className="items-end pb-24">
        <div className="max-w-md">
          <Kicker>Lights out</Kicker>
          <h2 className="text-4xl font-black uppercase italic md:text-6xl">From zero to covered.</h2>
          <p className="mt-3 text-white/85">Quotes, policies and claims, moving at race pace.</p>
        </div>
      </Caption>

      <Caption id="spin" className="items-start justify-end pt-24 text-right">
        <div className="flex max-w-md flex-col items-end">
          <Kicker>360° view</Kicker>
          <h2 className="text-4xl font-black uppercase italic md:text-6xl">See the whole picture.</h2>
          <p className="mt-3 text-white/85">Every vehicle, every policy, every angle on one dashboard.</p>
        </div>
      </Caption>

      <Caption id="explode" className="items-end pb-14">
        <div className="max-w-sm">
          <Kicker>Breakdown</Kicker>
          <h2 className="text-3xl font-black uppercase italic md:text-5xl">Every part. Covered.</h2>
        </div>
      </Caption>
    </div>
  )
}

/**
 * Fixed above the canvas and the part labels. Scene.tsx drives its opacity
 * and scale from the scroll position, so it grows as the red floods in.
 */
function FinishBanner() {
  return (
    <div
      id="finish-banner"
      className="absolute left-1/2 top-1/2 z-[25] w-[min(92vw,64rem)] text-center"
      style={{ opacity: 0, visibility: 'hidden', pointerEvents: 'none', transform: 'translate(-50%, -50%) scale(0.55)', transformOrigin: 'center' }}
    >
      <div className="mb-4 flex items-center justify-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-white/80">
        <span className="h-0.5 w-8 bg-white/80" />
        Pit lane open
        <span className="h-0.5 w-8 bg-white/80" />
      </div>
      <h2 className="text-6xl font-black uppercase italic leading-[0.9] text-white [text-shadow:0_6px_40px_rgb(0_0_0/0.25)] md:text-[9rem]">
        Ready to race?
      </h2>
      <p className="mx-auto mt-6 max-w-lg text-lg text-white/85 md:text-xl">Policies, claims and the whole book, in one dashboard.</p>
      <Link
        to="/dashboard"
        className="mt-8 inline-block -skew-x-12 bg-ink px-10 py-4 text-lg font-bold uppercase tracking-widest text-white transition-colors duration-200 hover:bg-white hover:text-race"
      >
        <span className="inline-block skew-x-12">Insure now</span>
      </Link>
      <p className="mt-8 text-[10px] text-white/60">
        Car model: "2026 Redbull RB22" by Dave Love SketchFab (Tyler_Dave), CC BY 4.0, via Sketchfab. Circuit photography and surface scans: Poly Haven, CC0.
      </p>
    </div>
  )
}

export default function LandingPage() {
  return (
    <div id="landing-root" className="fixed inset-0">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-6 pt-5 pb-10 md:px-16">
        <div id="header-shade" className="absolute inset-0 -z-10 bg-gradient-to-b from-ink/60 to-transparent" />
        <Logo className="text-2xl" />
      </header>
      {/* Part labels render here (not inside the scroll container) so they stay pinned to the car. */}
      <div id="label-layer" className="pointer-events-none absolute inset-0 z-10 overflow-hidden" />
      {/* The finish: the red field the 3D scene shrinks away into (it sits behind the canvas). */}
      <div
        id="red-wash"
        className="pointer-events-none absolute inset-0"
        style={{ opacity: 0, background: 'radial-gradient(120% 90% at 50% 55%, #e10600 0%, #b00500 55%, #6e0300 100%)' }}
      />
      <Captions />
      <FinishBanner />
      <Canvas shadows="soft" dpr={[1, 1.5]} camera={{ fov: 35, near: 0.1, far: 700, position: [9, 13, 19] }} gl={{ antialias: false }}>
        <ScrollControls pages={PAGES} damping={DAMPING} maxSpeed={MAX_SPEED}>
          <ScrollSync />
          <Scene />
        </ScrollControls>
      </Canvas>
      <Loader />
    </div>
  )
}
