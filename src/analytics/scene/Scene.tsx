import { Suspense } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useApp } from '../store'
import { CarPiece, carState } from './Car'
import { MapPiece } from './MapPiece'
import { PeoplePiece, RING_R } from './People'
import { WeatherRig } from './weather'

const lookAt = new THREE.Vector3(0, 1.2, 0)
const tmp = new THREE.Vector3()

/** Eases the camera to each piece's framing. */
function CameraRig() {
  const mode = useApp((a) => a.mode)
  useFrame((state, dt) => {
    const cam = state.camera
    const k = 1 - Math.exp(-3.5 * Math.min(dt, 0.05))
    const aspect = state.size.width / state.size.height
    const back = Math.max(0, 1.75 - aspect) * 5   // pull back on narrow screens so the cast stays in frame
    let pos: [number, number, number], look: [number, number, number]
    if (mode === 'people') { pos = [0, 1.7, 11 + back]; look = [0, 1.15, 0] }
    else if (mode === 'car') { pos = [0, 2.2, 10.6 + back + carState.split * 2.8]; look = [0, 0.7 + carState.split * 0.3, 0] }
    else { const sx = aspect > 1.2 ? 2.2 : 0; pos = [sx, 14.5 + back, 12.5 + back * 0.8]; look = [sx, 0, -0.2] }
    cam.position.lerp(tmp.set(...pos), k)
    lookAt.lerp(tmp.set(...look), k)
    cam.lookAt(lookAt)
  })
  return null
}

function Stage() {
  const mode = useApp((a) => a.mode)
  return (
    <group visible={mode !== 'map'}>
      <mesh position={[0, -0.04, 0]} receiveShadow><cylinderGeometry args={[5.5, 5.5, 0.08, 96]} /><meshStandardMaterial color="#dcdcd8" roughness={0.42} metalness={0.05} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.09, 0]} receiveShadow><circleGeometry args={[40, 48]} /><meshStandardMaterial color="#0b0b0e" roughness={0.35} metalness={0.2} /></mesh>
    </group>
  )
}

export default function AnalyticsScene() {
  const loaded = useApp((a) => !!a.data)
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 32, near: 0.1, far: 120, position: [0, 1.55, 9.5] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
      <Suspense fallback={null}>
        <Environment files={`${import.meta.env.BASE_URL}hdri/studio_small_09_2k.hdr`} />
        <WeatherRig />
        <CameraRig />
        <Stage />
        {loaded && (
          <>
            <PeoplePiece />
            <CarPiece />
            <MapPiece />
          </>
        )}
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.55} luminanceThreshold={0.9} luminanceSmoothing={0.25} mipmapBlur />
          <Vignette eskil={false} offset={0.2} darkness={0.55} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Suspense>
    </Canvas>
  )
}
void RING_R
