import { describe, expect, it } from 'vitest'

import { GermanCharCodes } from './charCodes.de'
import {
  getClipboardMapping,
  pasteClipboardText,
  UnsupportedClipboardCharacterError
} from './paste'

const released = [0, 0, 0, 0, 0, 0, 0, 0]
const report = (modifier: number, code: number): number[] => [modifier, 0, code, 0, 0, 0, 0, 0]

function capture() {
  const reports: number[][] = []
  const delays: number[] = []
  const send = async (value: number[]): Promise<void> => {
    reports.push(value)
  }
  const wait = async (ms: number): Promise<void> => {
    delays.push(ms)
  }
  return { reports, delays, send, wait }
}

describe('clipboard paste', () => {
  it('covers printable ASCII on both layouts', () => {
    for (let ascii = 32; ascii <= 126; ascii++) {
      expect(getClipboardMapping(String.fromCharCode(ascii), 'de')).toBeDefined()
      expect(getClipboardMapping(String.fromCharCode(ascii), 'us')).toBeDefined()
    }
  })

  it('preserves German QWERTZ positions, punctuation and umlauts', () => {
    expect(GermanCharCodes.z).toEqual({ code: 0x1c })
    expect(GermanCharCodes.y).toEqual({ code: 0x1d })
    expect(GermanCharCodes['/']).toEqual({ code: 0x24, shift: true })
    expect(GermanCharCodes['@']).toEqual({ code: 0x14, altGr: true })
    expect(GermanCharCodes['€']).toEqual({ code: 0x08, altGr: true })
    expect(GermanCharCodes['ä']).toEqual({ code: 0x34 })
    expect(GermanCharCodes['ö']).toEqual({ code: 0x33 })
    expect(GermanCharCodes['ü']).toEqual({ code: 0x2f })
    expect(GermanCharCodes['ß']).toEqual({ code: 0x2d })
    expect(GermanCharCodes['|']).toEqual({ code: 0x64, altGr: true })
  })

  it('sends AltGr as LeftCtrl + RightAlt with the original timing', async () => {
    const { reports, delays, send, wait } = capture()
    await pasteClipboardText('@', 'de', send, wait)
    expect(reports).toEqual([
      released,
      report(0x41, 0),
      report(0x41, 0x14),
      report(0x41, 0),
      released,
      released
    ])
    expect(delays).toEqual([5, 12, 5, 10])
  })

  it('sends slash with Shift on the German 7 key', async () => {
    const { reports, send, wait } = capture()
    await pasteClipboardText('/', 'de', send, wait)
    expect(reports).toEqual([
      released,
      report(2, 0),
      report(2, 0x24),
      report(2, 0),
      released,
      released
    ])
  })

  it('terminates German dead keys with Space', async () => {
    const { reports, delays, send, wait } = capture()
    await pasteClipboardText('^', 'de', send, wait)
    expect(reports).toEqual([
      released,
      report(0, 0x35),
      released,
      report(0, 0x2c),
      released,
      released
    ])
    expect(delays).toEqual([12, 5, 12, 10])
    expect(GermanCharCodes['´'].deadKey).toBe(true)
    expect(GermanCharCodes['`'].deadKey).toBe(true)
  })

  it('preserves US QWERTY positions and key hold duration', async () => {
    const { reports, delays, send, wait } = capture()
    await pasteClipboardText('z@/', 'us', send, wait)
    expect(reports).toEqual([
      released,
      report(0, 0x1d),
      released,
      report(2, 0x1f),
      released,
      report(0, 0x38),
      released,
      released
    ])
    expect(delays).toEqual([50, 50, 50])
  })

  it('normalizes Windows line endings to a single Enter', async () => {
    const { reports, send, wait } = capture()
    await pasteClipboardText('a\r\n\t', 'de', send, wait)
    expect(reports).toEqual([
      released,
      report(0, 0x04),
      released,
      report(0, 0x28),
      released,
      report(0, 0x2b),
      released,
      released
    ])
  })

  it('rejects unsupported characters before transmitting any reports', async () => {
    const { reports, send, wait } = capture()
    await expect(pasteClipboardText('abc🙂', 'de', send, wait)).rejects.toBeInstanceOf(
      UnsupportedClipboardCharacterError
    )
    expect(reports).toEqual([])
  })

  it('attempts to release all keys after a transport failure', async () => {
    const { reports, wait } = capture()
    const send = async (value: number[]): Promise<void> => {
      reports.push(value)
      if (value[2] === 0x14) throw new Error('transport failed')
    }
    await expect(pasteClipboardText('@', 'de', send, wait)).rejects.toThrow('transport failed')
    expect(reports[reports.length - 1]).toEqual(released)
  })
})
