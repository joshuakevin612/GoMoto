import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { peopleRisk, riskColor } from '../data'
import { setApp, useApp } from '../store'
import { Humanoid } from './Humanoid'

export const RING_R = 3.6

/**
 * Piece 1: people x weather. A carousel of people on a white stage; the one at the front is lit by a
 * spotlight whose colour is their risk (green, amber, red). Everyone idles and reacts to the weather.
 */
export function PeoplePiece() {
  const data = useApp((a) => a.data)!
  const gender = useApp((a) => a.gender)
  const metric = useApp((a) => a.metric)
  const sky = useApp((a) => a.sky)
  const tod = useApp((a) => a.tod)
  const band = useApp((a) => a.band)
  const mode = useApp((a) => a.mode)

  const ring = useRef<THREE.Group>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const target = useRef<THREE.Object3D>(null)
  const S = useRef({ angle: 0, vel: 0, color: new THREE.Color(1, 1, 1), intensity: 400 })

  const figures = useMemo(() => data.agg.bands.map((b, i) => new Humanoid(gender, b, i * 7 + (gender === 'M' ? 1 : 2))), [data, gender])
  const risk = useMemo(() => peopleRisk(data.agg, gender, metric, sky, tod), [data, gender, metric, sky, tod])
  const n = figures.length

  useEffect(() => { if (spot.current && target.current) spot.current.target = target.current }, [])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    if (mode !== 'people') return
    for (const f of figures) f.update(dt, sky, tod)
    // Ease the ring so the selected figure is at the front (shortest way round).
    const want = -(band * Math.PI * 2) / n
    let diff = ((want - S.current.angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
    S.current.angle += diff * (1 - Math.exp(-5 * dt))
    if (ring.current) ring.current.rotation.y = S.current.angle
    // Ease the spotlight colour; brighter for higher risk.
    const r = risk[band] ?? 0, c = riskColor(r)
    S.current.color.lerp(new THREE.Color(c[0], c[1], c[2]), 1 - Math.exp(-6 * dt))
    if (spot.current) { spot.current.color.copy(S.current.color); spot.current.intensity = THREE.MathUtils.lerp(spot.current.intensity, 300 + 380 * r, 0.1) }
  })

  return (
    <group visible={mode === 'people'}>
      <group ref={ring}>
        {figures.map((f, i) => {
          const a = (i * Math.PI * 2) / n
          return (
            <group key={`${gender}${i}`} position={[Math.sin(a) * RING_R, 0, Math.cos(a) * RING_R]} rotation={[0, a, 0]}
              onClick={(e) => { e.stopPropagation(); setApp({ band: i }) }}>
              <primitive object={f.group} />
            </group>
          )
        })}
      </group>
      <spotLight ref={spot} position={[0, 7.5, RING_R + 1.2]} angle={0.3} penumbra={0.75} intensity={500} distance={20} decay={1.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <object3D ref={target} position={[0, 1, RING_R]} />
    </group>
  )
}
