import * as THREE from 'three'

// Small masks and signs drawn once on a canvas. Ground and walls use photo scans (surfaces.ts).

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

/** One 12 m run of printed advertising boards. UV.x runs along the wall, UV.y up it. */
export function boardTexture() {
  return once('boards', () => {
    const c = document.createElement('canvas')
    c.width = 2048
    c.height = 170
    const g = c.getContext('2d')!
    const r = rng(5)
    const panels = [
      { bg: '#b3120e', text: 'GOMOTO', fg: '#f1efea' },
      { bg: '#e3e1dc', text: 'GOMOTO INSURANCE', fg: '#17181b' },
      { bg: '#17181b', text: 'GOMOTO', fg: '#e9e7e2' },
    ]
    const w = c.width / panels.length
    panels.forEach((p, i) => {
      g.fillStyle = p.bg
      g.fillRect(i * w, 0, w, c.height)
      g.fillStyle = p.fg
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      let size = 118
      do g.font = `italic 900 ${size}px "Exo 2", "Titillium Web", Arial, sans-serif`
      while (g.measureText(p.text).width > w * 0.86 && --size > 20)
      g.fillText(p.text, (i + 0.5) * w, c.height * 0.5)
      g.fillStyle = 'rgba(0,0,0,0.5)'
      g.fillRect(i * w, 0, 3, c.height)
    })
    // Road grime: splashed up from the bottom edge, with scuffs.
    const grime = g.createLinearGradient(0, 0, 0, c.height)
    grime.addColorStop(0, 'rgba(60,52,42,0.08)')
    grime.addColorStop(0.6, 'rgba(60,52,42,0.14)')
    grime.addColorStop(1, 'rgba(48,40,32,0.6)')
    g.fillStyle = grime
    g.fillRect(0, 0, c.width, c.height)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '25,22,20' : '190,184,172'},${(r() * 0.16).toFixed(3)})`
      g.fillRect(r() * c.width, c.height * (0.3 + r() * 0.7), 10 + r() * 130, 1 + r() * 3)
    }
    return texture(c, true)
  })
}
