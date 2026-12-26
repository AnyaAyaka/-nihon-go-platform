// 単語を日本語で読み上げる。
// まずサーバーで作った音声（mp3）を流す。iPhone のマナーモードでも鳴り、どの端末でも同じ声になる。
// 音声が作れない語（まだ単語リストにない語など）は、端末の日本語の声で読む。
let audio = null

const KANA = /^[぀-ヿー・ 　]+$/
const JA = /^[぀-ヿ一-鿿々ー・ 　]+$/

// 読み上げる文字：読みがながちゃんとひらがな・カタカナならそれ、そうでなければ単語そのもの
export function sayText(w) {
  const r = String(w?.reading || '').trim()
  const t = String(w?.term || '').trim()
  if (r && KANA.test(r)) return r
  return t
}

function device(text) {
  try {
    const s = window.speechSynthesis
    if (!s) return
    s.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'ja-JP'; u.rate = 0.9
    const v = s.getVoices().find(x => /^ja/i.test(x.lang))
    if (v) u.voice = v
    s.speak(u)
  } catch {}
}

export function speak(textOrWord) {
  const text = typeof textOrWord === 'string' ? textOrWord.trim() : sayText(textOrWord)
  if (!text || typeof window === 'undefined') return
  if (!JA.test(text)) { device(text); return }
  try {
    // 同じ部品を使い回す（一度タップで鳴らせば、そのあとは自動で鳴らしても止められない）
    if (audio) audio.pause(); else audio = new Audio()
    audio.src = '/api/vocab/say?t=' + encodeURIComponent(text)
    audio.onerror = () => device(text)
    const p = audio.play()
    if (p && p.catch) p.catch(err => { if (err && err.name !== 'AbortError') device(text) })
  } catch { device(text) }
}
