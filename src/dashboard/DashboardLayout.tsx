import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { TODAY } from './data/mock'
import { LOCALE } from './format'
import { DataProvider } from './data/store'
import { installRipples, installSpotlight, markDirection, useSlidingIndicator } from './motion'
import { NAV } from './nav'
import { NoticeBar } from './ui'
import { setTheme, useTheme } from './theme'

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
  const theme = useTheme()
  const current = NAV.find((n) => n.to === pathname)?.label ?? NAV.find((n) => pathname.startsWith(`${n.to}/`))?.label ?? 'Overview'
  const today = TODAY.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })

  // The pit-lane line: one red bar that slides to the page you picked.
  useEffect(() => installRipples(), [])
  useEffect(() => installSpotlight(), [])
  const navRef = useRef<HTMLElement>(null)
  const lane = useSlidingIndicator(navRef, 'a[aria-current="page"]', [pathname])

  return (
    <div className="dash flex h-full flex-col" data-theme={theme}>

      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-6 md:h-14 md:flex-nowrap md:px-10">
          <Link to="/" aria-label="GoMoto home" className="logo wordmark flex h-12 shrink-0 items-center text-[1.125rem] md:h-auto">
            <span className="text-accent-ink">GO</span>MOTO
          </Link>
          <nav ref={navRef} aria-label="Sections" className="relative order-last -mx-3 -mb-px flex h-11 min-w-0 basis-full items-stretch gap-0.5 overflow-x-auto [scrollbar-width:none] md:order-none md:mx-0 md:h-full md:flex-1 md:basis-auto">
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
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'night' : 'light')}
              aria-label={theme === 'light' ? 'Switch to the night theme' : 'Switch to the light theme'}
              title={theme === 'light' ? 'Night theme' : 'Light theme'}
              className="nav-link inline-flex size-8 cursor-pointer items-center justify-center rounded border border-line-strong bg-paper text-fg-muted hover:text-fg"
            >
              {theme === 'light' ? (
                <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                  <path d="M13 9.6A5.5 5.5 0 0 1 6.4 3a5.5 5.5 0 1 0 6.6 6.6Z" />
                </svg>
              ) : (
                <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <circle cx="8" cy="8" r="3" />
                  <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
                </svg>
              )}
            </button>
            <span className="hidden rounded bg-st-amber-bg px-2 py-0.5 text-[13px] font-medium text-st-amber-fg sm:inline" title="Generated sample data, saved in this browser">
              Demo data
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto" style={{ scrollbarGutter: 'stable' }}>
        <div key={pathname} className="page-enter mx-auto max-w-7xl px-6 pb-20 pt-10 md:px-10">
          <div className="mb-10">
            <h1 className="t-heading text-[clamp(2rem,3.2vw,2.5rem)]">{current}</h1>
            <p className="mt-3 text-[15px] text-fg-muted">
              {PAGE_INFO[current]} <span className="whitespace-nowrap">Today is {today}.</span>
            </p>
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
