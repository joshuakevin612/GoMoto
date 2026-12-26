import { Environment, useScroll } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useMemo } from 'react'
import * as THREE from 'three'
import Highway from './Highway'
import Scorpio from './Scorpio'
import { LANDING } from './surfaces'
import { CAPTIONS, easeInOutSine, segment } from './timeline'

/**
 * The film, as one unbroken move round the car: every key is a place on that move. `angle` is measured from the
 * nose round the car's left side, in degrees, and only ever grows, so the camera never doubles back.
 * `look` is the height and the distance ahead it aims at; `shift` slides the picture off centre, like a shift lens,
 * to leave room for the words (fractions of the screen; + is right and up).
 */
interface Key { t: number; angle: number; r: number; y: number; look: [y: number, ahead: number]; shift: [x: number, y: number]; fov: number }
const KEYS: Key[] = [
  // Parked, lamps on, at the height of its grille.
  { t: 0, angle: 27, r: 7.4, y: 0.72, look: [0.95, 0.4], shift: [0.215, 0.03], fov: 32 },
  { t: 0.05, angle: 31, r: 7.3, y: 0.72, look: [0.95, 0.4], shift: [0.215, 0.03], fov: 32 },
  // Alongside at speed, the street lamps running over the roof.
  { t: 0.15, angle: 76, r: 7.6, y: 1.05, look: [0.95, 0.1], shift: [0.13, -0.09], fov: 34 },
  { t: 0.24, angle: 98, r: 7.4, y: 1.0, look: [0.95, -0.1], shift: [0.13, -0.09], fov: 34 },
  // Behind it in the rain, low, its tail lamps down the wet road.
  { t: 0.33, angle: 146, r: 8.6, y: 1.0, look: [1.05, 0], shift: [-0.2, 0.03], fov: 36 },
  { t: 0.42, angle: 166, r: 9.4, y: 0.8, look: [1.1, 0.8], shift: [-0.2, 0.03], fov: 38 },
  // Round the far side, and ahead of it in the fog, looking back into the beams.
  // Close in here: the median and its shrubs start 5.6 m from the car.
  { t: 0.475, angle: 262, r: 5.5, y: 1.35, look: [0.95, 0], shift: [0, 0], fov: 46 },
  { t: 0.505, angle: 303, r: 6.6, y: 1.25, look: [1.0, 0.3], shift: [0.08, 0], fov: 41 },
  { t: 0.53, angle: 331, r: 10.5, y: 1.05, look: [1.05, 0.6], shift: [0.17, 0], fov: 33 },
  { t: 0.59, angle: 340, r: 8.8, y: 0.8, look: [0.95, 0.4], shift: [0.17, 0], fov: 33 },
  // It stops under the lamp, and a crane lifts over it.
  { t: 0.66, angle: 398, r: 9.2, y: 2.6, look: [0.9, 0], shift: [0.04, 0], fov: 34 },
  { t: 0.73, angle: 418, r: 11.6, y: 4.6, look: [1.3, 0], shift: [0.08, 0.03], fov: 34 },
  { t: 0.79, angle: 428, r: 11.4, y: 4.3, look: [1.3, 0], shift: [0.08, 0.03], fov: 34 },
  // Down behind it as the morning comes, and it leaves.
  { t: 0.875, angle: 512, r: 8.4, y: 1.5, look: [1.2, 1.5], shift: [0, 0], fov: 36 },
  { t: 0.93, angle: 536, r: 10.5, y: 1.55, look: [1.7, 7], shift: [0.06, 0.02], fov: 38 },
  { t: 1, angle: 540, r: 25, y: 1.9, look: [3.0, 22], shift: [0.1, 0.04], fov: 38 },
]
const FIELDS = KEYS.map((k) => [k.angle, k.r, k.y, ...k.look, ...k.shift, k.fov])
/** Slopes that keep the move smooth through every key and never overshoot one (Fritsch and Carlson). */
const SLOPES = FIELDS[0].map((_, f) => {
  const d = KEYS.slice(1).map((k, i) => (FIELDS[i + 1][f] - FIELDS[i][f]) / (k.t - KEYS[i].t))
  return KEYS.map((_, i) => {
    if (i === 0 || i === KEYS.length - 1) return 0
    const a = d[i - 1], b = d[i]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
})
function shotAt(t: number, out: number[]) {
  let i = KEYS.findIndex((k) => t < k.t) - 1
  if (i < 0) i = t <= 0 ? 0 : KEYS.length - 2
  const h = KEYS[i + 1].t - KEYS[i].t, k = Math.min(1, Math.max(0, (t - KEYS[i].t) / h)), k2 = k * k, k3 = k2 * k
  for (let f = 0; f < out.length; f++)
    out[f] = (2 * k3 - 3 * k2 + 1) * FIELDS[i][f] + (k3 - 2 * k2 + k) * h * SLOPES[f][i] + (3 * k2 - 2 * k3) * FIELDS[i + 1][f] + (k3 - k2) * h * SLOPES[f][i + 1]
  return out
}

function CameraRig() {
  const scroll = useScroll()
  const { camera, size } = useThree()
  const s = useMemo(() => ({ shot: new Array(8).fill(0) as number[], look: new THREE.Vector3(), lean: new THREE.Vector2() }), [])
  useFrame(({ pointer }, dt) => {
    const [angle, r0, y, lookY, ahead, sx, sy, fov] = shotAt(scroll.offset, s.shot)
    const cam = camera as THREE.PerspectiveCamera, aspect = size.width / size.height, tall = aspect < 1
    // The operator's hand: the camera leans a little towards the pointer.
    s.lean.lerp(pointer, 1 - Math.exp(-dt / 0.5))
    const a = THREE.MathUtils.degToRad(angle - s.lean.x * 1.6)
    // Portrait screens stand further back so the car still fits, but never off the road into the shrubs of the
    // median or the trees: whatever is missing after that comes from a wider lens.
    const back = tall ? 1 + (1 - aspect) * 1.25 : 1, side = Math.sin(a)
    const r = Math.max(r0, Math.min(r0 * back, (side < 0 ? 5.6 : 12) / Math.max(0.05, Math.abs(side))))
    cam.position.set(Math.sin(a) * r, Math.max(0.45, y + s.lean.y * 0.1), Math.cos(a) * r)
    s.look.set(0, lookY, ahead)
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * ((r0 * back) / r)))
    cam.setViewOffset(size.width, size.height, -(tall ? 0 : sx) * size.width, (tall ? 0.1 + Math.min(0, sy) * 3.4 : sy) * size.height, size.width, size.height)
    cam.lookAt(s.look)
  })
  return null
}

