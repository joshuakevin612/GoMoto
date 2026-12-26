// The Matrix, drawn as one landscape instead of a grid: a sheet of fine light threads. Each kind of driver is a
// place on it, and it rises and turns from green to red as they cost more. Change the state or the comparison and
// a swell runs through the sheet as it takes its new shape. One surface, so nothing is ever cut into boxes.
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { cellAt, extremes, RANGE, shapeOf, shareOf } from '../matrix'
import { SCALE, type Compare } from '../risk'
import { getApp, useApp } from '../store'
import { reducedMotion, story, warming } from '../story'
import { DEEP, fit, labels, room, spots, TALL, WIDE } from './figures'

const NX = 150, NZ = 96
/** 54 threads put one exactly through every row, whether there are six rows or two. */
const THREADS = 54

const vertex = /* glsl */ `
  attribute float aRise; attribute vec2 aSlope;
  uniform float uTime, uStill;
  varying vec2 vAt; varying float vRise; varying vec2 vSlope; varying float vFar;
  void main() {
    vAt = uv; vRise = aRise; vSlope = aSlope;
    vec3 p = position;
    // The sheet breathes, most at its loose edges, too little anywhere to change what it says.
    float loose = 0.012 + 0.05 * (smoothstep(0.1, 0.0, uv.x) + smoothstep(0.9, 1.0, uv.x));
    p.y = aRise * ${TALL.toFixed(2)} + uStill * loose * sin(p.x * 1.6 + p.z * 1.1 - uTime * 0.7);
    vec4 v = modelViewMatrix * vec4(p, 1.0);
    vFar = -v.z;
    gl_Position = projectionMatrix * v;
  }`
const fragment = /* glsl */ `
  uniform vec2 uFocus; uniform vec3 uInk[4]; uniform vec3 uNight; uniform float uTime, uStill, uShow;
  varying vec2 vAt; varying float vRise; varying vec2 vSlope; varying float vFar;
  void main() {
    float rate = ${RANGE[0]}.0 * pow(${(RANGE[1] / RANGE[0]).toFixed(5)}, vRise);
    float x = clamp((rate - 50.0) / 90.0, 0.0, 1.0) * 3.0;
    vec3 ink = x < 1.0 ? mix(uInk[0], uInk[1], x) : x < 2.0 ? mix(uInk[1], uInk[2], x - 1.0) : mix(uInk[2], uInk[3], x - 2.0);
    float row = vAt.y * ${THREADS}.0, d = abs(fract(row) - 0.5), px = fwidth(row);
    float thread = 1.0 - smoothstep(0.35 * px, 1.25 * px, d);
    // Far away the threads close up into an even sheen instead of shimmering.
    thread = mix(thread, 0.34, smoothstep(0.2, 0.5, px));
    float away = (vAt.y - uFocus.y) * ${THREADS}.0;
    float chosen = 1.0 - smoothstep(0.7 * px, 1.9 * px, abs(away));
    float halo = exp(-away * away / 5.0);
    float column = exp(-pow((vAt.x - uFocus.x) * 13.0, 2.0));
    // Lit from the upper left, so slopes read as slopes.
    vec3 n = normalize(vec3(-vSlope.x, 1.0, -vSlope.y));
    float lit = 0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.55, 0.62, 0.4))));
    float run = uStill * 0.22 * pow(0.5 + 0.5 * sin(vAt.x * 9.0 - uTime * 0.8 + sin(vAt.y * 21.0) * 1.4), 6.0);
    vec3 col = uNight + ink * lit * (0.085 + 0.09 * column);
    col += ink * thread * (0.40 + 0.5 * lit * lit + run + 0.35 * column);
    col += ink * halo * 0.16;
    col = mix(col, mix(ink, vec3(1.0), 0.45), chosen);
    float edge = smoothstep(0.0, 0.07, vAt.x) * smoothstep(1.0, 0.945, vAt.x) * smoothstep(0.0, 0.05, vAt.y) * smoothstep(1.0, 0.93, vAt.y);
    gl_FragColor = vec4(mix(uNight, col, edge * uShow), 1.0);
  }`

