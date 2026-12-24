// 書き順のデータと、書いた線の判定。
// データは KanjiVG（© Ulrich Apel、CC BY-SA 3.0）。かなとN5の漢字は public/strokes-basic.json にまとめてあり、
// それ以外の漢字は1字ずつ読みに行く。
const SRC = ['https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/', 'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/']
let basic = null
const cache = {}

export async function strokesOf(ch) {
  if (cache[ch]) return cache[ch]
  if (!basic) basic = fetch('/strokes-basic.json').then(r => r.ok ? r.json() : {}).catch(() => { basic = null; return {} })
  const b = await basic
  if (b[ch]) return (cache[ch] = b[ch])
  const file = ch.codePointAt(0).toString(16).padStart(5, '0') + '.svg'
  for (const s of SRC) {
    try {
      const r = await fetch(s + file)
      if (!r.ok) continue
      const doc = new DOMParser().parseFromString(await r.text(), 'image/svg+xml')
      const p = Array.from(doc.querySelectorAll('path')).map(x => x.getAttribute('d')).filter(Boolean)
      if (p.length) return (cache[ch] = p)
    } catch {}
  }
  return []
}

const N = 24
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

export function resample(pts, n = N) {
  const len = [0]
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + dist(pts[i], pts[i - 1]))
  const total = len[len.length - 1], out = []
  let j = 0
  for (let i = 0; i < n; i++) {
    const t = total * i / (n - 1)
    while (j < pts.length - 2 && len[j + 1] < t) j++
    const seg = len[j + 1] - len[j] || 1, k = Math.min(1, Math.max(0, (t - len[j]) / seg)), a = pts[j], b = pts[j + 1] || a
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k])
  }
  return out
}

export function pathPoints(d) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', d)
  const L = p.getTotalLength()
  return Array.from({ length: N }, (_, i) => { const q = p.getPointAtLength(L * i / (N - 1)); return [q.x, q.y] })
}

const gap = (a, b) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length

// 書いた線 raw が、models の at 番目の線になっているか。座標は 109×109。
// 返り値: ok / reverse（向きが逆）/ order（別の線を先に書いた）/ shape（形か場所がちがう）
export function judge(raw, models, at, loose = false) {
  const u = resample(raw), lim = loose ? 19 : 14
  const fits = m => gap(u, m) < lim && dist(u[0], m[0]) < lim * 1.7 && dist(u[N - 1], m[N - 1]) < lim * 1.7
  const m = models[at], rev = m.slice().reverse()
  const g = gap(u, m), r = gap(u, rev)
  if (r < g * 0.8 && gap(u, rev) < lim) return 'reverse'
  if (fits(m)) {
    // もっと後の線にずっと近いなら、順番ちがい
    const later = models.findIndex((x, i) => i > at && gap(u, x) < g * 0.45 && g > 7)
    return later > 0 ? 'order' : 'ok'
  }
  if (models.some((x, i) => i > at && fits(x))) return 'order'
  return 'shape'
}
