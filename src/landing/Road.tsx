import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { gravelTexture, grassTexture, rubberAlpha } from './textures'
import { D_STOP, ROAD_HALF_WIDTH as W, ribbonGeometry } from './track'

const ASPHALT = {
  map: `${import.meta.env.BASE_URL}textures/asphalt/asphalt_diff.jpg`,
  normalMap: `${import.meta.env.BASE_URL}textures/asphalt/asphalt_nor_gl.jpg`,
  roughnessMap: `${import.meta.env.BASE_URL}textures/asphalt/asphalt_rough.jpg`,
}

function useAsphalt(repeat: number) {
  const tex = useTexture(ASPHALT)
  return useMemo(() => {
    const out = {} as typeof tex
    for (const [k, t] of Object.entries(tex) as [keyof typeof tex, THREE.Texture][]) {
      const c = t.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(repeat, repeat)
      c.anisotropy = 16
      if (k === 'map') c.colorSpace = THREE.SRGBColorSpace
      c.needsUpdate = true
      out[k] = c
    }
    return out
  }, [tex, repeat])
}

function tiled(base: THREE.Texture, x: number, y: number) {
  const t = base.clone()
  t.repeat.set(x, y)
  t.needsUpdate = true
  return t
}

/** Road paint: slightly glossy, offset so it never z-fights the asphalt. */
function Paint({ geometry, color }: { geometry: THREE.BufferGeometry; color: string }) {
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial color={color} roughness={0.55} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  )
}

/** Dark rubber laid on the asphalt: the racing line and the braking marks. */
function Rubber({ geometry, opacity, alpha }: { geometry: THREE.BufferGeometry; opacity: number; alpha: THREE.Texture }) {
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial
        color="#060606"
        roughness={0.42}
        transparent
        opacity={opacity}
        alphaMap={alpha}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  )
}

// The racing line: wide on the way in, clipping the inside at the apex, wide again on exit.
const APEX = D_STOP + 6
const racingLine = (d: number) => 3.2 - 6.6 * Math.exp(-(((d - APEX) / 32) ** 2))

export default function Road() {
  const road = useAsphalt(3)
  const paint = useAsphalt(4)

  const geo = useMemo(() => {
    const red = new THREE.Color('#c40c0c')
    const white = new THREE.Color('#e9e9e9')
    return {
      road: ribbonGeometry(-W, W, { tile: W * 2, step: 0.5 }),
      centre: ribbonGeometry(-0.09, 0.09, { y: 0.003, dash: { on: 3, off: 4.5 } }),
      edgeL: ribbonGeometry(W - 0.5, W - 0.3, { y: 0.003 }),
      edgeR: ribbonGeometry(-W + 0.3, -W + 0.5, { y: 0.003 }),
      kerbL: ribbonGeometry(W, W + 1.2, { y: 0.03, step: 1, colors: { length: 1, a: red, b: white } }),
      kerbR: ribbonGeometry(-W - 1.2, -W, { y: 0.03, step: 1, colors: { length: 1, a: red, b: white } }),
      // Painted run-off just past the kerbs (green on the inside, wider on the outside of the corner).
      runoffL: ribbonGeometry(W + 1.2, W + 4, { y: 0.005, tile: 4 }),
      runoffR: ribbonGeometry(-W - 3.2, -W - 1.2, { y: 0.005, tile: 4 }),
      // Gravel trap on the outside of the corner.
      gravel: ribbonGeometry(W + 4, W + 11, { y: 0.004, step: 1 }),
      line: ribbonGeometry((d) => racingLine(d) - 1.35, (d) => racingLine(d) + 1.35, { y: 0.002, step: 0.5 }),
      // Braking marks into the stopping point: two pairs of tyre tracks.
      skids: [-0.82, 0.82].flatMap((x) => [
        ribbonGeometry(x - 0.17, x + 0.17, { y: 0.0025, step: 0.5, from: D_STOP - 34, to: D_STOP - 1 }),
        ribbonGeometry(x - 0.14 + 0.25, x + 0.14 + 0.25, { y: 0.0025, step: 0.5, from: D_STOP - 21, to: D_STOP - 3 }),
      ]),
    }
  }, [])

  const tex = useMemo(() => {
    const alpha = rubberAlpha()
    return {
      grass: tiled(grassTexture(), 150, 150),
      gravel: tiled(gravelTexture(), 7 / 3, 1 / 3),
      rubber: alpha,
      skid: tiled(alpha, 1, 1 / 6),
    }
  }, [])

  return (
    <group>
      {/* Grass infield and surrounds */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial map={tex.grass} color="#9aa58c" roughness={0.95} />
      </mesh>

      <mesh geometry={geo.road} receiveShadow>
        <meshStandardMaterial {...road} color="#8d8d93" normalScale={new THREE.Vector2(1.2, 1.2)} />
      </mesh>

      <Rubber geometry={geo.line} opacity={0.5} alpha={tex.rubber} />
      {geo.skids.map((g, i) => (
        <Rubber key={i} geometry={g} opacity={i % 2 ? 0.55 : 0.75} alpha={tex.skid} />
      ))}

      <Paint geometry={geo.centre} color="#f2c400" />
      <Paint geometry={geo.edgeL} color="#e6e6e6" />
      <Paint geometry={geo.edgeR} color="#e6e6e6" />

      {[geo.kerbL, geo.kerbR].map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.5} />
        </mesh>
      ))}

      {[geo.runoffL, geo.runoffR].map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial normalMap={paint.normalMap} roughnessMap={paint.roughnessMap} color="#2f6a3c" />
        </mesh>
      ))}

      <mesh geometry={geo.gravel} receiveShadow>
        <meshStandardMaterial map={tex.gravel} color="#c9c2b4" roughness={1} />
      </mesh>
    </group>
  )
}
