import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useRef } from 'react'
import * as THREE from 'three'

export interface CalloutTarget {
  key: string
  title: string
  detail: string
  /** The 3D object whose world position the leader line touches. */
  object: () => THREE.Object3D | undefined
}

interface Props {
  targets: CalloutTarget[]
  /** 0 hides everything; 0 to 1 draws the lines; the names follow the lines. */
  reveal: () => number
  /** The whole (exploded) car: the name columns sit clear of its outline. */
  bounds: () => THREE.Object3D | undefined
}

const v = new THREE.Vector3()
const box = new THREE.Box3()
const corner = new THREE.Vector3()

/**
 * Labels like a textbook diagram: a thin leader line runs from each part to
 * its name, and the names stack in a clean column either side of the car.
 * Everything is written straight to the DOM each frame (no React re-render).
 */
export default function Callouts({ targets, reveal, bounds }: Props) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const lines = useRef<(SVGPolylineElement | null)[]>([])
  const labels = useRef<(HTMLDivElement | null)[]>([])

  useFrame(() => {
    const r = reveal()
    if (r <= 0) {
      for (const l of lines.current) if (l) l.style.opacity = '0'
      for (const l of labels.current) if (l) l.style.opacity = '0'
      return
    }
    const W = size.width
    const H = size.height
    const narrow = W < 640
    const gap = narrow ? 10 : 28 // car edge to the column
    const rowGap = narrow ? 30 : 46 // minimum space between names
    const textW = narrow ? 122 : 170

    // Where each part sits on screen right now.
    const pts = targets.map((t) => {
      const o = t.object()
      if (!o) return null
      o.updateWorldMatrix(true, false)
      o.getWorldPosition(v).project(camera)
      return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H }
    })
    const xs = pts.filter(Boolean).map((p) => p!.x)
    if (!xs.length) return
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2
    // The car's outline on screen, from its 3D bounding box.
    let minX = Infinity
    let maxX = -Infinity
    const b = bounds()
    if (b) {
      box.setFromObject(b)
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(camera)
        const sx = (corner.x * 0.5 + 0.5) * W
        minX = Math.min(minX, sx)
        maxX = Math.max(maxX, sx)
      }
      // A box's corners overshoot the silhouette; pull in a little.
      const inset = (maxX - minX) * 0.06
      minX += inset
      maxX -= inset
    } else {
      minX = Math.min(...xs)
      maxX = Math.max(...xs)
    }

    // Split into a left and right column, then space each column so no two names collide.
    const rows = pts
      .map((p, i) => (p ? { i, ...p, side: p.x < mid ? -1 : 1, y2: p.y } : null))
      .filter((p): p is NonNullable<typeof p> => !!p)
    for (const side of [-1, 1]) {
      const col = rows.filter((p) => p.side === side).sort((a, b) => a.y - b.y)
      // Centre the stack on the parts it labels, then push apart top-down and pull back up if it overflows.
      for (let k = 1; k < col.length; k++) col[k].y2 = Math.max(col[k].y, col[k - 1].y2 + rowGap)
      const bottom = H - 40
      for (let k = col.length - 1; k >= 0; k--) {
        const limit = k === col.length - 1 ? bottom : col[k + 1].y2 - rowGap
        col[k].y2 = Math.max(80, Math.min(col[k].y2, limit))
      }
    }

    for (const p of rows) {
      const left = p.side < 0
      // Column x: just outside the car, kept on screen.
      let colX = left ? minX - gap : maxX + gap
      colX = left ? Math.max(textW + 12, colX) : Math.min(W - textW - 12, colX)
      const elbowX = colX - p.side * (narrow ? 10 : 22)
      const line = lines.current[p.i]
      const label = labels.current[p.i]
      if (line) {
        line.setAttribute('points', `${p.x},${p.y} ${elbowX},${p.y2} ${colX},${p.y2}`)
        // Draw the line from the part outward as the car comes apart.
        line.style.strokeDashoffset = String(1 - Math.min(1, r * 1.4))
        line.style.opacity = r > 0 ? '1' : '0'
      }
      if (label) {
        const t = Math.max(0, (r - 0.55) / 0.45)
        label.style.opacity = String(t)
        label.style.transform = `translate(${left ? colX - 8 : colX + 8}px, ${p.y2}px) translate(${left ? '-100%' : '0'}, -50%) translateX(${(1 - t) * p.side * 6}px)`
        label.style.textAlign = left ? 'right' : 'left'
      }
    }
  })

  // Html gives the overlay a normal react-dom root; pinning it to (0, 0) makes
  // its coordinates the same as the canvas pixels computed above.
  return (
    <Html
      portal={{ current: document.getElementById('label-layer')! }}
      calculatePosition={() => [0, 0]}
      zIndexRange={[10, 0]}
      style={{ pointerEvents: 'none', width: size.width, height: size.height }}
    >
      <svg className="absolute inset-0 overflow-visible" width={size.width} height={size.height} aria-hidden>
        {targets.map((t, i) => (
          <polyline
            key={t.key}
            ref={(el) => void (lines.current[i] = el)}
            pathLength={1}
            fill="none"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth={1}
            strokeDasharray="1"
            strokeLinejoin="round"
            style={{ opacity: 0, strokeDashoffset: 1 }}
          />
        ))}
      </svg>
      {targets.map((t, i) => (
        <div
          key={t.key}
          ref={(el) => void (labels.current[i] = el)}
          className="absolute left-0 top-0 whitespace-nowrap will-change-transform [text-shadow:0_1px_8px_rgb(0_0_0/0.9)]"
          style={{ opacity: 0 }}
        >
          <div className="text-[11px] font-medium leading-tight text-white md:text-[15px]">{t.title} <span className="text-[13px] font-medium tabular-nums text-lamp md:text-[1.25rem]">{t.detail}</span></div>
          
        </div>
      ))}
    </Html>
  )
}
