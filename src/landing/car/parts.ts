// One entry per separable part of the car. Positions are in car-local space
// (metres-ish, nose pointing +X, ground at y = 0). `explode` is the offset the
// part travels when the car is fully pulled apart.

export type Vec3 = [number, number, number]

export type PartId =
  | 'frontWing'
  | 'nose'
  | 'monocoque'
  | 'halo'
  | 'steeringWheel'
  | 'sidepodL'
  | 'sidepodR'
  | 'engineCover'
  | 'powerUnit'
  | 'gearbox'
  | 'diffuser'
  | 'rearWing'
  | 'floor'
  | 'wheelFL'
  | 'wheelFR'
  | 'wheelRL'
  | 'wheelRR'
  | 'suspensionF'
  | 'suspensionR'

export interface PartDef {
  position: Vec3
  explode: Vec3
  /** Omit to leave the part unlabeled (e.g. the mirror-image wheels). */
  label?: { title: string; detail: string; offset?: Vec3 }
}

export const PARTS: Record<PartId, PartDef> = {
  frontWing: {
    position: [2.95, 0.1, 0],
    explode: [1.7, -0.05, 0],
    label: { title: 'Front Wing', detail: 'First to take a knock', offset: [0.1, -0.05, 0.9] },
  },
  nose: {
    position: [2.15, 0.38, 0],
    explode: [1.0, 0.85, 0],
    label: { title: 'Nose Cone', detail: 'Crash structure', offset: [0.3, 0.25, 0] },
  },
  monocoque: {
    position: [0.45, 0.42, 0],
    explode: [0, 0, 0],
    label: { title: 'Survival Cell', detail: 'Carbon monocoque', offset: [0.7, -0.2, 0.4] },
  },
  halo: {
    position: [0.6, 0.86, 0],
    explode: [-0.3, 1.55, 0],
    label: { title: 'Halo', detail: 'Titanium head protection', offset: [0.2, 0.2, 0] },
  },
  steeringWheel: {
    position: [0.95, 0.74, 0],
    explode: [1.5, 1.7, 0],
    label: { title: 'Steering Wheel', detail: 'Controls & telemetry', offset: [0, 0.2, 0] },
  },
  sidepodL: {
    position: [-0.3, 0.38, 0.62],
    explode: [0, 0.2, 1.4],
    label: { title: 'Sidepods', detail: 'Radiators & cooling', offset: [-0.6, 0.3, 0] },
  },
  sidepodR: { position: [-0.3, 0.38, -0.62], explode: [0, 0.2, -1.4] },
  engineCover: {
    position: [-0.95, 0.78, 0],
    explode: [-0.7, 1.35, 0],
    label: { title: 'Engine Cover', detail: 'Bodywork & airbox', offset: [0, 0.4, 0] },
  },
  powerUnit: {
    position: [-0.95, 0.45, 0],
    explode: [-0.2, 0.75, 0],
    label: { title: 'Power Unit', detail: 'Hybrid V6 turbo', offset: [0, 0.35, 0.3] },
  },
  gearbox: {
    position: [-1.85, 0.35, 0],
    explode: [-1.3, 0.15, 0],
    label: { title: 'Gearbox', detail: '8-speed seamless shift', offset: [0, 0.3, 0] },
  },
  diffuser: {
    position: [-2.2, 0.17, 0],
    explode: [-2.0, -0.1, 0],
    label: { title: 'Diffuser', detail: 'Ground-effect downforce', offset: [-0.2, 0.2, 0.5] },
  },
  rearWing: {
    position: [-2.35, 1.05, 0],
    explode: [-1.5, 1.1, 0],
    label: { title: 'Rear Wing', detail: 'DRS-equipped', offset: [0, 0.45, 0] },
  },
  floor: {
    position: [-0.3, 0.1, 0],
    explode: [0, -0.75, 0],
  },
  wheelFL: {
    position: [1.75, 0.34, 0.86],
    explode: [0.5, 0, 1.6],
    label: { title: 'Front Tyre', detail: '18" slick', offset: [0, 0.45, 0.2] },
  },
  wheelFR: { position: [1.75, 0.34, -0.86], explode: [0.5, 0, -1.6] },
  wheelRL: {
    position: [-1.65, 0.36, 0.86],
    explode: [-0.5, 0, 1.6],
    label: { title: 'Rear Tyre', detail: 'Wider for traction', offset: [0, 0.55, 0.2] },
  },
  wheelRR: { position: [-1.65, 0.36, -0.86], explode: [-0.5, 0, -1.6] },
  suspensionF: {
    position: [1.75, 0.42, 0],
    explode: [0.45, -0.45, 0],
    label: { title: 'Suspension', detail: 'Push-rod wishbones', offset: [0, -0.2, 0.6] },
  },
  suspensionR: { position: [-1.65, 0.42, 0], explode: [-0.45, -0.45, 0] },
}
