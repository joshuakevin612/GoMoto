/**
 * Which way each part travels when a car comes apart (metres on a 4 m car). Left is +x, the nose +z.
 * Used by the Analytics stage and by the breakdown on the landing page, which show the same models.
 */
export const APART: Record<string, [number, number, number]> = {
  roof: [0, 0.95, 0], windscreen: [0, 0.8, 0.22], rear_glass: [0, 0.78, -0.35], bonnet: [0, 0.78, 0.5], engine: [0, 0.34, 0.5],
  front_bumper: [0, 0, 0.9], grille: [0, 0.12, 0.7], headlights: [0.2, 0.2, 0.72], rear_bumper: [0, 0, -0.95], boot: [0, 0.36, -0.85], tail_lights: [0.25, 0.16, -0.98],
  fender_left: [0.85, 0, 0.3], fender_right: [-0.85, 0, 0.3], door_left: [1.05, 0, -0.1], door_right: [-1.05, 0, -0.1], side_mirrors: [0.95, 0.5, 0.35],
  wheels: [0.55, 0, 0.12], undercarriage: [0, -0.42, 0], interior: [0, 0.1, 0], shell: [0, 0.02, 0],
}
