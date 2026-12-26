// The dashboard's ground: fog over a night road, lit from far off by lights that drift past. Broad and soft, with no
// lines or edges, so it moves without ever competing with the words. Changing page hurries it along for a moment.
import { useEffect, useRef } from 'react'
import { reducedMotion } from './motion'
import type { Theme } from './theme'

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
const FRAGMENT = `precision highp float;
  uniform vec2 uSize; uniform float uTime, uDay;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
  }
  float fog(vec2 p) { return 0.7 * noise(p) + 0.3 * noise(p * 1.9 + 7.1); }
  void main() {
    vec2 p = gl_FragCoord.xy / uSize.y;
    float wide = uSize.x / uSize.y, t = uTime;
    vec2 drift = vec2(fog(p * 1.3 + t * 0.045), fog(p * 1.3 + vec2(5.2, 1.3) - t * 0.038));
    float air = fog(p * vec2(1.1, 1.7) + drift * 1.5 + vec2(-t * 0.05, t * 0.012));
    air = smoothstep(0.15, 0.95, air);
    vec2 a = p - vec2(wide * (0.72 + 0.34 * sin(t * 0.083)), 0.12 + 0.12 * sin(t * 0.061));
    vec2 b = p - vec2(wide * (0.24 + 0.30 * sin(t * 0.067 + 2.1)), 0.86 + 0.10 * cos(t * 0.052));
    float warm = air * exp(-dot(a * vec2(0.85, 1.35), a * vec2(0.85, 1.35)) * 1.7);
    float cool = air * exp(-dot(b * vec2(0.8, 1.3), b * vec2(0.8, 1.3)) * 1.9);
    vec3 night = vec3(0.039, 0.075, 0.084) + warm * vec3(0.98, 0.66, 0.38) * 0.24 + cool * vec3(0.32, 0.47, 0.60) * 0.22;
    vec3 day = vec3(0.969, 0.965, 0.953) - warm * vec3(0.03, 0.10, 0.22) * 0.75 - cool * vec3(0.13, 0.09, 0.04) * 0.6;
    // A grain too fine to see keeps the slow gradients from banding.
    gl_FragColor = vec4(mix(night, day, uDay) + (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 160.0, 1.0);
  }`

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
  if (!gl) return null // the plain page colour shows instead
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(program, s)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  const size = gl.getUniformLocation(program, 'uSize'), time = gl.getUniformLocation(program, 'uTime'), day = gl.getUniformLocation(program, 'uDay')
  return (t: number, light: number) => {
    // Fog has no detail to lose, so it is drawn at half size.
    const w = Math.max(1, Math.round(canvas.clientWidth / 2)), h = Math.max(1, Math.round(canvas.clientHeight / 2))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
    gl.uniform2f(size, w, h)
    gl.uniform1f(time, t)
    gl.uniform1f(day, light)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

export function Backdrop({ theme, page }: { theme: Theme; page: string }) {
  const ref = useRef<HTMLCanvasElement>(null), want = useRef(theme), rush = useRef(0), redraw = useRef(() => {})
  useEffect(() => { want.current = theme; redraw.current() }, [theme])
  useEffect(() => { rush.current = 1 }, [page])
  useEffect(() => {
    const canvas = ref.current!, paint = start(canvas)
    if (!paint) { canvas.style.display = 'none'; return }
    const goal = () => (want.current === 'light' ? 1 : 0)
    if (reducedMotion()) {
      const still = () => paint(24, goal())
      still()
      redraw.current = still
      window.addEventListener('resize', still)
      return () => { redraw.current = () => {}; window.removeEventListener('resize', still) }
    }
    let t = 24, light = goal(), last = performance.now(), id = 0
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      t += dt * (1.6 + rush.current * 14)
      rush.current *= Math.exp(-dt * 2)
      light += (goal() - light) * (1 - Math.exp(-dt * 6))
      paint(t, light)
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [])
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
}
