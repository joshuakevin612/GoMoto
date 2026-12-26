// The car: a Mahindra Scorpio-N, a finer cut of the model on the Analytics stage, repainted white, with its lamps lit and
// an Indian plate. It never moves; the road does. It comes apart for the breakdown and goes back together.
import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { partName, type VehicleRisk } from '../analytics/risk'
import { APART } from '../scene/apart'
import { shaft } from '../scene/shaft'
import Callouts, { type CalloutTarget } from './Callouts'
import { glow, now } from './Highway'
import { plateTexture } from './surfaces'
import { easeInOutSine, segment } from './timeline'

const URL = `${import.meta.env.BASE_URL}models/scorpio-n.glb`
useGLTF.preload(URL)
const TYRE = 0.378
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

interface Part { id: string; node: THREE.Group; move: THREE.Vector3; delay: number; wheel?: THREE.Group }

function build(source: THREE.Object3D) {
  const scene = source.clone(true), object = new THREE.Group(), parts: Part[] = []
  scene.updateMatrixWorld(true)
  const paint = new THREE.MeshPhysicalMaterial({ color: '#d9d8d2', roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 12 }) // the black trim lies flush on the paint: let it win
  const front = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff1d6', emissiveIntensity: 5 })
  const brake = new THREE.MeshStandardMaterial({ color: '#5a0805', emissive: '#ff0f06', emissiveIntensity: 2 })
  const made = new Map<string, THREE.Material>()
  for (const child of [...scene.children]) {
    const [id, where = ''] = child.name.split('-')
    child.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const name = (m.material as THREE.Material).name
      if (name === 'primary') m.material = paint
      else if (id === 'headlights' && /front_light/.test(name)) m.material = front
      else if (id === 'tail_lights' && /breaklight|glass\.003|taillight|front_light/.test(name)) m.material = brake
      else {
        const own = made.get(name) ?? (m.material as THREE.Material).clone()
        // Pure black shows no shape at all: real black trim is a very dark grey.
        if (own instanceof THREE.MeshStandardMaterial && !own.map && !own.transparent && Math.max(own.color.r, own.color.g, own.color.b) < 0.03) { own.color.setRGB(0.022, 0.024, 0.025); own.roughness = Math.min(own.roughness, 0.55) }
        made.set(name, own)
        m.material = own
      }
      m.castShadow = !/interior|engine|tail|head|grille/.test(id)
      m.receiveShadow = true
    })
    const node = new THREE.Group(), move = new THREE.Vector3(...(APART[id] ?? [0, 0, 0]))
    if (where.endsWith('r')) move.x *= -1
    if (where.startsWith('b')) move.z *= -1
    let wheel: THREE.Group | undefined
    if (id === 'wheels') {
      const c = new THREE.Box3().setFromObject(child).getCenter(new THREE.Vector3())
      wheel = new THREE.Group()
      wheel.position.copy(c)
      child.position.sub(c)
      wheel.add(child)
      node.add(wheel)
    } else node.add(child)
    object.add(node)
    parts.push({ id, node, move, delay: 0, wheel })
  }
  // Outer panels leave first, the insides last.
  const far = Math.max(...parts.map((p) => p.move.length()))
  for (const p of parts) p.delay = 0.32 * (1 - p.move.length() / far)
  return { object, parts, front, brake }
}

/** The plates ride on the bumper and the boot, so they leave with them. */
function Plate({ on, at, back = false }: { on: THREE.Object3D; at: [number, number, number]; back?: boolean }) {
  const map = useMemo(plateTexture, [])
  useEffect(() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.112, 0.012), [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial(i === 4 ? { map, roughness: 0.4 } : { color: '#222' })))
    m.position.set(...at)
    if (back) m.rotation.y = Math.PI
    on.add(m)
    return () => { on.remove(m) }
  }, [on, map, at, back])
  return null
}
const FRONT_PLATE: [number, number, number] = [0.01, 0.5, 2.36], REAR_PLATE: [number, number, number] = [0.01, 0.93, -2.36]

