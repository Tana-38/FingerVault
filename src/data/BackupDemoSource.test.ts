import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupDemoSource } from './BackupDemoSource'
import { LineParser } from './parser'
import { applyEvent, displayName, initialData, type AppData } from './store'

/** Connect a source, feeding its lines through the real parser and applyEvent. */
async function boot() {
  const source = new BackupDemoSource()
  const parser = new LineParser()
  const app = { state: { ...initialData } as AppData }
  source.onLine((line) => {
    const ev = parser.feed(line)
    if (ev) app.state = { ...app.state, ...applyEvent(app.state, ev, 1000) }
  })
  await source.connect()
  await vi.runAllTimersAsync()
  return { source, app }
}

describe('BackupDemoSource', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', globalThis)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('boots with 10 named employees, nobody inside, and no history', async () => {
    const { app } = await boot()
    expect(Object.keys(app.state.employees)).toHaveLength(10)
    expect(displayName(2, app.state.employees, {})).toBe('Asha')
    expect(app.state.occupancy).toBe(0)
    expect(app.state.attendance).toHaveLength(0)
    expect(app.state.protectedSeen).toBe(true)
  })

  it('scans Asha in and out, moving the occupancy', async () => {
    const { source, app } = await boot()
    await source.send('scan:2')
    await vi.runAllTimersAsync()
    expect(app.state.occupancy).toBe(1)
    expect(app.state.employees[2].inside).toBe(true)
    expect(app.state.attendance.at(-1)?.type).toBe('IN')

    await source.send('scan:2')
    await vi.runAllTimersAsync()
    expect(app.state.occupancy).toBe(0)
    expect(app.state.attendance.at(-1)?.type).toBe('OUT')
  })

  it('handles the two-digit ID 10', async () => {
    const { source, app } = await boot()
    await source.send('scan:10')
    await vi.runAllTimersAsync()
    expect(app.state.employees[10].inside).toBe(true)
  })

  it('denies an unregistered finger without changing the occupancy', async () => {
    const { source, app } = await boot()
    await source.send('scan:none')
    await vi.runAllTimersAsync()
    expect(app.state.occupancy).toBe(0)
    expect(app.state.attendance.at(-1)?.type).toBe('DENY')
  })

  it('enrolls a new employee from ring 3, and the name goes on the new ID', async () => {
    const { source, app } = await boot()
    app.state.pendingEnrollName = 'Tanaya Thorat'
    await source.send('enroll')
    await vi.runAllTimersAsync()
    expect(app.state.faultCount).toBe(0)
    expect(displayName(11, app.state.employees, app.state.nicknames)).toBe('Tanaya Thorat')

    await source.send('scan:11')
    await vi.runAllTimersAsync()
    expect(app.state.occupancy).toBe(1)
  })

  it('keeps the names through a log dump', async () => {
    const { source, app } = await boot()
    await source.send('d')
    await vi.runAllTimersAsync()
    expect(displayName(2, app.state.employees, {})).toBe('Asha')
  })
})
