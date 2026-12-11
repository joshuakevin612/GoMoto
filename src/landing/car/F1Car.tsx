import { RoundedBox, useScroll } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { PARTS, type PartId } from './parts'
import PartLabel from './PartLabel'
import { phasesAt, segment } from '../timeline'
import { TRACK_LENGTH, U_START, U_STOP } from '../track'

// ---------- materials (shared across parts) ----------
const red = new THREE.MeshPhysicalMaterial({
  color: '#d10500',
  roughness: 0.28,
  metalness: 0.25,
  clearcoat: 1,
  clearcoatRoughness: 0.1,
})
const carbon = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.45, metalness: 0.4 })
const rubber = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.9 })
const metal = new THREE.MeshStandardMaterial({ color: '#b9bcc4', roughness: 0.25, metalness: 0.95 })
const darkMetal = new THREE.MeshStandardMaterial({ color: '#4a4d55', roughness: 0.35, metalness: 0.9 })
const white = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.4 })
const yellow = new THREE.MeshStandardMaterial({ color: '#ffd400', roughness: 0.4 })

// ---------- part wrapper ----------
type Registry = Partial<Record<PartId, THREE.Group>>
type LabelRegistry = HTMLDivElement[]

function Part({
  id,
  groups,
  labels,
  children,
}: {
  id: PartId
  groups: Registry
  labels: LabelRegistry
  children: ReactNode
}) {
  const def = PARTS[id]
  return (
    <group
      position={def.position}
      ref={(g) => {
        if (g) groups[id] = g
      }}
    >
      {children}
      {def.label && (
        <PartLabel
          {...def.label}
          ref={(el) => {
            if (el && !labels.includes(el)) labels.push(el)
          }}
        />
      )}
    </group>
  )
}

