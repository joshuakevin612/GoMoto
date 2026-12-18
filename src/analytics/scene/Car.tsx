import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { BODY_LABEL, claimCount, partShare, thermal } from '../data'
import { setApp, useApp, VEHICLES } from '../store'
import { buildVehicle, type Part, type Vehicle } from './vehicle'
import { rig } from './weather'
import { softTexture } from './Humanoid'

export const carState = { split: 0 }

/**
 * Piece 2: car x weather. A rotating vehicle that splits apart into parts, each coloured by its share of
 * claim cost (thermal map). Damaged parts misbehave in proportion to that share, even while floating.
 */
export function CarPiece() {
  const data = useApp((a) => a.data)!
  const bodyIdx = useApp((a) => a.body)
  const splitOn = useApp((a) => a.split)
  const sky = useApp((a) => a.sky)
  const tod = useApp((a) => a.tod)
  const mode = useApp((a) => a.mode)
  const body = VEHICLES[bodyIdx]

  const turn = useRef<THREE.Group>(null)
  const vehicle = useMemo<Vehicle>(() => buildVehicle(body), [body])
  const stateRef = useRef({ spin: 0.5, split: 0, t: 0, jolt: 0, stallT: 0, nextStall: 3, drag: 0, labelEls: new Map<string, HTMLDivElement>() })
  const smokeRef = useRef<{ pts: THREE.Points; p: Float32Array } | null>(null)
  const smokeGeo = useMemo(() => {
    const N = 90, g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    return { g, p: new Float32Array(N * 4) }
  }, [])
  const { camera } = useThree()

  const shares = useMemo(() => partShare(data.agg, body, sky, tod), [data, body, sky, tod])
  // Apply claim shares to the parts whenever the vehicle or the selection changes.
  useEffect(() => {
    const max = Math.max(1e-9, ...Object.values(shares.share))
    for (const p of vehicle.parts.values()) { p.share = shares.share[p.id] ?? 0; p.heat = p.share / max }
  }, [vehicle, shares])

  useEffect(() => { for (let i = 0; i < smokeGeo.p.length / 4; i++) { smokeGeo.p[i * 4 + 3] = i / (smokeGeo.p.length / 4); smokeGeo.p[i * 4 + 1] = -50 } }, [smokeGeo])

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), S = stateRef.current
    if (mode !== 'car') return
    S.t += dt
    S.spin += dt * 0.12
    if (turn.current) turn.current.rotation.y = S.spin
    S.split = THREE.MathUtils.clamp(S.split + (splitOn ? 1 : -1) * dt * 1.1, 0, 1)
    carState.split = S.split
    const ease = S.split * S.split * (3 - 2 * S.split)

    const cond = sky !== 'clear' || tod !== 'day'
    const wet = sky === 'rain' || sky === 'flood' || sky === 'hail'
    const night = tod !== 'day' || sky === 'fog' || wet
    const scale = cond ? 1 : 0.45
    const dmg = (id: string) => (vehicle.parts.get(id)?.heat ?? 0) * scale
    const t = S.t

    const engineDmg = dmg('engine')
    const floodDmg = sky === 'flood' ? Math.max(dmg('undercarriage') / scale, engineDmg) : 0
    let stalled = false
    if (floodDmg > 0.35) {
      S.nextStall -= dt
      if (S.nextStall < 0) { S.stallT = 0.7 + Math.random() * 1.1; S.nextStall = 1.5 + Math.random() * 2.5 }
      stalled = S.stallT > 0; S.stallT -= dt
    }
    S.jolt = Math.max(0, S.jolt - dt * 4)
    if (!stalled && engineDmg > 0.3 && Math.random() < dt * engineDmg * 1.6) S.jolt = 1
    const shake = stalled ? 0.0004 : 0.0022 + 0.006 * engineDmg + 0.012 * S.jolt * engineDmg
    const n = (x: number, y: number) => Math.sin(x * 12.9898 + y * 78.233) * 0.5 + Math.sin(x * 4.1 + y) * 0.5
    const rev = n(t * (14 + engineDmg * 10), 3) * 0.5
    vehicle.root.position.set(rev * shake * 0.6, n(t * 25, 7) * shake, 0)
    vehicle.root.rotation.set(rev * shake * 60 * DEG, 0, rev * shake * 40 * DEG)

    const rat = (d: number, deg: number) => (d < 0.15 ? new THREE.Vector3() : new THREE.Vector3(n(t * 30, 1), n(t * 27, 2), n(t * 33, 3)).multiplyScalar(deg * d * DEG * 2))
    for (const p of vehicle.parts.values()) {
      const d = dmg(p.id)
      const off = p.explode.clone().multiplyScalar(ease)
      let rx = 0, ry = 0, rz = 0
      switch (p.id) {
        case 'front_bumper': case 'rear_bumper': { const r = rat(d, 2.2); rx = -7 * d * DEG + r.x; ry = r.y; rz = r.z; off.y -= 0.05 * d; break }
        case 'door_left': case 'door_right': case 'fender_left': case 'fender_right': case 'boot': case 'bonnet': { const r = rat(d, 0.5); rx = r.x; ry = r.y; rz = r.z; break }
        case 'side_mirrors': rz = 25 * d * DEG; break
      }
      p.g.position.copy(p.home).add(off)
      if (d > 0.2) p.g.position.add(new THREE.Vector3(n(t * 40, 1), n(t * 40, 2), n(t * 40, 3)).multiplyScalar(0.002 * d))
      p.g.rotation.set(rx, ry, rz)
      applyHeat(p, ease)
    }

    // Lights: headlamps on at night/bad weather; damaged ones flicker or die.
    const flick = (d: number, seed: number) => {
      if (stalled) return 0.2 + 0.8 * Math.abs(n(t * 15, seed))
      if (d < 0.3) return 1
      if (d > 0.85) return Math.abs(n(t * 9, seed)) > 0.6 ? 0.6 : 0.04
      return Math.abs(n(t * 12, seed)) > d * 0.8 ? 1 : 0.1
    }
    const hlD = Math.max(dmg('headlights'), dmg('headlight')), tlD = dmg('tail_lights')
    vehicle.headlamps.forEach((l, i) => { l.intensity = night ? 90 * flick(hlD, i * 5.1) : 0; l.rotation.x = 0 })
    const hp = vehicle.parts.get('headlights') ?? vehicle.parts.get('headlight')
    if (hp && hp.mats[0]) hp.mats[0].m.emissiveIntensity = (night ? 3.2 : 0.6) * flick(hlD, 0) * (ease < 0.01 ? 1 : 1)
    const tp = vehicle.parts.get('tail_lights')
    if (tp && tp.mats[0] && ease < 0.01) tp.mats[0].m.emissiveIntensity = (night ? 2.4 : 0.5) * flick(tlD, 9)
    if (vehicle.dome) vehicle.dome.intensity = night ? 1.6 : 0.3

    // Wipers sweep in wet weather; a cracked screen makes them scrape.
    const wsD = dmg('windscreen')
    vehicle.wipers.forEach((w, i) => {
      const a = wet ? Math.abs(Math.sin(t * (wsD > 0.5 ? 3.2 + Math.abs(n(t * 5, i)) : 2.1))) * 70 : 0
      w.rotation.y = (a - 35) * DEG
    })
    vehicle.cracks.visible = wsD > 0.4
    for (const d of vehicle.dents) d.m.visible = sky === 'hail' && d.idx < Math.round((vehicle.parts.get(d.part)?.heat ?? 0) * 14)

    // Exhaust smoke (world space): darker when the engine is hurt, none while stalled.
    const smoke = smokeRef.current
    if (smoke) {
      const pos = smoke.pts.geometry.getAttribute('position') as THREE.BufferAttribute, a = pos.array as Float32Array, p = smoke.p
      const tip = new THREE.Vector3(); vehicle.exhaust.getWorldPosition(tip)
      const rate = stalled ? 0 : 0.35 + engineDmg * 0.65
      for (let i = 0; i < p.length / 4; i++) {
        p[i * 4 + 3] += dt / 2.6
        if (p[i * 4 + 3] > 1) { p[i * 4 + 3] = 0; if (Math.random() < rate) { p[i * 4] = tip.x; p[i * 4 + 1] = tip.y; p[i * 4 + 2] = tip.z } else { p[i * 4] = 0; p[i * 4 + 1] = -50; p[i * 4 + 2] = 0 } }
        p[i * 4 + 1] += (0.25 + 0.1 * (1 - p[i * 4 + 3])) * dt
        p[i * 4] += Math.sin(t + i) * 0.05 * dt; p[i * 4 + 2] -= (0.3 + 1.2 * (S.jolt > 0.1 ? 1 : 0)) * dt * 0.8
        a[i * 3] = p[i * 4]; a[i * 3 + 1] = p[i * 4 + 1]; a[i * 3 + 2] = p[i * 4 + 2]
      }
      pos.needsUpdate = true
      const m = smoke.pts.material as THREE.PointsMaterial
      m.color.lerpColors(new THREE.Color(0xd5d8de), new THREE.Color(0x151515), engineDmg)
      m.size = 0.34 + 0.15 * engineDmg
    }

    // Part labels (only meaningful once split apart).
    const box = new THREE.Box3(), c = new THREE.Vector3()
    const w = state.size.width, h = state.size.height
    for (const p of vehicle.parts.values()) {
      const el = S.labelEls.get(p.id); if (!el) continue
      if (S.split < 0.85 || p.share < 0.05) { el.style.display = 'none'; continue }
      box.setFromObject(p.g); box.getCenter(c); c.project(camera)
      if (c.z > 1) { el.style.display = 'none'; continue }
      el.style.display = 'block'
      el.style.transform = `translate(${(c.x * 0.5 + 0.5) * w}px, ${(-c.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`
    }
  })

  const labels = [...vehicle.parts.values()]
  return (
    <group visible={mode === 'car'}>
      <group ref={turn}><primitive object={vehicle.root} /></group>
      <points ref={(r) => { if (r) smokeRef.current = { pts: r as unknown as THREE.Points, p: smokeGeo.p } }} geometry={smokeGeo.g} frustumCulled={false}>
        <pointsMaterial map={softTexture()} size={0.34} transparent opacity={0.4} depthWrite={false} color="#d5d8de" sizeAttenuation />
      </points>
      <spotLight position={[2.5, 8, 3]} angle={0.55} penumbra={0.8} intensity={260} castShadow shadow-mapSize={[1024, 1024]} />
      {mode === 'car' && (
        <Html fullscreen style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          {labels.map((p) => (
            <div key={vehicle.body + p.id} ref={(el) => { if (el) stateRef.current.labelEls.set(p.id, el); else stateRef.current.labelEls.delete(p.id) }}
              style={{ position: 'absolute', left: 0, top: 0, display: 'none', whiteSpace: 'nowrap', font: '600 12px/1.2 system-ui', color: '#fff', textShadow: '0 1px 3px #000', padding: '2px 6px', background: 'rgba(8,8,12,0.55)', borderRadius: 4 }}>
              {p.id.replace(/_/g, ' ')} <b style={{ color: `rgb(${thermal(p.heat).map((v) => Math.round(v * 255)).join(',')})` }}>{Math.round(p.share * 100)}%</b>
            </div>
          ))}
        </Html>
      )}
    </group>
  )
}

