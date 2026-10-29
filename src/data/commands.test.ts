import { describe, expect, it } from 'vitest'
import { isAllowedCommand } from './commands'

describe('command whitelist', () => {
  it('allows e v d c x p l and 1-9', () => {
    for (const k of ['e', 'v', 'd', 'c', 'x', 'p', 'l', '1', '5', '9']) expect(isAllowedCommand(k)).toBe(true)
  })

  it('rejects everything else', () => {
    for (const k of ['0', '?', 'E', 'a', 'ee', '', ' ', '\n', '10']) expect(isAllowedCommand(k)).toBe(false)
  })
})
