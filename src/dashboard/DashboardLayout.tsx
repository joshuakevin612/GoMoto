import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { DataProvider } from './data/store'
import { markDirection, useSlidingIndicator } from './motion'
import { NAV } from './nav'
import { NoticeBar, Rise } from './ui'
import { setTheme, useTheme } from './theme'
import { Palette, usePaletteKeys } from './Palette'
import { ArrivalNotice, LiveSwitch } from './Live'
import { Backdrop } from './Backdrop'

export default function DashboardLayout() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  )
}

function Shell() {
  const { pathname } = useLocation()
  const theme = useTheme()
  const current = NAV.find((n) => n.to === pathname)?.label ?? NAV.find((n) => pathname.startsWith(`${n.to}/`))?.label ?? 'Overview'

  // One line under the nav that slides to the page you picked.
  const navRef = useRef<HTMLElement>(null)
  const line = useSlidingIndicator(navRef, 'a[aria-current="page"]', [pathname], 'width')
  // On a phone the menu scrolls sideways: keep the current page in it on screen.
  useEffect(() => {
    const nav = navRef.current!, here = nav.querySelector<HTMLElement>('a[aria-current="page"]')
    if (here) nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2
  }, [pathname])
  const [finding, setFinding] = useState(false)
  const openFind = useCallback(() => setFinding(true), [])
  usePaletteKeys(openFind)

  return (
    <div className="dash relative flex h-full flex-col" data-theme={theme}>
      <Backdrop theme={theme} page={pathname} />
      <header className="relative z-30">
        <div className="mx-auto flex max-w-[92rem] flex-wrap items-center gap-x-10 px-6 md:h-[4.75rem] md:flex-nowrap md:px-14">
          <Link to="/" aria-label="GoMoto home" className="logo wordmark flex h-12 shrink-0 items-center text-[1.125rem] md:h-auto">
            <span className="text-accent-ink">GO</span>MOTO
          </Link>
          <nav ref={navRef} aria-label="Sections" className="relative order-last -mb-px flex h-11 min-w-0 basis-full items-stretch gap-7 overflow-x-auto [scrollbar-width:none] md:order-none md:h-full md:flex-1 md:basis-auto">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item}
                viewTransition
                onClick={() => markDirection(item.to, NAV)}
                className={({ isActive }) =>
                  `nav-link flex shrink-0 items-center text-[15px] ${isActive ? 'text-fg' : 'text-fg-muted hover:text-fg'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <span aria-hidden className="nav-line" style={line} />
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openFind}
              aria-label="Find anything (Ctrl K)"
              className="nav-link inline-flex h-8 cursor-pointer items-center gap-2 rounded px-2 text-sm text-fg-muted hover:text-fg"
            >
              <svg aria-hidden viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.9">
                <circle cx="9" cy="9" r="5.5" />
                <path d="m13.2 13.2 3.3 3.3" strokeLinecap="round" />
              </svg>
              <span className="hidden xl:inline">Find</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'night' : 'light')}
              aria-label={theme === 'light' ? 'Switch to the night theme' : 'Switch to the light theme'}
              title={theme === 'light' ? 'Night theme' : 'Light theme'}
              className="nav-link inline-flex size-8 cursor-pointer items-center justify-center rounded text-fg-muted hover:text-fg"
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
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 overflow-y-auto" style={{ scrollbarGutter: 'stable' }}>
        <div key={pathname} className="page-enter mx-auto max-w-[92rem] px-6 pb-32 pt-12 md:px-14 md:pt-16">
          <h1 className={current === 'Overview' ? 'sr-only' : 't-heading mb-14 text-[clamp(3.25rem,7.5vw,7rem)]'}><Rise>{current}</Rise></h1>
          <Outlet />
        </div>
        <LiveSwitch />
      </main>
      <NoticeBar />
      <ArrivalNotice />
      {finding && <Palette onClose={() => setFinding(false)} />}
    </div>
  )
}
