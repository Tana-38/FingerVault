// The website shell: a top bar and five pages.
//   #/          -> Home (hello, why, and where to go next)
//   #/features  -> Features (try a scan, what it does, one touch step by step)
//   #/people    -> People (attendance dashboard, per person)
//   #/story     -> Behind it (what it's made of, who built it)
//   #/demo      -> Demo (the live screens)
// The page is kept in the URL hash, so refresh and the Back button work.
// <Toast /> is rendered once here so command replies show on every page.
import { useEffect, useState } from 'react'
import Home from './site/Home'
import Demo from './site/Demo'
import Features from './site/Features'
import People from './site/People'
import Story from './site/Story'
import Toast from './pages/components/Toast'
import LogoMark from './site/LogoMark'
import { useStore } from './data/store'
import { connectTo } from './data/connection'
import { DevReplaySource } from './data/DevReplaySource'
import { BACKUP_MODE, BackupDemoSource } from './data/BackupDemoSource'
import { restorePeople } from './data/laptopFingerprint'

export type Page = 'home' | 'features' | 'people' | 'story' | 'demo'

const NAV: { page: Page; label: string }[] = [
  { page: 'home', label: 'Home' },
  { page: 'features', label: 'Features' },
  { page: 'people', label: 'People' },
  { page: 'story', label: 'Behind it' },
]

function pageFromHash(): Page {
  const name = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
  return (['features', 'people', 'story', 'demo'] as const).find((p) => p === name) ?? 'home'
}

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash)

  // Follow the URL when the user presses Back / Forward.
  useEffect(() => {
    const onHash = () => {
      setPage(pageFromHash())
      window.scrollTo(0, 0)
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
        <div className="wrap">
          <button className="logo" onClick={() => go('home')}>
            <LogoMark />
            <span className="logo-text">
              Finger<span>Vault</span>
            </span>
          </button>
          <nav className="nav-links">
            {NAV.map((n) => (
              <button key={n.page} className={page === n.page ? 'active' : ''} onClick={() => go(n.page)}>{n.label}</button>
            ))}
            <button className={page === 'demo' ? 'active nav-demo' : 'nav-demo'} onClick={startDemo}>See how it works</button>
          </nav>
        </div>
      </header>

      <main>
        {page === 'home' && <Home onStartDemo={startDemo} go={go} />}
        {page === 'features' && <Features onStartDemo={startDemo} />}
        {page === 'people' && <People />}
        {page === 'story' && <Story onStartDemo={startDemo} />}
        {page === 'demo' && <Demo />}
      </main>

      <Toast />
    </>
  )
}
