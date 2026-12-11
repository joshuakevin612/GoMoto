import { Html } from '@react-three/drei'
import type { Ref } from 'react'
import type { Vec3 } from './parts'

interface Props {
  title: string
  detail: string
  offset?: Vec3
  ref?: Ref<HTMLDivElement>
}

/** DOM label pinned to a 3D part. Opacity is driven imperatively by the car components. */
export default function PartLabel({ title, detail, offset = [0, 0.3, 0], ref }: Props) {
  return (
    <Html
      position={offset}
      portal={{ current: document.getElementById('label-layer')! }}
      style={{ pointerEvents: 'none' }}
    >
      <div
        ref={ref}
        data-part-label
        className="flex -translate-x-1 -translate-y-1/2 items-center gap-1 whitespace-nowrap md:gap-2"
        style={{ opacity: 0 }}
      >
        <span className="h-px w-6 shrink-0 bg-white/70 md:w-10" />
        <div className="border-l-2 border-race bg-black/70 px-1 py-0.5 md:px-2 md:py-1 backdrop-blur-sm">
          <div className="text-[8px] font-bold md:text-xs uppercase tracking-wider text-white">
            {title}
          </div>
          <div className="hidden text-[10px] text-white/60 md:block">{detail}</div>
        </div>
      </div>
    </Html>
  )
}
