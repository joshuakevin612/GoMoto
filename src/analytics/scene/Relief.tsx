import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { asset } from '../risk'
import { getApp, setApp, useApp } from '../store'
import { clamp01, easeInOutSine } from '../../landing/timeline'
import { boot, reducedMotion, story, warming } from '../story'
import { buildLand, SINK, type Land, type Outline } from './land'

const grainShader = {
  vertexShader: /* glsl */ `
    attribute float aState; attribute float aRand;
    uniform float uRise; uniform float uTime; uniform float uScale; uniform float uHover; uniform float uPick; uniform vec3 uTouch; uniform float uTouchOn;
    varying vec3 vColor; varying float vLit;
    void main() {
      vec3 p = position;
      // Each grain drops in and settles as its hill rises.
      float k = clamp((uRise - aRand * 0.45) / 0.55, 0.0, 1.0); k = 1.0 - pow(1.0 - k, 3.0);
      p.y = p.y * uRise + (1.0 - k) * (1.6 + aRand * 2.2);
      // Grains near the pointer lift away from the ground.
      float d = distance(p.xz, uTouch.xz);
      float push = uTouchOn * exp(-d * d * 22.0);
      p.y += push * (0.07 + 0.16 * aRand) * (0.85 + 0.15 * sin(uTime * 2.4 + aRand * 40.0));
      float mine = 1.0 - step(0.5, abs(aState - uPick));
      float over = 1.0 - step(0.5, abs(aState - uHover));
      vLit = mix(1.0, mix(0.26, 1.15, mine), step(-0.5, uPick)) * mix(1.0, 1.3, over);
      vColor = color;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uScale * (0.0105 + 0.0075 * aRand) * smoothstep(0.0, 0.2, k) / -mv.z;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vColor; varying float vLit;
    void main() {
      // Each point is drawn as a small lit ball.
      vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
      if (r > 1.0) discard;
      vec3 n = vec3(q.x, -q.y, sqrt(1.0 - r)), sun = normalize(vec3(-0.6, 0.45, 0.6));
      float l = max(dot(n, sun), 0.0);
      float shine = pow(max(reflect(-sun, n).z, 0.0), 24.0);
      gl_FragColor = vec4((vColor * (0.3 + 0.95 * l) + shine * 0.16) * vLit, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}

/**
 * Where the map is looking from, and the point its label sits on. `turn` and `tilt` are set by dragging.
 * `sink` runs 0 to 1 on its own each time the screen opens: the pits sink and the grains pour in.
 */
export const mapView = { turn: 0, tilt: 0, zoom: 1, focus: new THREE.Vector3(0, -0.15, 0.15), spot: new THREE.Vector3(), sink: 0 }
const HOME = new THREE.Vector3(0, -0.15, 0.15)
const SINK_TIME = 2.6
export const sunk = () => easeInOutSine(clamp01(mapView.sink))
/** The map answers the pointer only once it has settled. */
const awake = () => mapView.sink > 0.85

export function Relief() {
  const risk = useApp((s) => s.risk)
  const [land, setLand] = useState<Land | null>(null)
  const root = useRef<THREE.Group>(null), ground = useRef<THREE.Mesh>(null)
  const { gl, camera } = useThree()

  useEffect(() => {
    if (!risk) return
    let live = true
    fetch(asset('india.json')).then((r) => r.json()).then((j: { states: Outline[] }) => live && setLand(buildLand(j.states, risk.states)))
      .catch(() => live && setApp({ failed: 'The map could not be loaded. Check your connection and reload the page.' }))
    return () => { live = false }
  }, [risk])

  const grains = useMemo(() => new THREE.ShaderMaterial({
    ...grainShader, vertexColors: true,
    uniforms: {
      uRise: { value: 0 }, uTime: { value: 0 }, uScale: { value: 1000 }, uHover: { value: -1 }, uPick: { value: -1 },
      uTouch: { value: new THREE.Vector3(99, 0, 99) }, uTouchOn: { value: 0 },
    },
  }), [])
  const rings = useMemo(() => ({ uLo: { value: 50 }, uHi: { value: 100 } }), [])
  const soil = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uHover: grains.uniforms.uHover, uPick: grains.uniforms.uPick, uLo: rings.uLo, uHi: rings.uHi })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aState; varying float vLit; varying float vH; uniform float uHover; uniform float uPick;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vH = position.y;
          vLit = mix(1.0, mix(0.5, 1.4, 1.0 - step(0.5, abs(aState - uPick))), step(-0.5, uPick)) * mix(1.0, 1.7, 1.0 - step(0.5, abs(aState - uHover)));`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vLit; varying float vH; uniform float uLo; uniform float uHi;`)
        // A pale ring on the walls at every ₹10, measured the same way as the grain line in each pit.
        .replace('#include <color_fragment>', `#include <color_fragment>
          float sunk = -vH;
          float rupee = uLo + (sunk - ${SINK.base.toFixed(4)}) / ${SINK.range.toFixed(4)} * (uHi - uLo);
          float off = abs(fract(rupee / 10.0 + 0.5) - 0.5) * 10.0;
          float ring = (1.0 - smoothstep(0.0, max(fwidth(rupee) * 1.4, 0.15), off)) * step(${SINK.base.toFixed(4)}, sunk);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.84), ring * 0.6);
          diffuseColor.rgb *= vLit;`)
    }
    return m
  }, [grains, rings])

  // Hover, drag to turn, click to open. Up-and-down swipes still scroll the page.
  useEffect(() => {
    const el = gl.domElement
    if (!land) return
    const ray = new THREE.Raycaster(), at = new THREE.Vector2()
    let from: { x: number; y: number; turn: number; tilt: number } | null = null, dragged = false
    const locate = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ray.setFromCamera(at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      return land.locate(ray.ray)
    }
    const hover = (name: string | null) => { if (name !== getApp().hover) setApp({ hover: name }) }
    const down = (e: PointerEvent) => {
      dragged = false
      from = awake() && e.button === 0 ? { x: e.clientX, y: e.clientY, turn: mapView.turn, tilt: mapView.tilt } : null
    }
    const move = (e: PointerEvent) => {
      if (from) {
        const dx = e.clientX - from.x, dy = e.clientY - from.y
        if (!dragged && Math.hypot(dx, dy) > 5) { dragged = true; hover(null); el.setPointerCapture(e.pointerId) }
        if (dragged) {
          mapView.turn = THREE.MathUtils.clamp(from.turn - dx * 0.004, -1.1, 1.1)
          if (e.pointerType === 'mouse') mapView.tilt = THREE.MathUtils.clamp(from.tilt + dy * 0.003, -0.4, 0.45)
        }
        return
      }
      if (e.pointerType !== 'mouse') return
      const f = awake() ? locate(e) : null
      if (f) grains.uniforms.uTouch.value.copy(f.at)
      hover(f?.name ?? null)
      el.style.cursor = f ? 'pointer' : awake() ? 'grab' : ''
    }
    const up = (e: PointerEvent) => {
      if (from && !dragged) {
        const f = locate(e)
        setApp({ state: f && f.name !== getApp().state ? f.name : null, hover: null })
      }
      from = null
    }
    const leave = () => { from = null; hover(null) }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('pointercancel', leave)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('pointercancel', leave)
    }
  }, [land, gl, camera, grains])

  const sky = useRef<THREE.HemisphereLight>(null), sun = useRef<THREE.DirectionalLight>(null)
  useEffect(() => {
    if (!land) return
    boot.land = true
    rings.uLo.value = land.scale.lo
    rings.uHi.value = land.scale.hi
  }, [land, rings])
  useFrame(({ clock, size, camera: cam }, dt) => {
    const app = getApp(), shown = story.screen === 'states', g = root.current!
    mapView.sink = shown ? (reducedMotion ? 1 : Math.min(1, mapView.sink + Math.min(dt, 0.05) / SINK_TIME)) : 0
    const rise = sunk()
    g.visible = shown || warming()
    sky.current!.intensity = shown ? 0.4 : 0
    sun.current!.intensity = shown ? 2.6 : 0
    // In the warm-up the grains must have a size, or the graphics card skips them and stalls later.
    if (warming()) grains.uniforms.uRise.value = 1
    if (!land || !shown) return
    const u = grains.uniforms, step = Math.min(dt, 0.05)
    u.uRise.value = rise
    u.uTime.value = reducedMotion ? 0 : clock.elapsedTime
    u.uScale.value = (size.height * gl.getPixelRatio()) / Math.tan(THREE.MathUtils.degToRad((cam as THREE.PerspectiveCamera).fov / 2))
    u.uHover.value = app.hover ? land.names.indexOf(app.hover) : -1
    u.uPick.value = app.state ? land.names.indexOf(app.state) : -1
    u.uTouchOn.value += ((app.hover && !reducedMotion ? 1 : 0) - u.uTouchOn.value) * (1 - Math.exp(-step / 0.15))
    ground.current!.scale.y = Math.max(0.02, rise)

    const ease = 1 - Math.exp(-step / 0.45), pick = app.state ? land.peak.get(app.state) : undefined
    mapView.focus.lerp(pick ?? HOME, ease)
    const want = app.state ? THREE.MathUtils.clamp(0.22 + (land.reach.get(app.state) ?? 1) * 0.19, 0.4, 0.62) : 1
    mapView.zoom += (want - mapView.zoom) * ease
    const top = land.peak.get(app.hover ?? app.state ?? app.risk?.states[0].id ?? '')
    if (top) mapView.spot.set(top.x, top.y * rise + 0.06, top.z)
  })

  return (
    <>
      <hemisphereLight ref={sky} args={['#b9d0d2', '#101b1d', 0]} />
      {/* Low, raking light: the pit walls throw shadows across the grains, so depth reads at a glance. */}
      <directionalLight
        ref={sun} position={[-6, 3.4, 4.2]} intensity={0} color="#ffe6c9" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.02}
        shadow-camera-left={-6.5} shadow-camera-right={6.5} shadow-camera-top={6.5} shadow-camera-bottom={-6.5} shadow-camera-near={0.5} shadow-camera-far={25}
      />
      <group ref={root}>
      {land && (
        <>
          <mesh ref={ground} geometry={land.surface} material={soil} frustumCulled={false} castShadow receiveShadow />
          <points geometry={land.grains} material={grains} frustumCulled={false} />
        </>
      )}
      </group>
    </>
  )
}
