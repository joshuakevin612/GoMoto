// The road and everything beside it: a divided national highway at night. The car stands still and all of this
// slides past it by `travel(t)` metres, so the drive is exact in both directions. Left is +x, ahead is +z; traffic
// keeps left, so the median with its lamps is on the car's right.
import { MeshReflectorMaterial, useScroll } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { shaft } from '../scene/shaft'
import { boardTexture, canvasTexture, slide, stoneTexture, useSurface } from './surfaces'
import { lerp, moodAt, STOP, travel } from './timeline'

const LENGTH = 320, AHEAD = 90 // the strip of world kept around the car, and how far its middle lies ahead
const EDGE = 3.7, INNER = -5.6, MEDIAN = -8.6, FAR = -17.4
export const LAMP_GAP = 34, LAMP_X = -7.1, HEAD_X = -4.4, LAMP_Y = 8.6
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const mod = (a: number, n: number) => ((a % n) + n) % n
/** A lamp stands just ahead of where the car stops. */
const LAMP_PHASE = mod(STOP + 1.2, LAMP_GAP)

const SODIUM = new THREE.Color('#ffb765')
const NIGHT = new THREE.Color('#0a1416'), MIST = new THREE.Color('#565a52'), MORNING = new THREE.Color('#a5623f'), STORM = new THREE.Color('#0d181b')
export const air = new THREE.Color()

/** The moment being shown: written once a frame by Weather, read by everything on the page's stage. */
export const now = { t: 0, metres: 0, ...moodAt(0) }

function seeded(seed: number) {
  let s = seed
  return () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }
}

