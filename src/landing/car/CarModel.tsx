import { useGLTF, useScroll } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { phasesAt } from '../timeline'
import { TRACK_LENGTH, U_START, U_STOP } from '../track'
import { MODEL } from './modelConfig'
import Callouts, { type CalloutTarget } from './Callouts'
import { PARTS, type PartId } from './parts'

interface Mover {
  obj: THREE.Object3D
  basePos: THREE.Vector3
  baseQuat: THREE.Quaternion
  /** Explode offset, in the object's parent space. */
  delta: THREE.Vector3
  /** Wheels only: hub centre and axle axis in parent space, plus radius in metres. */
  wheel?: { pivot: THREE.Vector3; axis: THREE.Vector3; radius: number }
}

const WHEELS = new Set<PartId>(['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'])
const PART_IDS = Object.keys(PARTS) as PartId[]
/** Add ?parts to the URL to colour the model by part (for checking the split). */
const DEBUG_PARTS = new URLSearchParams(location.search).has('parts')

function partFor(obj: THREE.Object3D, centre: THREE.Vector3): PartId {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.name in PARTS) return o.name as PartId
  }
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    const name = o.name.toLowerCase()
    for (const [hint, id] of Object.entries(MODEL.nameOverrides)) {
      if (name.includes(hint.toLowerCase())) return id
    }
  }
  let best: PartId = 'monocoque'
  let bestD = Infinity
  const a = new THREE.Vector3()
  for (const id of PART_IDS) {
    const d = a.fromArray(PARTS[id].position).distanceToSquared(centre)
    if (d < bestD) {
      bestD = d
      best = id
    }
  }
  return best
}

const q = new THREE.Quaternion()
const v = new THREE.Vector3()

/** Realistic GLB car, normalised to the car frame (nose +X, ground y = 0) and split into parts. */
export default function CarModel() {
  const { scene } = useGLTF(MODEL.url)
  const scroll = useScroll()
  const labelGroups = useRef<Partial<Record<PartId, THREE.Group>>>({})

  const { wrapper, movers, anchors } = useMemo(() => {
    const model = scene.clone(true)
    model.rotation.y = MODEL.rotationY
    model.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const centre = box.getCenter(new THREE.Vector3())
    const s = MODEL.length / Math.max(size.x, 1e-6)

    const wrapper = new THREE.Group()
    wrapper.add(model)
    wrapper.scale.setScalar(s)
    wrapper.position.set(-centre.x * s, -box.min.y * s, -centre.z * s)
    wrapper.updateMatrixWorld(true)

    // Pass 1: which part each mesh belongs to, and each part's bounding box.
    const found: { mesh: THREE.Mesh; id: PartId; centre: THREE.Vector3 }[] = []
    const partBox: Partial<Record<PartId, THREE.Box3>> = {}
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      // Always drawn, so every part reaches the GPU during the warm-up in Car.tsx.
      mesh.frustumCulled = false
      const b = new THREE.Box3().setFromObject(mesh)
      const centre = b.getCenter(new THREE.Vector3())
      const id = partFor(mesh, centre)
      found.push({ mesh, id, centre })
      ;(partBox[id] ??= new THREE.Box3()).union(b)
    })

    // Pass 2: explode offsets (and wheel hubs) in each mesh's parent space.
    const movers: Mover[] = []
    for (const { mesh, id, centre } of found) {
      const parent = mesh.parent!
      const delta = new THREE.Vector3(...PARTS[id].explode)
      const p0 = parent.worldToLocal(centre.clone())
      const p1 = parent.worldToLocal(centre.clone().add(delta))
      const m: Mover = {
        obj: mesh,
        basePos: mesh.position.clone(),
        baseQuat: mesh.quaternion.clone(),
        delta: p1.clone().sub(p0),
      }
      if (WHEELS.has(id)) {
        const box = partBox[id]!
        const hub = box.getCenter(new THREE.Vector3())
        const radius = box.getSize(new THREE.Vector3()).y / 2
        const pivot = parent.worldToLocal(hub.clone())
        const axisEnd = parent.worldToLocal(hub.clone().add(new THREE.Vector3(0, 0, 1)))
        m.wheel = { pivot, axis: axisEnd.sub(pivot).normalize(), radius }
      }
      if (DEBUG_PARTS) {
        mesh.material = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL((PART_IDS.indexOf(id) * 0.618) % 1, 0.75, 0.5) })
      }
      movers.push(m)
    }

    // Leader lines touch the middle of the meshes that make up each part.
    const anchors = PART_IDS.filter((id) => PARTS[id].label && partBox[id]).map((id) => ({
      id,
      at: partBox[id]!.getCenter(new THREE.Vector3()),
    }))
    return { wrapper, movers, anchors }
  }, [scene])

  useFrame(() => {
    const { drive, explode } = phasesAt(scroll.offset)
    const travelled = drive * (U_STOP - U_START) * TRACK_LENGTH

    for (const m of movers) {
      m.obj.position.copy(m.basePos)
      m.obj.quaternion.copy(m.baseQuat)
      if (m.wheel) {
        // Roll about the axle: rotate the mesh around the hub pivot.
        q.setFromAxisAngle(m.wheel.axis, -travelled / m.wheel.radius)
        v.copy(m.obj.position).sub(m.wheel.pivot).applyQuaternion(q).add(m.wheel.pivot)
        m.obj.position.copy(v)
        m.obj.quaternion.premultiply(q)
      }
      m.obj.position.addScaledVector(m.delta, explode)
    }

    for (const { id, at } of anchors) {
      const g = labelGroups.current[id]
      if (!g) continue
      const e = PARTS[id].explode
      g.position.set(at.x + e[0] * explode, at.y + e[1] * explode, at.z + e[2] * explode)
    }
  })

  const targets = useMemo<CalloutTarget[]>(
    () =>
      anchors.map(({ id }) => ({
        key: id,
        title: PARTS[id].label!.title,
        detail: PARTS[id].label!.detail,
        object: () => labelGroups.current[id],
      })),
    [anchors],
  )

  return (
    <>
      <primitive object={wrapper} />
      {anchors.map(({ id }) => (
        <group key={id} ref={(g) => void (g && (labelGroups.current[id] = g))} />
      ))}
      <Callouts targets={targets} bounds={() => wrapper} reveal={() => {
          // The labels live in a flat layer that cannot shrink with the scene,
          // so they fade out as soon as the camera starts to pull away.
          const { explode, pullBack } = phasesAt(scroll.offset)
          return Math.max(0, (explode - 0.6) / 0.4) * Math.max(0, 1 - pullBack * 4)
        }} />
    </>
  )
}
