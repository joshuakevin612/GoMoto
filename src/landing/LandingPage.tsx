import { ScrollControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Link } from 'react-router-dom'
import Loader from './Loader'
import Scene from './Scene'
import ScrollSync from './ScrollSync'
import { CAPTIONS, DAMPING, MAX_SPEED, PAGES } from './timeline'

function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`wordmark ${className}`}>
      <span className="text-lamp">GO</span>MOTO
    </span>
  )
}

/** The small line over each caption: what this moment is. */
function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="t-label mb-4 text-lamp">{children}</p>
}

/** One pinned caption. Scene.tsx fades and slides it from the scroll position (see CAPTIONS). */
function Caption({ id, className, children }: { id: keyof typeof CAPTIONS; className: string; children: React.ReactNode }) {
  return (
    <section
      data-caption={id}
      className={`absolute inset-0 flex px-[var(--edge)] will-change-transform [text-shadow:0_2px_28px_rgb(0_0_0/0.6)] ${className}`}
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
        {/* A soft dark pool behind the words, so they read over the floodlit haze. */}
        <div aria-hidden className="absolute left-1/2 top-1/2 -z-10 h-[85vh] w-[min(120vw,78rem)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgb(10_20_22/0.82),rgb(10_20_22/0.55)_55%,transparent)]" />
        <p className="t-label text-lamp">Motor insurance · by GoDB</p>
        <h1 className="mt-6 text-[clamp(4.5rem,13vw,11rem)]">
          <Logo />
        </h1>
        <p className="t-lead mt-8 max-w-[34rem] text-white/80">
          Motor insurance built like a race car. Fast, precise, every part accounted for.
        </p>
        <div className="t-label absolute bottom-[var(--low)] flex flex-col items-center gap-3 text-white/60">
          Scroll to start
          <span className="h-10 w-px animate-pulse bg-gradient-to-b from-lamp to-transparent" />
        </div>
      </Caption>

      <Caption id="drive" className="items-end pb-[var(--low)]">
        <div className="max-w-[34rem]">
          <Kicker>Lights out</Kicker>
          <h2 className="t-heading text-[clamp(2.75rem,5.4vw,4.75rem)]">From zero to covered.</h2>
          <p className="t-lead mt-5 text-white/80">Quotes, policies and claims, moving at race pace.</p>
        </div>
      </Caption>

      <Caption id="spin" className="items-start justify-end pt-[var(--high)] text-right">
        <div className="flex max-w-[34rem] flex-col items-end">
          <Kicker>360° view</Kicker>
          <h2 className="t-heading text-[clamp(2.75rem,5.4vw,4.75rem)]">See the whole picture.</h2>
          <p className="t-lead mt-5 text-white/80">Every vehicle, every policy, every angle on one dashboard.</p>
        </div>
      </Caption>

      <Caption id="explode" className="items-end pb-[var(--low)]">
        <div className="max-w-[30rem]">
          <Kicker>Breakdown</Kicker>
          <h2 className="t-heading text-[clamp(2.5rem,4.6vw,4rem)]">Every part. Covered.</h2>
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
      <p className="t-label text-lamp">Pit lane open</p>
      <h2 className="t-display mt-6 text-[clamp(3.75rem,10vw,9rem)] text-white">
        Ready to race?
      </h2>
      <p className="t-lead mx-auto mt-6 max-w-[30rem] text-white/80">Policies, claims and the whole book, in one dashboard.</p>
      <Link
        to="/dashboard"
        className="mt-10 inline-flex h-14 items-center rounded-full bg-lamp px-9 text-[1.0625rem] font-semibold text-ink shadow-[0_10px_40px_-10px_rgb(242_201_138/0.6)] transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-lamp-bright"
      >
        Insure now
      </Link>
      <p className="mx-auto mt-12 max-w-[40rem] text-xs leading-relaxed text-white/45">
        Car model: "2026 Redbull RB22" by Dave Love SketchFab (Tyler_Dave), CC BY 4.0, via Sketchfab. Circuit photography and surface scans: Poly Haven, CC0.
      </p>
    </div>
  )
}

export default function LandingPage() {
  return (
    <div id="landing-root" className="fixed inset-0 [--edge:clamp(24px,6vw,96px)] [--high:clamp(88px,14vh,140px)] [--low:clamp(48px,10vh,112px)]">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-[var(--edge)] pt-7 pb-10">
        <div id="header-shade" className="absolute inset-0 -z-10 bg-gradient-to-b from-ink/60 to-transparent" />
        <Logo className="text-[1.375rem]" />
      </header>
      {/* Part labels render here (not inside the scroll container) so they stay pinned to the car. */}
      <div id="label-layer" className="pointer-events-none absolute inset-0 z-10 overflow-hidden" />
      {/* The finish: a dark stage under one warm lamp, the 3D scene shrinks away into it (it sits behind the canvas). */}
      <div
        id="red-wash"
        className="pointer-events-none absolute inset-0"
        style={{ opacity: 0, background: 'radial-gradient(70% 60% at 50% 45%, #3b3527 0%, #1a2321 45%, #0a1416 100%)' }}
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
