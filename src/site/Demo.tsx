// "See how it works": the live screens (Dashboard, Control, Attendance,
// Certificates) with a banner explaining that the data is a demo replay.
// Everything about individual people lives on its own page now (People.tsx).
import { useState } from 'react'
import { useStore } from '../data/store'
import Dashboard from '../pages/Dashboard'
import Control from '../pages/Control'
import SimpleControl from '../pages/SimpleControl'
import Attendance from '../pages/Attendance'
import Certificates from '../pages/Certificates'
import BackupScanner from './BackupScanner'
import { BACKUP_MODE } from '../data/BackupDemoSource'

const TABS = ['Dashboard', 'Control', 'Attendance', 'Certificates'] as const
type Tab = (typeof TABS)[number]
// Certificates needs the laptop app, which the backup demo runs without.
const SHOWN_TABS = BACKUP_MODE ? TABS.filter((t) => t !== 'Certificates') : TABS

export default function Demo() {
  const [tab, setTab] = useState<Tab>('Dashboard')
  const sourceName = useStore((s) => s.sourceName)
  const connection = useStore((s) => s.connection)
  const isReplay = sourceName === 'Practice mode' && connection !== 'disconnected'

  return (
    <div className="wrap demo-root">
      <div className="demo-head">
        <div className="kicker">See how it works</div>
        <h1>The live system</h1>
      </div>

      {isReplay && (
        <div className="demo-banner">
          <b>Practice mode:</b> no Arduino (the small computer box) is plugged in, so the website is pretending to
          be one. To use the real one, click <b>Disconnect</b>, then <b>Connect using the laptop app</b>.
        </div>
      )}

      {BACKUP_MODE && <BackupScanner />}

      <nav className="subtabs">
        {SHOWN_TABS.map((t) => (
          <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
        <a className="subtabs-link" href="#/people">People →</a>
      </nav>

      {tab === 'Dashboard' && <Dashboard />}
      {tab === 'Control' && (BACKUP_MODE ? <Control /> : <SimpleControl />)}
      {tab === 'Attendance' && <Attendance />}
      {tab === 'Certificates' && <Certificates />}
    </div>
  )
}
