import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { BANDS, modelOf, type PersonRisk } from '../risk'
import { getApp, setApp, useApp } from '../store'
import { boot, reducedMotion, story, warming } from '../story'
import { loadModel, trim, warm } from './models'
import { stage } from './Theatre'

interface OnStage { id: string; mixer: THREE.AnimationMixer | null; object: THREE.Object3D }

const pathOf = (p: PersonRisk) => `people/${modelOf(p)}.glb`

/** The person on stage. The light itself belongs to the Theatre. */
export function Person() {
  const root = useRef<THREE.Group>(null), slot = useRef<THREE.Group>(null)
  const person = useApp((s) => s.person), risk = useApp((s) => s.risk)
  const { gl, camera, scene } = useThree()
  const now = useRef<OnStage | null>(null), next = useRef<OnStage | null>(null)
  const house = useRef(1) // drops to 0 while people change places

  useEffect(() => {
    if (!risk) return
    const row = risk.people.find((p) => p.id === person)!, age = BANDS.indexOf(row.band)
    let live = true
    loadModel(pathOf(row)).then(async (g) => {
      const object = g.scene
      object.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false }
      })
      // Some people breathe and shift their weight; the rest stand still.
      let mixer: THREE.AnimationMixer | null = null
      if (g.animations[0]) {
        mixer = new THREE.AnimationMixer(object)
        mixer.clipAction(g.animations[0]).play()
        mixer.timeScale = reducedMotion ? 0 : 0.7
        mixer.update(0.4)
      }
      await warm(gl, object, camera, scene)
      if (!live) return
      next.current = { id: person, mixer, object }
      // The neighbours the arrows lead to.
      for (const d of [1, -1]) {
        const p = risk.people.find((x) => x.gender === row.gender && x.band === BANDS[(age + d + BANDS.length) % BANDS.length])
        if (p) loadModel(pathOf(p)).catch(() => {})
      }
    }).catch(() => live && setApp({ failed: 'This person could not be loaded. Check your connection and try again.' }))
    return () => { live = false }
  }, [person, risk, gl, camera, scene])

  useFrame((_, dt) => {
    const app = getApp(), step = Math.min(dt, 0.05)
    const shown = story.screen === 'people'
    root.current!.visible = shown || warming()

    // Changing places happens in the dark.
    const leaving = app.person !== app.shownPerson
    house.current = THREE.MathUtils.clamp(house.current + (leaving ? -step / 0.22 : step / 0.55), 0, 1)
    if (next.current && (house.current === 0 || !now.current || !shown)) {
      slot.current!.clear()
      slot.current!.add(next.current.object)
      now.current = next.current
      next.current = null
      boot.person = true
      setApp({ shownPerson: now.current.id, failed: null })
      trim(pathOf(app.risk!.people.find((p) => p.id === now.current!.id)!))
    }
    if (!shown) return
    Object.assign(stage, { house: house.current, reach: 0.6, height: 1, rate: app.risk?.people.find((p) => p.id === app.shownPerson)?.rate ?? 100 })
    now.current?.mixer?.update(step)
  })

  return (
    <group ref={root}>
      <group ref={slot} rotation={[0, 0.1, 0]} />
    </group>
  )
}
