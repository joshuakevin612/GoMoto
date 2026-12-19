import { Environment, useScroll } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useRef } from 'react'
import * as THREE from 'three'
import Car, { carPosition } from './car/Car'
import Road from './Road'
import { LANDING } from './surfaces'
import Trackside, { HAZE, SKY_TURN } from './Trackside'
import { CAPTIONS, PHASES, easeInOutSine, easeOutCubic, phasesAt, segment } from './timeline'

// Trackside camera platform: the track enters top-right, under the setting sun, and sweeps past.
const CAM_START = new THREE.Vector3(-2, 2.9, 17)
const LOOK_START = new THREE.Vector3(0.5, 1.5, -7)
// Closer, lower hero angle for the spin and the exploded view.
const CAM_END = new THREE.Vector3(5.3, 3.9, 10)
const LOOK_END = new THREE.Vector3(-0.2, 1.45, 0)

const camPos = new THREE.Vector3()
const look = new THREE.Vector3()

function CameraRig() {
  const scroll = useScroll()
  const { camera, size } = useThree()
  useFrame(() => {
    const k = easeInOutSine(segment(scroll.offset, PHASES.driveIn[1] - 0.04, PHASES.explode[1]))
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

// Low evening sun, from the same direction as the sun in the photographed sky
// (raised a little so the car's shadow stays in frame).
const SUN = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - 0.27, Math.PI / 2 + 0.53)

/** The sun. Its shadow map is small and sharp, and follows the car down the track. */
function Sun() {
  const ref = useRef<THREE.DirectionalLight>(null)
  useFrame(({ scene }) => {
    const light = ref.current
    if (!light) return
    if (!light.target.parent) scene.add(light.target)
    light.target.position.copy(carPosition)
    light.position.copy(carPosition).addScaledVector(SUN, 40)
  })
  return (
    <directionalLight
      ref={ref}
      intensity={9}
      color="#ffb066"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-radius={4}
      shadow-camera-left={-9}
      shadow-camera-right={9}
      shadow-camera-top={7}
      shadow-camera-bottom={-7}
      shadow-camera-near={10}
      shadow-camera-far={70}
    />
  )
}

/** Fades each pinned caption in and out from the scroll position. */
function CaptionDriver() {
  const scroll = useScroll()
  useFrame(() => {
    for (const [id, [inStart, inEnd, outStart, outEnd]] of Object.entries(CAPTIONS)) {
      const el = document.querySelector<HTMLElement>(`[data-caption="${id}"]`)
      if (!el) continue
      const enter = easeOutCubic(segment(scroll.offset, inStart, inEnd))
      const leave = easeInOutSine(segment(scroll.offset, outStart, outEnd))
      const shown = enter * (1 - leave)
      el.style.opacity = shown.toFixed(3)
      el.style.visibility = shown > 0 ? 'visible' : 'hidden'
      el.style.transform = `translate3d(0, ${((1 - enter) * 48 - leave * 64).toFixed(2)}px, 0)`
    }
  })
  return null
}

export default function Scene() {
  return (
    <>
      <color attach="background" args={[HAZE]} />
      <fog attach="fog" args={[HAZE, 60, 520]} />
      <Finish />
      <CaptionDriver />

      <Sun />
      <CameraRig />
      <Suspense fallback={null}>
        {/* Light and reflections come from the same photographed circuit that forms the backdrop. */}
        <Environment files={`${LANDING}light.hdr`} environmentIntensity={1} environmentRotation={[0, SKY_TURN, 0]} />
        <Road />
        <Trackside />
      </Suspense>
      <Car />

      <EffectComposer multisampling={0}>
        <N8AO halfRes aoRadius={0.9} intensity={2.2} distanceFalloff={1} />
        <Bloom mipmapBlur intensity={0.35} luminanceThreshold={1.1} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.25} darkness={0.55} />
        <SMAA />
      </EffectComposer>
    </>
  )
}