/** A smooth line through the values that never overshoots them, level past both ends. Values sit at (i + 0.5) / n. */
function curve(y: number[], at: number) {
  const n = y.length, x = at * n - 0.5
  if (x <= 0) return y[0]
  if (x >= n - 1) return y[n - 1]
  const i = Math.floor(x), t = x - i, d = (k: number) => (k < 0 || k > n - 2 ? 0 : y[k + 1] - y[k])
  const slope = (k: number) => { const a = d(k - 1), b = d(k); return a * b <= 0 ? 0 : (2 * a * b) / (a + b) }
  const a = slope(i), b = slope(i + 1), t2 = t * t, t3 = t2 * t
  return y[i] * (2 * t3 - 3 * t2 + 1) + a * (t3 - 2 * t2 + t) + y[i + 1] * (3 * t2 - 2 * t3) + b * (t3 - t2)
}

class Sheet {
  key = ''
  rise = new Float32Array(NX * NZ)
  speed = new Float32Array(NX * NZ)
  goal = new Float32Array(NX * NZ)
  next = new Float32Array(NX * NZ)
  wait = new Float32Array(NX * NZ).fill(-1)
  slope = new Float32Array(NX * NZ * 2)
  focus = new THREE.Vector2(0.5, 0.5)
  show = 0
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>

  constructor() {
    const g = new THREE.BufferGeometry(), p = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2), index: number[] = []
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, u = i / (NX - 1), v = j / (NZ - 1)
      p.set([(u - 0.5) * WIDE, 0, (v - 0.5) * DEEP], k * 3)
      uv.set([u, v], k * 2)
      if (i < NX - 1 && j < NZ - 1) index.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1)
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aRise', new THREE.BufferAttribute(this.rise, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSlope', new THREE.BufferAttribute(this.slope, 2).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(index)
    // Written straight to the screen, so the scale is in the same plain sRGB as the page.
    const raw = (h: string) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number])
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide,
      uniforms: { uFocus: { value: this.focus }, uInk: { value: SCALE.map(raw) }, uNight: { value: raw('#0a1416') }, uTime: { value: 0 }, uStill: { value: reducedMotion ? 0 : 1 }, uShow: { value: 0 } },
    }))
    this.mesh.frustumCulled = false
  }

  /** Take a new shape. The swell starts at the map for a new state, and in the middle for a new comparison. */
  aim(place: string, compare: Compare) {
    const m = getApp().risk!.matrix, [nr, nc] = shapeOf(compare), opening = !this.key, turn = !opening && this.key.split('|')[1] !== compare
    this.key = `${place}|${compare}`
    const rows = Array.from({ length: nr }, (_, r) => Array.from({ length: nc }, (_, c) => shareOf(cellAt(m, place, compare, r, c)[0])))
    for (let i = 0; i < NX; i++) {
      const u = i / (NX - 1), across = rows.map((r) => curve(r, u))
      for (let j = 0; j < NZ; j++) {
        const v = j / (NZ - 1), k = j * NX + i
        this.next[k] = curve(across, v)
        if (opening) { this.rise[k] = this.goal[k] = 0; this.speed[k] = 0 }
        if (reducedMotion) { this.rise[k] = this.goal[k] = this.next[k]; this.wait[k] = -1 }
        else this.wait[k] = turn ? Math.hypot(u - 0.5, (v - 0.5) * 0.6) * 0.5 : u * 0.75 + v * 0.12 + (opening ? 0.15 : 0)
      }
    }
    if (opening) this.show = 0
  }

  step(dt: number, focus: [number, number], [nr, nc]: [number, number]) {
    const stiff = 4.6, e = Math.exp(-stiff * dt)
    for (let k = 0; k < this.rise.length; k++) {
      if (this.wait[k] >= 0 && (this.wait[k] -= dt) < 0) { this.goal[k] = this.next[k]; this.speed[k] += 0.62 }
      const d = this.rise[k] - this.goal[k], c = (this.speed[k] + stiff * d) * dt
      this.speed[k] = (this.speed[k] - stiff * c) * e
      this.rise[k] = this.goal[k] + (d + c) * e
    }
    const sx = (TALL * (NX - 1)) / WIDE / 2, sz = (TALL * (NZ - 1)) / DEEP / 2
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i
      this.slope[k * 2] = (this.rise[j * NX + Math.min(NX - 1, i + 1)] - this.rise[j * NX + Math.max(0, i - 1)]) * sx
      this.slope[k * 2 + 1] = (this.rise[Math.min(NZ - 1, j + 1) * NX + i] - this.rise[Math.max(0, j - 1) * NX + i]) * sz
    }
    this.mesh.geometry.getAttribute('aRise').needsUpdate = true
    this.mesh.geometry.getAttribute('aSlope').needsUpdate = true
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 9)
    this.focus.x += ((focus[1] + 0.5) / nc - this.focus.x) * k
    this.focus.y += ((focus[0] + 0.5) / nr - this.focus.y) * k
    this.show += (1 - this.show) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 2.4))
  }
  heightAt(u: number, v: number) { return this.rise[Math.round(v * (NZ - 1)) * NX + Math.round(u * (NX - 1))] * TALL }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