const DEG = Math.PI / 180

function applyHeat(p: Part, x: number) {
  const th = thermal(p.heat)
  for (const e of p.mats) {
    const target = new THREE.Color(th[0] * 0.8, th[1] * 0.8, th[2] * 0.8)
    e.m.color.copy(e.base).lerp(target, x)
    if (x > 0.01) { e.m.emissive.copy(e.emissive).lerp(new THREE.Color(th[0], th[1], th[2]), x); e.m.emissiveIntensity = e.emissiveIntensity + (0.9 - e.emissiveIntensity) * x }
    else { e.m.emissive.copy(e.emissive); e.m.emissiveIntensity = e.emissiveIntensity }
    if (e.m.transparent) e.m.opacity = e.opacity + (0.9 - e.opacity) * x
  }
}

/** Summary line for the car piece. */
export function carCaption(a: Parameters<typeof partShare>[0], body: string, sky: Parameters<typeof partShare>[2], tod: Parameters<typeof partShare>[3]) {
  const ps = partShare(a, body, sky, tod)
  const top = Object.entries(ps.share).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k.replace(/_/g, ' ')} ${Math.round(v * 100)}%`).join(', ')
  return { claims: claimCount(a, body, sky, tod), top, widened: ps.widened, label: BODY_LABEL[body] ?? body }
}
void setApp
