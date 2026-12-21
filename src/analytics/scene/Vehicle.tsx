import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import * as THREE from 'three'
import { clamp01, easeInOutSine } from '../../landing/timeline'
import { danger, type VehicleRisk } from '../risk'
import { getApp, setApp, useApp } from '../store'
import { beat, boot, reducedMotion, story, warming } from '../story'
import { loadModel, trim, warm } from './models'
import { stage } from './Theatre'

type Move = [number, number, number]
/** Which way each part travels when the vehicle comes apart (metres on a 4 m car). Left is +x, the nose +z. */
const APART: Record<string, Move> = {
  roof: [0, 0.95, 0], windscreen: [0, 0.8, 0.22], rear_glass: [0, 0.78, -0.35], bonnet: [0, 0.78, 0.5], engine: [0, 0.34, 0.5],
  front_bumper: [0, 0, 0.9], grille: [0, 0.12, 0.7], headlights: [0.2, 0.2, 0.72], rear_bumper: [0, 0, -0.95], boot: [0, 0.36, -0.85], tail_lights: [0.25, 0.16, -0.98],
  fender_left: [0.85, 0, 0.3], fender_right: [-0.85, 0, 0.3], door_left: [1.05, 0, -0.1], door_right: [-1.05, 0, -0.1], side_mirrors: [0.95, 0.5, 0.35],
  wheels: [0.55, 0, 0.12], undercarriage: [0, -0.42, 0], interior: [0, 0.1, 0], shell: [0, 0.02, 0],
}
const APART_BIKE: Record<string, Move> = {
  handlebar: [0, 0.42, 0.05], headlight: [0, 0.3, 0.42], mirrors: [0.16, 0.62, 0.02], front_fork: [0, 0.1, 0.36], fuel_tank: [0, 0.42, 0], rear_cowl: [0, 0.2, -0.42],
  side_panels: [0.36, 0, -0.06], exhaust: [-0.42, -0.04, -0.1], engine: [0, 0, 0], wheels: [0, 0, 0.5], shell: [0, 0.06, -0.04],
}
/** The autorickshaw: three wheels, an open cabin, the engine under the back seat. */
const APART_AUTO: Record<string, Move> = {
  roof: [0, 0.75, -0.05], windscreen: [0, 0.5, 0.45], front_panel: [0, 0.08, 0.62], headlight: [0, 0.32, 0.7], handlebar: [0, 0.55, 0.22],
  seats: [0, 0.42, -0.1], rear_body: [0, 0.12, -0.6], engine: [0, -0.05, -0.75], tail_lights: [0.3, 0.2, -0.85], side_panels: [0, 0.22, 0], wheels: [0.42, 0, 0.3],
}
const BIKES = ['scooter', 'motorcycle', 'cruiser']
const CLAY = new THREE.Color('#6a7472')

interface Part { id: string; node: THREE.Object3D; move: THREE.Vector3; centre: THREE.Vector3; delay: number; rank: number; uMix: { value: number }; uColor: { value: THREE.Color } }
interface Built { id: string; object: THREE.Group; parts: Part[]; length: number; height: number; lift: number }

/** Where the labelled parts are right now, read by the page to place its labels. */
export const anchors: { part: string; at: THREE.Vector3 }[] = []
export const vehicleSize = { length: 1.8, height: 1.1 }

