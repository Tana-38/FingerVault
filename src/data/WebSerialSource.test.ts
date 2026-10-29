import { describe, expect, it } from 'vitest'
import { LineSplitter } from './WebSerialSource'

describe('LineSplitter', () => {
  it('joins chunks that split a line, and strips \\r', () => {
    const s = new LineSplitter()
    expect(s.push('[DLD] coun')).toEqual([])
    expect(s.push('ter Q=1\r\n[INT')).toEqual(['[DLD] counter Q=1'])
    expect(s.push(' 0Ah] NO MATCH -> DENY\r\n')).toEqual(['[INT 0Ah] NO MATCH -> DENY'])
  })

  it('returns several lines from one chunk, including blank ones', () => {
    const s = new LineSplitter()
    expect(s.push('a\r\n\r\nb\n')).toEqual(['a', '', 'b'])
  })

  it('flushes a runaway line that never gets a newline', () => {
    const s = new LineSplitter()
    expect(s.push('x'.repeat(5000))).toHaveLength(1)
  })
})
