import { useSearchParams } from 'react-router-dom'

/**
 * Filters, page and the open record live in the URL, so a view can be
 * bookmarked, shared and restored with Back. Default values are left out.
 */
export function useUrlState() {
  const [sp, setSp] = useSearchParams()
  const update = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) if (v === null || v === '' || v === 'All' || v === '0') n.delete(k)
    else n.set(k, v)
    setSp(n, { replace: true })
  }
  return { get: (k: string) => sp.get(k), update }
}
