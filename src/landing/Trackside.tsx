import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { crowdFrontTexture, crowdTexture, fenceAlpha } from './textures'
import { D_STOP, ROAD_HALF_WIDTH as W, ribbonGeometry, trackside, wallGeometry } from './track'

// The night sky and the haze on the horizon share one colour with the fog,
// so distant scenery dissolves into the sky instead of ending at a hard edge.
export const HAZE = '#16161b'

// Inside of the corner (negative offsets): barrier, catch fence and the grandstand.
const IN_BARRIER = -(W + 6)
const STAND_FRONT = -(W + 9)
const STAND_FROM = D_STOP - 48
const STAND_TO = D_STOP + 30
const TIERS = 10
const TREAD = 0.9
const RISE = 0.72
// Outside of the corner: past the gravel trap.
const OUT_BARRIER = W + 12

/** Gradient night sky with a faint sodium glow at the horizon and a few stars. Follows the camera. */
function Sky() {
  const ref = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          horizon: { value: new THREE.Color(HAZE) },
          glow: { value: new THREE.Color('#3a2a1c') },
          zenith: { value: new THREE.Color('#020309') },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 horizon; uniform vec3 glow; uniform vec3 zenith;
          varying vec3 vDir;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          void main() {
            float h = max(vDir.y, 0.0);
            vec3 col = mix(horizon, zenith, pow(h, 0.45));
            // City and floodlight glow sitting just above the horizon.
            col += glow * exp(-h * 14.0) * 0.55;
            // Sparse stars, only high in the sky.
            float s = step(0.9975, hash(floor(vDir * 380.0))) * smoothstep(0.25, 0.6, h);
            col += vec3(s * 0.5);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return (
    <mesh ref={ref} material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[300, 32, 16]} />
    </mesh>
  )
}

/** Concrete barrier wall with a top cap. */
function Barrier({ offset, from = 0, to }: { offset: number; from?: number; to?: number }) {
  const geo = useMemo(() => {
    // Precast concrete blocks: slightly different shades show the joints.
    const colors = { length: 3, a: new THREE.Color('#9b9ea4'), b: new THREE.Color('#8f9298') }
    const back = offset + Math.sign(offset) * 0.7
    return {
      front: wallGeometry(offset, 0, 1.05, { step: 3, from, to, colors }),
      back: wallGeometry(back, 0, 1.05, { step: 2, from, to }),
      top: ribbonGeometry(offset, back, { y: 1.05, step: 2, from, to }),
    }
  }, [offset, from, to])
  return (
    <group>
      <mesh geometry={geo.front} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.back}>
        <meshStandardMaterial color="#26262a" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.top}>
        <meshStandardMaterial color="#3a3a40" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Chain-link catch fence on posts, above the barrier. */
