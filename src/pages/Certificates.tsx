// Certificates: fingerprint scan on the laptop (Windows Hello) + certificate
// check. Data comes from the laptop app (ArchBio_Hello.py) at /api/state.
// The certificates are SAMPLE DATA; each one's SHA-256 is recomputed on every
// scan, so an edited record shows as TAMPERED.
import { useEffect, useState } from 'react'
import { BRIDGE_URL, requestLaptopScan } from '../data/BridgeSource'
import { useStore } from '../data/store'
import ConnectionBar from './components/ConnectionBar'

interface Cert {
  cert_id: string; title: string; issuer: string; issued: string; expires: string
  grade: string; sha256: string; status: 'VERIFIED' | 'TAMPERED'
}
interface LastScan {
  employee_id: number; employee: string; time: string; biometric: string
  verified: number; total: number; certificates: Cert[]
}
interface BridgeState { source: string; connected: boolean; last_scan: LastScan | null }

const IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

export default function Certificates() {
  const sourceName = useStore((s) => s.sourceName)
  const connection = useStore((s) => s.connection)
  const nicknames = useStore((s) => (s as unknown as { nicknames?: Record<number, string> }).nicknames)
  const onBridge = sourceName === 'Laptop bridge' && connection === 'connected'

  const [state, setState] = useState<BridgeState | null>(null)
  const [emp, setEmp] = useState(1)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let alive = true
    const tick = async () => {
      try {
        const r = await fetch(`${BRIDGE_URL}/api/state`)
        if (alive) setState(await r.json())
      } catch {
        if (alive) setState(null)
      }
    }
    void tick()
    const t = window.setInterval(tick, 1000)
    return () => { alive = false; window.clearInterval(t) }
  }, [])

  async function scan() {
    setMsg('Touch the laptop fingerprint reader…')
    try { setMsg(await requestLaptopScan(emp)) } catch (e) { setMsg(e instanceof Error ? e.message : String(e)) }
  }

  const last = state?.last_scan
  return (
    <div className="page">
      <ConnectionBar />

      <div className="card">
        <h3>Fingerprint scan (laptop reader)</h3>
        {!state && <div className="banner warn">Laptop app not running. Start it with <b>python ArchBio_Hello.py</b>.</div>}
        {state && !onBridge && (
          <div className="banner warn">Click <b>Connect using the laptop app</b> above so the dashboard follows the Uno too.</div>
        )}
        <div className="row">
          <label>
            Employee{' '}
            <select value={emp} onChange={(e) => setEmp(Number(e.target.value))}>
              {IDS.map((i) => (
                <option key={i} value={i}>{i} {nicknames?.[i] ? `- ${nicknames[i]}` : i === 1 ? '- admin' : ''}</option>
              ))}
            </select>
          </label>
          <button disabled={!state?.connected} onClick={scan}>Scan fingerprint</button>
          {msg && <span className="muted">{msg}</span>}
        </div>
      </div>

      <div className="card">
        <h3>Certificate verification</h3>
        <div className="muted">Sample data · SHA-256 recomputed on every scan</div>
        {!last && <p className="muted">No scan yet.</p>}
        {last && (
          <>
            <p>
              <b>{last.employee}</b> (ID {last.employee_id}) · fingerprint verified by {last.biometric} at {last.time} ·{' '}
              <span className={last.verified === last.total ? 'ok' : ''} style={last.verified === last.total ? undefined : { color: '#b3261e', fontWeight: 600 }}>
                {last.verified}/{last.total} certificates verified
              </span>
            </p>
            <table>
              <thead>
                <tr><th>Status</th><th>Certificate ID</th><th>Title</th><th>Issuer</th><th>Issued</th><th>Grade</th><th>SHA-256</th></tr>
              </thead>
              <tbody>
                {last.certificates.map((c) => (
                  <tr key={c.cert_id}>
                    <td style={{ fontWeight: 700, color: c.status === 'VERIFIED' ? '#5d7a43' : '#b3261e' }}>{c.status}</td>
                    <td>{c.cert_id}</td><td>{c.title}</td><td>{c.issuer}</td><td>{c.issued}</td><td>{c.grade}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.8em' }}>{c.sha256.slice(0, 16)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}
