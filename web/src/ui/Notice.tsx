import { useEffect, useState } from 'react'

type Tone = 'success' | 'error'

export function Notice({ text, tone = 'success' }: { text: string; tone?: Tone }) {
  if (!text) {
    return null
  }
  return (
    <p className={tone === 'error' ? 'form-error notice' : 'saved-popup'} role="status">
      {text}
    </p>
  )
}

export function useNotice() {
  const [notice, setNotice] = useState<{ text: string; tone: Tone; id: number; ms: number } | null>(null)

  useEffect(() => {
    if (!notice) {
      return
    }
    const timer = window.setTimeout(() => setNotice(null), notice.ms)
    return () => window.clearTimeout(timer)
  }, [notice])

  function show(text: string, tone: Tone = 'success', ms = tone === 'success' ? 2000 : 5000) {
    setNotice({ text, tone, id: Date.now(), ms })
  }

  return {
    show,
    notice: notice ? <Notice text={notice.text} tone={notice.tone} /> : null,
  }
}
