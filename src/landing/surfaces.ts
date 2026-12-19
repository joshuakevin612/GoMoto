import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'

// Photo-scanned surfaces (Poly Haven, CC0; made by scripts/prepare-landing-assets.mjs).
export const LANDING = `${import.meta.env.BASE_URL}landing/`
export type Surface = 'asphalt' | 'grass' | 'gravel' | 'concrete'

/** A scan's maps, ready to spread on a meshStandardMaterial, tiled (x, y) times per UV unit. */
export function useSurface(name: Surface, x: number, y = x) {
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

/**
 * Hides texture tiling, the biggest giveaway of a computer-made ground: the scan is
 * mixed with a second, larger and shifted copy of itself, and broad patches of the
 * surface drift lighter, darker, rougher and smoother. Pass as `onBeforeCompile`.
 */
export const natural =
  (patch: number, strength: number) =>
  (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vGround;
        float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float gNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
        }
        float gPatch(vec2 p) { return gNoise(p) * 0.55 + gNoise(p * 2.7 + 9.1) * 0.3 + gNoise(p * 7.3 + 3.7) * 0.15; }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `float ground = gPatch(vGround / ${patch.toFixed(2)});
        #ifdef USE_MAP
          vec4 nearTex = texture2D(map, vMapUv);
          vec4 wideTex = texture2D(map, vMapUv * 0.37 + 0.21);
          diffuseColor *= mix(nearTex, wideTex, smoothstep(0.35, 0.65, gPatch(vGround / ${(patch * 0.6).toFixed(2)} + 40.0)) * 0.8);
        #endif
        diffuseColor.rgb *= 1.0 + (ground - 0.5) * ${strength.toFixed(2)};`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (ground - 0.5) * 0.35, 0.05, 1.0);')
  }
