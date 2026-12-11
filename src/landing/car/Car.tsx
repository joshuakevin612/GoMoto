import { useScroll } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { PHASES, phasesAt } from '../timeline'
import { TRACK, U_START, U_STOP, headingAt } from '../track'
import CarModel from './CarModel'
import F1Car from './F1Car'
import { MODEL } from './modelConfig'

const p = new THREE.Vector3()

/** Moves the car along the track, spins it, lifts it for the explode; picks which model to show. */
export default function Car() {
  const scroll = useScroll()
  const root = useRef<THREE.Group>(null)
  const [hasModel, setHasModel] = useState<boolean | null>(null)

  useEffect(() => {
    // The dev server answers missing files with index.html, so check the content type too.
    fetch(MODEL.url, { method: 'HEAD' })
      .then((r) => setHasModel(r.ok && !(r.headers.get('content-type') ?? '').includes('html')))
      .catch(() => setHasModel(false))
  }, [])

  useFrame(() => {
    const g = root.current
    if (!g) return
    const t = scroll.offset
    const { drive, spin, explode } = phasesAt(t)
    const u = THREE.MathUtils.lerp(U_START, U_STOP, drive)
    TRACK.getPointAt(u, p)
    g.position.set(p.x, explode * 1.0, p.z)
    g.rotation.y = headingAt(u) + spin * Math.PI * 2 + explode * 0.5
    g.visible = t > PHASES.driveIn[0] - 0.01
  })

  return (
    <group ref={root}>
      {hasModel === true && (
        <Suspense fallback={null}>
          <CarModel />
        </Suspense>
      )}
      {hasModel === false && <F1Car />}
    </group>
  )
}
