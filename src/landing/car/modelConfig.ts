import type { PartId } from './parts'

// Settings for the realistic car model in public/models/ (2026 RB22 by Tyler_Dave,
// CC-BY 4.0, prepared by scripts/prepare-model.mjs). If the file is missing the
// landing page falls back to the simple code-built car (F1Car.tsx).
export const MODEL = {
  url: `${import.meta.env.BASE_URL}models/rb22.glb`,
  /** Turn the model so its nose points +X (radians). Check visually after dropping in a new model. */
  rotationY: 0,
  /** The model is scaled so its length matches this (metres). */
  length: 5.4,
  /**
   * Node-name hints (case-insensitive substring -> part). Nodes named exactly like a
   * part id (as scripts/prepare-model.mjs writes them) need no hint. Anything else
   * is assigned to the nearest part anchor in parts.ts.
   */
  nameOverrides: {} as Record<string, PartId>,
}
