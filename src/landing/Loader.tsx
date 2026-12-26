import { useProgress } from '@react-three/drei'
import { useEffect, useState } from 'react'

/** Covers the page until the car, the road and the light are in. */
export default function Loader() {
  const { progress, active } = useProgress()
  const [gone, setGone] = useState(false)
  const done = !active && progress >= 100

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 1000)
    return () => clearTimeout(t)
  }, [done])

  if (gone) return null
  return (
    <div className="lp-loader" data-done={done || undefined} role="progressbar" aria-label="Loading" aria-valuenow={Math.round(progress)}>
      <div className="wordmark" style={{ '--p': progress } as React.CSSProperties}>
        GoMoto<span aria-hidden><i>Go</i>Moto</span>
      </div>
    </div>
  )
}
