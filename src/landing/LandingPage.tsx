import { Scroll, ScrollControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Link } from 'react-router-dom'
import Loader from './Loader'
import Scene from './Scene'
import ScrollSync from './ScrollSync'

function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`font-black italic tracking-tight ${className}`}>
      <span className="text-race transition-colors duration-300 [[data-finish]_&]:text-white">GO</span>MOTO
    </span>
  )
}

function Section({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`relative flex h-screen w-screen px-6 md:px-16 ${className}`}>{children}</section>
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-race">
      <span className="h-0.5 w-8 bg-race" />
      {children}
    </div>
  )
}

// <Scroll html> renders in its own React root, outside the Router context.
function Overlay() {
  return (
    <div className="w-screen select-none">
      {/* 1 · hero */}
      <Section className="flex-col items-center justify-center text-center">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-race" />
        <p className="mb-4 text-xs font-bold uppercase tracking-[0.4em] text-white/60">Motor insurance · by GoDB</p>
        <h1 className="text-7xl leading-none md:text-[10rem]">
          <Logo />
        </h1>
        <p className="mt-6 max-w-xl text-lg text-white/75 md:text-2xl">
          Motor insurance built like a race car. Fast, precise, every part accounted for.
        </p>
        <div className="absolute bottom-10 flex flex-col items-center gap-2 text-xs uppercase tracking-[0.3em] text-white/50">
          Scroll to start
          <span className="h-10 w-px animate-pulse bg-gradient-to-b from-race to-transparent" />
        </div>
      </Section>

      {/* 2 · drive in */}
      <Section className="items-end pb-24">
        <div className="max-w-md">
          <Kicker>Lights out</Kicker>
          <h2 className="text-4xl font-black uppercase italic md:text-6xl">From zero to covered.</h2>
          <p className="mt-3 text-white/70">Quotes, policies and claims, moving at race pace.</p>
        </div>
      </Section>

      {/* 3 · spin */}
      <Section className="items-start justify-end pt-24 text-right">
        <div className="max-w-md">
          <Kicker>360° view</Kicker>
          <h2 className="text-4xl font-black uppercase italic md:text-6xl">See the whole picture.</h2>
          <p className="mt-3 text-white/70">Every vehicle, every policy, every angle on one dashboard.</p>
        </div>
      </Section>

      {/* 4 · exploded */}
      <Section className="items-start pt-28">
        <div className="max-w-sm">
          <Kicker>Breakdown</Kicker>
          <h2 className="text-3xl font-black uppercase italic md:text-5xl">Every part. Covered.</h2>
        </div>
      </Section>

      {/* 5 and 6 · the finish: the car reverses away and the red banner takes over (see FinishBanner) */}
      <Section>{null}</Section>
      <Section>{null}</Section>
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
        Car model: "2026 Redbull RB22" by Dave Love SketchFab (Tyler_Dave), CC BY 4.0, via Sketchfab.
      </p>
    </div>
  )
}

export default function LandingPage() {
  return (
    <div id="landing-root" className="fixed inset-0">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-6 pt-5 pb-10 md:px-16">
        <div id="header-shade" className="absolute inset-0 -z-10 bg-gradient-to-b from-ink via-ink/80 to-transparent" />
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
      <FinishBanner />
      <Canvas shadows="soft" dpr={[1, 2]} camera={{ fov: 35, near: 0.1, far: 400, position: [9, 13, 19] }} gl={{ antialias: false }}>
        <ScrollControls pages={6} damping={0.2}>
          <ScrollSync />
          <Scene />
          <Scroll html>
            <Overlay />
          </Scroll>
        </ScrollControls>
      </Canvas>
      <Loader />
    </div>
  )
}
