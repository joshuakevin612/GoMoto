/** The Matrix's labels on the page. Terrain.tsx moves them each frame, so each sits on its own spot of the landscape. */
export const labels = { figures: [] as (HTMLElement | null)[], rows: [] as (HTMLElement | null)[], cols: [] as (HTMLElement | null)[] }
/** Where every value sits on the page now, row by row, for the pointer to find the nearest. */
export const spots: { x: number; y: number }[] = []
