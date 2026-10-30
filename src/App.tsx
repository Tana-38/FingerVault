// The website shell: a top bar and two pages.
//   #/       -> Home (what the project is)
//   #/demo   -> Demo (the four live screens)
// The page is kept in the URL hash, so refresh and the Back button work.
// <Toast /> is rendered once here so command replies show on every page.
import { useEffect, useState } from 'react'
import Home from './site/Home'
import Demo from './site/Demo'
import Toast from './pages/components/Toast'
import { useStore } from './data/store'
import { connectTo } from './data/connection'
import { DevReplaySource } from './data/DevReplaySource'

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

  /** Open the demo page and start the replay if nothing is connected. */
  function startDemo() {
    const status = useStore.getState().connection
    if (status === 'disconnected' || status === 'error') void connectTo(new DevReplaySource())
    go('demo')
  }

  return (
    <>
      <header className="site-nav">
        <div className="wrap">
          <button className="logo" onClick={() => go('home')}>
            Finger<span>Vault</span>
          </button>
          <nav className="nav-links">
            <button className={page === 'home' ? 'active' : ''} onClick={() => go('home')}>Home</button>
            <button className={page === 'demo' ? 'active' : ''} onClick={startDemo}>See how it works</button>
          </nav>
        </div>
      </header>

      <main>{page === 'home' ? <Home onStartDemo={startDemo} /> : <Demo />}</main>

      <footer className="footer">
        <div className="wrap">
          <b>FingerVault</b>, built on ArchBio-EMS: Arduino Uno firmware emulating the 8086 / Pentium, with a
          React + Web Serial dashboard.
        </div>
      </footer>

      <Toast />
    </>
  )
}
