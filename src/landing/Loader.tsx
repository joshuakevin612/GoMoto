import { useProgress } from '@react-three/drei'
import { useEffect, useState } from 'react'

/** Full-screen branded loader shown until the car, textures and lighting are in. */
export default function Loader() {
  const { progress, active } = useProgress()
  const [gone, setGone] = useState(false)
  const done = !active && progress >= 100

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 700)
    return () => clearTimeout(t)
  }, [done])

  if (gone) return null
  return (
    <div
      className={`absolute inset-0 z-40 flex flex-col items-center justify-center bg-ink transition-opacity duration-700 ${
        done ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="wordmark text-[clamp(3rem,8vw,4.5rem)]">
        <span className="text-lamp">GO</span>MOTO
      </div>
      <div className="mt-8 h-0.5 w-56 overflow-hidden bg-white/10">
        <div className="h-full bg-lamp transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>
      <div className="t-label mt-4 text-white/60 tabular-nums">
        Warming up tyres · {Math.round(progress)}%
      </div>
    </div>
  )
}
