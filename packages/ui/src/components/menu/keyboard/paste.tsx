import { useRef, useState } from 'react'
import { ClipboardIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { pasteClipboardText, UnsupportedClipboardCharacterError } from '@nanokvm/core'
import type { ClipboardLayout } from '@nanokvm/core'
import { getClipboardLayout, setClipboardLayout } from '@/libs/storage'
import { getDevice } from '@/services'

export const Paste = () => {
  const { t } = useTranslation()
  const [layout, setLayout] = useState(getClipboardLayout)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  function changeLayout(value: ClipboardLayout): void {
    if (busy.current) return
    setClipboardLayout(value)
    setLayout(value)
    setError('')
  }

  async function paste(): Promise<void> {
    if (busy.current) return
    busy.current = true
    setIsLoading(true)
    setError('')

    try {
      const text = await navigator.clipboard.readText()
      if (!text) return

      await pasteClipboardText(text, layout, (report) => getDevice().sendKeyboardData(report))
    } catch (e) {
      setError(
        e instanceof UnsupportedClipboardCharacterError
          ? t('keyboard.pasteUnsupported')
          : t('keyboard.pasteFailed')
      )
    } finally {
      busy.current = false
      setIsLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={isLoading}
        className="flex h-[32px] cursor-pointer items-center space-x-2 rounded px-3 text-neutral-300 hover:bg-neutral-700/50"
        onClick={paste}
      >
        <ClipboardIcon size={16} />
        <span>{t('keyboard.paste')}</span>
      </button>
      <div className="flex items-center justify-between gap-2 px-3 py-1 text-xs text-neutral-300">
        <span>{t('keyboard.pasteLayout')}</span>
        {(['de', 'us'] as const).map((value) => (
          <button
            key={value}
            type="button"
            disabled={isLoading}
            aria-pressed={layout === value}
            className={
              layout === value
                ? 'rounded bg-neutral-600 px-2 py-1 text-white'
                : 'cursor-pointer rounded px-2 py-1 hover:bg-neutral-700'
            }
            onClick={() => changeLayout(value)}
          >
            {value === 'de' ? 'DE QWERTZ' : 'US QWERTY'}
          </button>
        ))}
      </div>
      {error && (
        <div role="alert" className="max-w-[260px] px-3 py-1 text-xs text-red-400">
          {error}
        </div>
      )}
    </>
  )
}