// ---------- sky ----------
function Sky() {
  const ref = useRef<THREE.Mesh>(null)
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uDawn: { value: 0 }, uAir: { value: air }, uVeil: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uDawn, uVeil; uniform vec3 uAir; varying vec3 vDir;
      float h(float x) { return fract(sin(x * 91.7) * 43758.5); }
      float n(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float f2(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * n2(p); p = p * 2.03 + 11.3; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0), az = atan(d.x, d.z), near = exp(-az * az * 1.1);
        vec3 night = mix(vec3(0.012, 0.028, 0.032), vec3(0.003, 0.007, 0.009), smoothstep(0.0, 0.45, up));
        // The sun comes up where the road goes.
        vec3 low = mix(vec3(0.20, 0.13, 0.14), vec3(0.95, 0.36, 0.11), near), high = vec3(0.045, 0.085, 0.15);
        vec3 dawn = mix(low, high, smoothstep(0.0, 0.42, pow(up, 0.72)));
        float sun = distance(d, normalize(vec3(0.10, 0.055, 1.0)));
        dawn += vec3(2.6, 1.35, 0.5) * exp(-sun * sun * 900.0) * 3.0 + vec3(1.0, 0.45, 0.15) * exp(-sun * 7.0) * 0.8;
        // High thin cloud on a flat ceiling, so it closes up towards the horizon; lit from below near the sun.
        vec2 q = d.xz / (up + 0.12) * vec2(0.55, 0.3);
        float cloud = smoothstep(0.46, 0.86, f2(q + 1.4 * f2(q * 0.7 + 5.0))) * smoothstep(0.02, 0.12, up);
        dawn = mix(dawn, mix(vec3(0.10, 0.075, 0.10), vec3(0.85, 0.36, 0.17), near * (1.0 - smoothstep(0.05, 0.5, up))), cloud * 0.6);
        vec3 c = mix(night, dawn, uDawn);
        // Low hills along the horizon.
        float hill = 0.016 + 0.03 * n(az * 6.0 + 3.0) + 0.012 * n(az * 21.0);
        c = mix(c, mix(vec3(0.003, 0.007, 0.008), vec3(0.075, 0.045, 0.042), uDawn), smoothstep(0.004, -0.002, d.y - hill));
        c = mix(c, uAir, uVeil * (1.0 - smoothstep(0.0, 0.7, up)) );
        gl_FragColor = vec4(c, 1.0);
      }`,
  }), [])
  useFrame(({ camera }) => {
    ref.current!.position.copy(camera.position)
    material.uniforms.uDawn.value = now.dawn
    material.uniforms.uVeil.value = Math.max(now.fog * 0.95, now.rain * 0.5)
  })
  return <mesh ref={ref} material={material} renderOrder={-10}><sphereGeometry args={[400, 48, 32]} /></mesh>
}

// ---------- ground ----------
const flat = (x0: number, x1: number, y = 0) => ({ position: [(x0 + x1) / 2, y, AHEAD] as const, args: [Math.abs(x1 - x0), LENGTH] as [number, number] })

function Ground() {
  const roadTiles = 64, grassTiles = 72
  const road = useSurface('asphalt', 5, roadTiles), grass = useSurface('grass', 18, grassTiles)
  const wet = useRef<THREE.MeshStandardMaterial & { mixStrength: number; mirror: number }>(null)
  const kerb = useMemo(() => {
    const t = canvasTexture(8, 64, (g) => { g.fillStyle = '#c99b1c'; g.fillRect(0, 0, 8, 32); g.fillStyle = '#17191a'; g.fillRect(0, 32, 8, 32) })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1, LENGTH / 1.6)
    return t
  }, [])
  // The side of the kerb needs its stripes along the other direction of the texture.
  const face = useMemo(() => {
    const t = canvasTexture(64, 8, (g) => { g.fillStyle = '#c99b1c'; g.fillRect(0, 0, 32, 8); g.fillStyle = '#17191a'; g.fillRect(32, 0, 32, 8) })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(LENGTH / 1.6, 1)
    return t
  }, [])
  const turf = useRef<(THREE.MeshLambertMaterial | null)[]>([])
  const dashes = useRef<THREE.InstancedMesh>(null)
  const DASH = 9, many = Math.floor(LENGTH / DASH)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < many * 2; i++) dashes.current!.setMatrixAt(i, m.makeTranslation(i < many ? -1.85 : (MEDIAN + FAR) / 2, 0.012, (i % many) * DASH - LENGTH / 2 + AHEAD))
    dashes.current!.instanceMatrix.needsUpdate = true
  }, [many])
  // drei's reflector tints the asphalt with what it reflects. Water does not: it adds a sheen on top, strongest at
  // a low angle and in the puddles. So the last step of its shader is replaced.
  const puddles = useMemo(() => ({ value: 0 }), [])
  useLayoutEffect(() => {
    const m = wet.current! as unknown as THREE.Material & { onBeforeCompile: (s: THREE.WebGLProgramParametersWithUniforms) => void }, proto = Object.getPrototypeOf(m)
    m.onBeforeCompile = (s) => {
      proto.onBeforeCompile.call(m, s)
      s.uniforms.uMetres = puddles
      s.vertexShader = 'varying vec2 vRoad;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvRoad = (modelMatrix * vec4(transformed, 1.0)).xz;')
      s.fragmentShader = `varying vec2 vRoad; uniform float uMetres; vec3 sheen;
        float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }
        ` + s.fragmentShader
        .replace('vUv * normalScale', 'vNormalMapUv')
        .replace('coord.z * my_normal.xz * 0.05', 'coord.z * my_normal.xz * 0.018')
        .replace(/diffuseColor\.rgb = diffuseColor\.rgb \* \(\(1\.0 - min[^;]*;/, 'sheen = min(max(newMerge.rgb, 0.0), vec3(4.0));')
        .replace('#include <opaque_fragment>', `
          vec2 at = vec2(vRoad.x, vRoad.y + uMetres);
          float pool = smoothstep(0.42, 0.7, rn(at * vec2(0.8, 0.22)) * 0.7 + rn(at * vec2(2.3, 0.9)) * 0.3);
          float graze = pow(1.0 - max(dot(normalize(vViewPosition), normalize(vNormal)), 0.0), 3.0);
          outgoingLight += sheen * mixStrength * (0.05 + 0.95 * graze) * (0.45 + 0.55 * pool);
          #include <opaque_fragment>`)
    }
    m.needsUpdate = true
  }, [puddles])
  useFrame(() => {
    puddles.value = now.metres
    slide(road, now.metres, LENGTH, roadTiles)
    slide(grass, now.metres, LENGTH, grassTiles)
    kerb.offset.y = mod(now.metres / 1.6, 1)
    face.offset.x = mod(-now.metres / 1.6, 1)
    dashes.current!.position.z = -mod(now.metres, DASH)
    for (const m of turf.current) m?.color.setRGB(0.32, 0.31, 0.2).lerp(SHADE, now.dawn * 0.75)
    const m = wet.current!
    m.mixStrength = lerp(0.03, 1.25, now.wet) * (1 - 0.55 * now.fog)
    m.roughness = lerp(1, 0.6, now.wet)
    m.normalScale.setScalar(lerp(0.9, 0.35, now.wet))
    m.color.setScalar(lerp(lerp(0.62, 0.3, now.wet), 0.8, now.dawn))
  })
  const lines = [EDGE - 1.5, INNER + 0.3, MEDIAN - 0.3, FAR + 1.6]
  const strip = flat(EDGE, FAR)
  return (
    <>
      <mesh position={[...strip.position]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={strip.args} />
        <MeshReflectorMaterial
          ref={wet as never} {...road} resolution={768} blur={[180, 60]} mixBlur={1.1} mixStrength={0} mirror={1} mixContrast={1}
          color="#999" metalness={0.1}
        />
      </mesh>
      {[flat(EDGE, 90, -0.05), flat(FAR, -100, -0.05), flat(INNER, MEDIAN, 0.17)].map((f, i) => (
        <mesh key={i} position={[...f.position]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={f.args} />
          <meshLambertMaterial ref={(m) => void (turf.current[i] = m)} map={grass.map} normalMap={grass.normalMap} />
        </mesh>
      ))}
      {[INNER, MEDIAN].map((x) => (
        <mesh key={x} position={[x, 0.09, AHEAD]} receiveShadow>
          <boxGeometry args={[0.18, 0.2, LENGTH]} />
          <meshStandardMaterial map={face} attach="material-0" roughness={0.8} />
          <meshStandardMaterial map={face} attach="material-1" roughness={0.8} />
          <meshStandardMaterial map={kerb} attach="material-2" roughness={0.8} />
          <meshStandardMaterial attach="material-3" /><meshStandardMaterial attach="material-4" /><meshStandardMaterial attach="material-5" />
        </mesh>
      ))}
      {lines.map((x) => (
        <mesh key={x} position={[x, 0.01, AHEAD]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.13, LENGTH]} />
          <meshStandardMaterial color="#c9c7bb" roughness={0.6} transparent opacity={0.8} />
        </mesh>
      ))}
      <instancedMesh ref={dashes} args={[undefined, undefined, many * 2]} frustumCulled={false}>
        <planeGeometry args={[0.14, 3]} onUpdate={(g) => { if (!g.userData.flat) { g.rotateX(-Math.PI / 2); g.userData.flat = true } }} />
        <meshStandardMaterial color="#d6d4c8" roughness={0.6} />
      </instancedMesh>
    </>
  )
}

