import * as THREE from 'three'

// Procedural surface textures for the trackside, drawn once on a canvas.
// Everything here tiles: anything drawn near an edge is drawn again on the far side.

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return [c, c.getContext('2d')!] as const
}

/** Calls draw at (x, y) and at the wrapped copies needed for a seamless tile. */
function wrapped(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void) {
  for (const dx of [0, -size, size]) {
    if (dx && Math.abs(x + dx - size / 2) > size / 2 + r) continue
    for (const dy of [0, -size, size]) {
      if (dy && Math.abs(y + dy - size / 2) > size / 2 + r) continue
      draw(x + dx, y + dy)
    }
  }
}

function texture(c: HTMLCanvasElement, srgb: boolean, repeat = 1) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const cache = new Map<string, THREE.Texture>()
const once = (key: string, make: () => THREE.Texture) => {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)!
}

/** Mown grass: blotchy base, then thousands of short blades. */
export function grassTexture() {
  return once('grass', () => {
    const S = 512
    const [c, g] = canvas(S)
    const r = rng(7)
    g.fillStyle = '#34472a'
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 70; i++) {
      const x = r() * S
      const y = r() * S
      const rad = 30 + r() * 90
      const light = r() > 0.5
      wrapped(S, x, y, rad, (px, py) => {
        const grd = g.createRadialGradient(px, py, 0, px, py, rad)
        grd.addColorStop(0, light ? 'rgba(120,150,70,0.16)' : 'rgba(10,20,5,0.2)')
        grd.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = grd
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
      })
    }
    g.lineWidth = 1
    for (let i = 0; i < 26000; i++) {
      const x = r() * S
      const y = r() * S
      const len = 2 + r() * 4
      const a = -Math.PI / 2 + (r() - 0.5) * 1.2
      g.strokeStyle = `hsl(${82 + r() * 26} ${32 + r() * 22}% ${14 + r() * 22}%)`
      wrapped(S, x, y, len, (px, py) => {
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len)
        g.stroke()
      })
    }
    return texture(c, true)
  })
}

/** Gravel trap: packed stones in greys and sandy browns, each with a small shadow. */
export function gravelTexture() {
  return once('gravel', () => {
    const S = 512
    const [c, g] = canvas(S)
    const r = rng(11)
    g.fillStyle = '#5d564b'
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 16000; i++) {
      const x = r() * S
      const y = r() * S
      const rad = 0.8 + r() * 2.2
      const l = 30 + r() * 38
      const fill = `hsl(${28 + r() * 18} ${8 + r() * 16}% ${l}%)`
      wrapped(S, x, y, rad + 1, (px, py) => {
        g.fillStyle = 'rgba(0,0,0,0.35)'
        g.beginPath()
        g.ellipse(px + 0.7, py + 0.9, rad, rad * 0.8, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = fill
        g.beginPath()
        g.ellipse(px, py, rad, rad * 0.8, r() * Math.PI, 0, Math.PI * 2)
        g.fill()
      })
    }
    return texture(c, true)
  })
}

/**
 * Rubber laid down by tyres: dark in the middle of the band, fading at both
 * edges, streaked along the direction of travel. Used as an alpha map
 * (UV.x across the band, UV.y along the track).
 */
export function rubberAlpha() {
  return once('rubber', () => {
    const W = 256
    const H = 256
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')!
    const r = rng(3)
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    for (let x = 0; x < W; x++) {
      const across = Math.sin((x / W) * Math.PI) ** 1.6
      const streak = 0.55 + r() * 0.45
      g.fillStyle = `rgba(255,255,255,${(across * streak).toFixed(3)})`
      g.fillRect(x, 0, 1, H)
    }
    // Breaks along the length so it doesn't read as a painted stripe.
    for (let i = 0; i < 220; i++) {
      g.fillStyle = `rgba(0,0,0,${(r() * 0.35).toFixed(3)})`
      g.fillRect(r() * W, r() * H, 1 + r() * 4, 6 + r() * 40)
    }
    const t = texture(c as HTMLCanvasElement, false)
    t.wrapS = THREE.ClampToEdgeWrapping
    return t
  })
}

