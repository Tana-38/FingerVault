// connection.ts: the glue between a DataSource, the parser and the store.
//
//   source.onLine(line) -> store.addRawLine(line)
//                       -> parser.feed(line) -> store.handleEvent(event)
//
// The screens call connectTo(...) / disconnectSource() / sendText(...) and
// never touch a DataSource directly.

import type { DataSource } from '../types/DataSource'
import { LineParser } from './parser'
import { useStore } from './store'

let current: DataSource | null = null
const parser = new LineParser()
let ticker: number | null = null

/** Disconnect whatever is connected, then connect to `source`. */
export async function connectTo(source: DataSource): Promise<void> {
  await disconnectSource()
  current = source
  parser.reset() // forget any half-finished V86 dump from the last session

  const store = useStore.getState()
  store.setSourceName(source.name)

  // Callbacks check `current === source` so a stale source can't write.
  source.onStatus((status, msg) => {
    if (current === source) useStore.getState().setConnection(status, msg)
  })
  source.onLine((line) => {
    if (current !== source) return
    const s = useStore.getState()
    s.addRawLine(line)
    const ev = parser.feed(line)
    if (ev) s.handleEvent(ev)
  })

  // Local once-a-second clock for the admin countdown.
  if (ticker === null) ticker = window.setInterval(() => useStore.getState().tickAdmin(), 1000)

  await source.connect()
}

export async function disconnectSource(): Promise<void> {
  const old = current
  if (!old) return
  await old.disconnect() // reports 'disconnected' through onStatus
  current = null
}

/** Send text to the connected source. Throws if nothing is connected. */
export async function sendText(text: string): Promise<void> {
  if (!current) throw new Error('Not connected')
  await current.send(text)
}
