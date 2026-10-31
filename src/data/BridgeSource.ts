// BridgeSource: the Uno through the laptop app (ArchBio_Hello.py).
//
// The laptop app owns the COM port (only one program can open it) and also
// runs the Windows Hello fingerprint check. It re-publishes every firmware
// line as Server-Sent Events and accepts the usual single-key commands:
//
//   GET  http://localhost:5050/api/lines   -> stream of firmware lines (backlog since last boot first)
//   POST http://localhost:5050/api/send    {text}         -> forwards e v d c x p l 1-9 to the Uno
//   POST http://localhost:5050/api/scan    {employee_id}  -> laptop asks Windows Hello, then sends the ID
//   GET  http://localhost:5050/api/state   -> last scan + certificate results (sample data)

import type { ConnectionStatus, DataSource } from '../types/DataSource'

export const BRIDGE_URL = 'http://localhost:5050'
export const BRIDGE_NAME = 'Laptop bridge'

export class BridgeSource implements DataSource {
  readonly name = BRIDGE_NAME

  private lineCb: (line: string) => void = () => {}
  private statusCb: (s: ConnectionStatus, msg?: string) => void = () => {}
  private es: EventSource | null = null

  onLine(cb: (line: string) => void) { this.lineCb = cb }
  onStatus(cb: (s: ConnectionStatus, msg?: string) => void) { this.statusCb = cb }

  async connect(): Promise<void> {
    this.statusCb('connecting')
    try {
      const r = await fetch(`${BRIDGE_URL}/api/state`)
      const s = await r.json()
      if (!s.connected) {
        this.statusCb('error', 'The laptop app is running but not connected to the Uno. Click Connect in the laptop app first.')
        return
      }
    } catch {
      this.statusCb('error', 'Laptop app not found at localhost:5050. Start it with: python ArchBio_Hello.py')
      return
    }
    const es = new EventSource(`${BRIDGE_URL}/api/lines`)
    this.es = es
    es.onopen = () => this.statusCb('connected', 'Fingerprints are checked by Windows Hello on this laptop.')
    es.onmessage = (ev) => {
      try { this.lineCb(JSON.parse(ev.data) as string) } catch { /* ignore bad frame */ }
    }
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) this.statusCb('error', 'Lost the laptop app connection.')
      // otherwise EventSource reconnects by itself
    }
  }

  async disconnect(): Promise<void> {
    this.es?.close()
    this.es = null
    this.statusCb('disconnected')
  }

  async send(text: string): Promise<void> {
    const r = await fetch(`${BRIDGE_URL}/api/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    if (!r.ok) throw new Error((await r.json()).error ?? 'send failed')
  }
}

/** Ask the laptop to run a Windows Hello fingerprint check for this employee. */
export async function requestLaptopScan(employeeId: number): Promise<string> {
  const r = await fetch(`${BRIDGE_URL}/api/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ employee_id: employeeId }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j.error ?? 'scan failed')
  return j.message as string
}
