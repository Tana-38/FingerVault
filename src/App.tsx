// The website shell: a top bar and two pages.
//   #/       -> Home (what the project is)
//   #/demo   -> Demo (the four live screens)
// The page is kept in the URL hash, so refresh and the Back button work.
// <Toast /> is rendered once here so command replies show on every page.
import { useEffect, useState } from 'react'
import Home from './site/Home'
import Demo from './site/Demo'
import Toast from './pages/components/Toast'
import LogoMark from './site/LogoMark'
import { useStore } from './data/store'
import { connectTo } from './data/connection'
import { DevReplaySource } from './data/DevReplaySource'
import { BACKUP_MODE, BackupDemoSource } from './data/BackupDemoSource'
import { restorePeople } from './data/laptopFingerprint'

type Page = 'home' | 'demo'

function pageFromHash(): Page {
  return window.location.hash.startsWith('#/demo') ? 'demo' : 'home'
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
    window.location.hash = to === 'demo' ? '#/demo' : '#/'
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
            <button className={page === 'home' ? 'active' : ''} onClick={() => go('home')}>Home</button>
            <button className={page === 'demo' ? 'active' : ''} onClick={startDemo}>See how it works</button>
          </nav>
        </div>
      </header>

      <main>{page === 'home' ? <Home onStartDemo={startDemo} /> : <Demo />}</main>

      <Toast />
    </>
  )
}