// ---------- geometry for each part ----------
function Wheel({ radius, width }: { radius: number; width: number }) {
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh material={rubber} castShadow>
        <cylinderGeometry args={[radius, radius, width, 32]} />
      </mesh>
      {/* rims on both faces */}
      {[1, -1].map((s) => (
        <group key={s} position={[0, (s * width) / 2, 0]}>
          <mesh material={darkMetal} position={[0, s * 0.002, 0]}>
            <cylinderGeometry args={[radius * 0.62, radius * 0.62, 0.01, 24]} />
          </mesh>
          <mesh material={yellow} rotation={[Math.PI / 2, 0, 0]} position={[0, s * 0.004, 0]}>
            <torusGeometry args={[radius * 0.8, 0.012, 6, 40]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function SuspensionArms() {
  // Two wishbones per side reaching from the chassis out to the wheel hub.
  return (
    <>
      {[1, -1].map((s) =>
        [0.1, -0.1].map((y) => (
          <mesh
            key={`${s}${y}`}
            material={carbon}
            position={[0, y, s * 0.5]}
            rotation={[s * (y > 0 ? -0.15 : 0.1), 0, 0]}
          >
            <boxGeometry args={[0.05, 0.03, 0.55]} />
          </mesh>
        )),
      )}
      {/* push rods */}
      {[1, -1].map((s) => (
        <mesh key={s} material={metal} position={[0, 0.05, s * 0.42]} rotation={[s * 0.9, 0, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.4, 8]} />
        </mesh>
      ))}
    </>
  )
}

function Sidepod() {
  return (
    <>
      <RoundedBox args={[1.7, 0.42, 0.42]} radius={0.12} smoothness={4} material={red} castShadow />
      {/* intake */}
      <mesh material={carbon} position={[0.86, 0.04, 0]}>
        <boxGeometry args={[0.04, 0.26, 0.3]} />
      </mesh>
      <mesh material={white} position={[0.1, 0.212, 0]}>
        <boxGeometry args={[1.1, 0.004, 0.08]} />
      </mesh>
    </>
  )
}

// ---------- the car ----------
/** Simple code-built placeholder car, shown until a realistic model is in public/models/. */
export default function F1Car() {
  const scroll = useScroll()
  const groups = useRef<Registry>({}).current
  const labels = useRef<LabelRegistry>([]).current

  useFrame(() => {
    const { drive, explode } = phasesAt(scroll.offset)
    const travelled = drive * (U_STOP - U_START) * TRACK_LENGTH

    for (const id of Object.keys(PARTS) as PartId[]) {
      const g = groups[id]
      if (!g) continue
      const { position: p, explode: e } = PARTS[id]
      g.position.set(p[0] + e[0] * explode, p[1] + e[1] * explode, p[2] + e[2] * explode)
      // Roll the wheels while driving in (distance / radius).
      if (id.startsWith('wheel')) g.rotation.z = -travelled / p[1]
    }

    const labelOpacity = segment(explode, 0.7, 1).toFixed(3)
    for (const el of labels) el.style.opacity = labelOpacity
  })

  const P = (id: PartId, children: ReactNode) => (
    <Part key={id} id={id} groups={groups} labels={labels}>
      {children}
    </Part>
  )

  return (
    <group>
      {P(
        'floor',
        <>
          <mesh material={carbon} receiveShadow castShadow>
            <boxGeometry args={[3.6, 0.04, 1.5]} />
          </mesh>
          {[1, -1].map((s) => (
            <mesh key={s} material={carbon} position={[0.3, 0.06, s * 0.72]}>
              <boxGeometry args={[2.2, 0.08, 0.03]} />
            </mesh>
          ))}
        </>,
      )}

      {P(
        'monocoque',
        <>
          <RoundedBox args={[2.0, 0.5, 0.75]} radius={0.15} smoothness={4} material={red} castShadow />
          {/* cockpit opening + headrest */}
          <mesh material={carbon} position={[0.2, 0.25, 0]}>
            <boxGeometry args={[0.8, 0.03, 0.48]} />
          </mesh>
          <RoundedBox args={[0.25, 0.14, 0.6]} radius={0.05} position={[-0.25, 0.3, 0]} material={carbon} />
          <mesh material={white} position={[0.6, 0.252, 0]}>
            <boxGeometry args={[0.5, 0.004, 0.1]} />
          </mesh>
        </>,
      )}

      {P(
        'nose',
        <>
          <mesh material={red} rotation={[0, 0, -Math.PI / 2]} scale={[0.65, 1, 1]} castShadow>
            <cylinderGeometry args={[0.07, 0.27, 1.7, 24]} />
          </mesh>
          <mesh material={white} position={[0.2, 0.13, 0]} rotation={[0, 0, -0.1]}>
            <boxGeometry args={[0.9, 0.006, 0.06]} />
          </mesh>
        </>,
      )}

      {P(
        'frontWing',
        <>
          <mesh material={carbon} castShadow>
            <boxGeometry args={[0.45, 0.035, 1.95]} />
          </mesh>
          <mesh material={red} position={[-0.1, 0.07, 0]} rotation={[0, 0, 0.18]}>
            <boxGeometry args={[0.3, 0.03, 1.85]} />
          </mesh>
          <mesh material={white} position={[-0.2, 0.12, 0]} rotation={[0, 0, 0.3]}>
            <boxGeometry args={[0.2, 0.02, 1.8]} />
          </mesh>
          {[1, -1].map((s) => (
            <mesh key={s} material={red} position={[-0.05, 0.08, s * 0.98]}>
              <boxGeometry args={[0.55, 0.2, 0.03]} />
            </mesh>
          ))}
          {/* pylons to the nose */}
          {[0.12, -0.12].map((z) => (
            <mesh key={z} material={carbon} position={[-0.1, 0.14, z]}>
              <boxGeometry args={[0.2, 0.26, 0.02]} />
            </mesh>
          ))}
        </>,
      )}

      {P(
        'halo',
        <group>
          <group rotation={[0, -Math.PI / 2, 0]}>
            <mesh material={darkMetal} rotation={[-Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.32, 0.035, 10, 32, Math.PI]} />
            </mesh>
          </group>
          {/* centre pillar */}
          <mesh material={darkMetal} position={[0.36, -0.1, 0]} rotation={[0, 0, -0.35]}>
            <boxGeometry args={[0.05, 0.24, 0.05]} />
          </mesh>
        </group>,
      )}

      {P(
        'steeringWheel',
        <>
          <RoundedBox args={[0.05, 0.16, 0.28]} radius={0.02} material={carbon} rotation={[0, 0, -0.3]} />
          {[0.08, -0.08].map((z) => (
            <mesh key={z} material={yellow} position={[-0.03, 0.03, z]}>
              <boxGeometry args={[0.01, 0.03, 0.03]} />
            </mesh>
          ))}
        </>,
      )}

      {P('sidepodL', <Sidepod />)}
      {P('sidepodR', <Sidepod />)}

      {P(
        'powerUnit',
        <>
          <mesh material={metal} castShadow>
            <boxGeometry args={[1.0, 0.42, 0.4]} />
          </mesh>
          {/* V-bank cylinder heads */}
          {[1, -1].map((s) => (
            <mesh key={s} material={darkMetal} position={[0, 0.2, s * 0.13]} rotation={[s * 0.4, 0, 0]}>
              <boxGeometry args={[0.9, 0.12, 0.16]} />
            </mesh>
          ))}
          {/* turbo */}
          <mesh material={metal} position={[0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.12, 20]} />
          </mesh>
        </>,
      )}

      {P(
        'engineCover',
        <>
          <RoundedBox args={[1.7, 0.42, 0.42]} radius={0.15} smoothness={4} material={red} castShadow />
          {/* airbox above the driver */}
          <RoundedBox args={[0.4, 0.32, 0.3]} radius={0.08} position={[0.7, 0.24, 0]} material={red} />
          <mesh material={carbon} position={[0.905, 0.28, 0]}>
            <boxGeometry args={[0.01, 0.18, 0.18]} />
          </mesh>
          {/* shark fin */}
          <mesh material={red} position={[-0.3, 0.3, 0]}>
            <boxGeometry args={[0.9, 0.2, 0.02]} />
          </mesh>
          <mesh material={white} position={[0, 0.212, 0]}>
            <boxGeometry args={[1.3, 0.004, 0.1]} />
          </mesh>
        </>,
      )}

      {P(
        'gearbox',
        <>
          <mesh material={darkMetal} castShadow>
            <boxGeometry args={[0.7, 0.28, 0.3]} />
          </mesh>
          <mesh material={red} position={[-0.38, 0.03, 0]}>
            <boxGeometry args={[0.06, 0.06, 0.12]} />
          </mesh>
        </>,
      )}

      {P(
        'diffuser',
        <group rotation={[0, 0, 0.22]}>
          <mesh material={carbon}>
            <boxGeometry args={[0.55, 0.03, 1.3]} />
          </mesh>
          {[-0.4, -0.13, 0.13, 0.4].map((z) => (
            <mesh key={z} material={carbon} position={[0, -0.08, z]}>
              <boxGeometry args={[0.5, 0.16, 0.02]} />
            </mesh>
          ))}
        </group>,
      )}

      {P(
        'rearWing',
        <>
          <mesh material={carbon} castShadow>
            <boxGeometry args={[0.45, 0.05, 1.3]} />
          </mesh>
          <mesh material={red} position={[-0.12, 0.13, 0]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.3, 0.04, 1.3]} />
          </mesh>
          {[1, -1].map((s) => (
            <mesh key={s} material={red} position={[-0.05, 0.02, s * 0.67]}>
              <boxGeometry args={[0.7, 0.6, 0.03]} />
            </mesh>
          ))}
          {/* swan-neck pillar down to the gearbox */}
          <mesh material={carbon} position={[0.1, -0.3, 0]}>
            <boxGeometry args={[0.12, 0.55, 0.05]} />
          </mesh>
          <mesh material={white} position={[0, 0.026, 0]}>
            <boxGeometry args={[0.3, 0.004, 0.9]} />
          </mesh>
        </>,
      )}

      {P('wheelFL', <Wheel radius={0.34} width={0.34} />)}
      {P('wheelFR', <Wheel radius={0.34} width={0.34} />)}
      {P('wheelRL', <Wheel radius={0.36} width={0.42} />)}
      {P('wheelRR', <Wheel radius={0.36} width={0.42} />)}
      {P('suspensionF', <SuspensionArms />)}
      {P('suspensionR', <SuspensionArms />)}
    </group>
  )
}
