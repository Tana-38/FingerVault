// The website shell: a top bar and five pages.
//   #/          -> Home (hello, why, and where to go next)
//   #/features  -> Features (try a scan, what it does, one touch step by step)
//   #/people    -> People (attendance dashboard, per person)
//   #/research  -> Research (the IEEE paper, its numbers and the tools)
//   #/story     -> Behind it (what it's made of, who built it)
//   #/demo      -> Demo (the live screens)
// The page is kept in the URL hash, so refresh and the Back button work.
// <Toast /> is rendered once here so command replies show on every page.
// Lenis smooths the scrolling everywhere; motion.ts animates each page.
import { useEffect, useRef, useState } from 'react'
import Home from './site/Home'
import Demo from './site/Demo'
import Features from './site/Features'
import People from './site/People'
import Story from './site/Story'
import Research from './site/Research'
import { useSmoothScroll, useAnimate, scrollTop } from './site/motion'
import Toast from './pages/components/Toast'
import LogoMark from './site/LogoMark'
import { useStore } from './data/store'
import { connectTo } from './data/connection'
import { DevReplaySource } from './data/DevReplaySource'
import { BACKUP_MODE, BackupDemoSource } from './data/BackupDemoSource'
import { restorePeople } from './data/laptopFingerprint'

export type Page = 'home' | 'features' | 'people' | 'research' | 'story' | 'demo'

const NAV: { page: Page; label: string }[] = [
  { page: 'home', label: 'Home' },
  { page: 'features', label: 'Features' },
  { page: 'people', label: 'People' },
  { page: 'research', label: 'Research' },
  { page: 'story', label: 'Behind it' },
]

function pageFromHash(): Page {
  const name = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
  return (['features', 'people', 'research', 'story', 'demo'] as const).find((p) => p === name) ?? 'home'
}

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash)
  const main = useRef<HTMLElement>(null)
  useSmoothScroll()
  useAnimate(main, page)

  // A refresh always starts at the top, so the door intro plays again.
  useEffect(() => {
    history.scrollRestoration = 'manual'
    scrollTop()
  }, [])

  // Follow the URL when the user presses Back / Forward.
  useEffect(() => {
    const onHash = () => {
      setPage(pageFromHash())
      scrollTop()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function go(to: Page) {
    window.location.hash = to === 'home' ? '#/' : `#/${to}`
  }

  /** Start the simulated Uno if nothing is connected. */
  function startSimulation() {
    const status = useStore.getState().connection
    if (status !== 'disconnected' && status !== 'error') return
    void connectTo(BACKUP_MODE ? new BackupDemoSource() : new DevReplaySource())
  }

  /** Open the demo page and start the simulation if nothing is connected. */
  function startDemo() {
    startSimulation()
    go('demo')
  }

  // People added with the laptop sensor are saved here, not on the Uno.
  useEffect(() => {
    if (!BACKUP_MODE) restorePeople()
  }, [])

  // Backup version: a refresh on the demo page must come back ready to scan.
  useEffect(() => {
    if (BACKUP_MODE && page === 'demo') startSimulation()
  }, [page])

  return (
    <>
      <header className="site-nav">
        <button className="logo" onClick={() => go('home')} aria-label="FingerVault, home">
          <LogoMark />
          <span className="logo-text">FingerVault</span>
        </button>
        <nav className="nav-links">
          {NAV.map((n) => (
            <button key={n.page} className={page === n.page ? 'active' : ''} onClick={() => go(n.page)}>{n.label}</button>
          ))}
        </nav>
        <button className={page === 'demo' ? 'pill active' : 'pill'} onClick={startDemo}>See it work</button>
      </header>

      <main ref={main} key={page}>
        {page === 'home' && <Home onStartDemo={startDemo} go={go} />}
        {page === 'features' && <Features onStartDemo={startDemo} />}
        {page === 'people' && <People />}
        {page === 'research' && <Research />}
        {page === 'story' && <Story onStartDemo={startDemo} />}
        {page === 'demo' && <Demo />}
      </main>

      <footer className="site-foot">
        <nav>
          {NAV.map((n) => <button key={n.page} onClick={() => go(n.page)}>{n.label}</button>)}
          <button onClick={startDemo}>See it work</button>
        </nav>
        <p>© 2026 FingerVault · Vishwakarma Institute of Technology, Pune</p>
      </footer>

      <Toast />
    </>
  )
}
