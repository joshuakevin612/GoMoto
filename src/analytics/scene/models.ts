import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { asset } from '../risk'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cache = new Map<string, Promise<GLTF>>()
const KEEP = 8

/** Loads a model once; the least recently used ones are released from the graphics card. */
export function loadModel(path: string): Promise<GLTF> {
  const hit = cache.get(path)
  if (hit) {
    cache.delete(path)
    cache.set(path, hit)
    return hit
  }
  const p = loader.loadAsync(asset(path))
  cache.set(path, p)
  p.catch(() => cache.delete(path))
  return p
}

const textures = (m: THREE.Material) => Object.values(m).filter((v): v is THREE.Texture => v instanceof THREE.Texture)

/** Call after a model has gone on stage. Frees the oldest ones of the same kind, never the one in use. */
export function trim(inUse: string) {
  const kind = inUse.split('/')[0]
  const same = [...cache].filter(([path]) => path.startsWith(kind))
  for (const [path, p] of same.slice(0, Math.max(0, same.length - KEEP))) {
    if (path === inUse) continue
    cache.delete(path)
    p.then((g) => {
      const root = (g.userData.stage as THREE.Object3D | undefined) ?? g.scene
      root.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.geometry.dispose()
        for (const x of [m.material].flat()) {
          textures(x).forEach((t) => t.dispose())
          x.dispose()
        }
      })
    }).catch(() => {})
  }
}

/** Compiles shaders and uploads textures ahead of time, so nothing hitches when the model appears. */
export async function warm(gl: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
  object.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) for (const x of [m.material].flat()) textures(x).forEach((t) => gl.initTexture(t))
  })
  await gl.compileAsync(object, camera, scene)
}
