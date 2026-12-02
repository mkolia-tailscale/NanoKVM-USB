import { GermanCharCodes } from './charCodes.de'
import type { GermanKeyMapping } from './charCodes.de'
import { CharCodes, ShiftChars } from './charCodes.us'

export type ClipboardLayout = 'de' | 'us'

const LEFT_CTRL = 0x01
const LEFT_SHIFT = 0x02
const RIGHT_ALT = 0x40
const MODIFIER_DELAY_MS = 5
const KEY_DELAY_MS = 12
const BETWEEN_KEYS_DELAY_MS = 10
const US_KEY_DELAY_MS = 50

export class UnsupportedClipboardCharacterError extends Error {
  constructor() {
    super('Clipboard contains unsupported characters')
    this.name = 'UnsupportedClipboardCharacterError'
  }
}

export function getClipboardMapping(
  char: string,
  layout: ClipboardLayout
): GermanKeyMapping | undefined {
  if (layout === 'de') return GermanCharCodes[char]

  const ascii = char.charCodeAt(0)
  const code = CharCodes[ascii]
  if (!code) return undefined

  return { code, shift: (ascii >= 65 && ascii <= 90) || !!ShiftChars[ascii] }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function pasteClipboardText(
  text: string,
  layout: ClipboardLayout,
  sendReport: (report: number[]) => Promise<void>,
  wait: (ms: number) => Promise<void> = delay
): Promise<void> {
  if (!text) return

  // Validate the entire clipboard before sending any data. Never log its contents.
  const mappings = Array.from(text.replace(/\r\n?/g, '\n'), (char) => {
    const mapping = getClipboardMapping(char, layout)
    if (!mapping) throw new UnsupportedClipboardCharacterError()
    return mapping
  })

  async function send(modifier: number, code: number): Promise<void> {
    await sendReport([modifier, 0, code, 0, 0, 0, 0, 0])
  }

  try {
    await send(0, 0)

    for (const mapping of mappings) {
      let modifier = mapping.shift ? LEFT_SHIFT : 0
      if (mapping.altGr) modifier |= LEFT_CTRL | RIGHT_ALT

      if (layout === 'us') {
        // Preserve the original US key-press timing and report sequence.
        await send(modifier, mapping.code)
        await wait(US_KEY_DELAY_MS)
        await send(0, 0)
        continue
      }

      // Preserve the tested German modifier-first report sequence and timing.
      if (modifier !== 0) {
        await send(modifier, 0)
        await wait(MODIFIER_DELAY_MS)
      }

      await send(modifier, mapping.code)
      await wait(KEY_DELAY_MS)

      if (modifier !== 0) {
        await send(modifier, 0)
        await wait(MODIFIER_DELAY_MS)
      }

      await send(0, 0)

      if (mapping.deadKey) {
        await wait(MODIFIER_DELAY_MS)
        await send(0, 0x2c)
        await wait(KEY_DELAY_MS)
        await send(0, 0)
      }

      await wait(BETWEEN_KEYS_DELAY_MS)
    }
  } finally {
    // Best-effort release even if sending a previous report failed.
    await send(0, 0)
  }
}
