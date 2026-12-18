import * as THREE from 'three'
import type { Gender, Sky, Tod } from '../data'

// Procedurally built, jointed person. Forward is +Z. Arm swing forward = negative X rotation;
// outward on the left (+X side) = +Z rotation. Primitives use Unity-style sizes (sphere/cube/capsule
// diameter 1, capsule/cylinder height 2) so the proportions port directly.

export const J = { Hips: 0, Spine: 1, Neck: 2, Head: 3, LSh: 4, LEl: 5, RSh: 6, REl: 7, LHip: 8, LKn: 9, RHip: 10, RKn: 11 } as const
type JI = (typeof J)[keyof typeof J]
const JN = 12

type V3 = [number, number, number]
interface Key { dur: number; pose: Map<JI, V3>; phone?: boolean; cig?: boolean; osc?: { j: JI; amp: V3; hz: number } }

const key = (dur: number): Key & { P: (j: JI, x: number, y?: number, z?: number) => Key & any; With: (o: { phone?: boolean; cig?: boolean }) => any; Wave: (j: JI, amp: V3, hz: number) => any } => {
  const k: any = { dur, pose: new Map<JI, V3>() }
  k.P = (j: JI, x: number, y = 0, z = 0) => { k.pose.set(j, [x, y, z]); return k }
  k.With = (o: { phone?: boolean; cig?: boolean }) => { Object.assign(k, o); return k }
  k.Wave = (j: JI, amp: V3, hz: number) => { k.osc = { j, amp, hz }; return k }
  return k
}

let softTex: THREE.Texture | null = null
export function softTexture(): THREE.Texture {
  if (softTex) return softTex
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64)
  softTex = new THREE.CanvasTexture(c)
  return softTex
}

const SKINS = [[0.62, 0.42, 0.3], [0.55, 0.36, 0.25], [0.68, 0.47, 0.34], [0.48, 0.31, 0.22]]
const DEG = Math.PI / 180

function rng(seed: number) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 } }

const GEO = {
  sphere: new THREE.SphereGeometry(0.5, 20, 14),
  cube: new THREE.BoxGeometry(1, 1, 1),
  capsule: new THREE.CapsuleGeometry(0.5, 1, 6, 16),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 2, 20),
}

export class Humanoid {
  readonly group = new THREE.Group()
  readonly age: number
  readonly gender: Gender
  readonly band: string
  private j: THREE.Object3D[] = []
  private clothes: { m: THREE.MeshStandardMaterial; base: THREE.Color; smooth: number }[] = []
  private loop: Key[] = []
  private keyI = 0
  private keyT = 0
  private t = 0
  private reaction: Key | null = null
  private lastSky: Sky = 'clear'
  private lastTod: Tod = 'day'
  private lHand!: THREE.Object3D
  private rHand!: THREE.Object3D
  private umbrella!: THREE.Object3D
  private phone!: THREE.Object3D
  private cig!: THREE.Object3D
  private cane!: THREE.Object3D
  private glasses!: THREE.Object3D
  private smoke!: THREE.Points
  private smokeP: Float32Array = new Float32Array(0)
  private tip!: THREE.Object3D
  private tipV = new THREE.Vector3()
  private smokeOn = false
  private hasCane = false
  private H = 1.7
  private tmp = new THREE.Quaternion()
  private tmpE = new THREE.Euler(0, 0, 0, 'YXZ')

