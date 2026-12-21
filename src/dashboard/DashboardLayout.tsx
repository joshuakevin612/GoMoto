import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { TODAY } from './data/mock'
import { LOCALE } from './format'
import { DataProvider } from './data/store'
import { installRipples, markDirection, useSlidingIndicator } from './motion'
import { NAV } from './nav'
import { NoticeBar } from './ui'

const PAGE_INFO: Record<string, string> = {
  Overview: 'How the book is running today.',
  Policies: 'Every policy on the book. Click a row to edit it.',
  Claims: 'Every claim reported. Click a row to update it.',
  Vehicles: 'Every vehicle on the book and how often it claims. Click a row to open its policy.',
  Customers: 'Everyone who holds a policy with us. Click a row to see their policies.',
  Reports: 'Where the money goes: loss ratios, claim costs and team workload. Download the data as CSV.',
}

export default function DashboardLayout() {
  return (
    <DataProvider>
      <Shell />
      <NoticeBar />
    </DataProvider>
  )
}

function Shell() {
  const { pathname } = useLocation()
  const current = NAV.find((n) => n.to === pathname)?.label ?? NAV.find((n) => pathname.startsWith(`${n.to}/`))?.label ?? 'Overview'
  const today = TODAY.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })

  // The pit-lane line: one red bar that slides to the page you picked.
  useEffect(() => installRipples(), [])
  const navRef = useRef<HTMLElement>(null)
  const lane = useSlidingIndicator(navRef, 'a[aria-current="page"]', [pathname])

  return (
    <div className="dash flex h-full flex-col">
      {/* Lights out: a sweep that acknowledges every page change at once. */}
      <div key={pathname} className="route-sweep" aria-hidden />

      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 px-6 md:h-14 md:flex-nowrap md:px-10">
          <Link to="/" aria-label="GoMoto home" className="logo flex h-12 shrink-0 items-center font-display md:h-auto text-xl font-black italic tracking-tight">
            <span className="text-accent">GO</span>MOTO
          </Link>
          <nav ref={navRef} aria-label="Sections" className="relative order-last -mx-3 -mb-px flex h-11 min-w-0 basis-full items-stretch gap-1 overflow-x-auto [scrollbar-width:none] md:order-none md:mx-0 md:h-full md:flex-1 md:basis-auto">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item}
                viewTransition
                onClick={() => markDirection(item.to, NAV)}
                className={({ isActive }) =>
                  `nav-link flex shrink-0 items-center rounded px-3 text-sm ${isActive ? 'font-medium text-fg' : 'text-fg-muted hover:text-fg'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <span aria-hidden className="pit-lane" style={lane} />
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link
              to="/"
              className="nav-link inline-flex h-8 items-center gap-1.5 rounded border border-line-strong bg-paper px-3 text-sm font-medium text-fg hover:bg-canvas"
            >
              <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                <path d="M2.5 7.2 8 2.5l5.5 4.7V13a.5.5 0 0 1-.5.5H10V9.5H6v4H3a.5.5 0 0 1-.5-.5Z" />
              </svg>
              Home
            </Link>
            <span className="hidden rounded bg-st-amber-bg px-2 py-0.5 text-[13px] font-medium text-st-amber-fg sm:inline" title="Generated sample data, saved in this browser">
              Demo data
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto" style={{ scrollbarGutter: 'stable' }}>
        <div key={pathname} className="page-enter mx-auto max-w-7xl px-6 pb-16 pt-8 md:px-10">
          <div className="mb-7">
            <h1 className="font-display text-[30px] font-bold leading-tight tracking-[-0.01em]">{current}</h1>
            <p className="mt-1 text-[15px] text-fg-muted">
              {PAGE_INFO[current]} <span className="whitespace-nowrap">Today is {today}.</span>
            </p>
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