function CatchFence({ offset, from, to }: { offset: number; from: number; to: number }) {
  const geo = useMemo(() => wallGeometry(offset, 1.05, 4.6, { step: 1, from, to, tile: 0.18 }), [offset, from, to])
  const alpha = useMemo(() => {
    const t = fenceAlpha().clone()
    t.repeat.set(1, 3.55 / 0.18)
    t.needsUpdate = true
    return t
  }, [])
  const posts = useMemo(() => {
    const out: THREE.Vector3[] = []
    for (let d = from; d <= to; d += 5) out.push(trackside(d, offset).position)
    return out
  }, [offset, from, to])
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#9aa0a8" metalness={0.6} roughness={0.4} alphaMap={alpha} alphaTest={0.5} side={THREE.DoubleSide} />
      </mesh>
      {posts.map((p, i) => (
        <mesh key={i} position={[p.x, 2.3, p.z]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 4.6, 6]} />
          <meshStandardMaterial color="#6b7078" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

/** A lighting tower: lattice-free pole and a bank of lamps aimed down at the track. */
function Floodlight({ d, offset }: { d: number; offset: number }) {
  const { position, facing } = useMemo(() => trackside(d, offset), [d, offset])
  return (
    <group position={position} rotation-y={facing}>
      <mesh position-y={8} castShadow>
        <cylinderGeometry args={[0.16, 0.26, 16, 10]} />
        <meshStandardMaterial color="#5b6068" metalness={0.6} roughness={0.5} />
      </mesh>
      <group position={[0, 16.2, 0.3]} rotation-x={0.45}>
        <mesh>
          <boxGeometry args={[3.4, 1.7, 0.35]} />
          <meshStandardMaterial color="#2a2d33" metalness={0.5} roughness={0.6} />
        </mesh>
        {/* Lamp faces: bright enough to bloom */}
        {[-1.1, 0, 1.1].map((x) =>
          [-0.4, 0.4].map((y) => (
            <mesh key={`${x}${y}`} position={[x, y, 0.18]}>
              <planeGeometry args={[0.9, 0.6]} />
              <meshStandardMaterial color="#000" emissive="#fff3dc" emissiveIntensity={9} toneMapped={false} />
            </mesh>
          )),
        )}
      </group>
    </group>
  )
}

/** Covered grandstand following the inside of the corner. */
function Grandstand() {
  const crowd = useCrowd()
  const geo = useMemo(() => {
    const treads: THREE.BufferGeometry[] = []
    const risers: THREE.BufferGeometry[] = []
    const opts = { from: STAND_FROM, to: STAND_TO, step: 1 }
    for (let k = 0; k < TIERS; k++) {
      const o = STAND_FRONT - k * TREAD
      const y = 1 + k * RISE
      risers.push(wallGeometry(o, y - RISE, y, opts))
      treads.push(ribbonGeometry(o, o - TREAD, { ...opts, y }))
    }
    const backO = STAND_FRONT - TIERS * TREAD
    const roofY = 1 + TIERS * RISE + 2.6
    return {
      treads,
      risers,
      front: wallGeometry(STAND_FRONT, 0, 1 - RISE, opts),
      back: wallGeometry(backO, 0, roofY, opts),
      roof: ribbonGeometry(STAND_FRONT + 1.2, backO - 0.3, { ...opts, y: roofY }),
      lightStrip: ribbonGeometry(STAND_FRONT + 1.15, STAND_FRONT + 0.85, { ...opts, y: roofY - 0.06 }),
      columns: [STAND_FROM + 2, STAND_FROM + 22, STAND_FROM + 42, STAND_FROM + 62, STAND_TO - 2].map((d) => trackside(d, backO + 0.3).position),
      roofY,
    }
  }, [])

  return (
    <group>
      {geo.treads.map((g, i) => (
        <mesh key={`t${i}`} geometry={g} receiveShadow>
          <meshStandardMaterial map={crowd.top[i % 3]} color="#4a4a4f" roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {geo.risers.map((g, i) => (
        <mesh key={`r${i}`} geometry={g}>
          <meshStandardMaterial map={crowd.front[(i + 1) % 3]} color="#55565c" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={geo.front}>
        <meshStandardMaterial color="#7d8189" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.back}>
        <meshStandardMaterial color="#2c3038" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.roof} castShadow>
        <meshStandardMaterial color="#3d424b" metalness={0.4} roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.lightStrip}>
        <meshStandardMaterial color="#000" emissive="#ffe9c4" emissiveIntensity={6} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {geo.columns.map((p, i) => (
        <mesh key={i} position={[p.x, geo.roofY / 2, p.z]}>
          <boxGeometry args={[0.35, geo.roofY, 0.35]} />
          <meshStandardMaterial color="#4a4f58" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function useCrowd() {
  return useMemo(
    () => ({
      top: [1, 2, 3].map((seed) => {
        const t = crowdTexture(seed).clone()
        t.repeat.set(1, 1 / 8)
        t.needsUpdate = true
        return t
      }),
      front: [1, 2, 3].map((seed) => {
        const t = crowdFrontTexture(seed).clone()
        t.repeat.set(1 / 8, 1)
        t.needsUpdate = true
        return t
      }),
    }),
    [],
  )
}

export default function Trackside() {
  const towers = useMemo(() => {
    const out: { d: number; offset: number }[] = []
    // Inside of the corner, either side of the grandstand.
    for (const d of [STAND_FROM - 70, STAND_FROM - 35, STAND_FROM - 6, STAND_TO + 6, STAND_TO + 40]) out.push({ d, offset: IN_BARRIER - 3 })
    // Outside of the corner, well behind the gravel and out of the camera's way.
    for (const d of [D_STOP - 95, D_STOP - 55]) out.push({ d, offset: OUT_BARRIER + 5 })
    return out
  }, [])

  return (
    <group>
      <Sky />
      <Barrier offset={IN_BARRIER} />
      <CatchFence offset={IN_BARRIER - 0.35} from={D_STOP - 140} to={D_STOP + 90} />
      <Barrier offset={OUT_BARRIER} />
      <Grandstand />
      {towers.map((t, i) => (
        <Floodlight key={i} {...t} />
      ))}
    </group>
  )
}
