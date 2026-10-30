// PLACEHOLDER shell with simple tabs. Harshu's real shell (src/shell/) will
// replace this file. The only thing the real shell must keep is <Toast />,
// rendered once, so command replies show up on every page.
import { useState } from 'react'
import Dashboard from './pages/Dashboard'
import Control from './pages/Control'
import Employees from './pages/Employees'
import Attendance from './pages/Attendance'
import Toast from './pages/components/Toast'

const TABS = ['Dashboard', 'Control', 'Employees', 'Attendance'] as const
type Tab = (typeof TABS)[number]

export default function App() {
  const [tab, setTab] = useState<Tab>('Dashboard')

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title">
          ArchBio<span>-EMS</span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === 'Dashboard' && <Dashboard />}
        {tab === 'Control' && <Control />}
        {tab === 'Employees' && <Employees />}
        {tab === 'Attendance' && <Attendance />}
      </main>
      <Toast />
    </div>
  )
}