export function Terrain() {
  const place = useApp((s) => s.place), compare = useApp((s) => s.compare), size = useThree((s) => s.size)
  const sheet = useMemo(() => new Sheet(), []), v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => () => sheet.dispose(), [sheet])

  useFrame(({ clock, camera }, dt) => {
    const app = getApp(), shown = story.screen === 'matrix'
    sheet.mesh.visible = (shown || warming()) && !!app.risk
    if (!shown) { sheet.key = ''; return }
    if (!app.risk || !app.ready) return
    if (sheet.key !== `${place}|${compare}`) sheet.aim(place, compare)
    sheet.mesh.scale.set(fit.x, 1, fit.z)
    const [nr, nc] = shapeOf(compare), focus = app.cell ?? extremes(app.risk.matrix, place, compare).dear
    sheet.step(Math.min(dt, 0.04), focus, [nr, nc])
    const u = sheet.mesh.material.uniforms
    u.uTime.value = clock.elapsedTime
    u.uShow.value = sheet.show

    // The page's labels follow the ground.
    const on = (x: number, y: number, z: number) => { v.set(x * fit.x, y, z * fit.z).project(camera); return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height } }
    const X = (c: number) => ((c + 0.5) / nc - 0.5) * WIDE, Z = (r: number) => ((r + 0.5) / nr - 0.5) * DEEP
    spots.length = nr * nc
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) spots[r * nc + c] = on(X(c), sheet.heightAt((c + 0.5) / nc, (r + 0.5) / nr), Z(r))
    const put = (el: HTMLElement | null | undefined, x: number, y: number, o: number) => {
      if (!el) return
      el.style.opacity = o.toFixed(2)
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
    // Figures ride the lit thread as it glides from row to row.
    const row = sheet.focus.y
    for (let c = 0; c < nc; c++) {
      const at = (c + 0.5) / nc, h = sheet.heightAt(at, row), p = on(X(c), h, (row - 0.5) * DEEP), el = labels.figures[c]
      put(el, p.x, p.y, sheet.show)
      if (!el) continue
      const text = `₹${Math.round(RANGE[0] * Math.pow(RANGE[1] / RANGE[0], h / TALL))}`
      if (el.firstChild!.nodeValue !== text) el.firstChild!.nodeValue = text
    }
    // Row names share one left edge and never touch; column names stand on one level line, each tied to the sheet above it.
    let last = -Infinity
    for (let r = 0; r < nr; r++) {
      last = Math.max(last + 20, on(-WIDE / 2, sheet.heightAt(0.05, (r + 0.5) / nr), Z(r)).y)
      put(labels.rows[r], room.names, last, sheet.show)
    }
    for (let c = 0; c < nc; c++) {
      const p = on(X(c), 0, DEEP / 2), el = labels.cols[c]
      put(el, p.x, p.y, sheet.show)
      el?.style.setProperty('--drop', `${Math.max(0, p.y - on(X(c), sheet.heightAt((c + 0.5) / nc, 0.97), DEEP / 2).y).toFixed(1)}px`)
    }
  })
  return <primitive object={sheet.mesh} visible={false} />
}
