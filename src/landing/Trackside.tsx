import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LANDING, natural, useSurface } from './surfaces'
import { boardTexture, fenceAlpha } from './textures'
import { D_STOP, ROAD_HALF_WIDTH as W, ribbonGeometry, trackside, wallGeometry } from './track'

/** Night haze: the stage black of Analytics, so the ground melts into the dark like the theatre floor. */
export const HAZE = '#0a1416'
/** How far the photographed circuit is turned about Y, to put its sun behind the far corner. */
export const SKY_TURN = 1.159
/** Exposure of the photographed sky behind the scene: night, so barely there (only the treeline and masts read). */
export const SKY_LEVEL = 0.03

// Inside of the corner (negative offsets): concrete wall with boards, catch fence.
const IN_BARRIER = -(W + 6)
// Outside of the corner: steel rail past the gravel trap.
const OUT_BARRIER = W + 12

/** The photographed circuit at sunset (sky.webp: top 56% of the panorama). Follows the camera. */
function Sky() {
  const ref = useRef<THREE.Mesh>(null)
  const map = useTexture(`${LANDING}sky.webp`)
  const material = useMemo(() => {
    const t = map.clone()
    t.wrapS = THREE.RepeatWrapping
    t.generateMipmaps = false
    t.minFilter = THREE.LinearFilter
    t.needsUpdate = true
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { map: { value: t }, turn: { value: SKY_TURN }, level: { value: SKY_LEVEL }, tint: { value: new THREE.Color('#5f8c99') } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float turn; uniform float level; uniform vec3 tint;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float v = 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;
          vec2 uv = vec2((atan(d.z, d.x) + turn) / 6.2831853 + 0.5, 1.0 - min(v / 0.56, 0.999));
          // Undo the encoding in scripts/prepare-landing-assets.mjs.
          vec3 c = pow(texture2D(map, uv).rgb, vec3(2.2));
          // Night: the sunset photo, darkened and cooled to moonlight, lightest at the horizon.
          float lum = dot(min(c / max(1.0 - c, 0.02), 24.0), vec3(0.3, 0.55, 0.15));
          gl_FragColor = vec4(tint * lum * level * (0.35 + 0.65 * smoothstep(0.5, 0.0, d.y)), 1.0);
        }`,
    })
  }, [map])
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return (
    <mesh ref={ref} material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[500, 64, 32]} />
    </mesh>
  )
}

const wallShader = natural(3, 0.45)

/** Precast concrete wall carrying printed advertising boards. */
function BoardWall({ offset }: { offset: number }) {
  const front = useSurface('concrete', 1 / 3, 0.4)
  const boards = useMemo(() => {
    const t = boardTexture().clone()
    t.repeat.set(-1 / 12, 1) // distance runs right to left as seen from the track
    t.needsUpdate = true
    return t
  }, [])
  const geo = useMemo(() => {
    const back = offset + Math.sign(offset) * 0.45
    return {
      front: wallGeometry(offset, 0, 1.05),
      boards: wallGeometry(offset - Math.sign(offset) * 0.03, 0.1, 0.95),
      back: wallGeometry(back, 0, 1.05, { step: 2 }),
      top: ribbonGeometry(offset, back, { y: 1.05, step: 1, tile: 3 }),
    }
  }, [offset])
  return (
    <group>
      {[geo.front, geo.back, geo.top].map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial {...front} color="#c4beb4" side={THREE.DoubleSide} onBeforeCompile={wallShader} />
        </mesh>
      ))}
      <mesh geometry={geo.boards} receiveShadow>
        <meshStandardMaterial map={boards} roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Instances of one shape standing along the track. */
function Row({ from, to, every, offset, y, children }: { from: number; to: number; every: number; offset: number; y: number; children: React.ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const count = Math.floor((to - from) / every) + 1
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      const { position, facing } = trackside(from + i * every, offset)
      o.position.set(position.x, y, position.z)
      o.rotation.y = facing
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [count, every, from, offset, y])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow receiveShadow frustumCulled={false}>
      {children}
    </instancedMesh>
  )
}

/** Chain-link catch fence on steel posts, with tension cables, above the wall. */
function CatchFence({ offset, from, to }: { offset: number; from: number; to: number }) {
  const geo = useMemo(() => wallGeometry(offset, 1.05, 4.2, { from, to }), [offset, from, to])
  const cables = useMemo(() => [1.6, 2.4, 3.2, 4.15].map((y) => wallGeometry(offset + 0.02, y, y + 0.022, { from, to })), [offset, from, to])
  const alpha = useMemo(() => {
    const t = fenceAlpha().clone()
    t.repeat.set(1 / 0.12, 3.15 / 0.12)
    t.needsUpdate = true
    return t
  }, [])
  return (
    <group>
      <mesh geometry={geo}>
        {/* Blended, not cut out: distant mesh turns to a faint veil, as it does in a photo. */}
        <meshStandardMaterial color="#8d8f91" metalness={0.7} roughness={0.45} alphaMap={alpha} transparent opacity={0.75} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {cables.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#77797b" metalness={0.8} roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Row from={from} to={to} every={4} offset={offset - 0.08} y={2.15}>
        <boxGeometry args={[0.09, 4.3, 0.12]} />
        <meshStandardMaterial color="#7c7f82" metalness={0.75} roughness={0.5} />
      </Row>
    </group>
  )
}

/** Three-high galvanised steel guard rail (Armco). */
function SteelRail({ offset }: { offset: number }) {
  const rails = useMemo(() => {
    // The W-shaped section of one beam: [height, how far it bulges towards the track].
    const profile = [[0, 0], [0.06, 0.07], [0.12, 0.07], [0.155, 0.015], [0.19, 0.07], [0.25, 0.07], [0.31, 0]]
    const positions: THREE.BufferGeometry[] = []
    for (const base of [0.12, 0.47, 0.82])
      for (let i = 0; i + 1 < profile.length; i++) {
        const [y0, b0] = profile[i]
        const [y1, b1] = profile[i + 1]
        const g = wallGeometry(offset, base + y0, base + y1, { from: D_STOP - 130, to: D_STOP + 75 })
        // Push the two edges towards the track (normals point left); vertices alternate bottom, top.
        const pos = g.getAttribute('position')
        const nor = g.getAttribute('normal')
        for (let v = 0; v < pos.count; v++) {
          const b = (v % 2 ? b1 : b0) * -Math.sign(offset)
          pos.setXYZ(v, pos.getX(v) + nor.getX(v) * b, pos.getY(v), pos.getZ(v) + nor.getZ(v) * b)
        }
        g.computeVertexNormals()
        positions.push(g)
      }
    return positions
  }, [offset])
  return (
    <group>
      {rails.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial color="#a3a5a6" metalness={0.85} roughness={0.48} side={THREE.DoubleSide} onBeforeCompile={wallShader} />
        </mesh>
      ))}
      <Row from={D_STOP - 130} to={D_STOP + 75} every={2} offset={offset + Math.sign(offset) * 0.1} y={0.6}>
        <boxGeometry args={[0.12, 1.2, 0.1]} />
        <meshStandardMaterial color="#6d6f70" metalness={0.7} roughness={0.6} />
      </Row>
    </group>
  )
}

/** Lighting mast, unlit at this hour. */
function Mast({ d, offset }: { d: number; offset: number }) {
  const { position, facing } = useMemo(() => trackside(d, offset), [d, offset])
  return (
    <group position={position} rotation-y={facing}>
      <mesh position-y={9} castShadow>
        <cylinderGeometry args={[0.1, 0.24, 18, 12]} />
        <meshStandardMaterial color="#7b7e80" metalness={0.7} roughness={0.5} />
      </mesh>
      {[-1.2, -0.4, 0.4, 1.2].map((x) => (
        <mesh key={x} position={[x, 18, 0.2]} rotation-x={0.6}>
          <boxGeometry args={[0.6, 0.45, 0.25]} />
          {/* Floodlights left on low in the distance: small warm glows, nothing lit by them. */}
          <meshStandardMaterial color="#3a3c3e" emissive="#ffd29a" emissiveIntensity={2.4} metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 17.8, 0]}>
        <boxGeometry args={[3, 0.1, 0.1]} />
        <meshStandardMaterial color="#5a5c5e" metalness={0.7} roughness={0.5} />
      </mesh>
    </group>
  )
}

/** Blades seen from behind keep their upward lighting (three flips it, turning them black). */
const bladeShader = (shader: THREE.WebGLProgramParametersWithUniforms) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
}

const TUFTS = 22000
const BLADES = 7

/** Real blades where the camera can see the verge side-on; beyond that the scan carries it. */
function Grass() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => {
    const pos: number[] = []
    const col: number[] = []
    const nor: number[] = []
    for (let i = 0; i < BLADES; i++) {
      const a = (i / BLADES) * Math.PI * 2 + (i % 3) * 0.4
      const r = 0.02 + (i % 4) * 0.018
      const x = Math.cos(a * 1.7) * r
      const z = Math.sin(a * 1.7) * r
      const h = 0.08 + ((i * 37) % 10) * 0.009
      const w = 0.011
      pos.push(x - Math.cos(a) * w, 0, z - Math.sin(a) * w, x + Math.cos(a) * w, 0, z + Math.sin(a) * w, x + Math.sin(a) * h * 0.5, h, z - Math.cos(a) * h * 0.5)
      col.push(0.75, 0.75, 0.7, 0.75, 0.75, 0.7, 1.2, 1.15, 1)
      // Lit like the ground they grow from, so they never flicker.
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    return g
  }, [])
  useLayoutEffect(() => {
    let seed = 9
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    for (let i = 0; i < TUFTS; i++) {
      const { position } = trackside(D_STOP - 45 + r() * 75, -(W + 3.2) - r() * 2.8)
      o.position.set(position.x, -0.02, position.z)
      o.rotation.y = r() * 6.28
      o.scale.setScalar(0.6 + r() * 0.9)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
      ref.current!.setColorAt(i, c.setHSL(0.19 + r() * 0.07, 0.32 + r() * 0.14, 0.075 + r() * 0.03))
    }
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.instanceColor!.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, TUFTS]} receiveShadow frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} onBeforeCompile={bladeShader} />
    </instancedMesh>
  )
}

export default function Trackside() {
  return (
    <group>
      <Sky />
      <Grass />
      <BoardWall offset={IN_BARRIER} />
      <CatchFence offset={IN_BARRIER - 0.2} from={D_STOP - 140} to={D_STOP + 80} />
      <SteelRail offset={OUT_BARRIER} />
      {[-128, -92, -56, 30].map((d) => (
        <Mast key={d} d={D_STOP + d} offset={IN_BARRIER - 5} />
      ))}
      {[-100, -60].map((d) => (
        <Mast key={d} d={D_STOP + d} offset={OUT_BARRIER + 6} />
      ))}
    </group>
  )
}