  constructor(gender: Gender, band: string, seed: number) {
    this.gender = gender; this.band = band
    this.age = { '18-24': 21, '25-34': 30, '35-44': 40, '45-54': 50, '55-64': 60, '65-74': 70, '75-79': 77 }[band] ?? 85
    this.build(seed)
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true })
  }

  private cloth(c: THREE.Color, smooth = 0.75) {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: smooth })
    this.clothes.push({ m, base: c.clone(), smooth })
    return m
  }
  private lit(c: THREE.ColorRepresentation, rough = 0.6, metal = 0) { return new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }) }
  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, pos: V3, scale: V3, name?: string) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos); m.scale.set(...scale); if (name) m.name = name
    parent.add(m); return m
  }
  private joint(parent: THREE.Object3D, pos: V3, id: JI) {
    const o = new THREE.Object3D(); o.position.set(...pos); o.rotation.order = 'YXZ'
    parent.add(o); this.j[id] = o; return o
  }
  private limb(parent: THREE.Object3D, len: number, dia: number, mat: THREE.Material) {
    return this.mesh(GEO.capsule, mat, parent, [0, -len / 2, 0], [dia, len / 2, dia])
  }

  private build(seed: number) {
    const r = rng(seed), male = this.gender === 'M', age = this.age, old = age >= 65
    const H = (male ? 1.74 : 1.61) * (old ? 0.97 : 1) + (r() - 0.5) * 0.04
    this.H = H
    const sk = SKINS[Math.floor(r() * SKINS.length)]
    const skin = this.lit(new THREE.Color(sk[0], sk[1], sk[2]), 0.65)
    const hairC = old ? new THREE.Color(0.82, 0.82, 0.82) : age >= 50 ? new THREE.Color(0.35, 0.33, 0.32) : new THREE.Color(0.03, 0.025, 0.025)
    const hair = this.lit(hairC, 0.55)

    let top: THREE.Color, bottom: THREE.Color
    if (male) {
      if (age < 25) { top = new THREE.Color(0.12, 0.34, 0.6); bottom = new THREE.Color(0.12, 0.14, 0.22) }
      else if (age < 35) { top = new THREE.Color(0.62, 0.15, 0.15); bottom = new THREE.Color(0.17, 0.17, 0.2) }
      else if (age < 65) { top = new THREE.Color(0.85, 0.85, 0.8); bottom = new THREE.Color(0.25, 0.25, 0.28) }
      else { top = new THREE.Color(0.9, 0.88, 0.8); bottom = new THREE.Color(0.9, 0.9, 0.88) }
    } else {
      if (age < 25) { top = new THREE.Color(0.9, 0.5, 0.6); bottom = new THREE.Color(0.15, 0.22, 0.4) }
      else if (age < 35) { top = new THREE.Color(0.1, 0.5, 0.45); bottom = new THREE.Color(0.12, 0.12, 0.15) }
      else if (age < 65) { top = new THREE.Color(0.65, 0.1, 0.25); bottom = new THREE.Color(0.65, 0.1, 0.25) }
      else { top = new THREE.Color(0.9, 0.9, 0.86); bottom = new THREE.Color(0.9, 0.9, 0.86) }
    }
    // Colours are authored in sRGB-ish values; convert so they match the Unity look.
    top.convertSRGBToLinear(); bottom.convertSRGBToLinear()
    const topM = this.cloth(top), botM = this.cloth(bottom)
    const shoe = this.cloth(new THREE.Color(0.01, 0.008, 0.007), 0.5)

    const hipY = 0.53 * H
    const shW = (male ? 0.135 : 0.118) * H, torsoD = (male ? 0.13 : 0.115) * H, torsoW = (male ? 0.235 : 0.2) * H
    const hips = this.joint(this.group, [0, hipY, 0], J.Hips)
    this.mesh(GEO.sphere, botM, hips, [0, 0.005, 0], [torsoW * (male ? 1 : 1.12), 0.1 * H, torsoD * 1.05])
    const spine = this.joint(hips, [0, 0.03 * H, 0], J.Spine)
    this.mesh(GEO.capsule, topM, spine, [0, 0.13 * H, 0], [torsoW, 0.18 * H, torsoD])
    this.mesh(GEO.sphere, topM, spine, [0, 0.255 * H, 0], [shW * 2 + 0.07 * H, 0.07 * H, torsoD * 0.95])
    if (!male) this.mesh(GEO.sphere, topM, spine, [0, 0.2 * H, 0.045 * H], [torsoW * 0.85, 0.07 * H, torsoD * 0.6])
    const neck = this.joint(spine, [0, 0.285 * H, 0], J.Neck)
    this.mesh(GEO.capsule, skin, neck, [0, 0.02 * H, 0], [0.05 * H, 0.03 * H, 0.05 * H])
    const head = this.joint(neck, [0, 0.045 * H, 0], J.Head)
    this.mesh(GEO.sphere, skin, head, [0, 0.055 * H, 0.003 * H], [0.095 * H, 0.118 * H, 0.1 * H])
    const dark = this.lit(0x050505, 0.8), white = this.lit(0xe6e6e0, 0.4)
    for (const sx of [-1, 1]) {
      this.mesh(GEO.sphere, white, head, [sx * 0.02 * H, 0.07 * H, 0.044 * H], [0.016 * H, 0.01 * H, 0.01 * H])
      this.mesh(GEO.sphere, dark, head, [sx * 0.02 * H, 0.07 * H, 0.0495 * H], [0.008 * H, 0.008 * H, 0.005 * H])
      this.mesh(GEO.cube, hair, head, [sx * 0.02 * H, 0.083 * H, 0.047 * H], [0.024 * H, 0.004 * H, 0.006 * H])
    }
    this.mesh(GEO.sphere, skin, head, [0, 0.055 * H, 0.052 * H], [0.016 * H, 0.022 * H, 0.016 * H])
    this.mesh(GEO.sphere, this.lit(0x6b2b2b, 0.5), head, [0, 0.032 * H, 0.047 * H], [0.03 * H, 0.006 * H, 0.01 * H])
    const bald = male && old && r() < 0.5
    if (!bald) {
      this.mesh(GEO.sphere, hair, head, [0, 0.075 * H, -0.004 * H], [0.1 * H, 0.085 * H, 0.104 * H])
      if (!male) this.mesh(GEO.capsule, hair, head, [0, 0, -0.035 * H], [0.09 * H, 0.07 * H, 0.045 * H])
    } else this.mesh(GEO.sphere, hair, head, [0, 0.052 * H, -0.03 * H], [0.1 * H, 0.07 * H, 0.07 * H])
    if (male && r() < 0.5) this.mesh(GEO.cube, hair, head, [0, 0.04 * H, 0.052 * H], [0.034 * H, 0.007 * H, 0.008 * H])
    this.glasses = new THREE.Group(); head.add(this.glasses)
    const frame = this.lit(0x0c0c0c, 0.5)
    for (const sx of [-1, 1]) { const m = this.mesh(GEO.cyl, frame, this.glasses, [sx * 0.02 * H, 0.07 * H, 0.055 * H], [0.026 * H, 0.0015 * H, 0.026 * H]); m.rotation.x = Math.PI / 2 }
    this.mesh(GEO.cube, frame, this.glasses, [0, 0.072 * H, 0.056 * H], [0.016 * H, 0.003 * H, 0.003 * H])
    this.glasses.visible = old || (age > 45 && r() < 0.5)

    const uA = 0.17 * H, fA = 0.15 * H, ad = 0.048 * H
    for (const side of [1, -1]) {
      const sh = this.joint(spine, [side * shW, 0.25 * H, 0], side > 0 ? J.LSh : J.RSh)
      this.limb(sh, uA, ad, topM)
      const el = this.joint(sh, [0, -uA, 0], side > 0 ? J.LEl : J.REl)
      const sleeveless = !male && age < 35
      this.limb(el, fA, ad * 0.9, (male && age < 65 && age >= 25) || sleeveless ? skin : topM)
      const hand = new THREE.Object3D(); hand.position.set(0, -fA, 0); el.add(hand)
      this.mesh(GEO.sphere, skin, hand, [0, -0.02 * H, 0], [0.05 * H, 0.07 * H, 0.03 * H])
      if (side > 0) this.lHand = hand; else this.rHand = hand
    }
    const th = 0.245 * H, sh2 = 0.245 * H
    for (const side of [1, -1]) {
      const hip = this.joint(hips, [side * 0.055 * H, -0.02 * H, 0], side > 0 ? J.LHip : J.RHip)
      this.limb(hip, th, 0.085 * H, botM)
      const kn = this.joint(hip, [0, -th, 0], side > 0 ? J.LKn : J.RKn)
      this.limb(kn, sh2, 0.07 * H, !male && age >= 35 ? skin : botM)
      this.mesh(GEO.cube, shoe, kn, [0, -sh2 - 0.012 * H, 0.03 * H], [0.06 * H, 0.035 * H, 0.15 * H])
    }
    if (!male && age >= 35) {
      this.mesh(GEO.cyl, botM, hips, [0, -0.2 * H, 0], [0.2 * H, 0.24 * H, 0.17 * H])
      const pallu = this.mesh(GEO.cube, this.cloth(new THREE.Color(0.95, 0.75, 0.2).convertSRGBToLinear()), spine, [-0.02 * H, 0.17 * H, 0.012 * H], [torsoW * 1.06, 0.016 * H, torsoD * 1.06])
      pallu.rotation.z = 38 * DEG
    }
    if (male && old) this.mesh(GEO.cyl, topM, hips, [0, -0.1 * H, 0], [0.22 * H, 0.12 * H, 0.16 * H])

    this.buildProps(H, r)
    this.buildLoop()
    this.keyT = r() * 2
  }

  private buildProps(H: number, _r: () => number) {
    const matte = this.lit(0x0c0c0e, 0.7)
    this.phone = new THREE.Group(); this.phone.position.set(0, -0.035 * H, 0.03 * H); this.rHand.add(this.phone)
    this.mesh(GEO.cube, matte, this.phone, [0, 0, 0], [0.045 * H, 0.085 * H, 0.006 * H])
    this.mesh(GEO.cube, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.75, 1.6) }), this.phone, [0, 0, 0.0035 * H], [0.04 * H, 0.078 * H, 0.001 * H])
    this.phone.visible = false

    this.cig = new THREE.Group(); this.cig.position.set(0.012 * H, -0.05 * H, 0.02 * H); this.cig.rotation.x = 80 * DEG; this.rHand.add(this.cig)
    this.mesh(GEO.cyl, this.lit(0xf2f2e6, 0.4), this.cig, [0, 0, 0], [0.007 * H, 0.03 * H, 0.007 * H])
    this.mesh(GEO.sphere, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.6, 0.1) }), this.cig, [0, 0.03 * H, 0], [0.008 * H, 0.008 * H, 0.008 * H])
    this.cig.visible = false
    // Smoke: a few soft puffs recycled upward from the tip.
    const N = 28
    this.smokeP = new Float32Array(N * 4) // group-local x,y,z, age 0..1
    for (let i = 0; i < N; i++) this.smokeP[i * 4 + 3] = i / N
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    this.smoke = new THREE.Points(g, new THREE.PointsMaterial({ map: softTexture(), color: 0xcfd2d8, size: 0.08, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true }))
    this.smoke.frustumCulled = false; this.group.add(this.smoke)
    this.tip = new THREE.Object3D(); this.tip.position.set(0, 0.035 * H, 0); this.cig.add(this.tip)

    this.umbrella = new THREE.Group(); this.group.add(this.umbrella)
    const ub = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.1, 0.12, 0.35).convertSRGBToLinear(), roughness: 0.5, side: THREE.DoubleSide })
    this.mesh(GEO.sphere, ub, this.umbrella, [0.1 * H, 1.1 * H, 0.1 * H], [0.52 * H, 0.14 * H, 0.52 * H])
    this.mesh(GEO.cyl, matte, this.umbrella, [0.1 * H, 0.96 * H, 0.1 * H], [0.008 * H, 0.15 * H, 0.008 * H])
    this.umbrella.visible = false

    this.hasCane = this.age >= 65
    this.cane = new THREE.Group(); this.rHand.add(this.cane)
    this.mesh(GEO.cyl, this.lit(0x40240f, 0.5), this.cane, [0, -0.38 * H * 0.5, 0], [0.012 * H, 0.19 * H, 0.012 * H])
    this.cane.visible = this.hasCane
  }

  private buildLoop() {
    const K = (d: number) => { const k = key(d); this.loop.push(k); return k }
    const male = this.gender === 'M', age = this.age
    if (this.hasCane) {
      const c = age >= 77 ? 12 : 7
      K(3.5).P(J.Spine, c).P(J.Head, 6).P(J.RSh, -12, 0, -4).P(J.REl, -8).P(J.LSh, 3, 0, 5)
      K(2.6).P(J.Spine, c).P(J.Head, 4, 18).P(J.RSh, -12, 0, -4).P(J.REl, -8).P(J.LSh, -35, 0, 10).P(J.LEl, -110)
      K(3.0).P(J.Spine, c).P(J.Head, 8, -14).P(J.RSh, -12, 0, -4).P(J.REl, -8).P(J.LSh, 3, 0, 5)
      if (!male) K(2.8).P(J.Spine, c).P(J.Head, 5).P(J.RSh, -12, 0, -4).P(J.REl, -8).P(J.LSh, -40, 0, -6).P(J.LEl, -75).Wave(J.LEl, [-6, 0, 0], 0.8)
      return
    }
    if (male && age < 25) {
      K(4).P(J.Spine, 10).P(J.Head, 24).P(J.RSh, -48, 0, -6).P(J.REl, -85).P(J.LSh, -40, 0, 6).P(J.LEl, -80).With({ phone: true }).Wave(J.REl, [-3, 0, 0], 1.2)
      K(2).P(J.Spine, 4).P(J.Head, 5, -20).P(J.RSh, 3, 0, -4).P(J.LSh, 3, 0, 4).P(J.Hips, 0, 0, 3)
    } else if (male && age < 35) {
      K(2.6).P(J.Spine, 2).P(J.RSh, 2, 0, -4).P(J.LSh, 2, 0, 4)
      K(3).P(J.Spine, 6).P(J.Head, 16).P(J.LSh, -52, 0, -14).P(J.LEl, -110).P(J.RSh, 2, 0, -4)
      K(2.4).P(J.Spine, 0).P(J.Head, -4, 22).P(J.LSh, 2, 0, 4).P(J.RSh, 2, 0, -4)
    } else if (male && age < 65) {
      K(2.2).P(J.Spine, 2).P(J.RSh, 2, 0, -4).P(J.LSh, 2, 0, 4)
      K(2.8).P(J.Spine, 6).P(J.Head, 16).P(J.LSh, -52, 0, -14).P(J.LEl, -110).P(J.RSh, 2, 0, -4)
      K(2.6).P(J.Spine, 3).P(J.Head, 8).P(J.RSh, -58, 0, 6).P(J.REl, -125).P(J.LSh, -30, 0, 14).P(J.LEl, -40).With({ cig: true })
      K(3.4).P(J.Spine, -3).P(J.Head, -8).P(J.RSh, 8, 0, -5).P(J.REl, -25).P(J.LSh, 2, 0, 5).With({ cig: true })
      K(2.8).P(J.Spine, 3).P(J.Head, 8).P(J.RSh, -58, 0, 6).P(J.REl, -125).P(J.LSh, 2, 0, 5).With({ cig: true })
    } else if (!male && age < 25) {
      K(3.2).P(J.Spine, -3).P(J.Head, 0, 6).P(J.RSh, -78, 0, -18).P(J.REl, -38).P(J.LSh, 3, 0, 6).P(J.RKn, 70).P(J.RHip, 8).P(J.Hips, 0, 0, 2).With({ phone: true })
      K(2.4).P(J.Spine, -3).P(J.Head, -5, -10).P(J.RSh, -82, 0, -22).P(J.REl, -30).P(J.LSh, 10, 0, 22).P(J.LEl, -30).P(J.RKn, 70).P(J.RHip, 8).With({ phone: true })
      K(2.0).P(J.Spine, 4).P(J.Head, 20).P(J.RSh, -50, 0, -6).P(J.REl, -90).P(J.LSh, -35, 0, 6).P(J.LEl, -80).With({ phone: true })
    } else if (!male && age < 35) {
      K(3.6).P(J.Spine, 6).P(J.Head, 20).P(J.RSh, -45, 0, -6).P(J.REl, -90).P(J.LSh, -38, 0, 6).P(J.LEl, -85).P(J.Hips, 0, 0, -3).With({ phone: true })
      K(2.4).P(J.Spine, 0).P(J.Head, -4, 18).P(J.RSh, 3, 0, -4).P(J.LSh, -12, 0, 30).P(J.LEl, -60).P(J.Hips, 0, 0, 3)
    } else {
      K(3).P(J.Spine, 2).P(J.Head, 4).P(J.RSh, -22, 0, -10).P(J.REl, -70).P(J.LSh, -48, 0, 10).P(J.LEl, -130)
      K(2.8).P(J.Spine, 2).P(J.Head, 6, -14).P(J.RSh, -22, 0, -10).P(J.REl, -70).P(J.LSh, -18, 0, 4).P(J.LEl, -20)
      K(2.6).P(J.Spine, 4).P(J.Head, 14).P(J.RSh, -22, 0, -10).P(J.REl, -70).P(J.LSh, -52, 0, -14).P(J.LEl, -108)
    }
  }

  private static weatherPose(s: Sky, t: Tod): Key | null {
    const k = key(1)
    switch (s) {
      case 'rain': case 'flood': k.P(J.Spine, 6).P(J.Head, 8).P(J.RSh, -24, 0, -34).P(J.REl, -105).P(J.LSh, -28, 0, 10).P(J.LEl, -85); return k
      case 'hail': k.P(J.Spine, 14).P(J.Head, 16).P(J.RSh, -155, 0, -20).P(J.REl, -105).P(J.LSh, -155, 0, 20).P(J.LEl, -105); return k
      case 'heat': k.P(J.Spine, 6).P(J.Head, -4).P(J.RSh, -105, 0, -10).P(J.REl, -125).P(J.LSh, -50, 0, 10).P(J.LEl, -80).Wave(J.LEl, [-22, 0, 0], 2.6); return k
      case 'fog': k.P(J.Spine, 12).P(J.Head, 10).P(J.RSh, -42, 0, 12).P(J.REl, -125).P(J.LSh, -42, 0, -12).P(J.LEl, -125); return k
    }
    if (t === 'night') { k.P(J.Spine, 9).P(J.Head, 6).P(J.RSh, -38, 0, 10).P(J.REl, -120).P(J.LSh, -38, 0, -10).P(J.LEl, -120); return k }
    return null
  }

  private setWet(wet: boolean) {
    for (const c of this.clothes) {
      c.m.color.copy(c.base).multiplyScalar(wet ? 0.55 : 1)
      c.m.roughness = wet ? Math.max(0.15, c.smooth - 0.4) : c.smooth
    }
  }

  update(dt: number, sky: Sky, tod: Tod) {
    if (sky !== this.lastSky || tod !== this.lastTod) {
      this.lastSky = sky; this.lastTod = tod
      this.reaction = Humanoid.weatherPose(sky, tod)
      this.setWet(sky === 'rain' || sky === 'flood' || sky === 'hail')
    }
    this.t += dt; this.keyT += dt
    let key = this.loop[this.keyI % this.loop.length]
    if (this.keyT > key.dur) { this.keyT = 0; this.keyI = (this.keyI + 1) % this.loop.length; key = this.loop[this.keyI] }
    const react = this.reaction
    const lk = 1 - Math.exp(-5 * dt)
    for (let i = 0; i < JN; i++) {
      const owned = !!react && (i === J.LSh || i === J.LEl || i === J.RSh || i === J.REl || i === J.Spine || i === J.Head)
      const src = owned ? react!.pose : key.pose
      let e: V3 = src.get(i as JI) ? [...(src.get(i as JI) as V3)] as V3 : [0, 0, 0]
      const osc = react && owned ? react.osc : !react ? key.osc : undefined
      if (osc && osc.j === i) { const s = Math.sin(this.t * Math.PI * 2 * osc.hz); e = [e[0] + osc.amp[0] * s, e[1] + osc.amp[1] * s, e[2] + osc.amp[2] * s] }
      if (i === J.Spine) e[0] += Math.sin(this.t * 1.5 + this.keyI) * 0.8
      if (i === J.Hips) e[2] += Math.sin(this.t * 0.5) * 1.2
      if (i === J.Head && !react) e[1] += Math.sin(this.t * 0.4) * 3
      this.tmpE.set(e[0] * DEG, e[1] * DEG, e[2] * DEG, 'YXZ')
      this.tmp.setFromEuler(this.tmpE)
      this.j[i].quaternion.slerp(this.tmp, lk)
    }
    const rainy = !!react && (this.lastSky === 'rain' || this.lastSky === 'flood')
    this.umbrella.visible = rainy
    this.phone.visible = !react && !!key.phone
    const cig = !react && !!key.cig
    this.cig.visible = cig
    this.cane.visible = this.hasCane && !rainy
    if (this.age > 65) this.glasses.visible = true
    this.smoke.visible = cig
    if (cig) {
      if (!this.smokeOn) {
        this.smokeOn = true
        this.tip.getWorldPosition(this.tipV); this.group.worldToLocal(this.tipV)
        for (let i = 0; i < this.smokeP.length / 4; i++) { this.smokeP[i * 4] = this.tipV.x; this.smokeP[i * 4 + 1] = this.tipV.y; this.smokeP[i * 4 + 2] = this.tipV.z; this.smokeP[i * 4 + 3] = i / (this.smokeP.length / 4) }
      }
      this.stepSmoke(dt)
    } else this.smokeOn = false
  }

  private stepSmoke(dt: number) {
    const pos = this.smoke.geometry.getAttribute('position') as THREE.BufferAttribute
    const a = pos.array as Float32Array, p = this.smokeP
    this.tip.getWorldPosition(this.tipV); this.group.worldToLocal(this.tipV)
    for (let i = 0; i < p.length / 4; i++) {
      p[i * 4 + 3] += dt / 3
      if (p[i * 4 + 3] > 1) { p[i * 4 + 3] = 0; p[i * 4] = this.tipV.x; p[i * 4 + 1] = this.tipV.y; p[i * 4 + 2] = this.tipV.z }
      const age = p[i * 4 + 3]
      p[i * 4 + 1] += 0.16 * dt
      a[i * 3] = p[i * 4] + Math.sin(age * 6 + i) * 0.04 * age
      a[i * 3 + 1] = p[i * 4 + 1]
      a[i * 3 + 2] = p[i * 4 + 2] + Math.cos(age * 5 + i) * 0.04 * age
    }
    pos.needsUpdate = true
  }

  /** Height of the figure, for framing. */
  get height() { return this.H }
}
