import { Environment, useScroll } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import Car, { carPosition } from './car/Car'
import Road from './Road'
import { shaft } from '../scene/shaft'
import { LANDING } from './surfaces'
import { TRACK, U_STOP, sideAt } from './track'
import Trackside, { HAZE, SKY_TURN } from './Trackside'
import { CAPTIONS, PHASES, easeInOutSine, easeOutCubic, phasesAt, segment } from './timeline'

// The camera does the moving, the car holds still: a film crew's shots, not a turntable.
// Every shot is set in the car's own frame where it stops (forward F, its left L, up), so the angles
// read the same whatever the track does. Each shot: [ahead (m), to the left (m), height (m)].
const STOP = new THREE.Vector3()
TRACK.getPointAt(U_STOP, STOP)
const F = TRACK.getTangentAt(U_STOP).clone().setY(0).normalize()
const L = sideAt(U_STOP)
const inFrame = (f: number, l: number, y: number, out: THREE.Vector3) =>
  out.copy(STOP).addScaledVector(F, f).addScaledVector(L, l).setY(STOP.y + y)

/** Low on the track, back from the empty pool of light, looking up the dark straight the car will come down. */
const HERO = { pos: [17, 3.4, 1.25], look: [-12, 0, 3.4] } as const
/** Where the drive ends: low front three-quarter, the car standing in the pool of light. */
const ARRIVE = { pos: [7.2, 5.2, 0.95], look: 0.55 } as const
/** The orbit for "360° view": around the car's left side, from the front quarter to the rear quarter, rising. */
const ORBIT = { from: Math.atan2(5.2, 7.2), to: 2.3, r0: Math.hypot(7.2, 5.2), r1: 9.2, y0: 0.95, y1: 2.6 }
/** The exploded view: craned up high over the side, so every part lies spread out below. */
const ABOVE = { angle: 1.85, r: 13.2, y: 8.4, look: 1.5 }
/**
 * Where the car sits in the frame for each shot, as a lens shift (fractions of the screen; + is right and up),
 * so it never stands under its caption: drive caption bottom left, orbit top right, breakdown along the bottom.
 */
const SHIFT = { hero: [0, 0], arrive: [0.15, 0.07], orbit: [-0.14, -0.05], above: [0, 0.03] } as const

const camPos = new THREE.Vector3()
const look = new THREE.Vector3()
const shift = new THREE.Vector2()
const a = new THREE.Vector3()
const b = new THREE.Vector3()

function orbitAt(angle: number, r: number, y: number, out: THREE.Vector3) {
  return inFrame(Math.cos(angle) * r, Math.sin(angle) * r, y, out)
}

function CameraRig() {
  const scroll = useScroll()
  const { camera, size } = useThree()
  useFrame(() => {
    const t = scroll.offset
    // Shot 1, the drive: the camera pans to follow the car out of the dark, and creeps to its arrival mark.
    const travel = easeInOutSine(segment(t, PHASES.driveIn[0], PHASES.driveIn[1]))
    const follow = easeInOutSine(segment(t, PHASES.driveIn[0], PHASES.driveIn[0] + 0.07))
    inFrame(...HERO.pos, a)
    inFrame(...ARRIVE.pos, b)
    camPos.lerpVectors(a, b, travel)
    inFrame(...HERO.look, a)
    b.copy(carPosition).setY(ARRIVE.look)
    look.lerpVectors(a, b, follow)
    shift.set(...SHIFT.hero).lerp(new THREE.Vector2(...SHIFT.arrive), travel)
    // Shot 2, the orbit: round the car's side to its rear quarter, rising as it goes.
    const o = easeInOutSine(segment(t, ...PHASES.spin))
    if (o > 0) {
      orbitAt(THREE.MathUtils.lerp(ORBIT.from, ORBIT.to, o), THREE.MathUtils.lerp(ORBIT.r0, ORBIT.r1, o), THREE.MathUtils.lerp(ORBIT.y0, ORBIT.y1, o), camPos)
      look.copy(STOP).setY(THREE.MathUtils.lerp(ARRIVE.look, 0.7, o))
      shift.set(...SHIFT.arrive).lerp(new THREE.Vector2(...SHIFT.orbit), o)
    }
    // Shot 3, the breakdown: a crane up and over, as the parts float apart.
    const c = easeInOutSine(segment(t, PHASES.explode[0] - 0.02, PHASES.explode[1]))
    if (c > 0) {
      orbitAt(THREE.MathUtils.lerp(ORBIT.to, ABOVE.angle, c), THREE.MathUtils.lerp(ORBIT.r1, ABOVE.r, c), THREE.MathUtils.lerp(ORBIT.y1, ABOVE.y, c), camPos)
      look.copy(STOP).setY(THREE.MathUtils.lerp(0.7, ABOVE.look, c))
      shift.set(...SHIFT.orbit).lerp(new THREE.Vector2(...SHIFT.above), c)
    }
    // The finish: the camera dollies back and up, away from the car.
    const pull = phasesAt(t).pullBack
    camPos.sub(look).multiplyScalar(1 + pull * 1.6).add(look)
    camPos.y += pull * 4
    // Pull back on portrait screens so everything still fits the width.
    const aspect = size.width / size.height
    if (aspect < 1) camPos.sub(look).multiplyScalar(1 + (1 - aspect) * 1.9).add(look)
    camera.position.copy(camPos)
    camera.lookAt(look)
    // Frame by shifting the lens, as a film camera would, rather than turning away from the subject. On portrait
    // screens the captions span the width, so only the vertical shift is kept. The finish centres the picture.
    const keep = 1 - pull
    const cam = camera as THREE.PerspectiveCamera
    cam.setViewOffset(size.width, size.height, -shift.x * keep * (aspect < 1 ? 0 : 1) * size.width, shift.y * keep * size.height, size.width, size.height)
  })
  return null
}

