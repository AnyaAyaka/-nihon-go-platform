// 単語練習で共通に使うもの

// 貼り付けた一覧を単語に分ける。1行に1語。
//   単語, 意味            → 例: 温める, to warm up
//   単語, 読み, 意味      → 例: 温める, あたためる, to warm up
// 区切りはタブ、カンマ、読点、「|」のどれでもいい。
export function parseList(text) {
  return String(text || '').split(/\r?\n/).map(line => {
    const p = line.split(/\t|\||,|、|，/).map(s => s.trim()).filter(Boolean)
    if (p.length < 2) return null
    if (p.length === 2) return { term: p[0], reading: '', meaning: p[1] }
    return { term: p[0], reading: p[1], meaning: p.slice(2).join(', ') }
  }).filter(Boolean)
}

// 箱が上がるほど、次に出るまでの間隔が長くなる（復習リストと同じ間隔）
export const GAP = [1, 3, 7, 21, 60, 150]

export function localDay(offset = 0) {
  const t = new Date()
  t.setDate(t.getDate() + offset)
  const m = String(t.getMonth() + 1).padStart(2, '0')
  const d = String(t.getDate()).padStart(2, '0')
  return `${t.getFullYear()}-${m}-${d}`
}

// 書く問題の答え合わせ：大文字小文字、空白、記号、アクセント、カタカナとひらがなの違いは見ない
export function same(a, b) {
  const n = s => String(s || '').trim().toLowerCase().normalize('NFKC')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s。、.,!?！？¿¡'"・〜~ー-]/g, '')
  return n(a) !== '' && n(a) === n(b)
}
