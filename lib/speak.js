// 単語を日本語で読み上げる。
// 端末に日本語の声があればそれを使う。なければ（Android のアプリなど）サーバーで作った音声を流す。
let audio = null
function jaVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null
  return window.speechSynthesis.getVoices().find(v => /^ja/i.test(v.lang)) || null
}
if (typeof window !== 'undefined' && window.speechSynthesis) {
  try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => {} } catch {}
}

export function speak(text) {
  text = String(text || '').trim()
  if (!text) return
  const v = jaVoice()
  if (v) {
    try {
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.voice = v; u.lang = v.lang; u.rate = 0.9
      window.speechSynthesis.speak(u)
      return
    } catch {}
  }
  try {
    if (audio) audio.pause()
    audio = new Audio('/api/vocab/say?t=' + encodeURIComponent(text))
    audio.play().catch(() => {})
  } catch {}
}
