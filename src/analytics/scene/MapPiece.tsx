import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { stateLevel } from '../data'
import { setApp, useApp } from '../store'
import { softTexture } from './Humanoid'
import { reducedMotion, rig } from './weather'

const K = 0.3          // world units per degree
const WALL = 1.1       // reservoir height = 100% loss ratio
const project = (lon: number, lat: number): [number, number] => [(lon - 82) * Math.cos(22 * Math.PI / 180) * K, (lat - 22) * K]

const CITIES: [string, string, number, number][] = [
  ['Mumbai', 'Maharashtra', 72.88, 19.07], ['Pune', 'Maharashtra', 73.86, 18.52], ['Nagpur', 'Maharashtra', 79.09, 21.15], ['Delhi', 'Delhi', 77.21, 28.61],
  ['Gurugram', 'Haryana', 77.03, 28.46], ['Noida', 'Uttar Pradesh', 77.39, 28.54], ['Chennai', 'Tamil Nadu', 80.27, 13.08], ['Coimbatore', 'Tamil Nadu', 76.96, 11],
  ['Madurai', 'Tamil Nadu', 78.12, 9.92], ['Bengaluru', 'Karnataka', 77.59, 12.97], ['Mysuru', 'Karnataka', 76.64, 12.3], ['Hyderabad', 'Telangana', 78.48, 17.38],
  ['Kolkata', 'West Bengal', 88.36, 22.57], ['Ahmedabad', 'Gujarat', 72.57, 23.02], ['Surat', 'Gujarat', 72.83, 21.17], ['Jaipur', 'Rajasthan', 75.79, 26.91],
  ['Lucknow', 'Uttar Pradesh', 80.95, 26.85], ['Kanpur', 'Uttar Pradesh', 80.35, 26.45], ['Patna', 'Bihar', 85.14, 25.59], ['Indore', 'Madhya Pradesh', 75.86, 22.72],
  ['Kochi', 'Kerala', 76.27, 9.93], ['Thiruvananthapuram', 'Kerala', 76.94, 8.52], ['Chandigarh', 'Chandigarh', 76.78, 30.73], ['Ludhiana', 'Punjab', 75.85, 30.9],
  ['Guwahati', 'Assam', 91.74, 26.14], ['Bhubaneswar', 'Odisha', 85.82, 20.3], ['Visakhapatnam', 'Andhra Pradesh', 83.22, 17.69], ['Vijayawada', 'Andhra Pradesh', 80.65, 16.51],
]
// Where the monsoon cloud mass sits each month: creeps up from Kerala in June, covers the north by August, retreats and hits Tamil Nadu in Oct-Dec.
const CLOUD_PATH: [number, number][] = [[-1, -3], [0, -2.5], [0, -1], [-0.5, 1], [-1, 3], [-2.2, 3.4], [-1.4, 2], [0.4, 0], [1.2, -1.4], [0.2, 2.4], [1.4, 3.2], [1.6, 2.2]]
const COVER = [0.15, 0.1, 0.12, 0.2, 0.4, 0.8, 1, 1, 0.9, 0.6, 0.5, 0.3]
const NCLOUD = reducedMotion ? 50 : 110

function ringShape(pts: number[], scale = 1, cx = 0, cy = 0): THREE.Shape {
  const sh = new THREE.Shape()
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    let [x, y] = project(pts[2 * i], pts[2 * i + 1])
    x = cx + (x - cx) * scale; y = cy + (y - cy) * scale
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y)
  }
  return sh
}

function ringCentre(pts: number[]): [number, number] {
  let sx = 0, sy = 0; const n = pts.length / 2
  for (let i = 0; i < n; i++) { const [x, y] = project(pts[2 * i], pts[2 * i + 1]); sx += x; sy += y }
  return [sx / n, sy / n]
}

function extrude(shapes: THREE.Shape[], depth: number): THREE.BufferGeometry {
  const gs = shapes.map((s) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g })
  const m = mergeGeometries(gs, false)
  gs.forEach((g) => g.dispose())
  return m ?? new THREE.BufferGeometry()
}