/** The original material, able to turn into flat danger-coloured paint. */
function tinted(material: THREE.Material, part: string, uMix: Part['uMix'], uColor: Part['uColor']): THREE.Material {
  const m = material.clone()
  // Pure black paint shows no shape at all: real black cars are very dark, glossy grey.
  if (m instanceof THREE.MeshStandardMaterial && !m.map && !m.transparent && !/wheels|interior|undercarriage/.test(part) && Math.max(m.color.r, m.color.g, m.color.b) < 0.03) {
    m.color.setRGB(0.028, 0.031, 0.033)
    m.roughness = 0.26
    m.metalness = 0.35
  }
  m.onBeforeCompile = (s) => {
    s.uniforms.uMix = uMix
    s.uniforms.uDanger = uColor
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uMix; uniform vec3 uDanger;')
      .replace('#include <alphatest_fragment>', `float shade = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDanger * (0.82 + 0.18 * shade), uMix);
        diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.72), uMix);
        #include <alphatest_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, uMix);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, uMix);')
  }
  m.customProgramCacheKey = () => 'danger'
  return m
}

const built = new WeakMap<THREE.Object3D, Built>()
function build(id: string, scene: THREE.Object3D, risk: VehicleRisk): Built {
  const hit = built.get(scene)
  if (hit) return hit
  scene.updateMatrixWorld(true)
  const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3())
  const bike = BIKES.includes(id), auto = id === 'auto', table = auto ? APART_AUTO : bike ? APART_BIKE : APART, scale = bike || auto ? 1 : 0.55 + 0.45 * (size.z / 4)
  const most = risk.parts[0].claims, least = risk.parts[risk.parts.length - 1].claims
  const object = new THREE.Group(), parts: Part[] = []
  for (const child of [...scene.children]) {
    const [name, where = ''] = child.name.split('-')
    const rank = risk.parts.findIndex((p) => p.part === name)
    const uMix = { value: 0 }
    const uColor = { value: rank < 0 ? CLAY.clone() : new THREE.Color(danger((risk.parts[rank].claims - least) / Math.max(1, most - least))) }
    child.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.material = Array.isArray(m.material) ? m.material.map((x) => tinted(x, name, uMix, uColor)) : tinted(m.material, name, uMix, uColor)
    })
    const centre = new THREE.Box3().setFromObject(child).getCenter(new THREE.Vector3())
    const move = new THREE.Vector3(...(table[name] ?? [0, 0, 0])).multiplyScalar(scale)
    if (where.endsWith('r')) move.x *= -1
    if (where.startsWith('b')) move.z *= -1
    const node = new THREE.Group()
    node.add(child)
    object.add(node)
    parts.push({ id: name, node, move, centre, delay: 0, rank, uMix, uColor })
  }
  // Outer panels leave first, the insides last.
  const far = Math.max(...parts.map((p) => p.move.length()))
  for (const p of parts) p.delay = 0.32 * (1 - p.move.length() / far)
  const out: Built = { id, object, parts, length: size.z, height: size.y, lift: bike ? 0.06 : auto ? 0.2 : 0.46 * scale }
  built.set(scene, out)
  return out
}

export function Vehicle() {
  const root = useRef<THREE.Group>(null), slot = useRef<THREE.Group>(null), shade = useRef<THREE.Group>(null)
  const vehicle = useApp((s) => s.vehicle), risk = useApp((s) => s.risk)
  const { gl, camera, scene } = useThree()
  const now = useRef<Built | null>(null), next = useRef<Built | null>(null)
  const shift = useRef(0) // 0 in place, towards -1 leaving, from 1 arriving
  const right = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    if (!risk) return
    let live = true
    const row = risk.vehicles.find((v) => v.id === vehicle)!, i = risk.vehicles.indexOf(row), n = risk.vehicles.length
    loadModel(`vehicles/${vehicle}.glb`).then(async (g) => {
      const b = build(vehicle, g.scene, row)
      g.userData.stage = b.object
      await warm(gl, b.object, camera, scene)
      if (!live) return
      next.current = b
      for (const d of [1, -1]) loadModel(`vehicles/${risk.vehicles[(i + d + n) % n].id}.glb`).catch(() => {})
    }).catch(() => live && setApp({ failed: 'This vehicle could not be loaded. Check your connection and try again.' }))
    return () => { live = false }
  }, [vehicle, risk, gl, camera, scene])

  useFrame(({ camera: cam }, dt) => {
    const g = root.current!, step = Math.min(dt, 0.05)
    const shown = story.screen === 'vehicles'
    g.visible = shown || warming()
    const leaving = getApp().vehicle !== getApp().shownVehicle
    if (!shown) shift.current = leaving ? -1 : 0
    else if (leaving && now.current) shift.current = Math.max(-1, Math.min(0, shift.current) - step / (reducedMotion ? 0.01 : 0.42))
    else if (shift.current > 0) shift.current = Math.max(0, shift.current - step / (reducedMotion ? 0.01 : 0.85))
    if (next.current && (shift.current === -1 || !now.current)) {
      slot.current!.clear()
      slot.current!.add(next.current.object)
      shift.current = now.current && shown ? 1 : 0
      now.current = next.current
      next.current = null
      boot.vehicle = true
      vehicleSize.length = now.current.length
      vehicleSize.height = now.current.height
      setApp({ shownVehicle: now.current.id, part: null, failed: null })
      trim(`vehicles/${now.current.id}.glb`)
    }
    const v = now.current, app = getApp()
    if (!v || !shown) return
    const apart = beat('separate'), colour = beat('colour')
    Object.assign(stage, {
      house: 1, height: v.height * (0.45 + 0.2 * apart),
      reach: Math.max(v.length / 2, 0.9) * (1 + apart * (BIKES.includes(v.id) ? 0.45 : 0.6)),
      rate: app.risk?.vehicles.find((x) => x.id === v.id)?.rate ?? 100,
    })

    // The old one drives out of shot, the new one drives in.
    const s = shift.current, out = s < 0 ? -(s * s) : 1 - Math.sqrt(1 - s * s)
    right.setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize()
    slot.current!.position.copy(right).multiplyScalar(out * app.direction * (v.length * 2.6 + 2))
    slot.current!.position.y = v.lift * apart
    shade.current!.position.set(slot.current!.position.x, 0.002, slot.current!.position.z)

    for (const p of v.parts) {
      p.node.position.copy(p.move).multiplyScalar(easeInOutSine(clamp01((apart - p.delay) / (1 - p.delay))))
      // Colour arrives from the least damaged part to the most.
      const turn = p.rank < 0 ? 0 : 0.6 * (1 - p.rank / v.parts.length)
      const on = easeInOutSine(clamp01((colour - turn) / 0.4))
      const want = p.rank < 0 ? on : on * (app.part && app.part !== p.id ? 0.14 : 1)
      p.uMix.value += (want - p.uMix.value) * (1 - Math.exp(-step / 0.07))
    }

    anchors.length = 0
    for (const p of v.parts
      .filter((q) => q.rank >= 0 && (app.part ? q.id === app.part : q.rank < 3))
      .sort((a, b) => a.rank - b.rank || b.centre.x + b.centre.z - a.centre.x - a.centre.z))
      if (!anchors.some((a) => a.part === p.id)) anchors.push({ part: p.id, at: p.centre.clone().add(p.node.position).add(slot.current!.position) })
  })

  return (
    <>
      <group ref={root}>
      <group ref={slot} />
      <group ref={shade}>
        <ContactShadows scale={11} far={2.6} blur={2.1} opacity={0.7} resolution={512} color="#050b0c" />
      </group>
      </group>
    </>
  )
}