/** Chain-link catch fencing, as an alpha map (white wire on black). */
export function fenceAlpha() {
  return once('fence', () => {
    const S = 64
    const [c, g] = canvas(S)
    g.fillStyle = '#000'
    g.fillRect(0, 0, S, S)
    g.strokeStyle = '#fff'
    g.lineWidth = 2.2
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(S, S)
    g.moveTo(S, 0)
    g.lineTo(0, S)
    g.stroke()
    return texture(c, false)
  })
}

/**
 * One grandstand tier seen from above: a row of seats with spectators in some
 * of them. UV.x runs from the front of the tier (0) to the back (1); UV.y runs
 * along the row. One tile is 8 m of row, 16 seats.
 */
export function crowdTexture(seed: number) {
  return once(`crowd${seed}`, () => {
    const Wd = 64
    const H = 512
    const c = document.createElement('canvas')
    c.width = Wd
    c.height = H
    const g = c.getContext('2d')!
    const r = rng(seed)
    // Concrete tread
    g.fillStyle = '#4a4d53'
    g.fillRect(0, 0, Wd, H)
    const shirts = ['#e8e8e8', '#1c1c1c', '#c8102e', '#1e3a8a', '#f2c400', '#2f6b3a', '#ff7a1a', '#6b6f76', '#0b5cad', '#e10600']
    const skins = ['#f1c7a5', '#d9a27a', '#a8714a', '#6e4429', '#3f2617']
    const seat = H / 16
    for (let i = 0; i < 16; i++) {
      const y = i * seat
      // Seat pan and back
      g.fillStyle = '#1f3a82'
      g.fillRect(22, y + 3, 30, seat - 6)
      g.fillStyle = '#15295e'
      g.fillRect(48, y + 2, 10, seat - 4)
      if (r() < 0.62) {
        g.fillStyle = shirts[Math.floor(r() * shirts.length)]
        g.beginPath()
        g.ellipse(36, y + seat / 2, 13, seat / 2 - 3, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = skins[Math.floor(r() * skins.length)]
        g.beginPath()
        g.arc(30, y + seat / 2 + (r() - 0.5) * 3, 6, 0, Math.PI * 2)
        g.fill()
      }
    }
    const t = texture(c as HTMLCanvasElement, true)
    t.wrapS = THREE.ClampToEdgeWrapping
    return t
  })
}

/**
 * The front face of a grandstand tier: seat backs with seated spectators, as
 * seen from the track. UV.x runs along the row (one tile = 8 m, 16 seats),
 * UV.y runs up the face.
 */
export function crowdFrontTexture(seed: number) {
  return once(`crowdFront${seed}`, () => {
    const Wd = 512
    const H = 64
    const c = document.createElement('canvas')
    c.width = Wd
    c.height = H
    const g = c.getContext('2d')!
    const r = rng(seed * 31)
    g.fillStyle = '#2a2d33'
    g.fillRect(0, 0, Wd, H)
    const shirts = ['#e8e8e8', '#1c1c1c', '#c8102e', '#1e3a8a', '#f2c400', '#2f6b3a', '#ff7a1a', '#6b6f76', '#0b5cad', '#e10600', '#ffffff']
    const skins = ['#f1c7a5', '#d9a27a', '#a8714a', '#6e4429', '#3f2617']
    const hair = ['#1a1410', '#3b2a1e', '#6b4a2b', '#c9a36b', '#2b2b2b']
    const seat = Wd / 16
    for (let i = 0; i < 16; i++) {
      const x = i * seat
      g.fillStyle = '#20408f'
      g.fillRect(x + 3, 14, seat - 6, 34)
      if (r() < 0.65) {
        const cx = x + seat / 2 + (r() - 0.5) * 4
        g.fillStyle = shirts[Math.floor(r() * shirts.length)]
        g.beginPath()
        g.ellipse(cx, 50, 12, 18, 0, Math.PI, 0)
        g.fill()
        g.fillRect(cx - 12, 50, 24, 14)
        g.fillStyle = skins[Math.floor(r() * skins.length)]
        g.beginPath()
        g.arc(cx, 22, 7.5, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = hair[Math.floor(r() * hair.length)]
        g.beginPath()
        g.arc(cx, 19, 7.5, Math.PI, 0)
        g.fill()
      }
    }
    return texture(c as HTMLCanvasElement, true)
  })
}
