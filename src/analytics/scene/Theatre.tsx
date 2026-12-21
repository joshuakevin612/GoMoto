import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { danger, rateDanger } from '../risk'
import { beat, lamp, reducedMotion, story, warming } from '../story'

// The one stage People and Vehicles share: a dark hall, a polished floor, a spotlight in the haze.
// The light takes the colour of the subject's liability: green when they cost little to cover, red when
// they cost more than they bring in.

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

/**
 * Written each frame by whoever is on stage (Person or Vehicle, which run first):
 * `house` drops to 0 while subjects change places, `reach` is how far the light must spread (m),
 * `height` where it aims, `rate` the subject's claims per ₹100.
 */
export const stage = { house: 1, reach: 0.6, height: 1, rate: 100, on: 0 }

const LAMP = new THREE.Vector3(0.9, 6.6, 4.1), WHITE = new THREE.Color('#fff4e6'), COOL = new THREE.Color('#bcd2d6')

export function Theatre() {
  const root = useRef<THREE.Group>(null), shaftMesh = useRef<THREE.Mesh>(null)
  const key = useRef<THREE.SpotLight>(null), rimL = useRef<THREE.SpotLight>(null), rimR = useRef<THREE.SpotLight>(null), fill = useRef<THREE.PointLight>(null)
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 1, 0); return o }, [])
  // The rims aim just over the subject, so their beams skim its edges instead of pooling on the floor in front.
  const over = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 1, 0); return o }, [])
  const cone = useMemo(() => new THREE.ShaderMaterial({
    ...shaft, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffe2bd') } },
  }), [])
  const coneShape = useMemo(() => new THREE.CylinderGeometry(0.1, 1.05, 7, 64, 1, true).translate(0, 3.5, 0), [])
  const tint = useMemo(() => new THREE.Color(), []), mix = useMemo(() => new THREE.Color(), [])

  useFrame(({ clock }) => {
    const s = story.screen, lit = s !== 'states'
    root.current!.visible = lit || warming()
    if (!lit) {
      for (const l of [key, rimL, rimR, fill]) l.current!.intensity = 0
      cone.uniforms.uPower.value = 0
      stage.on = 0
      return
    }
    const car = s === 'vehicles'
    const on = lamp(car ? beat('carStrike') : beat('strike')) * lamp(stage.house)
    stage.on = on
    // Painted parts need white light to be read, so the light pales as they take their colour.
    const pale = car ? beat('colour') * 0.85 : 0
    tint.set(danger(rateDanger(stage.rate)))
    cone.uniforms.uColor.value.copy(tint).lerp(WHITE, 0.04 + pale * 0.7)
    mix.copy(tint).lerp(WHITE, 0.14 + pale * 0.7)
    key.current!.color.lerp(mix, 0.12)

    const spread = Math.max(0.6, stage.reach * 1.18)
    target.position.set(0, stage.height, 0)
    over.position.set(0, car ? 2 : 1, 0)
    key.current!.angle = Math.atan(spread / LAMP.distanceTo(target.position)) + 0.02
    key.current!.intensity = (car ? 520 : 400) * on
    fill.current!.intensity = (car ? 3 : 4.5) * on
    // Before the reveal only the edges catch light: something is there, but what?
    const back = 0.35 + 0.65 * stage.house
    rimL.current!.intensity = back * (car ? 130 - 40 * on : 150 - 60 * on)
    rimR.current!.intensity = back * (car ? 95 - 30 * on : 110 - 50 * on)
    rimL.current!.color.lerp(on > 0.5 ? mix : COOL, 0.08)
    for (const r of [rimL, rimR]) r.current!.angle = car ? 0.22 : 0.24
    const k = spread / 0.6
    shaftMesh.current!.scale.set(k, 1, k)
    cone.uniforms.uPower.value = (car ? 0.45 : 0.6) * on
    cone.uniforms.uTime.value = reducedMotion ? 0 : clock.elapsedTime
  })

  return (
    <>
      <primitive object={target} />
      <primitive object={over} />
      <spotLight
        ref={key} position={LAMP.toArray()} target={target} angle={0.17} penumbra={0.55} color="#ffe9cf" intensity={0}
        castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.015} shadow-radius={5}
      />
      <spotLight ref={rimL} position={[-2.8, 2.1, -3]} target={over} angle={0.24} penumbra={0.8} color="#bcd2d6" intensity={0} />
      <spotLight ref={rimR} position={[2.9, 1.9, -2.8]} target={over} angle={0.24} penumbra={0.8} color="#9fc0c9" intensity={0} />
      <pointLight ref={fill} position={[-1.5, 1.5, 3.4]} color="#ffd9b0" distance={8} intensity={0} />
      <group ref={root}>
        <mesh ref={shaftMesh} material={cone} geometry={coneShape} rotation={[0.555, 0, -0.115]} position={[0, -0.02, 0.05]} renderOrder={3} />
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
