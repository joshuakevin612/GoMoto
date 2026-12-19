import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { BANDS, danger, modelOf, rateDanger, type PersonRisk } from '../risk'
import { getApp, setApp, useApp } from '../store'
import { beat, boot, lamp, reducedMotion, story, warming } from '../story'
import { loadModel, trim, warm } from './models'

// Shaft of light in the theatre haze: brightest near the lamp, soft at the rim, slowly drifting.
const shaft = {
  vertexShader: /* glsl */ `
    varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vP;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = uv.y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uPower; uniform float uTime; uniform vec3 uColor;
    varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vP;
    float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
    float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
    void main() {
      float rim = pow(abs(dot(normalize(vN), normalize(vV))), 2.6);
      float haze = 0.62 + 0.55 * n(vP * 1.3 + vec3(0.0, -uTime * 0.06, uTime * 0.04)) * n(vP * 3.1 + uTime * 0.05);
      float a = rim * haze * (0.3 + 0.7 * vY) * smoothstep(0.0, 0.16, vY) * uPower;
      gl_FragColor = vec4(uColor * a, a);
      #include <colorspace_fragment>
    }`,
}

interface OnStage { id: string; mixer: THREE.AnimationMixer; object: THREE.Object3D; stoop: { bone: THREE.Object3D; by: number }[] }

const pathOf = (p: PersonRisk) => `people/${modelOf(p)}.glb`
const COOL = new THREE.Color('#bcd2d6')

export function Person() {
  const root = useRef<THREE.Group>(null), slot = useRef<THREE.Group>(null)
  const key = useRef<THREE.SpotLight>(null), rimL = useRef<THREE.SpotLight>(null), rimR = useRef<THREE.SpotLight>(null), fill = useRef<THREE.PointLight>(null)
  const person = useApp((s) => s.person), risk = useApp((s) => s.risk)
  const { gl, camera, scene } = useThree()
  const now = useRef<OnStage | null>(null), next = useRef<OnStage | null>(null)
  const house = useRef(1) // drops to 0 while people change places
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(0, 1, 0)
    return o
  }, [])
  const cone = useMemo(() => new THREE.ShaderMaterial({
    ...shaft, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffe2bd') } },
  }), [])
  const coneShape = useMemo(() => new THREE.CylinderGeometry(0.1, 1.05, 7, 64, 1, true).translate(0, 3.5, 0), [])
  const tint = useMemo(() => new THREE.Color(), [])

  useEffect(() => {
    if (!risk) return
    const row = risk.people.find((p) => p.id === person)!, age = BANDS.indexOf(row.band)
    let live = true
    loadModel(pathOf(row)).then(async (g) => {
      const object = g.scene
      object.scale.setScalar(0.01)
      object.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false }
      })
      const mixer = new THREE.AnimationMixer(object)
      mixer.clipAction(g.animations[0]).play()
      mixer.timeScale = reducedMotion ? 0 : 0.55
      mixer.update(0.4)
      // Age shows in the spine: the oldest stand a little bent.
      const bend = [0, 0, 0, 0, 0, 0.03, 0.07, 0.12][age], stoop: OnStage['stoop'] = []
      if (bend) object.traverse((o) => { if (/Spine1?$|Neck$/.test(o.name)) stoop.push({ bone: o, by: bend }) })
      await warm(gl, object, camera, scene)
      if (!live) return
      next.current = { id: person, mixer, object, stoop }
      // The neighbours the arrows lead to.
      for (const d of [1, -1]) {
        const p = risk.people.find((x) => x.gender === row.gender && x.band === BANDS[(age + d + BANDS.length) % BANDS.length])
        if (p) loadModel(pathOf(p)).catch(() => {})
      }
    }).catch(() => live && setApp({ failed: 'This person could not be loaded. Check your connection and try again.' }))
    return () => { live = false }
  }, [person, risk, gl, camera, scene])

  useFrame(({ clock }, dt) => {
    const app = getApp(), g = root.current!, step = Math.min(dt, 0.05)
    const shown = story.t < 0.303
    g.visible = shown || warming()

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
    if (!shown) {
      for (const l of [key, rimL, rimR, fill]) l.current!.intensity = 0
      return
    }
    const who = now.current
    if (who) {
      who.mixer.update(step)
      for (const s of who.stoop) s.bone.rotateZ(-s.by)
    }

    const on = lamp(beat('strike')) * (1 - beat('lightsOut')) * lamp(house.current)
    const back = (1 - beat('lightsOut')) * (0.35 + 0.65 * house.current)
    key.current!.intensity = 400 * on
    fill.current!.intensity = 4.5 * on
    // Before the reveal only the edges catch light: someone is there, but who?
    rimL.current!.intensity = back * (150 - 60 * on)
    rimR.current!.intensity = back * (110 - 50 * on)
    const rate = app.risk?.people.find((p) => p.id === app.shownPerson)?.rate ?? 100
    tint.set(danger(rateDanger(rate))).lerp(COOL, 0.45)
    rimL.current!.color.lerp(on > 0.5 ? tint : COOL, 0.08)
    cone.uniforms.uPower.value = 0.6 * on
    cone.uniforms.uTime.value = reducedMotion ? 0 : clock.elapsedTime
  })

  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={key} position={[0.9, 6.6, 4.1]} target={target} angle={0.17} penumbra={0.55} color="#ffe9cf" intensity={0}
        castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.015} shadow-radius={5}
      />
      <spotLight ref={rimL} position={[-2.8, 2.1, -3]} target={target} angle={0.24} penumbra={0.8} color="#bcd2d6" intensity={0} />
      <spotLight ref={rimR} position={[2.9, 1.9, -2.8]} target={target} angle={0.24} penumbra={0.8} color="#9fc0c9" intensity={0} />
      <pointLight ref={fill} position={[-1.5, 1.5, 3.4]} color="#ffd9b0" distance={8} intensity={0} />
      <group ref={root}>
      <mesh material={cone} geometry={coneShape} rotation={[0.555, 0, -0.115]} position={[0, -0.02, 0.05]} renderOrder={3} />
      <group ref={slot} rotation={[0, 0.1, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[14, 64]} />
        <MeshReflectorMaterial
          resolution={512} blur={[260, 90]} mixBlur={1} mixStrength={2.2} mirror={0.45} depthScale={0.6}
          minDepthThreshold={0.2} maxDepthThreshold={1.2} color="#4a5552" roughness={0.62} metalness={0.25}
        />
      </mesh>
      </group>
    </>
  )
}