interface StateMesh { name: string; hasData: boolean; land: THREE.Mesh; wall?: THREE.Mesh; water?: THREE.Mesh; puddle?: THREE.Mesh; level: number; target: number; cen: [number, number] }

/**
 * Piece 3: state reservoirs under a living sky. Every state is a glass reservoir shaped like the state, filled
 * with water in proportion to claims paid against premium. Above 100% it overflows. Monsoon clouds travel across
 * the months; at night the cities glow with night-time claims.
 */
export function MapPiece() {
  const data = useApp((a) => a.data)!
  const sky = useApp((a) => a.sky)
  const tod = useApp((a) => a.tod)
  const month = useApp((a) => a.month)
  const allYear = useApp((a) => a.allYear)
  const autoplay = useApp((a) => a.autoplay)
  const selected = useApp((a) => a.state)
  const mode = useApp((a) => a.mode)

  const root = useRef<THREE.Group>(null)
  const cloudGroup = useRef<THREE.Group>(null)
  const sun = useRef<THREE.Mesh>(null)
  const rainLines = useRef<THREE.LineSegments>(null)
  const S = useRef({ auto: 0, cc: new THREE.Vector3(), cover: 0, drops: null as null | { p: Float32Array; sp: Float32Array } })
  const labelRefs = useRef(new Map<string, HTMLDivElement>())

  const landMat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x33403b, roughness: 0.6 }), [])
  const dimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x1f2322, roughness: 0.7 }), [])
  const wallMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: 0x9fc4e6, roughness: 0.05, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }), [])

  const states = useMemo<StateMesh[]>(() => data.geo.map((g) => {
    const hasData = (data.agg.premium[g.name] ?? 0) > 0
    const rings = g.rings
    const land = new THREE.Mesh(extrude(rings.map((r) => ringShape(r)), 0.06), hasData ? landMat.clone() : dimMat)
    land.receiveShadow = true; land.userData.state = g.name
    const out: StateMesh = { name: g.name, hasData, land, level: 0, target: 0, cen: project(g.centroid[0], g.centroid[1]) }
    if (hasData) {
      const walls = rings.map((r) => { const [cx, cy] = ringCentre(r); const sh = ringShape(r); const hole = ringShape(r, 0.985, cx, cy); sh.holes.push(new THREE.Path(hole.getPoints())); return sh })
      out.wall = new THREE.Mesh(extrude(walls, WALL), wallMat); out.wall.position.y = 0.06; out.wall.renderOrder = 3
      const wm = new THREE.MeshStandardMaterial({ color: 0x0b5f94, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.92, emissive: 0x000000 })
      out.water = new THREE.Mesh(extrude(rings.map((r) => { const [cx, cy] = ringCentre(r); return ringShape(r, 0.975, cx, cy) }), 1), wm)
      out.water.position.y = 0.06; out.water.scale.y = 0.001; out.water.renderOrder = 2
      const pm = new THREE.MeshStandardMaterial({ color: 0x7a0c08, roughness: 0.35, emissive: 0xe0140a, emissiveIntensity: 0 })
      out.puddle = new THREE.Mesh(extrude(rings.map((r) => { const [cx, cy] = ringCentre(r); return ringShape(r, 1.14, cx, cy) }), 0.02), pm)
      out.puddle.position.y = 0.062; out.puddle.visible = false
    }
    return out
  }), [data, landMat, dimMat, wallMat])

  const targets = useMemo(() => {
    const m = allYear ? -1 : month
    const t: Record<string, number> = {}
    for (const s of states) if (s.hasData) t[s.name] = stateLevel(data.agg, s.name, m, sky, tod)
    return t
  }, [states, data, month, allYear, sky, tod])

  useEffect(() => { for (const s of states) s.target = targets[s.name] ?? 0 }, [states, targets])

  // Cities glow with night-time claims once it is dark.
  const cityNight = useMemo(() => {
    const m = allYear ? -1 : month
    const vals = CITIES.map(([c]) => data.agg.cityNight[`${c}|${m}`] ?? 0)
    const mx = Math.max(1, ...vals)
    return vals.map((v) => v / mx)
  }, [data, month, allYear])
  const cityMats = useMemo(() => CITIES.map(() => new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true })), [])
  const puffs = useMemo(() => Array.from({ length: NCLOUD }, (_, i) => {
    let s = i * 7919 + 11; const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 3.4
    return { base: new THREE.Vector3(Math.cos(a) * d * 1.25, (r() - 0.5) * 0.5, Math.sin(a) * d), size: 1.0 + (i % 5) * 0.3 }
  }), [])
  const puffMats = useMemo(() => puffs.map(() => new THREE.SpriteMaterial({ map: softTexture(), transparent: true, depthWrite: false, opacity: 0.2, color: 0xe6ecff })), [puffs])
  const rain = useMemo(() => {
    const N = reducedMotion ? 800 : 2200, p = new Float32Array(N * 3), sp = new Float32Array(N)
    for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 5; p[i * 3 + 1] = Math.random() * 3.2; p[i * 3 + 2] = (Math.random() - 0.5) * 4; sp[i] = 10 + Math.random() * 4 }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3))
    return { N, p, sp, g }
  }, [])

  useEffect(() => { rig.floodVisible = mode !== 'map'; return () => { rig.floodVisible = true } }, [mode])

  useFrame((fs, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), St = S.current
    if (mode !== 'map') return
    if (autoplay && !allYear && !reducedMotion) { St.auto += dt; if (St.auto > 5) { St.auto = 0; setApp({ month: (month + 1) % 12 }) } }
    const k = 1 - Math.exp(-2.5 * dt)
    const night = tod === 'night', dusk = tod === 'dusk'
    for (const s of states) {
      if (!s.water || !s.puddle) continue
      s.level += (s.target - s.level) * k
      const lvl = Math.min(s.level, 1) * 0.985 + 0.001
      s.water.scale.y = Math.max(0.001, lvl * WALL)
      const over = s.level > 1
      s.puddle.visible = over
      const wm = s.water.material as THREE.MeshStandardMaterial
      if (over) {
        const f = Math.min(1, (s.level - 1) * 1.4), pulse = 0.6 + 0.4 * Math.sin(fs.clock.elapsedTime * 4)
        ;(s.puddle.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.25 + 0.7 * f) * pulse
        wm.emissive.setRGB(0.8, 0.1, 0.05).multiplyScalar(f * 0.35)
      } else wm.emissive.setRGB(0, 0, 0)
      wm.color.setRGB(0.04, 0.34, 0.6).lerp(new THREE.Color(0.75, 0.35, 0.1), Math.min(1, Math.max(0, s.level - 0.6)) * 1.8)
      const lm = s.land.material as THREE.MeshStandardMaterial
      if (s.hasData) lm.emissive.setRGB(1, 1, 1).multiplyScalar(selected === s.name ? 0.3 : 0)
      const el = labelRefs.current.get(s.name)
      if (el) el.style.color = over ? '#ff7266' : '#fff'
    }
    // Cities.
    CITIES.forEach((_, i) => {
      const on = (night ? 1 : dusk ? 0.35 : 0) * (0.25 + cityNight[i])
      cityMats[i].opacity = on > 0.01 ? 1 : 0
      cityMats[i].color.setRGB(1, 0.75, 0.35).multiplyScalar(0.4 + on * 6)
      const m = cityGroup.current?.children[i]; if (m) { m.visible = on > 0.01; m.scale.setScalar(0.05 + 0.18 * cityNight[i] * on) }
    })
    // Clouds follow the month.
    const m1 = allYear ? 6 : month
    const tc = CLOUD_PATH[m1], cover = allYear ? 0.6 : COVER[m1]
    St.cc.lerp(new THREE.Vector3(tc[0], 3.0, -tc[1]), 1 - Math.exp(-1.2 * dt))
    St.cover += (cover - St.cover) * (1 - Math.exp(-1.2 * dt))
    const vis = Math.round(puffs.length * Math.min(1, St.cover))
    const cg = cloudGroup.current
    if (cg) cg.children.forEach((c, i) => {
      const p = puffs[i], sp = c as THREE.Sprite
      sp.visible = i < vis
      sp.position.set(St.cc.x + p.base.x * (0.6 + St.cover * 0.8) + Math.sin(fs.clock.elapsedTime * 0.05 + i) * 0.15, St.cc.y + p.base.y, St.cc.z + p.base.z * (0.6 + St.cover * 0.8))
      sp.scale.setScalar(p.size)
      const mat = puffMats[i]
      mat.color.set(night ? 0x394052 : dusk ? 0xf2a888 : St.cover > 0.7 ? 0x969db0 : 0xe6ecff)
      mat.opacity = night ? 0.22 : 0.2 + 0.08 * St.cover
    })
    // Rain falls under the thick part of the cloud mass.
    const rl = rainLines.current
    if (rl) {
      const raining = St.cover > 0.55 || sky === 'rain' || sky === 'flood'
      rl.visible = raining
      if (raining) {
        const pos = rain.g.getAttribute('position') as THREE.BufferAttribute, a = pos.array as Float32Array
        const w = 2 + St.cover * 3
        for (let i = 0; i < rain.N; i++) {
          let y = rain.p[i * 3 + 1] - rain.sp[i] * dt; if (y < 0) y += 3.2
          rain.p[i * 3 + 1] = y
          const x = St.cc.x + rain.p[i * 3] * (w / 5), z = St.cc.z + rain.p[i * 3 + 2] * (w / 5)
          a[i * 6] = x; a[i * 6 + 1] = y; a[i * 6 + 2] = z; a[i * 6 + 3] = x; a[i * 6 + 4] = y + 0.22; a[i * 6 + 5] = z
        }
        rain.g.setDrawRange(0, Math.floor(rain.N * Math.min(1, (St.cover - 0.3) * 1.6)) * 2); pos.needsUpdate = true
      }
    }
    // Sun / moon disc.
    if (sun.current) {
      const ang = night ? 2.8 : dusk ? 0.35 : 1.36
      sun.current.position.set(-6, 3.5 + Math.sin(ang) * 4.2, -9)
      ;(sun.current.material as THREE.MeshBasicMaterial).color.set(night ? 0x9bb4ff : dusk ? 0xff8a40 : 0xfff0b0)
      sun.current.scale.setScalar(night ? 1.1 : 1.6)
    }
  })

  const cityGroup = useRef<THREE.Group>(null)

  return (
    <group ref={root} visible={mode === 'map'}>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, 0]} receiveShadow><circleGeometry args={[9, 64]} /><meshStandardMaterial color="#0a0c0f" roughness={0.3} /></mesh>
      {states.map((s) => (
        <group key={s.name}>
          <primitive object={s.land} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (s.hasData) setApp({ state: s.name }) }} />
          {s.wall && <primitive object={s.wall} />}
          {s.water && <primitive object={s.water} />}
          {s.puddle && <primitive object={s.puddle} />}
        </group>
      ))}
      <group ref={cityGroup}>
        {CITIES.map(([name, , lon, lat], i) => { const [x, y] = project(lon, lat); return <mesh key={name} position={[x, 0.1, -y]} material={cityMats[i]}><sphereGeometry args={[1, 12, 8]} /></mesh> })}
      </group>
      <group ref={cloudGroup}>{puffs.map((_, i) => <sprite key={i} material={puffMats[i]} />)}</group>
      <lineSegments ref={rainLines} geometry={rain.g} frustumCulled={false} visible={false}><lineBasicMaterial color="#aac4e8" transparent opacity={0.5} /></lineSegments>
      <mesh ref={sun}><sphereGeometry args={[1, 24, 16]} /><meshBasicMaterial color="#fff0b0" toneMapped={false} /></mesh>
      {mode === 'map' && states.filter((s) => s.hasData).map((s) => (
        <Html key={s.name} position={[s.cen[0], 0.9, -s.cen[1]]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
          <div ref={(el) => { if (el) labelRefs.current.set(s.name, el); else labelRefs.current.delete(s.name) }}
            style={{ font: `${selected === s.name ? 700 : 500} 11px/1.15 system-ui`, textAlign: 'center', whiteSpace: 'nowrap', textShadow: '0 1px 3px #000', color: '#fff', opacity: 0.9 }}>
            {s.name}<br />{Math.round((targets[s.name] ?? 0) * 100)}%
          </div>
        </Html>
      ))}
    </group>
  )
}
