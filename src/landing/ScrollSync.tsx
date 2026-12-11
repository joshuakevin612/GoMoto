import { useScroll } from '@react-three/drei'
import { useEffect } from 'react'

/**
 * drei's ScrollControls drops its scroll listener when the canvas is resized
 * (it re-attaches only while it is the connected event target, which stops
 * being true after a resize), so the scene froze if the window changed size
 * mid-scroll. This keeps the scroll position in sync ourselves: on every scroll,
 * and on every resize, since the same scrollTop means a different fraction once
 * the page height changes.
 */
export default function ScrollSync() {
  const scroll = useScroll()

  useEffect(() => {
    const el = scroll.el
    // The scroll target drei damps towards (present at runtime, missing from its types).
    const target = (scroll as unknown as { scroll: { current: number } }).scroll
    const sync = () => {
      const max = el.scrollHeight - el.clientHeight
      if (max <= 0) return
      target.current = Math.min(1, Math.max(0, el.scrollTop / max))
    }
    const onResize = () => {
      sync()
      // Snap straight to the new position (no long damped glide after a resize),
      // and make <Scroll html> re-place the overlay for the new page height.
      scroll.offset = target.current
      scroll.delta = 1
    }

    el.addEventListener('scroll', sync, { passive: true })
    const ro = new ResizeObserver(onResize)
    ro.observe(el)
    window.addEventListener('resize', onResize)
    return () => {
      el.removeEventListener('scroll', sync)
      ro.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [scroll])

  return null
}
