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
    return () => removeEventListener('resize', measure)
  }, [measure])
  return style
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4)

/**
 * A number that runs up to its value on first show, and from the old value to
 * the new one when the data changes, so a save visibly moves the figure.
 */
export function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(() => (reducedMotion() ? target : 0))
  const from = useRef(v)
  useEffect(() => {
    if (reducedMotion()) return setV(target)
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const next = a + (target - a) * easeOut(t)
      from.current = next
      setV(next)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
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

/** One delegated listener: every button and nav link ripples from the exact click point. */
export function installRipples(root: Document = document) {
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || reducedMotion()) return
    const t = (e.target as Element | null)?.closest<HTMLElement>('.dash button:not(:disabled), .dash a.nav-link')
    if (!t) return
    const r = t.getBoundingClientRect()
    const size = Math.max(r.width, r.height) * 2.2
    const dot = document.createElement('span')
    dot.className = 'ripple'
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px`
    t.appendChild(dot)
    dot.addEventListener('animationend', () => dot.remove(), { once: true })
  }
  // Colour answers the click once it lands (restarted on every click).
  const onClick = (e: MouseEvent) => {
    const t = (e.target as Element | null)?.closest<HTMLElement>('.dash button:not(:disabled), .dash a.nav-link')
    if (!t || reducedMotion()) return
    t.classList.remove('clicked')
    void t.offsetWidth
    t.classList.add('clicked')
    const done = (ev: AnimationEvent) => {
      if (ev.target !== t) return // ignore the ripple's own end
      t.classList.remove('clicked')
      t.removeEventListener('animationend', done)
    }
    t.addEventListener('animationend', done)
  }
  root.addEventListener('pointerdown', onDown)
  root.addEventListener('click', onClick)
  return () => {
    root.removeEventListener('pointerdown', onDown)
    root.removeEventListener('click', onClick)
  }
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

/**
 * The stage spotlight, in miniature: cards marked `.spot` catch a soft warm light, and a lit edge, where the
 * pointer is. One delegated listener writes the pointer position into --mx/--my on the card under it.
 */
export function installSpotlight(root: Document = document) {
  if (typeof matchMedia !== 'undefined' && !matchMedia('(hover: hover)').matches) return () => {}
  const onMove = (e: PointerEvent) => {
    const card = (e.target as Element | null)?.closest<HTMLElement>('.dash .spot')
    if (!card) return
    const r = card.getBoundingClientRect()
    card.style.setProperty('--mx', `${e.clientX - r.left}px`)
    card.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
  root.addEventListener('pointermove', onMove, { passive: true })
  return () => root.removeEventListener('pointermove', onMove)
}
