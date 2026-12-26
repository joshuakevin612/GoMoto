// Motion helpers. Every animation here answers something the user did:
// a click, a page change, a save. Only transform and opacity move.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

export const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Positions an indicator under the element matching `selector` inside the
 * container, using transform only (translateX + scaleX of a 1px-wide bar), so
 * it glides from the old item to the new one.
 */
export function useSlidingIndicator(
  container: RefObject<HTMLElement | null>,
  selector: string,
  deps: unknown[],
  /** 'scale' stretches a 1px bar (plain lines); 'width' sizes a box that has corners or a ring. */
  mode: 'scale' | 'width' = 'scale',
) {
  const [style, setStyle] = useState<{ transform: string; opacity: number; width?: number }>({ transform: 'translateX(0) scaleX(0)', opacity: 0 })
  const first = useRef(true)
  const measure = useCallback(() => {
    const c = container.current
    const el = c?.querySelector<HTMLElement>(selector)
    if (!c || !el) return setStyle((s) => ({ ...s, opacity: 0 }))
    const cr = c.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const x = r.left - cr.left + c.scrollLeft
    setStyle(
      mode === 'width'
        ? { transform: `translateX(${x}px)`, width: r.width, opacity: 1 }
        : { transform: `translateX(${x}px) scaleX(${r.width})`, opacity: 1 },
    )
  }, [container, selector, mode])
  useLayoutEffect(() => {
    measure()
    first.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    // Fonts load after first paint and change widths; re-measure then and on resize.
    document.fonts?.ready.then(measure)
    addEventListener('resize', measure)
    const o = new ResizeObserver(measure)
    for (const child of container.current?.children ?? []) if (!child.hasAttribute('aria-hidden')) o.observe(child)
    return () => { removeEventListener('resize', measure); o.disconnect() }
  }, [measure, container])
  return style
}

/** Lets an overlay play its exit before it is removed. */
export function useAnimatedClose(onClose: () => void, ms = 260) {
  const [closing, setClosing] = useState(false)
  const close = useCallback(() => {
    if (reducedMotion()) return onClose()
    setClosing(true)
    setTimeout(onClose, ms)
  }, [onClose, ms])
  return [closing, close] as const
}

/** A short horizontal shake: "not yet", without alarm. Used on a blocked submit. */
export function shake(el: Element | null) {
  if (!el || reducedMotion()) return
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
    { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
  )
}

/** Where a path sits in the nav, so moving right reads as forward. */
function navIndex(path: string, order: readonly { to: string }[]) {
  const p = path.split('?')[0]
  const i = order.findIndex((n) => n.to === p)
  return i >= 0 ? i : order.findIndex((n) => n.to !== '/dashboard' && p.startsWith(n.to))
}

/** Call just before a navigation: the page transition slides the way you are heading. */
export function markDirection(to: string, order: readonly { to: string }[]) {
  // location.pathname includes the deploy base (/GoMoto/); nav paths don't.
  const from = navIndex(location.pathname.slice(import.meta.env.BASE_URL.length - 1), order)
  const next = navIndex(to, order)
  document.documentElement.dataset.dir = next < from ? 'back' : 'forward'
}

/**
 * True once the element has scrolled a quarter into view, and stays true. Charts mount then, so their
 * draw-in plays where it can be seen instead of below the fold on page load.
 */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (typeof IntersectionObserver === 'undefined') return setSeen(true)
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen] as const
}

