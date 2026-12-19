import { useMemo } from 'react'
import * as THREE from 'three'
import { natural, useSurface } from './surfaces'
import { rubberAlpha } from './textures'
import { D_STOP, ROAD_HALF_WIDTH as W, ribbonGeometry } from './track'

const asphaltShader = natural(9, 0.5)
const grassShader = natural(14, 0.75)
const gravelShader = natural(6, 0.35)
const wornShader = natural(1.6, 0.55)

/** Dark rubber laid on the asphalt: the racing line and the braking marks. */
function Rubber({ geometry, opacity, alpha }: { geometry: THREE.BufferGeometry; opacity: number; alpha: THREE.Texture }) {
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial
        color="#0b0b0c"
        roughness={0.62}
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
  const asphalt = useSurface('asphalt', 4)
  const paint = useSurface('asphalt', 0.5, 1)
  const kerb = useSurface('concrete', 0.6, 1)
  const grass = useSurface('grass', 260)
  const gravel = useSurface('gravel', 3.5, 0.5)

  const geo = useMemo(() => {
    const red = new THREE.Color('#8f1712')
    const white = new THREE.Color('#d6d2c8')
    const stripes = { length: 1.5, a: red, b: white }
    // Kerbs have a real profile: a ramp up from the road, a crown, and a drop to the run-off.
    const kerbs = [1, -1].flatMap((s) => {
      const strip = (a: number, b: number, ya: number, yb: number) =>
        s > 0
          ? ribbonGeometry(W + a, W + b, { y: ya, yb, step: 0.5, tile: 2, colors: stripes })
          : ribbonGeometry(-W - b, -W - a, { y: yb, yb: ya, step: 0.5, tile: 2, colors: stripes })
      return [strip(0, 0.75, 0.004, 0.085), strip(0.75, 1.05, 0.085, 0.085), strip(1.05, 1.3, 0.085, 0.004)]
    })
    return {
      road: ribbonGeometry(-W, W, { tile: W * 2, step: 0.5 }),
      edges: [ribbonGeometry(W - 0.42, W - 0.27, { y: 0.004, tile: 2 }), ribbonGeometry(-W + 0.27, -W + 0.42, { y: 0.004, tile: 2 })],
      kerbs,
      // Tarmac run-off just past the kerbs, once painted green.
      runoff: [ribbonGeometry(W + 1.3, W + 4, { y: 0.005, tile: 3 }), ribbonGeometry(-W - 3.2, -W - 1.3, { y: 0.005, tile: 3 })],
      // Gravel trap on the outside of the corner.
      gravel: ribbonGeometry(W + 4, W + 11, { y: 0.01, step: 1 }),
      line: ribbonGeometry((d) => racingLine(d) - 1.5, (d) => racingLine(d) + 1.5, { y: 0.002, step: 0.5, tile: 9 }),
      // Braking marks into the stopping point: two pairs of tyre tracks.
      skids: [-0.82, 0.82].flatMap((x) => [
        ribbonGeometry(x - 0.17, x + 0.17, { y: 0.0025, step: 0.5, from: D_STOP - 34, to: D_STOP - 1 }),
        ribbonGeometry(x - 0.14 + 0.25, x + 0.14 + 0.25, { y: 0.0025, step: 0.5, from: D_STOP - 21, to: D_STOP - 3 }),
      ]),
    }
  }, [])

  const rubber = rubberAlpha()
  const skid = useMemo(() => {
    const t = rubber.clone()
    t.repeat.set(1, 1 / 6)
    t.needsUpdate = true
    return t
  }, [rubber])

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial {...grass} color="#75875a" onBeforeCompile={grassShader} />
      </mesh>

      <mesh geometry={geo.road} receiveShadow>
        <meshStandardMaterial {...asphalt} color="#8c8987" onBeforeCompile={asphaltShader} />
      </mesh>

      <Rubber geometry={geo.line} opacity={0.4} alpha={rubber} />
      {geo.skids.map((g, i) => (
        <Rubber key={i} geometry={g} opacity={i % 2 ? 0.4 : 0.6} alpha={skid} />
      ))}

      {geo.edges.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial
            normalMap={paint.normalMap}
            color="#c9c6bd"
            roughness={0.7}
            onBeforeCompile={wornShader}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>
      ))}

      {geo.kerbs.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial {...kerb} color="#ffffff" vertexColors onBeforeCompile={wornShader} />
        </mesh>
      ))}

      {geo.runoff.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial {...paint} color="#8fa188" onBeforeCompile={asphaltShader} />
        </mesh>
      ))}

      <mesh geometry={geo.gravel} receiveShadow>
        <meshStandardMaterial {...gravel} color="#cdbfa6" onBeforeCompile={gravelShader} />
      </mesh>
    </group>
  )
}
