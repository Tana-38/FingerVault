// SHARED TYPE (agreed with Harshu).
// A DataSource is anything that delivers firmware text lines and can send
// characters back: the real Uno over Web Serial, a replay of a recorded
// session, or a future WebSocket bridge. The UI only ever talks to this.

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface DataSource {
  /** Shown in the UI, e.g. "Web Serial" or "Replay". */
  readonly name: string
  connect(): Promise<void>
  disconnect(): Promise<void>
  /** Send raw text to the firmware (our commands are single characters). */
  send(text: string): Promise<void>
  /** Called once per complete line, without the trailing \r\n. */
  onLine(cb: (line: string) => void): void
  /** Called whenever the connection status changes. msg explains errors. */
  onStatus(cb: (s: ConnectionStatus, msg?: string) => void): void
}
