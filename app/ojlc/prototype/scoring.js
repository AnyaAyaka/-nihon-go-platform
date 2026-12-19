/* OJLC 試作：点数とレベルの計算。
   配点：話す50（繰り返す文10＋答える問題40）、聞く25、読む25、合計100。
   境目は仮置き。最初の10件を採点してから動かす。 */

import { SPEAKING_FORMS } from './speaking'

export const CRITERIA = [
  { key: 'clarity', label: '伝わりやすさ' },
  { key: 'fluency', label: 'なめらかさ' },
  { key: 'language', label: '文法と語彙' },
  { key: 'content', label: '内容' },
  { key: 'fit', label: '場面への合わせ方', onlyScenario: true }
]

// 繰り返す文は、講師が4段階でつける（仮）
export const REPEAT_SCALE = [
  { value: 3, label: '3 そのまま言えた' },
  { value: 2, label: '2 ほぼ言えた' },
  { value: 1, label: '1 一部だけ' },
  { value: 0, label: '0 言えない' }
]

// 受けた組。記録の version の末尾（-A / -B / -C）で分かる。古い記録は A
export const formKeyOf = version => {
  const k = (version || '').split('-').pop()
  return SPEAKING_FORMS[k] ? k : 'A'
}
export const formOf = version => SPEAKING_FORMS[formKeyOf(version)]
export const openItems = form => [...form.ASK, form.PICTURE]
export const criteriaFor = item => CRITERIA.filter(c => !c.onlyScenario || item.scenario)

const LEVELS = [[85, 6], [70, 5], [55, 4], [40, 3], [20, 2], [0, 1]]
export const levelOf = points => LEVELS.find(([min]) => points >= min)[1]

// 証明書に出すレベルの名前と説明。JLPT は目安としてだけ書く
export const LEVEL_INFO = {
  6: { name: 'Advanced', can: 'Can use Japanese flexibly at work and in formal situations, including complex topics.', jlpt: 'N1' },
  5: { name: 'Upper intermediate', can: 'Can handle most work and daily situations, and give clear reasons and opinions.', jlpt: 'N2' },
  4: { name: 'Intermediate', can: 'Can talk about familiar topics and handle common situations with some fluency.', jlpt: 'N3' },
  3: { name: 'Elementary', can: 'Can manage simple everyday exchanges and make polite requests.', jlpt: 'N4' },
  2: { name: 'Basic', can: 'Can use simple phrases for basic needs.', jlpt: 'N5' },
  1: { name: 'Starter', can: 'Can use a few words and set phrases.', jlpt: '' }
}

const round1 = n => Math.round(n * 10) / 10

/* scores: { S01: 3, ..., S06: { clarity: 2, fluency: 1, ... }, ... }
   全部ついていなければ complete は false。そのときも途中の点は返す */
export function speakingPoints(scores, form) {
  let complete = true
  const rep = form.REPEAT.map(it => scores[it.id])
  if (rep.some(v => v == null)) complete = false
  const repGot = rep.reduce((a, v) => a + (v || 0), 0)
  const repeatPoints = (repGot / (form.REPEAT.length * 3)) * 10

  const marks = []
  for (const it of openItems(form)) {
    const s = scores[it.id] || {}
    for (const c of criteriaFor(it)) {
      if (s[c.key] == null) complete = false
      else marks.push(s[c.key])
    }
  }
  const avg = marks.length ? marks.reduce((a, v) => a + v, 0) / marks.length : 0
  const openPoints = (avg / 5) * 40
  return { complete, repeat: round1(repeatPoints), open: round1(openPoints), total: round1(repeatPoints + openPoints) }
}

// 講師が2人以上つけたときは、全部ついた人の平均を使う
export function speakingFromRaters(rows, form) {
  const done = rows.map(r => speakingPoints(r.scores || {}, form)).filter(p => p.complete)
  if (!done.length) return null
  const avg = k => round1(done.reduce((a, p) => a + p[k], 0) / done.length)
  return { total: avg('total'), repeat: avg('repeat'), open: avg('open'), raters: done.length }
}

/* 総合。話すだけで出したレベルの1つ上までに抑える（話すが芯のテストなので） */
export function overall(speaking, listening, reading) {
  const total = round1(speaking + (listening || 0) + (reading || 0))
  const byTotal = levelOf(total)
  const speakingLevel = levelOf(speaking * 2)
  const level = Math.min(byTotal, speakingLevel + 1)
  return { total, level, speakingLevel, capped: level < byTotal }
}