/**
 * Words are lit the way the car is: a light sweeps across, and later sweeps off. `--in` and `--out` are where
 * its edge stands, read by the mask in LandingPage.tsx.
 */
function CaptionDriver() {
  const scroll = useScroll()
  useFrame(() => {
    const t = scroll.offset
    for (const [id, [inStart, inEnd, outStart, outEnd]] of Object.entries(CAPTIONS)) {
      const el = document.querySelector<HTMLElement>(`[data-caption="${id}"]`)
      if (!el) continue
      const enter = easeInOutSine(segment(t, inStart, inEnd)), leave = easeInOutSine(segment(t, outStart, outEnd)), shown = enter > 0 && leave < 1
      el.style.visibility = shown ? 'visible' : 'hidden'
      el.style.setProperty('--in', enter.toFixed(4))
      el.style.setProperty('--out', leave.toFixed(4))
      el.inert = enter < 0.6 || leave > 0.4
    }
    document.getElementById('landing-root')?.style.setProperty('--day', segment(t, 0.86, 0.96).toFixed(3))
  })
  return null
}

export default function Scene() {
  return (
    <>
      <color attach="background" args={['#0a1416']} />
      <CaptionDriver />
      <CameraRig />
      <Suspense fallback={null}>
        {/* The photographed sunset only gives the paint something to reflect; the lamps do the lighting. */}
        <Environment files={`${LANDING}light.hdr`} environmentRotation={[0, 1.6, 0]} />
        <Highway />
        <Scorpio />
      </Suspense>
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur intensity={0.7} luminanceThreshold={0.95} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.22} darkness={0.7} />
        <SMAA />
      </EffectComposer>
    </>
  )
}
