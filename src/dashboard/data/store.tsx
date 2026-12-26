// The dashboard's editable data. Starts from the generated seed, and every change
// is saved to this browser's localStorage so it survives a reload. Swap the
// load/save pair for API calls when a real backend exists; the pages only use
// the hook below.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addYear, freshClaim, join, policyStatus, SEED, TODAY, type Claim, type ClaimRecord, type Customer, type Policy, type PolicyRecord, type Records } from './mock'

const KEY = 'gomoto:data:v3'
/** Earlier shapes (customers matched by name, two-wheelers): cleared, never read. */
const OLD_KEYS = ['gomoto:data:v1', 'gomoto:data:v2']
const LIVE_KEY = 'gomoto:live'

/** Live demo: how long between new claims arriving, in ms, and how many to keep before the oldest drop off. */
const LIVE_EVERY: [number, number] = [28000, 60000]
const LIVE_FIRST = 9000
const LIVE_KEEP = 40

export type PolicyDraft = Omit<PolicyRecord, 'id' | 'end' | 'status'>
export type ClaimDraft = Omit<ClaimRecord, 'id' | 'paidOn'>

function revive(raw: string): Records | null {
  try {
    const d = JSON.parse(raw) as Records
    const date = (v: unknown) => (v ? new Date(v as string) : undefined)
    return {
      customers: d.customers,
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

function load(): { data: Records; edited: boolean } {
  if (typeof localStorage !== 'undefined') OLD_KEYS.forEach((k) => localStorage.removeItem(k))
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
  const data = raw ? revive(raw) : null
  return data ? { data, edited: true } : { data: SEED, edited: false }
}

const nextId = (ids: string[], prefix: string, floor: number) =>
  `${prefix}${Math.max(floor - 1, ...ids.map((id) => Number(id.slice(prefix.length)) || 0)) + 1}`

const byStart = (a: PolicyRecord, b: PolicyRecord) => b.start.getTime() - a.start.getTime()
const byReported = (a: ClaimRecord, b: ClaimRecord) => b.reported.getTime() - a.reported.getTime()

export interface Notice {
  text: string
  /** When it was raised; replays the bar's entrance for a new notice. */
  at: number
  /** Present when the change can be taken back. */
  undo?: () => void
}

interface Store {
  customers: Customer[]
  policies: Policy[]
  claims: Claim[]
  /** True once anything differs from the generated seed. */
  edited: boolean
  notice: Notice | null
  /** Id of the record the user just saved or restored, for a one-time highlight. */
  flashId: string | null
  dismissNotice: () => void
  /** Saves the policy and its customer: an Aadhaar number seen for the first time adds the customer. */
  addPolicy: (d: PolicyDraft, who: Customer) => void
  updatePolicy: (id: string, d: PolicyDraft, who: Customer) => void
  deletePolicy: (id: string) => void
  addClaim: (d: ClaimDraft) => void
  updateClaim: (id: string, d: ClaimDraft) => void
  deleteClaim: (id: string) => void
  reset: () => void
  /** Live demo: new claims arrive while the page is open. They are kept in memory, not saved, until edited. */
  live: boolean
  setLive: (on: boolean) => void
  /** The claim that arrived last, for the arrival notice; `at` replays it. */
  arrived: { claim: Claim; at: number } | null
  dismissArrived: () => void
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
  const [fresh, setFresh] = useState<ClaimRecord[]>([])
  // What the pages see: every policy with its customer, every claim with its customer and car.
  const view = useMemo(() => join({ ...data, claims: fresh.length ? [...fresh, ...data.claims] : data.claims }), [data, fresh])
  const viewRef = useRef(view)
  viewRef.current = view

  // ---- live demo ----
  const [live, setLiveRaw] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem(LIVE_KEY) === 'on')
  const setLive = useCallback((on: boolean) => {
    setLiveRaw(on)
    try {
      localStorage.setItem(LIVE_KEY, on ? 'on' : 'off')
    } catch {
      /* the choice lasts until reload */
    }
  }, [])
  const freshRef = useRef(fresh)
  freshRef.current = fresh
  const [arrived, setArrived] = useState<{ claim: Claim; at: number } | null>(null)
  useEffect(() => {
    if (!live) return
    let t: ReturnType<typeof setTimeout>
    const tick = (first: boolean) => {
      t = setTimeout(
        () => {
          if (!document.hidden) {
            const { policies, claims } = viewRef.current
            const onCover = policies.filter((p) => p.status === 'Active' || p.status === 'Expiring soon')
            if (onCover.length) {
              const p = onCover[Math.floor(Math.random() * onCover.length)]
              const ids = [...freshRef.current, ...claims].map((c) => c.id)
              const c = freshClaim(p, nextId(ids, 'GM-C-', 50000))
              setFresh((f) => [c, ...f].slice(0, LIVE_KEEP))
              setArrived({ claim: { ...c, aadhaar: p.aadhaar, holder: p.holder, vehicle: `${p.car.make} ${p.car.model}` }, at: Date.now() })
              setFlashId(c.id)
            }
          }
          tick(false)
        },
        first ? LIVE_FIRST : LIVE_EVERY[0] + Math.random() * (LIVE_EVERY[1] - LIVE_EVERY[0]),
      )
    }
    tick(true)
    return () => clearTimeout(t)
  }, [live])

  useEffect(() => {
    if (!edited) return
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {
      setNotice({ text: 'This browser would not save the change, so it lasts until you reload.' })
    }
  }, [data, edited])

  const commit = useCallback((next: Records) => setState({ data: next, edited: true }), [])

  /** Apply a change and offer to put things back the way they were. */
  const withUndo = useCallback(
    (next: Records, text: string, restoreId?: string) => {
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

  const settle = (d: ClaimDraft, prev?: ClaimRecord): Pick<ClaimRecord, 'approved' | 'paidOn'> => ({
    approved: d.status === 'Approved' || d.status === 'Paid' ? d.approved : 0,
    paidOn: d.status === 'Paid' ? (prev?.paidOn ?? TODAY) : undefined,
  })

  const store = useMemo<Store>(() => {
    const { customers, policies, claims } = data
    /** The customer list with this person's details added or brought up to date. */
    const withCustomer = (c: Customer) => (customers.some((x) => x.aadhaar === c.aadhaar) ? customers.map((x) => (x.aadhaar === c.aadhaar ? c : x)) : [c, ...customers])
    const isFresh = (id: string) => fresh.some((c) => c.id === id)
    const allIds = () => [...fresh, ...claims].map((x) => x.id)
    return {
      customers,
      policies: view.policies,
      claims: view.claims,
      live,
      setLive,
      arrived,
      dismissArrived: () => setArrived(null),
      edited,
      notice,
      flashId,
      dismissNotice: () => setNotice(null),

      addPolicy(d, who) {
        const end = addYear(d.start)
        const p: PolicyRecord = { ...d, id: nextId(policies.map((x) => x.id), 'GM-P-', 100000), end, status: policyStatus(d.start, end) }
        commit({ customers: withCustomer(who), policies: [p, ...policies].sort(byStart), claims })
        setNotice(null)
        setFlashId(p.id)
      },
      updatePolicy(id, d, who) {
        const end = addYear(d.start)
        commit({ customers: withCustomer(who), policies: policies.map((p) => (p.id === id ? { ...p, ...d, end, status: policyStatus(d.start, end) } : p)).sort(byStart), claims })
        setNotice(null)
        setFlashId(id)
      },
      deletePolicy(id) {
        const n = claims.filter((c) => c.policyId === id).length
        withUndo(
          { customers, policies: policies.filter((p) => p.id !== id), claims: claims.filter((c) => c.policyId !== id) },
          n ? `Deleted policy ${id} and its ${n} ${n === 1 ? 'claim' : 'claims'}.` : `Deleted policy ${id}.`,
          id,
        )
      },

      addClaim(d) {
        const c: ClaimRecord = { ...d, ...settle(d), id: nextId(allIds(), 'GM-C-', 50000) }
        commit({ customers, policies, claims: [c, ...claims].sort(byReported) })
        setNotice(null)
        setFlashId(c.id)
      },
      updateClaim(id, d) {
        // A live arrival becomes a saved claim the first time someone works on it.
        const f = fresh.find((c) => c.id === id)
        if (f) {
          setFresh((xs) => xs.filter((c) => c.id !== id))
          commit({ customers, policies, claims: [{ ...f, ...d, ...settle(d, f) }, ...claims].sort(byReported) })
          setNotice(null)
          setFlashId(id)
          return
        }
        commit({
          customers,
          policies,
          claims: claims.map((c) => (c.id === id ? { ...c, ...d, ...settle(d, c) } : c)).sort(byReported),
        })
        setNotice(null)
        setFlashId(id)
      },
      deleteClaim(id) {
        if (isFresh(id)) {
          setFresh((xs) => xs.filter((c) => c.id !== id))
          setNotice({ text: `Deleted claim ${id}.` })
          return
        }
        withUndo({ customers, policies, claims: claims.filter((c) => c.id !== id) }, `Deleted claim ${id}.`, id)
      },

      reset() {
        const before = data
        localStorage.removeItem(KEY)
        setState({ data: SEED, edited: false })
        setFresh([])
        setArrived(null)
        setNotice({
          text: 'Data reset to the original sample.',
          undo: () => {
            commit(before)
            setNotice(null)
          },
        })
      },
    }
  }, [data, view, edited, notice, flashId, commit, withUndo, setNotice, fresh, live, setLive, arrived])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useData() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useData must be used inside <DataProvider>')
  return s
}
