import { useCallback, useEffect, useRef, useState } from 'react'

const MAX_CHUNK = 220

/** Long utterances get cut off on iPad, so speak in short pieces (split at line/space) */
function toChunks(lines: string[]): string[] {
  const chunks: string[] = []
  for (const line of lines) {
    let rest = line.trim()
    while (rest.length > MAX_CHUNK) {
      const cut = rest.lastIndexOf(' ', MAX_CHUNK)
      const at = cut > 60 ? cut : MAX_CHUNK
      chunks.push(rest.slice(0, at))
      rest = rest.slice(at).trim()
    }
    if (rest) chunks.push(rest)
  }
  return chunks
}

/** Read text aloud with the device's Thai voice (Web Speech API) */
export function useReadAloud() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const [speaking, setSpeaking] = useState(false)
  // Ignore end/error events from a reading that was replaced by a newer one
  const session = useRef(0)

  const stop = useCallback(() => {
    if (!supported) return
    session.current += 1
    window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [supported])

  const speak = useCallback((lines: string[], rate = 1) => {
    if (!supported) return
    const synth = window.speechSynthesis
    session.current += 1
    const id = session.current
    synth.cancel()
    const chunks = toChunks(lines)
    if (chunks.length === 0) return
    const thaiVoice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith('th'))
    chunks.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'th-TH'
      if (thaiVoice) u.voice = thaiVoice
      u.rate = rate
      if (i === chunks.length - 1) u.onend = () => { if (session.current === id) setSpeaking(false) }
      u.onerror = () => { if (session.current === id) setSpeaking(false) }
      synth.speak(u)
    })
    setSpeaking(true)
  }, [supported])

  // Never keep talking after the reader closes
  useEffect(() => () => {
    if (supported) window.speechSynthesis.cancel()
  }, [supported])

  return { supported, speaking, speak, stop }
}
