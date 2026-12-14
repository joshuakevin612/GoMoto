import { Environment, useScroll } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useRef } from 'react'
import * as THREE from 'three'
import Car from './car/Car'
import Road from './Road'
import Trackside, { HAZE } from './Trackside'
import { PHASES, easeInOutCubic, phasesAt, segment } from './timeline'

// High broadcast-crane angle: the track enters top-right and sweeps down to the centre.
const CAM_START = new THREE.Vector3(-3, 6.5, 19)
const LOOK_START = new THREE.Vector3(-1.5, 0, -7)
// Closer, lower hero angle for the spin and the exploded view.
const CAM_END = new THREE.Vector3(5.3, 4.7, 9.8)
const LOOK_END = new THREE.Vector3(-0.2, 1.45, 0)

const camPos = new THREE.Vector3()
const look = new THREE.Vector3()

function CameraRig() {
  const scroll = useScroll()
  const { camera, size } = useThree()
  useFrame(() => {
    const k = easeInOutCubic(segment(scroll.offset, PHASES.driveIn[1] - 0.04, PHASES.explode[1]))
    camPos.lerpVectors(CAM_START, CAM_END, k)
    look.lerpVectors(LOOK_START, LOOK_END, k)
    // The finish: the camera dollies back and up, away from the car.
    const pull = phasesAt(scroll.offset).pullBack
    camPos.sub(look).multiplyScalar(1 + pull * 1.6).add(look)
    camPos.y += pull * 4
    // Pull back on portrait screens so everything still fits the width.
    const aspect = size.width / size.height
    if (aspect < 1) camPos.sub(look).multiplyScalar(1 + (1 - aspect) * 2.2).add(look)
    camera.position.copy(camPos)
    camera.lookAt(look)
  })
  return null
}

/**
 * The finish: the camera pulls away, and the whole picture (car, road and
 * background) shrinks into a small frame on a red field, blurs and fades out.
 * Then the banner grows in. DOM layers are driven from here so they share
 * the exact scroll position with the 3D scene.
 */
function Finish() {
  const scroll = useScroll()
  const canvas = useThree((s) => s.gl.domElement)
  const wash = useRef<HTMLElement | null>(null)
  const banner = useRef<HTMLElement | null>(null)
  const shade = useRef<HTMLElement | null>(null)
  useFrame(() => {
    const { wash: w, banner: b, pullBack: p } = phasesAt(scroll.offset)
    // The picture itself recedes: smaller, softer, then gone.
    const fade = Math.min(1, Math.max(0, (p - 0.55) / 0.45))
    canvas.style.transformOrigin = '50% 50%'
    canvas.style.transform = p > 0 ? `scale(${1 - p * 0.72})` : ''
    canvas.style.filter = p > 0 ? `blur(${(p * p * 14).toFixed(2)}px)` : ''
    canvas.style.borderRadius = p > 0 ? `${p * 28}px` : ''
    canvas.style.boxShadow = p > 0 ? `0 ${30 * p}px ${80 * p}px rgb(60 0 0 / ${0.55 * p})` : ''
    canvas.style.opacity = String(1 - fade)

    wash.current ??= document.getElementById('red-wash')
    banner.current ??= document.getElementById('finish-banner')
    shade.current ??= document.getElementById('header-shade')
    if (wash.current) wash.current.style.opacity = String(w)
    if (shade.current) shade.current.style.opacity = String(1 - w)
    // On red, the red half of the logo turns white.
    document.getElementById('landing-root')?.toggleAttribute('data-finish', w > 0.5)
    if (banner.current) {
      // Grows from small and distant to full size, then a little past it as you reach the end.
      const s = 0.55 + b * 0.53
      banner.current.style.opacity = String(Math.min(1, b * 1.6))
      banner.current.style.transform = `translate(-50%, -50%) scale(${s})`
      banner.current.style.pointerEvents = b > 0.6 ? 'auto' : 'none'
      banner.current.style.visibility = b > 0 ? 'visible' : 'hidden'
    }
  })
  return null
}

export default function Scene() {
  return (
    <>
      <color attach="background" args={[HAZE]} />
      <fog attach="fog" args={[HAZE, 30, 120]} />
      <Finish />

      {/* Studio HDRI for realistic reflections on paint, carbon and metal (not shown as background). */}
      <Environment files={`${import.meta.env.BASE_URL}hdri/studio_small_09_2k.hdr`} environmentIntensity={0.55} />

      {/* Overhead floodlight: key light + soft shadows */}
      <directionalLight
        position={[8, 18, 6]}
        intensity={2.4}
        color="#fff4e8"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={6}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-far={60}
      />
      {/* Pool of light on the stopping point, falling off into the night */}
      <spotLight position={[0, 14, 2]} angle={0.55} penumbra={1} intensity={350} distance={40} decay={2} color="#ffffff" />
      <hemisphereLight args={['#2a2f3a', '#050506', 0.35]} />

      <CameraRig />
      <Suspense fallback={null}>
        <Road />
      </Suspense>
      <Trackside />
      <Car />

      <EffectComposer multisampling={0}>
        <N8AO aoRadius={1.2} intensity={2.5} distanceFalloff={1} />
        <Bloom mipmapBlur intensity={0.35} luminanceThreshold={0.9} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette offset={0.3} darkness={0.65} />
        <SMAA />
      </EffectComposer>
    </>
  )
}
