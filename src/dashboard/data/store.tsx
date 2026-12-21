// The dashboard's editable data. Starts from the generated seed, and every change
// is saved to this browser's localStorage so it survives a reload. Swap the
// load/save pair for API calls when a real backend exists; the pages only use
// the hook below.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addYear, policyStatus, SEED_CLAIMS, SEED_POLICIES, TODAY, type Claim, type Policy } from './mock'

const KEY = 'gomoto:data:v2'

interface Data {
  policies: Policy[]
  claims: Claim[]
}

export type PolicyDraft = Omit<Policy, 'id' | 'end' | 'status'>
export type ClaimDraft = Omit<Claim, 'id' | 'holder' | 'vehicle' | 'paidOn'>

const SEED: Data = { policies: SEED_POLICIES, claims: SEED_CLAIMS }

function revive(raw: string): Data | null {
  try {
    const d = JSON.parse(raw) as Data
    const date = (v: unknown) => (v ? new Date(v as string) : undefined)
    return {
      policies: d.policies.map((p) => {
        const start = date(p.start)!
        const end = date(p.end)!
        return { ...p, start, end, status: policyStatus(start, end) }
      }),
      claims: d.claims.map((c) => ({ ...c, reported: date(c.reported)!, paidOn: date(c.paidOn) })),
    }
  } catch {
    return null
  }
}

function load(): { data: Data; edited: boolean } {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
  const data = raw ? revive(raw) : null
  return data ? { data, edited: true } : { data: SEED, edited: false }
}

const nextId = (ids: string[], prefix: string, floor: number) =>
  `${prefix}${Math.max(floor - 1, ...ids.map((id) => Number(id.slice(prefix.length)) || 0)) + 1}`

const byStart = (a: Policy, b: Policy) => b.start.getTime() - a.start.getTime()
const byReported = (a: Claim, b: Claim) => b.reported.getTime() - a.reported.getTime()

export interface Notice {
  text: string
  /** When it was raised; replays the bar's entrance for a new notice. */
  at: number
  /** Present when the change can be taken back. */
  undo?: () => void
}

interface Store extends Data {
  /** True once anything differs from the generated seed. */
  edited: boolean
  notice: Notice | null
  /** Id of the record the user just saved or restored, for a one-time highlight. */
  flashId: string | null
  dismissNotice: () => void
  addPolicy: (d: PolicyDraft) => Policy
  updatePolicy: (id: string, d: PolicyDraft) => void
  deletePolicy: (id: string) => void
  addClaim: (d: ClaimDraft) => Claim
  updateClaim: (id: string, d: ClaimDraft) => void
  deleteClaim: (id: string) => void
  reset: () => void
}

const Ctx = createContext<Store | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const [{ data, edited }, setState] = useState(load)
  const [notice, setNoticeRaw] = useState<Notice | null>(null)
  const setNotice = useCallback((n: Omit<Notice, 'at'> | null) => setNoticeRaw(n && { ...n, at: Date.now() }), [])
  const [flashId, setFlashId] = useState<string | null>(null)
  useEffect(() => {
    if (!flashId) return
    const t = setTimeout(() => setFlashId(null), 2000)
    return () => clearTimeout(t)
  }, [flashId])
  const dataRef = useRef(data)
  dataRef.current = data

  useEffect(() => {
    if (!edited) return
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {
      setNotice({ text: 'This browser would not save the change, so it lasts until you reload.' })
    }
  }, [data, edited])

  const commit = useCallback((next: Data) => setState({ data: next, edited: true }), [])

  /** Apply a change and offer to put things back the way they were. */
  const withUndo = useCallback(
    (next: Data, text: string, restoreId?: string) => {
      const before = dataRef.current
      commit(next)
      setNotice({
        text,
        undo: () => {
          commit(before)
          setNotice(null)
          if (restoreId) setFlashId(restoreId)
        },
      })
    },
    [commit, setNotice],
  )

  const linkClaim = (d: ClaimDraft, policies: Policy[]) => {
    const p = policies.find((x) => x.id === d.policyId)
    return {
      holder: p?.holder ?? 'Unknown holder',
      vehicle: p ? `${p.vehicle.make} ${p.vehicle.model}` : 'Unknown vehicle',
    }
  }
  const settle = (d: ClaimDraft, prev?: Claim): Pick<Claim, 'approved' | 'paidOn'> => ({
    approved: d.status === 'Approved' || d.status === 'Paid' ? d.approved : 0,
    paidOn: d.status === 'Paid' ? (prev?.paidOn ?? TODAY) : undefined,
  })

  const store = useMemo<Store>(() => {
    const { policies, claims } = data
    return {
      policies,
      claims,
      edited,
      notice,
      flashId,
      dismissNotice: () => setNotice(null),

      addPolicy(d) {
        const end = addYear(d.start)
        const p: Policy = { ...d, id: nextId(policies.map((x) => x.id), 'GM-P-', 100000), end, status: policyStatus(d.start, end) }
        commit({ policies: [p, ...policies].sort(byStart), claims })
        setNotice(null)
        setFlashId(p.id)
        return p
      },
      updatePolicy(id, d) {
        const end = addYear(d.start)
        const next = policies.map((p) => (p.id === id ? { ...p, ...d, end, status: policyStatus(d.start, end) } : p)).sort(byStart)
        // Claims carry a copy of the holder and vehicle for display; keep them in step.
        const v = `${d.vehicle.make} ${d.vehicle.model}`
        commit({ policies: next, claims: claims.map((c) => (c.policyId === id ? { ...c, holder: d.holder, vehicle: v } : c)) })
        setNotice(null)
        setFlashId(id)
      },
      deletePolicy(id) {
        const n = claims.filter((c) => c.policyId === id).length
        withUndo(
          { policies: policies.filter((p) => p.id !== id), claims: claims.filter((c) => c.policyId !== id) },
          n ? `Deleted policy ${id} and its ${n} ${n === 1 ? 'claim' : 'claims'}.` : `Deleted policy ${id}.`,
          id,
        )
      },

      addClaim(d) {
        const c: Claim = { ...d, ...linkClaim(d, policies), ...settle(d), id: nextId(claims.map((x) => x.id), 'GM-C-', 50000) }
        commit({ policies, claims: [c, ...claims].sort(byReported) })
        setNotice(null)
        setFlashId(c.id)
        return c
      },
      updateClaim(id, d) {
        commit({
          policies,
          claims: claims.map((c) => (c.id === id ? { ...c, ...d, ...linkClaim(d, policies), ...settle(d, c) } : c)).sort(byReported),
        })
        setNotice(null)
        setFlashId(id)
      },
      deleteClaim(id) {
        withUndo({ policies, claims: claims.filter((c) => c.id !== id) }, `Deleted claim ${id}.`, id)
      },

      reset() {
        const before = data
        localStorage.removeItem(KEY)
        setState({ data: SEED, edited: false })
        setNotice({
          text: 'Data reset to the original sample.',
          undo: () => {
            commit(before)
            setNotice(null)
          },
        })
      },
    }
  }, [data, edited, notice, flashId, commit, withUndo, setNotice])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useData() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useData must be used inside <DataProvider>')
  return s
}
