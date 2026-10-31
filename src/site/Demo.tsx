// "See how it works": the four live screens (Dashboard, Control, Employees,
// Attendance) with a banner explaining that the data is a demo replay.
import { useState } from 'react'
import { useStore } from '../data/store'
import Dashboard from '../pages/Dashboard'
import Control from '../pages/Control'
import Employees from '../pages/Employees'
import Attendance from '../pages/Attendance'
import Certificates from '../pages/Certificates'

const TABS = ['Dashboard', 'Control', 'Employees', 'Attendance', 'Certificates'] as const
type Tab = (typeof TABS)[number]

export default function Demo() {
  const [tab, setTab] = useState<Tab>('Dashboard')
  const sourceName = useStore((s) => s.sourceName)
  const connection = useStore((s) => s.connection)
  const isReplay = sourceName === 'Dev replay' && connection !== 'disconnected'

  return (
    <div className="wrap">
      <div className="demo-head">
        <div className="kicker">See how it works</div>
        <h1>The live system</h1>
      </div>

      {isReplay && (
        <div className="demo-banner">
          <b>Demo mode:</b> no hardware attached. The Uno is being simulated: first a boot and a short session
          play, then every button answers with the same messages the firmware prints. Try{' '}
          <b>Control → 1 (admin)</b>, then <b>Clear occupancy</b>.
        </div>
      )}

      <nav className="subtabs">
        {TABS.map((t) => (
          <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>

      {tab === 'Dashboard' && <Dashboard />}
      {tab === 'Control' && <Control />}
      {tab === 'Employees' && <Employees />}
      {tab === 'Attendance' && <Attendance />}
      {tab === 'Certificates' && <Certificates />}
    </div>
  )
}
