// "See how it works": the four live screens (Dashboard, Control, Employees,
// Attendance) with a banner explaining that the data is a demo replay.
import { useState } from 'react'
import { useStore } from '../data/store'
import Dashboard from '../pages/Dashboard'
import Control from '../pages/Control'
import SimpleControl from '../pages/SimpleControl'
import Employees from '../pages/Employees'
import Attendance from '../pages/Attendance'
import Certificates from '../pages/Certificates'
import BackupScanner from './BackupScanner'
import { BACKUP_MODE } from '../data/BackupDemoSource'

const TABS = ['Dashboard', 'Control', 'Employees', 'Attendance', 'Certificates'] as const
type Tab = (typeof TABS)[number]
// Certificates needs the laptop app, which the backup demo runs without.
const SHOWN_TABS = BACKUP_MODE ? TABS.filter((t) => t !== 'Certificates') : TABS

export default function Demo() {
  const [tab, setTab] = useState<Tab>('Dashboard')
  const sourceName = useStore((s) => s.sourceName)
  const connection = useStore((s) => s.connection)
  const isReplay = sourceName === 'Practice mode' && connection !== 'disconnected'

  return (
    <div className="wrap">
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
      </nav>

      {tab === 'Dashboard' && <Dashboard />}
      {tab === 'Control' && (BACKUP_MODE ? <Control /> : <SimpleControl />)}
      {tab === 'Employees' && <Employees />}
      {tab === 'Attendance' && <Attendance />}
      {tab === 'Certificates' && <Certificates />}
    </div>
  )
}
