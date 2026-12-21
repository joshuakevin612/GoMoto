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
/** Where the car is on the track right now; the sun's shadow map follows it. */
export const carPosition = new THREE.Vector3()

/** Drives the car down the track into the light, lifts it for the explode; picks which model to show. */
export default function Car() {
  const scroll = useScroll()
  const root = useRef<THREE.Group>(null)
  const warmUp = useRef(10)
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
    const { drive, explode } = phasesAt(t)
    const u = THREE.MathUtils.lerp(U_START, U_STOP, drive)
    TRACK.getPointAt(u, p)
    g.position.set(p.x, explode * 1.0, p.z)
    // The car never spins: it holds its line and the camera moves round it.
    g.rotation.y = headingAt(u)
    // Draw the car for a few frames as soon as it loads (far up the track, behind the
    // loader). Otherwise its GPU upload lands on the frame it first appears, and the
    // scroll visibly freezes.
    const warming = warmUp.current > 0 && g.children.length > 0
    if (warming) warmUp.current--
    g.visible = warming || t > PHASES.driveIn[0] - 0.01
    carPosition.copy(p)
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
