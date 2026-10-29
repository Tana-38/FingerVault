// PLACEHOLDER shell with simple tabs. Harshu's real shell (src/shell/) will
// replace this file; the pages themselves don't depend on it.
import { useState } from 'react'

const TABS = ['Dashboard', 'Control', 'Employees', 'Attendance'] as const
type Tab = (typeof TABS)[number]

export default function App() {
  const [tab, setTab] = useState<Tab>('Dashboard')

  return (
    <div className="app">
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      <main>
        <p>{tab} page coming soon.</p>
      </main>
    </div>
  )
}