/**
 * The finish: the camera pulls away, and the whole picture (car, road and
 * background) shrinks into a small frame on the dark stage, blurs and fades out.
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
    canvas.style.boxShadow = p > 0 ? `0 ${30 * p}px ${80 * p}px rgb(0 0 0 / ${0.6 * p})` : ''
    canvas.style.opacity = String(1 - fade)

    wash.current ??= document.getElementById('red-wash')
    banner.current ??= document.getElementById('finish-banner')
    shade.current ??= document.getElementById('header-shade')
    if (wash.current) wash.current.style.opacity = String(w)
    if (shade.current) shade.current.style.opacity = String(1 - w)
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

/** Where the lamp hangs: high over the stop, a little toward the camera side, like the Analytics key light. */
const LAMP = new THREE.Vector3().copy(STOP).addScaledVector(F, 1.4).addScaledVector(L, 1.6).setY(11)
const POOL = 4.6

/**
 * The one light on the track: a warm spotlight over the place the car stops, its beam visible in the haze,
 * the same lamp as the People and Vehicles stage. The car drives out of the dark into it.
 */
function Spotlight() {
  const scroll = useScroll()
  const key = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.copy(STOP).setY(0.4); return o }, [])
  const cone = useMemo(() => new THREE.ShaderMaterial({
    ...shaft, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uPower: { value: 0.8 }, uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffd9a8') } },
  }), [])
  // A cone from the lamp to the pool on the asphalt.
  const shape = useMemo(() => {
    const down = new THREE.Vector3().subVectors(target.position, LAMP).setY(STOP.y - LAMP.y)
    const h = down.length()
    const g = new THREE.CylinderGeometry(0.12, POOL * 0.92, h, 64, 1, true).translate(0, -h / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), down.normalize()))
    return g.translate(LAMP.x, LAMP.y, LAMP.z)
  }, [target])
  useFrame(({ clock }) => {
    cone.uniforms.uTime.value = clock.elapsedTime
    // The beam thins as the camera cranes high (it would wash over the parts), and as the picture pulls away.
    const { explode, pullBack } = phasesAt(scroll.offset)
    cone.uniforms.uPower.value = 0.8 * (1 - explode * 0.55) * (1 - pullBack)
  })
  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={key}
        position={LAMP}
        target={target}
        color="#ffe2bd"
        intensity={3400}
        distance={0}
        decay={2}
        angle={Math.atan(POOL / LAMP.y) * 1.05}
        penumbra={0.55}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={6}
        shadow-camera-near={4}
        shadow-camera-far={22}
      />
      <mesh geometry={shape} material={cone} renderOrder={2} frustumCulled={false} />
    </>
  )
}

/** Moonlight from up the straight: a cold edge on the car while it is still in the dark, and nothing more. */
function Moon() {
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.copy(STOP); return o }, [])
  const at = useMemo(() => new THREE.Vector3().copy(STOP).addScaledVector(F, -30).addScaledVector(L, -12).setY(18), [])
  return (
    <>
      <primitive object={target} />
      <directionalLight position={at} target={target} intensity={0.55} color="#9fbcc8" />
    </>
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
      <fog attach="fog" args={[HAZE, 18, 230]} />
      <Finish />
      <CaptionDriver />

      <Spotlight />
      <Moon />
      <CameraRig />
      <Suspense fallback={null}>
        {/* Night: the photographed circuit only gives faint reflections; the spotlight does the lighting. */}
        <Environment files={`${LANDING}light.hdr`} environmentIntensity={0.07} environmentRotation={[0, SKY_TURN, 0]} />
        <Road />
        <Trackside />
      </Suspense>
      <Car />

      <EffectComposer multisampling={0}>
        <N8AO halfRes aoRadius={0.9} intensity={2.2} distanceFalloff={1} />
        <Bloom mipmapBlur intensity={0.6} luminanceThreshold={0.9} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.2} darkness={0.75} />
        <SMAA />
      </EffectComposer>
    </>
  )
}