/** Two beams ahead, drawn in the air when there is something in it to light, and red behind. */
function Lights() {
  const lamp = useRef<THREE.SpotLight>(null), tail = useRef<THREE.SpotLight>(null), sprites = useRef<(THREE.Sprite | null)[]>([])
  const aim = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0.3, 0.1, 30); return o }, [])
  const behindAim = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, -0.4, -7); return o }, [])
  const map = useMemo(glow, [])
  const white = useMemo(() => new THREE.SpriteMaterial({ map, color: '#ffedcf', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false }), [map])
  const red = useMemo(() => new THREE.SpriteMaterial({ map, color: '#ff2a14', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false }), [map])
  const beam = useMemo(() => new THREE.ShaderMaterial({
    ...shaft, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color('#fff0d8') } },
  }), [])
  const cone = useMemo(() => new THREE.CylinderGeometry(0.07, 1.9, 13, 40, 1, true).translate(0, -6.5, 0).rotateX(-Math.PI / 2 + 0.035), [])
  const view = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, camera }) => {
    const day = 1 - now.dawn * 0.85, apart = 1 - now.apart
    lamp.current!.intensity = 130 * day * apart
    tail.current!.intensity = (5 + 16 * now.rain) * day * apart
    beam.uniforms.uPower.value = (0.1 + 0.9 * now.fog + 0.14 * now.rain) * day * apart
    beam.uniforms.uTime.value = still ? 0 : clock.elapsedTime * 2
    // Lamps flare towards whoever they face.
    view.copy(camera.position).normalize()
    const facing = Math.max(0, view.z), behind = Math.max(0, -view.z)
    sprites.current.forEach((s, i) => {
      if (!s) return
      const f = i < 2
      s.scale.setScalar(f ? 0.5 + 0.9 * facing * (1 + 0.8 * now.fog) : 0.4 + 0.7 * behind * (1 + 0.5 * now.rain))
    })
    white.opacity = 0.75 * facing ** 2 * day * apart
    red.opacity = 0.55 * behind * day * apart
  })
  return (
    <>
      <primitive object={aim} />
      <primitive object={behindAim} />
      <spotLight ref={lamp} position={[0, 0.95, 2.45]} target={aim} color="#ffedcf" angle={0.42} penumbra={1} decay={0.8} distance={90} intensity={0} />
      {/* Pointed away from the car, or it would shine through the bodywork. */}
      <spotLight ref={tail} position={[0, 0.95, -2.42]} target={behindAim} color="#ff2a14" angle={1.15} penumbra={1} distance={12} intensity={0} />
      {[1, -1].map((s) => <mesh key={s} geometry={cone} material={beam} position={[s * 0.66, 0.86, 2.3]} renderOrder={4} />)}
      {[[0.66, 0.84, 2.2, 0], [-0.66, 0.84, 2.2, 0], [0.76, 1.08, -2.12, 1], [-0.76, 1.08, -2.12, 1]].map(([x, y, z, back], i) => (
        <sprite key={i} ref={(o) => void (sprites.current[i] = o)} position={[x, y, z]} material={back ? red : white} />
      ))}
    </>
  )
}

export default function Scorpio() {
  const { scene } = useGLTF(URL)
  const car = useMemo(() => build(scene), [scene])
  const root = useRef<THREE.Group>(null)
  const narrow = useThree((s) => s.size.width < 640)
  const [targets, setTargets] = useState<CalloutTarget[]>([])

  // The breakdown's figures are the Analytics ones, so the two can never disagree.
  useEffect(() => {
    let live = true
    fetch(`${import.meta.env.BASE_URL}analytics/risk.json`).then((r) => r.json()).then((risk) => {
      const suv = (risk.vehicles as VehicleRisk[]).find((v) => v.id === 'suv')!
      if (!live) return
      setTargets(suv.parts.slice(0, narrow ? 5 : 8).map((p) => {
        const options = car.parts.filter((x) => x.id === p.part)
        const centre = new THREE.Object3D(), part = options.find((x) => x.move.x > 0) ?? options[0]
        new THREE.Box3().setFromObject(part.node).getCenter(centre.position)
        part.node.add(centre)
        return { key: p.part, title: partName(p.part), detail: `${Math.round(p.share * 100)}%`, object: () => centre }
      }))
    }).catch(() => {}) // without the figures the car still comes apart, unlabelled
    return () => { live = false }
  }, [car, narrow])

  useFrame(({ clock }) => {
    const { apart, t, metres } = now
    for (const p of car.parts) {
      p.node.position.copy(p.move).multiplyScalar(easeInOutSine(Math.min(1, Math.max(0, (apart - p.delay) / (1 - p.delay)))) * 1.12)
      if (p.wheel) p.wheel.rotation.x = (metres / TYRE) % (Math.PI * 2)
    }
    // It floats up as it opens, so the underside has room, and rides the road a little when it moves.
    const moving = segment(t, 0.05, 0.12) * (1 - segment(t, 0.6, 0.645)) + segment(t, 0.9, 0.95)
    root.current!.position.y = apart * 0.62 + (still ? 0 : Math.sin(clock.elapsedTime * 9) * 0.0022 * moving)
    // Braking dips the nose.
    root.current!.rotation.x = 0.014 * segment(t, 0.57, 0.62) * (1 - segment(t, 0.625, 0.65)) - 0.012 * segment(t, 0.05, 0.08) * (1 - segment(t, 0.09, 0.13))
    car.brake.emissiveIntensity = 0.9 + 3.2 * segment(t, 0.565, 0.59) * (1 - segment(t, 0.655, 0.68)) - 0.4 * now.dawn
    car.front.emissiveIntensity = 5 - 3 * now.dawn
  })

  const bumper = car.parts.find((p) => p.id === 'front_bumper')!.node, boot = car.parts.find((p) => p.id === 'boot')!.node
  return (
    <group ref={root}>
      <primitive object={car.object} />
      <Plate on={bumper} at={FRONT_PLATE} />
      <Plate on={boot} at={REAR_PLATE} back />
      <Lights />
      {targets.length > 0 && <Callouts targets={targets} reveal={() => segment(now.apart, 0.72, 1)} bounds={() => car.object} />}
    </group>
  )
}
