import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useApp } from '../store'

/** Mutable shared state the pieces read every frame (lighting dim, flood height, ...). */
export const rig = { dim: 1, flood: 0, floodVisible: true, rain: 0, lightning: 0 }

export const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const RAIN = reducedMotion ? 1400 : 3600
const HAIL = reducedMotion ? 150 : 420

/**
 * One weather + time-of-day rig for all three pieces: rain streaks, hail, fog, rising flood water,
 * lightning, and the studio lighting that follows day / dusk / night.
 */
export function WeatherRig() {
  const sky = useApp((a) => a.sky)
  const tod = useApp((a) => a.tod)
  const mode = useApp((a) => a.mode)
  const { scene } = useThree()

  const amb = useRef<THREE.AmbientLight>(null)
  const key = useRef<THREE.DirectionalLight>(null)
  const flash = useRef<THREE.DirectionalLight>(null)
  const water = useRef<THREE.Mesh>(null)
  const rainLines = useRef<THREE.LineSegments>(null)
  const hailMesh = useRef<THREE.InstancedMesh>(null)
  const nextFlash = useRef(4)

  const rainData = useMemo(() => {
    const p = new Float32Array(RAIN * 3), sp = new Float32Array(RAIN)
    for (let i = 0; i < RAIN; i++) { p[i * 3] = (Math.random() - 0.5) * 18; p[i * 3 + 1] = Math.random() * 12; p[i * 3 + 2] = (Math.random() - 0.5) * 18; sp[i] = 14 + Math.random() * 5 }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN * 6), 3))
    return { p, sp, g }
  }, [])
  const hailData = useMemo(() => {
    const p = new Float32Array(HAIL * 4)
    for (let i = 0; i < HAIL; i++) { p[i * 4] = (Math.random() - 0.5) * 14; p[i * 4 + 1] = Math.random() * 12; p[i * 4 + 2] = (Math.random() - 0.5) * 14; p[i * 4 + 3] = -(9 + Math.random() * 3) }
    return p
  }, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const fogColor = useMemo(() => new THREE.Color(), [])

  useEffect(() => { scene.fog = new THREE.FogExp2(0x0a0b0e, 0.01); scene.background = new THREE.Color(0x06070a); return () => { scene.fog = null } }, [scene])

  useFrame((state, dt) => {
    dt = Math.min(dt, 0.05)
    const raining = sky === 'rain' || sky === 'flood'
    const hailing = sky === 'hail'
    const k = 1 - Math.exp(-2.5 * dt)

    // Lighting by time of day and weather.
    const dayK = tod === 'day' ? 1 : tod === 'dusk' ? 0.45 : 0.1
    const wet = raining || hailing ? 0.65 : sky === 'fog' ? 0.75 : 1
    const modeK = mode === 'people' ? 0.22 : 1
    const keyI = 2.6 * dayK * wet * modeK * (sky === 'heat' ? 1.25 : 1)
    const tint = tod === 'dusk' ? new THREE.Color(1, 0.62, 0.4) : tod === 'night' ? new THREE.Color(0.45, 0.55, 1) : sky === 'heat' ? new THREE.Color(1, 0.88, 0.7) : new THREE.Color(1, 0.98, 0.95)
    if (key.current) { key.current.intensity = THREE.MathUtils.lerp(key.current.intensity, keyI, k); key.current.color.lerp(tint, k) }
    if (amb.current) amb.current.intensity = THREE.MathUtils.lerp(amb.current.intensity, (0.12 + 0.35 * dayK) * (mode === 'people' ? 0.4 : 1), k)
    scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity ?? 1, (0.15 + 0.85 * dayK * wet) * (mode === 'people' ? 0.3 : 1), k)
    rig.dim = THREE.MathUtils.lerp(rig.dim, tod === 'day' ? 1 : tod === 'dusk' ? 0.55 : 0.18, k)

    // Fog and background.
    const fd = sky === 'fog' ? 0.085 : raining ? 0.03 : hailing ? 0.032 : sky === 'heat' ? 0.02 : 0.009
    const fog = scene.fog as THREE.FogExp2
    fog.density = THREE.MathUtils.lerp(fog.density, mode === 'map' ? fd * 0.35 : fd, k)
    const fc = sky === 'fog' ? [0.55, 0.57, 0.6] : raining || hailing ? [0.18, 0.2, 0.25] : sky === 'heat' ? [0.3, 0.22, 0.12] : [0.04, 0.045, 0.06]
    const nm = tod === 'night' ? 0.35 : 1
    fogColor.setRGB(fc[0] * nm, fc[1] * nm, fc[2] * nm)
    fog.color.lerp(fogColor, k)
    ;(scene.background as THREE.Color).lerp(fogColor, k)

    // Lightning.
    if (raining || hailing) {
      nextFlash.current -= dt
      if (nextFlash.current < 0) { rig.lightning = 0.35; nextFlash.current = 5 + Math.random() * 6 }
    }
    rig.lightning = Math.max(0, rig.lightning - dt)
    const f = rig.lightning > 0 ? Math.abs(Math.sin(rig.lightning * 30)) * (rig.lightning / 0.35) : 0
    if (flash.current) flash.current.intensity = f * 9
    if (f > 0.2) (scene.background as THREE.Color).lerp(new THREE.Color(0.5, 0.55, 0.7), f * 0.3)

    // Flood water rises on the stage.
    rig.flood = THREE.MathUtils.lerp(rig.flood, sky === 'flood' ? 0.5 : 0, 1 - Math.exp(-0.7 * dt))
    if (water.current) {
      water.current.visible = rig.flood > 0.01 && rig.floodVisible && mode !== 'map'
      water.current.position.y = rig.flood - 0.02
    }

    // Rain streaks.
    rig.rain = THREE.MathUtils.lerp(rig.rain, raining ? 1 : 0, k)
    const rl = rainLines.current
    if (rl) {
      rl.visible = rig.rain > 0.02 && mode !== 'map'
      if (rl.visible) {
        const pos = rainData.g.getAttribute('position') as THREE.BufferAttribute
        const arr = pos.array as Float32Array
        const n = Math.floor(RAIN * rig.rain)
        for (let i = 0; i < n; i++) {
          let y = rainData.p[i * 3 + 1] - rainData.sp[i] * dt
          if (y < 0) y += 12
          rainData.p[i * 3 + 1] = y
          const x = rainData.p[i * 3] + 0.6 * (12 - y) * 0 , z = rainData.p[i * 3 + 2]
          arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z
          arr[i * 6 + 3] = x; arr[i * 6 + 4] = y + 0.5; arr[i * 6 + 5] = z
        }
        rainData.g.setDrawRange(0, n * 2)
        pos.needsUpdate = true
      }
    }

    // Hail bounces off the stage.
    const hm = hailMesh.current
    if (hm) {
      hm.visible = hailing && mode !== 'map'
      if (hm.visible) {
        for (let i = 0; i < HAIL; i++) {
          const b = i * 4
          hailData[b + 3] -= 14 * dt
          hailData[b + 1] += hailData[b + 3] * dt
          if (hailData[b + 1] < rig.flood + 0.03) { hailData[b + 1] = rig.flood + 0.03; hailData[b + 3] = Math.abs(hailData[b + 3]) * 0.42; if (Math.abs(hailData[b + 3]) < 1.2) { hailData[b + 1] = 11 + Math.random(); hailData[b + 3] = -(8 + Math.random() * 3); hailData[b] = (Math.random() - 0.5) * 14; hailData[b + 2] = (Math.random() - 0.5) * 14 } }
          dummy.position.set(hailData[b], hailData[b + 1], hailData[b + 2]); dummy.updateMatrix(); hm.setMatrixAt(i, dummy.matrix)
        }
        hm.instanceMatrix.needsUpdate = true
      }
    }
    void state
  })

  return (
    <>
      <ambientLight ref={amb} intensity={0.4} color="#b8c4ff" />
      <directionalLight ref={key} position={[4, 9, 5]} intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-bias={-0.0004} />
      <directionalLight ref={flash} position={[-3, 10, 2]} intensity={0} color="#cfd8ff" />
      <mesh ref={water} rotation-x={-Math.PI / 2} visible={false}>
        <circleGeometry args={[9, 48]} />
        <meshPhysicalMaterial color="#14323d" roughness={0.04} metalness={0} transparent opacity={0.78} clearcoat={1} />
      </mesh>
      <lineSegments ref={rainLines} geometry={rainData.g} frustumCulled={false} visible={false}>
        <lineBasicMaterial color="#b8cbea" transparent opacity={0.5} />
      </lineSegments>
      <instancedMesh ref={hailMesh} args={[undefined, undefined, HAIL]} frustumCulled={false} visible={false}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshStandardMaterial color="#eef4ff" roughness={0.3} />
      </instancedMesh>
    </>
  )
}
