// WebSerialSource: talks to the real Arduino Uno over USB using the browser's
// Web Serial API (desktop Chrome / Edge only).
//
// Reading:  port bytes -> TextDecoderStream (bytes to text) -> LineSplitter
// Writing:  text -> TextEncoder (text to bytes) -> port
//
// Note: opening the port resets the Uno (that's how Arduino boards work), so
// every connect replays the real-mode boot POST. That is expected.

import type { ConnectionStatus, DataSource } from '../types/DataSource'

const BAUD_RATE = 115200 // must match SERIAL_BAUD in the firmware
const MAX_LINE_LENGTH = 4096 // if no newline ever comes (wrong baud?), flush anyway

/** True if this browser has Web Serial. */
export function webSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator
}

/**
 * Serial data arrives in random-sized chunks, e.g. "[DLD] coun" + "ter Q=1\r\n[INT".
 * LineSplitter keeps the unfinished part until its "\n" arrives, and
 * returns complete lines without the "\r".
 */
export class LineSplitter {
  private buffer = ''

  push(chunk: string): string[] {
    this.buffer += chunk
    const lines: string[] = []
    let nl: number
    while ((nl = this.buffer.indexOf('\n')) >= 0) {
      lines.push(this.buffer.slice(0, nl).replace(/\r$/, ''))
      this.buffer = this.buffer.slice(nl + 1)
    }
    if (this.buffer.length > MAX_LINE_LENGTH) {
      lines.push(this.buffer)
      this.buffer = ''
    }
    return lines
  }

  clear() {
    this.buffer = ''
  }
}

export class WebSerialSource implements DataSource {
  readonly name = 'Web Serial'

  private lineCb: (line: string) => void = () => {}
  private statusCb: (s: ConnectionStatus, msg?: string) => void = () => {}

  private port: SerialPort | null = null
  private reader: ReadableStreamDefaultReader<string> | null = null
  private pipeDone: Promise<void> = Promise.resolve()
  private splitter = new LineSplitter()
  private closing = false // true while WE are closing, so errors are expected
  private cancelled = false // Disconnect was pressed while the port chooser was open

  onLine(cb: (line: string) => void) { this.lineCb = cb }
  onStatus(cb: (s: ConnectionStatus, msg?: string) => void) { this.statusCb = cb }

  /** Must be called from a button click (the browser requires a user gesture). */
  async connect(): Promise<void> {
    if (!webSerialSupported()) {
      this.statusCb('error', 'Web Serial is not available. Use desktop Chrome or Edge.')
      return
    }
    this.cancelled = false
    this.statusCb('connecting')

    // 1. Let the user pick the Uno's port.
    let port: SerialPort
    try {
      port = await navigator.serial.requestPort()
    } catch {
      this.statusCb('disconnected', 'No port selected.')
      return
    }

    // 2. Open it at the firmware's baud rate.
    try {
      await port.open({ baudRate: BAUD_RATE })
    } catch (e) {
      const already = e instanceof DOMException && e.name === 'InvalidStateError'
      this.statusCb(
        'error',
        already
          ? 'That port is already open in this page.'
          : 'Could not open the port. Is the Arduino IDE Serial Monitor (or another app) using it? Close it and try again.',
      )
      return
    }

    // Disconnect was pressed while we were waiting: close it again right away.
    if (this.cancelled) {
      await port.close()
      return
    }

    this.port = port
    this.closing = false
    this.splitter.clear()
    port.addEventListener('disconnect', this.handleUnplug)
    this.statusCb('connected', 'Opening the port resets the Uno, so the boot POST replays.')
    this.startReading()
  }

  async disconnect(): Promise<void> {
    this.cancelled = true // in case connect() is still waiting for the chooser
    await this.closePort()
    this.statusCb('disconnected')
  }

  async send(text: string): Promise<void> {
    if (!this.port?.writable) throw new Error('Port is not open')
    const writer = this.port.writable.getWriter()
    try {
      await writer.write(new TextEncoder().encode(text))
    } finally {
      writer.releaseLock() // let the next send() get its own writer
    }
  }

  // ---------------------------------------------------------------------

  /** Connect the port to a TextDecoderStream and read text until closed. */
  private startReading() {
    const port = this.port
    if (!port?.readable) return
    const decoder = new TextDecoderStream()
    this.pipeDone = port.readable.pipeTo(decoder.writable).catch(() => {})
    this.reader = decoder.readable.getReader()
    void this.readLoop(this.reader)
  }

  private async readLoop(reader: ReadableStreamDefaultReader<string>) {
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        for (const line of this.splitter.push(value)) this.lineCb(line)
      }
    } catch (e) {
      if (this.closing) return // we cancelled it ourselves
      // Small errors (e.g. a framing error while the Uno resets) leave the
      // port usable: start reading again. Otherwise report the error.
      if (this.port?.readable) {
        this.startReading()
        return
      }
      this.statusCb('error', 'Lost the serial connection: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  /** The USB cable was pulled out. */
  private handleUnplug = async () => {
    await this.closePort()
    this.statusCb('error', 'The Uno was unplugged. Plug it back in and press Connect.')
  }

  /** Stop reading and close the port. Safe to call more than once. */
  private async closePort() {
    const port = this.port
    if (!port) return
    this.closing = true
    this.port = null
    port.removeEventListener('disconnect', this.handleUnplug)
    try {
      await this.reader?.cancel() // ends the read loop
      await this.pipeDone // wait until the pipe has released the port
      this.reader?.releaseLock()
      await port.close()
    } catch {
      // the port may already be gone (unplugged); nothing else to do
    }
    this.reader = null
  }
}