// ---------- trees ----------
/** A clump of leaves, drawn once and used on every card. */
const leaves = () =>
  canvasTexture(256, 256, (g) => {
    const r = seeded(4)
    for (let i = 0; i < 210; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 104, l = 9 + r() * 12
      g.save()
      g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d)
      g.rotate(r() * Math.PI * 2)
      g.fillStyle = `hsl(${78 + r() * 36} ${26 + r() * 20}% ${20 + r() * 24}%)`
      g.beginPath()
      g.ellipse(0, 0, l, l * 0.36, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  })

const SHADE = new THREE.Color('#443f36'), LEAF = new THREE.Color(0.92, 0.62, 0.62)
const PATTERN = 96 // the roadside repeats every so many metres, longer than any one shot can see both ends of
function Trees() {
  const root = useRef<THREE.Group>(null), trunks = useRef<THREE.InstancedMesh>(null), crowns = useRef<THREE.InstancedMesh>(null), shrubs = useRef<THREE.InstancedMesh>(null)
  const map = useMemo(leaves, [])
  const leafage = useMemo(() => new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide }), [map])
  // Highway trees carry a painted band, white over brick red, so headlights find them.
  const trunk = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.13, 0.24, 3.6, 9, 12).translate(0, 1.8, 0), p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      k.set(y < 0.62 ? '#8c3a22' : y < 1.52 ? '#e4e0d2' : '#4a3b2c')
      k.toArray(c, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    return g
  }, [])
  const crown = useMemo(() => cards(46, [2.3, 1.7, 2.3], 1.5, 11), []), shrub = useMemo(() => cards(9, [0.5, 0.35, 0.5], 0.75, 23), [])
  const plan = useMemo(() => {
    const r = seeded(77), trees: number[][] = [], bushes: number[][] = []
    for (let z = 0; z < PATTERN; z += 8) for (const side of [1, -1]) trees.push([side > 0 ? EDGE + 12 + r() * 3 : FAR - 3 - r() * 4, z + r() * 5, 0.85 + r() * 0.5, r() * 6.3])
    for (let z = 0; z < PATTERN; z += 12) trees.push([EDGE + 19 + r() * 14, z + r() * 9, 1.1 + r() * 0.7, r() * 6.3])
    for (let z = 0; z < PATTERN; z += 1.7) bushes.push([LAMP_X + (r() - 0.5) * 0.7, z + r() * 0.8, 0.75 + r() * 0.5, r() * 6.3])
    return { trees, bushes }
  }, [])
  const copies = 4
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const lay = (mesh: THREE.InstancedMesh, list: number[][], y: number) => {
      list.concat().forEach(([x, z, s, a], i) => {
        for (let c = 0; c < copies; c++) {
          o.position.set(x, y * s, z + (c - 1) * PATTERN)
          o.rotation.y = a
          o.scale.setScalar(s)
          o.updateMatrix()
          mesh.setMatrixAt(i * copies + c, o.matrix)
        }
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    lay(trunks.current!, plan.trees, 0)
    lay(crowns.current!, plan.trees, 4.7)
    lay(shrubs.current!, plan.bushes, 0.55)
  }, [plan])
  useFrame(() => {
    root.current!.position.z = -mod(now.metres, PATTERN)
    // Under sodium lamps leaves are a dull olive, never bright green. Against the sunrise the trees go nearly to silhouette.
    leafage.color.copy(LEAF).lerp(SHADE, now.dawn)
  })
  return (
    <group ref={root}>
      <instancedMesh ref={trunks} args={[trunk, undefined, plan.trees.length * copies]} frustumCulled={false}><meshStandardMaterial vertexColors roughness={0.95} /></instancedMesh>
      <instancedMesh ref={crowns} args={[crown, undefined, plan.trees.length * copies]} material={leafage} frustumCulled={false} />
      <instancedMesh ref={shrubs} args={[shrub, undefined, plan.bushes.length * copies]} material={leafage} frustumCulled={false} />
    </group>
  )
}
/** Leaf cards scattered through an ellipsoid, their normals pointing outward so the light falls as on a full crown. */
function cards(n: number, [rx, ry, rz]: number[], size: number, seed: number) {
  const r = seeded(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), at = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    at.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1)
    if (at.length() > 1) { i--; continue }
    q.setFromEuler(e.set(r() * 6.3, r() * 6.3, r() * 6.3))
    const s = size * (0.7 + r() * 0.6), out = at.clone().normalize()
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set((a * s) / 2, (b * s) / 2, 0).applyQuaternion(q)
      pos.push(at.x * rx + v.x, at.y * ry + v.y, at.z * rz + v.z)
      nor.push(out.x, out.y * 0.8 + 0.4, out.z)
      uv.push((a + 1) / 2, (b + 1) / 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

// ---------- street lamps ----------
const COUNT = 9
/** Soft round glow. */
export const glow = () =>
  canvasTexture(128, 128, (g) => {
    const s = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    s.addColorStop(0, 'rgba(255,255,255,1)')
    s.addColorStop(0.12, 'rgba(255,255,255,0.55)')
    s.addColorStop(0.4, 'rgba(255,255,255,0.12)')
    s.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = s
    g.fillRect(0, 0, 128, 128)
  })

function Lamps() {
  const row = useRef<THREE.Group>(null), real = useRef<(THREE.SpotLight | null)[]>([]), cones = useRef<(THREE.Mesh | null)[]>([])
  const map = useMemo(glow, [])
  const halo = useMemo(() => new THREE.SpriteMaterial({ map, color: '#ffbf78', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), [map])
  const bulb = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc988').multiplyScalar(5), fog: false }), [])
  const pool = useMemo(() => new THREE.MeshBasicMaterial({ map, color: '#ff9d4a', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.16, depthWrite: false }), [map])
  const targets = useMemo(() => [0, 1].map(() => new THREE.Object3D()), [])
  const beams = useMemo(() => [0, 1].map(() => new THREE.ShaderMaterial({
    ...shaft, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uColor: { value: SODIUM.clone() } },
  })), [])
  const cone = useMemo(() => new THREE.CylinderGeometry(0.16, 4.4, LAMP_Y, 48, 1, true).translate(0, LAMP_Y / 2, 0), [])
  const sprites = useRef<(THREE.Sprite | null)[]>([])
  useFrame(({ clock }) => {
    const off = mod(LAMP_PHASE - now.metres, LAMP_GAP), out = 1 - now.dawn
    row.current!.position.z = off - LAMP_GAP * 2
    // Two real lights leapfrog down the road, always the pair nearest the car, each dark by the time it jumps.
    const span = LAMP_GAP * 2
    ;[0, 1].forEach((k) => {
      const z = mod(LAMP_PHASE + k * LAMP_GAP - now.metres + span / 2, span) - span / 2
      const near = Math.min(1, Math.max(0, (span / 2 - Math.abs(z)) / 9)) * out
      const l = real.current[k]!
      l.position.set(HEAD_X, LAMP_Y, z)
      targets[k].position.set(-0.6, 0, z)
      l.intensity = 1500 * near
      cones.current[k]!.position.set(HEAD_X, 0, z)
      beams[k].uniforms.uPower.value = (0.1 + 0.35 * now.fog + 0.22 * now.rain) * near
      beams[k].uniforms.uTime.value = still ? 0 : clock.elapsedTime
    })
    halo.opacity = (0.5 + 0.45 * now.fog + 0.25 * now.rain) * out
    for (const s of sprites.current) s?.scale.setScalar(3.2 + 4 * now.fog + 2 * now.rain)
    bulb.color.copy(SODIUM).multiplyScalar(5 * out + 0.12)
    pool.opacity = 0.15 * out * (1 - now.fog * 0.6)
  })
  const pole = <meshStandardMaterial color="#59605f" roughness={0.6} metalness={0.6} />
  return (
    <>
      <group ref={row}>
        {Array.from({ length: COUNT }, (_, i) => (
          <group key={i} position={[LAMP_X, 0, i * LAMP_GAP]}>
            <mesh position={[0, 4.4, 0]}><cylinderGeometry args={[0.055, 0.1, 8.8, 10]} />{pole}</mesh>
            {[1, -1].map((s, j) => (
              <group key={s}>
                <mesh position={[s * 1.35, 8.72, 0]} rotation={[0, 0, Math.PI / 2 + s * 0.06]}><cylinderGeometry args={[0.035, 0.045, 2.7, 8]} />{pole}</mesh>
                <mesh position={[s * 2.7, LAMP_Y + 0.04, 0]}><boxGeometry args={[0.72, 0.1, 0.26]} />{pole}</mesh>
                <mesh position={[s * 2.7, LAMP_Y - 0.025, 0]} material={bulb}><boxGeometry args={[0.56, 0.03, 0.2]} /></mesh>
                <sprite ref={(o) => void (sprites.current[i * 2 + j] = o)} position={[s * 2.7, LAMP_Y - 0.05, 0]} material={halo} />
                <mesh position={[s * 3.6, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={pool}><planeGeometry args={[17, 22]} /></mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
      {targets.map((o, k) => (
        <group key={k}>
          <primitive object={o} />
          <spotLight
            ref={(l) => void (real.current[k] = l)} target={o} color="#ffb765" intensity={0} angle={0.86} penumbra={0.75} decay={2} distance={0}
            castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} shadow-normalBias={0.03} shadow-radius={6} shadow-camera-near={2} shadow-camera-far={22}
          />
          <mesh ref={(m) => void (cones.current[k] = m)} geometry={cone} material={beams[k]} renderOrder={3} />
        </group>
      ))}
    </>
  )
}

// ---------- signs ----------
const STONES = [70, 170, 270, 370].map((at, i) => ({ at, km: 45 - i }))
const GANTRIES: { at: number; lines: [string, string][] }[] = [
  { at: 128, lines: [['Chennai', '44'], ['Bengaluru', '304']] },
  { at: STOP + 52, lines: [['Dashboard', '↑'], ['Analytics', '↗']] },
]
function Signs() {
  const root = useRef<THREE.Group>(null)
  const stones = useMemo(() => STONES.map((s) => stoneTexture(s.km)), []), boards = useMemo(() => GANTRIES.map((x) => boardTexture(x.lines)), [])
  const slab = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-0.25, 0); s.lineTo(-0.25, 0.55); s.absarc(0, 0.55, 0.25, Math.PI, 0, true); s.lineTo(0.25, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }), p = g.attributes.position, uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getX(i) / 0.5, p.getY(i) / 0.8)
    return g
  }, [])
  useFrame(() => { root.current!.position.z = -now.metres })
  const steel = <meshStandardMaterial color="#8b9290" roughness={0.5} metalness={0.7} />
  return (
    <group ref={root}>
      {STONES.map((s, i) => <mesh key={s.km} geometry={slab} position={[EDGE + 0.7, 0, s.at]} castShadow><meshStandardMaterial map={stones[i]} roughness={0.85} /></mesh>)}
      {GANTRIES.map((x, i) => (
        <group key={x.at} position={[0, 0, x.at]}>
          {[EDGE + 0.8, LAMP_X].map((px) => <mesh key={px} position={[px, 3.4, 0]}><cylinderGeometry args={[0.14, 0.16, 6.8, 12]} />{steel}</mesh>)}
          {[6.05, 6.75].map((y) => <mesh key={y} position={[(EDGE + 0.8 + LAMP_X) / 2, y, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.07, 0.07, EDGE + 0.8 - LAMP_X, 10]} />{steel}</mesh>)}
          <mesh position={[-1.4, 6.35, -0.14]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[5.4, 2.2]} />
            <meshStandardMaterial map={boards[i]} emissiveMap={boards[i]} emissive="#fff" emissiveIntensity={0.32} roughness={0.55} />
          </mesh>
          <mesh position={[-1.4, 6.35, -0.1]}><planeGeometry args={[5.4, 2.2]} /><meshStandardMaterial color="#5f6664" roughness={0.6} metalness={0.4} /></mesh>
        </group>
      ))}
    </group>
  )
}

// ---------- rain ----------
const DROPS = 2600, SPLASHES = 700
function Rain() {
  const root = useRef<THREE.Group>(null)
  const { lines, dots, fall, splash } = useMemo(() => {
    const r = seeded(9), seed = new Float32Array(DROPS * 2 * 4), end = new Float32Array(DROPS * 2)
    for (let i = 0; i < DROPS; i++) {
      const s = [r(), r(), r(), r()]
      seed.set(s, i * 8); seed.set(s, i * 8 + 4)
      end[i * 2 + 1] = 1
    }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3))
    lines.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    lines.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    const spot = new Float32Array(SPLASHES * 3)
    for (let i = 0; i < SPLASHES * 3; i++) spot[i] = r()
    const dots = new THREE.BufferGeometry()
    dots.setAttribute('position', new THREE.BufferAttribute(spot, 3))
    const u = { uTime: { value: 0 }, uRain: { value: 0 }, uMetres: { value: 0 } }
    const base = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u }
    const fall = new THREE.ShaderMaterial({
      ...base,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute float aEnd; uniform float uTime, uMetres; varying float vA;
        void main() {
          float speed = 9.0 + aSeed.w * 5.0;
          vec3 p = vec3((aSeed.x - 0.5) * 24.0, mod(aSeed.y * 10.0 - uTime * speed, 10.0), mod(aSeed.z * 34.0 - uMetres, 34.0) - 17.0);
          p.y += aEnd * (0.28 + aSeed.w * 0.3);
          p.z += aEnd * 0.09;
          vec4 v = modelViewMatrix * vec4(p, 1.0);
          vA = (1.0 - aEnd) * smoothstep(1.0, 3.5, -v.z) * (0.25 + 0.75 * aSeed.w);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: 'uniform float uRain; varying float vA; void main() { gl_FragColor = vec4(vec3(0.95, 0.82, 0.66), vA * uRain * 0.55); }',
    })
    const splash = new THREE.ShaderMaterial({
      ...base,
      vertexShader: /* glsl */ `
        uniform float uTime, uMetres; varying float vA;
        void main() {
          float beat = uTime * 2.6 + position.y * 17.0, life = fract(beat);
          vec2 at = fract(position.xz + floor(beat) * vec2(0.37, 0.71));
          vec4 v = modelViewMatrix * vec4(at.x * 13.0 - 9.0, 0.02 + life * 0.07, mod(at.y * 30.0 - uMetres, 30.0) - 13.0, 1.0);
          vA = (1.0 - life) * smoothstep(2.0, 5.0, -v.z);
          gl_PointSize = min((1.0 + life * 2.0) * 20.0 / -v.z, 7.0);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: 'uniform float uRain; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.95, 0.85, 0.7), vA * uRain * 0.45 * smoothstep(1.0, 0.2, r)); }',
    })
    return { lines, dots, fall, splash }
  }, [])
  useFrame(({ clock }) => {
    root.current!.visible = now.rain > 0.002
    for (const m of [fall, splash]) { // each material holds its own copy of the uniforms
      m.uniforms.uTime.value = still ? 0 : clock.elapsedTime
      m.uniforms.uRain.value = now.rain
      m.uniforms.uMetres.value = now.metres
    }
  })
  return (
    <group ref={root} visible={false}>
      <lineSegments geometry={lines} material={fall} frustumCulled={false} renderOrder={5} />
      <points geometry={dots} material={splash} frustumCulled={false} renderOrder={5} />
    </group>
  )
}

/** The air, the moonlight and the morning sun. Runs first, and tells everything else what the weather is. */
function Weather() {
  const scroll = useScroll(), scene = useThree((s) => s.scene)
  const fog = useMemo(() => new THREE.FogExp2(0x0a1416, 0.014), [])
  const sun = useRef<THREE.DirectionalLight>(null), moon = useRef<THREE.DirectionalLight>(null), sky = useRef<THREE.HemisphereLight>(null)
  useLayoutEffect(() => { scene.fog = fog; return () => { scene.fog = null } }, [scene, fog])
  useFrame(() => {
    const t = scroll.offset
    Object.assign(now, moodAt(t), { t, metres: travel(t) })
    air.copy(NIGHT).lerp(STORM, now.rain).lerp(MIST, now.fog).lerp(MORNING, now.dawn)
    fog.color.copy(air)
    fog.density = 0.013 + 0.008 * now.rain + 0.05 * now.fog - 0.005 * now.dawn
    scene.environmentIntensity = 0.16 + 0.05 * now.fog + 0.3 * now.dawn
    sun.current!.intensity = 4.2 * now.dawn
    moon.current!.intensity = 0.8 * (1 - now.dawn)
    sky.current!.intensity = 0.2 + 0.3 * now.fog + 0.35 * now.dawn
  }, -2)
  return (
    <>
      <directionalLight ref={sun} position={[7, 6, 40]} color="#ffb27a" intensity={0} />
      <directionalLight ref={moon} position={[10, 9, -12]} color="#9fbcc8" intensity={0.5} />
      <hemisphereLight ref={sky} args={['#9db4bd', '#4a3b30', 0.1]} />
    </>
  )
}

export default function Highway() {
  return <><Weather /><Sky /><Ground /><Trees /><Lamps /><Signs /><Rain /></>
}
