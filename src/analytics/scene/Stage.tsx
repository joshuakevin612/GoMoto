import { useEffect, useMemo } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { lerp } from '../../landing/timeline'
import { getApp, setApp } from '../store'
import { advance, beat, boot, reducedMotion, story, warming } from '../story'
import { Person } from './Person'
import { mapView, Relief, sunk } from './Relief'
import { Terrain } from './Terrain'
import { stage, Theatre } from './Theatre'
import { anchors, Vehicle, vehicleSize } from './Vehicle'

const NIGHT = new THREE.Color('#0a1416'), HALL = new THREE.Color('#060d0f')

export type Project = (v: THREE.Vector3) => { x: number; y: number }
/** What the page needs each frame to place its words and labels. */
export interface FrameInfo { project: Project; anchors: typeof anchors; spot: THREE.Vector3 }

/** Runs first each frame: moves the story on, then the camera and the light in the room. */
function Director({ onFrame }: { onFrame: (f: FrameInfo) => void }) {
  const { scene, size } = useThree()
  const haze = useMemo(() => new THREE.Fog(HALL, 5.5, 12), [])
  const own = useMemo(() => ({ look: new THREE.Vector3(), v: new THREE.Vector3(), room: new THREE.Color(), length: 1.8, height: 1.1 }), [])
  useEffect(() => {
    scene.background = own.room
    scene.fog = haze
  }, [scene, own, haze])

  useFrame(({ camera, clock }, dt) => {
    advance(Math.min(dt, 0.05))
    const cam = camera as THREE.PerspectiveCamera, screen = story.screen, { width: w, height: h } = size, aspect = w / h
    own.room.copy(screen === 'states' || screen === 'matrix' ? NIGHT : HALL)
    // Painted cars need a little of the room's light to show their shape; people stand in the spotlight alone.
    scene.environmentIntensity = screen === 'people' ? 0.035 : screen === 'vehicles' ? 0.03 + 0.32 * stage.on : 0.12
    if (!getApp().ready) {
      if (warming()) boot.frames--
      boot.waited += dt
      // A screen that fails to load should not hold up the others.
      if (boot.frames === 0 || (boot.waited > 12 && boot.person)) setApp({ ready: true })
    }
    haze.near = 900 // only the theatre has haze; its floor melts into the dark
    haze.far = 1000
    let dx = 0, dy = 0 // how far the picture sits from the centre, as a share of the screen

    if (screen === 'people') {
      // A slow walk towards the stage.
      const k = beat('strike')
      cam.position.set(lerp(0.5, 0.12, k), lerp(1.15, 1.3, k), lerp(5.5, 4.5, k) * Math.max(1, 0.9 / aspect))
      own.look.set(0, 0.95, 0)
      haze.near = cam.position.z + 1
      haze.far = cam.position.z + 7
      dy = aspect < 0.9 ? 0.16 : 0.035
    } else if (screen === 'vehicles') {
      const ease = 1 - Math.exp(-dt / 0.25), apart = beat('separate')
      own.length += (vehicleSize.length - own.length) * ease
      own.height += (vehicleSize.height - own.height) * ease
      const turn = lerp(0.62, 0.92, beat('carStrike')) + apart * 0.16
      // Small vehicles are framed looser, so their parts have room to fly and the heading stays clear.
      const r = (own.length * 1.42 + own.height * 1.1 + apart * (0.8 + own.length * 0.72 + Math.max(0, own.height / own.length - 0.3) * 4)) * Math.max(1, 1.45 / aspect) * (aspect < 0.9 ? 0.92 : own.length < 3 ? 1.32 : 1.12)
      cam.position.set(Math.sin(turn) * r, own.height * lerp(0.95, 1.25, apart) + r * 0.16, Math.cos(turn) * r)
      own.look.set(0, own.height * lerp(0.46, 0.62, apart), 0)
      haze.near = r + 1.5
      haze.far = r + 9
      dx = aspect > 1.1 ? -0.1 * beat('colour') : 0
      dy = aspect < 0.9 ? 0.14 : -0.02
    } else if (screen === 'matrix') {
      // Standing a little to the left and above, so the high ground at the back never hides the low ground in front.
      const sway = reducedMotion ? 0 : Math.sin(clock.elapsedTime * 0.13) * 0.025, turn = -0.1 + sway, tilt = aspect < 0.9 ? 0.72 : 0.6
      const r = 21.5 * Math.max(1, 1.6 / aspect) * (aspect < 0.9 ? 0.42 : 1)
      own.look.set(0, 0.55, 0)
      cam.position.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)).multiplyScalar(r).add(own.look)
      dx = aspect > 1.1 ? 0.168 : 0
      dy = aspect < 0.9 ? 0 : -0.035
    } else {
      // Looking down into the pits: the deeper they sink, the more the camera leans over them.
      const k = sunk(), sway = reducedMotion ? 0 : Math.sin(clock.elapsedTime * 0.12) * 0.05
      const turn = mapView.turn + sway + (1 - k) * 0.35, tilt = 0.86 + mapView.tilt + (1 - k) * 0.2
      const r = lerp(20, 17.4, k) * mapView.zoom * Math.max(1, 1.3 / aspect)
      own.look.copy(mapView.focus)
      cam.position.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)).multiplyScalar(r).add(own.look)
      dx = aspect > 1.1 ? -0.19 : 0
      dy = aspect < 0.9 ? 0.2 : -0.01
    }
    cam.setViewOffset(w, h, -dx * w, dy * h, w, h)
    cam.lookAt(own.look)
    cam.updateMatrixWorld()
    onFrame({
      anchors, spot: mapView.spot,
      project: (p) => { own.v.copy(p).project(cam); return { x: ((own.v.x + 1) / 2) * w, y: ((1 - own.v.y) / 2) * h } },
    })
  }, -1)
  return null
}

export default function Stage({ onFrame }: { onFrame: (f: FrameInfo) => void }) {
  return (
    <Canvas
      shadows="percentage" dpr={[1, 1.75]} camera={{ fov: 30, near: 0.1, far: 80, position: [0.5, 1.15, 5.5] }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
    >
      <Director onFrame={onFrame} />
      <Person />
      <Vehicle />
      <Theatre />
      <Relief />
      <Terrain />
      {/* A photographer's studio: one big overhead softbox, two strips, a low bounce. */}
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#8d928e']} />
        <Lightformer form="rect" intensity={3.6} position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 5, 1]} color="#fffaf2" />
        <Lightformer form="rect" intensity={2.6} position={[6, 2.4, 1]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 1.5, 1]} />
        <Lightformer form="rect" intensity={1.7} position={[-6, 2, -2]} rotation={[0, Math.PI / 2, 0]} scale={[8, 1.2, 1]} color="#eaf2f4" />
        <Lightformer form="rect" intensity={0.5} position={[0, -4, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[12, 12, 1]} color="#cfd4cf" />
      </Environment>
    </Canvas>
  )
}
