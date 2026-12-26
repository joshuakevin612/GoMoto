import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'

// Photo-scanned surfaces (Poly Haven, CC0; made by scripts/prepare-landing-assets.mjs).
export const LANDING = `${import.meta.env.BASE_URL}landing/`

/** A scan's maps, ready to spread on a meshStandardMaterial, tiled (x, y) times per UV unit. */
export function useSurface(name: 'asphalt' | 'grass', x: number, y = x) {
  const tex = useTexture({ map: `${LANDING}${name}_diff.webp`, normalMap: `${LANDING}${name}_nor.webp`, roughnessMap: `${LANDING}${name}_arm.webp` })
  return useMemo(() => {
    const out = {} as typeof tex
    for (const [k, t] of Object.entries(tex) as [keyof typeof tex, THREE.Texture][]) {
      const c = t.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(x, y)
      c.anisotropy = 16
      if (k === 'map') c.colorSpace = THREE.SRGBColorSpace
      c.needsUpdate = true
      out[k] = c
    }
    return out
  }, [tex, x, y])
}
/** Slides a surface under the car: `metres` driven, on a plane `length` metres long tiled `tiles` times. */
export function slide(maps: Record<string, THREE.Texture>, metres: number, length: number, tiles: number) {
  for (const t of Object.values(maps)) t.offset.y = ((metres / length) * tiles) % 1
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** An Indian plate. The state code is made up, so it can be nobody's car. */
export const plateTexture = () =>
  canvasTexture(1024, 230, (g) => {
    g.fillStyle = '#f1f1ea'
    g.fillRect(0, 0, 1024, 230)
    g.strokeStyle = '#111'
    g.lineWidth = 12
    g.strokeRect(12, 12, 1000, 206)
    g.fillStyle = '#1c4fa1'
    g.font = '600 38px Archivo, sans-serif'
    g.fillText('IND', 32, 190)
    g.fillStyle = '#101010'
    g.font = '700 150px Archivo, Arial, sans-serif'
    g.textAlign = 'center'
    g.fillText('GM 01 IN 2026', 556, 170, 850)
  })

/** An overhead board, in the night's own colours: green belongs to the Analytics scale. */
export const boardTexture = (lines: [string, string][]) =>
  canvasTexture(1024, 420, (g) => {
    g.fillStyle = '#14282c'
    g.fillRect(0, 0, 1024, 420)
    g.strokeStyle = '#e9efe9'
    g.lineWidth = 8
    g.beginPath()
    g.roundRect(16, 16, 992, 388, 22)
    g.stroke()
    g.fillStyle = '#eef3ee'
    g.font = '600 118px Archivo, Arial, sans-serif'
    lines.forEach(([a, b], i) => {
      const y = lines.length === 1 ? 250 : 168 + i * 156
      g.textAlign = 'left'
      g.fillText(a, 70, y, 700)
      g.textAlign = 'right'
      g.fillText(b, 954, y)
    })
  })

/** A kilometre stone: yellow cap for a national highway, white below. */
export const stoneTexture = (km: number) =>
  canvasTexture(256, 384, (g) => {
    g.fillStyle = '#e8e6dd'
    g.fillRect(0, 0, 256, 384)
    g.fillStyle = '#e0a312'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#15181a'
    g.textAlign = 'center'
    g.font = '700 54px Archivo, Arial, sans-serif'
    g.fillText('NH 48', 128, 98)
    g.font = '600 46px "Nirmala UI", "Noto Sans Tamil", sans-serif'
    g.fillText('சென்னை', 128, 212, 230)
    g.font = '700 96px Archivo, Arial, sans-serif'
    g.fillText(String(km), 128, 320)
  })
