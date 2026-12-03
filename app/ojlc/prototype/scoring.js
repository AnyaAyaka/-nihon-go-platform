/* OJLC 試作：点数とレベルの計算。設計図の「スコアの出し方」の案そのまま。
   配点も境目も仮置き。最初の10件を採点してから動かす。 */

import { REPEAT, ASK, PICTURE } from './speaking'

export const CRITERIA = [
  { key: 'clarity', label: '伝わりやすさ' },
  { key: 'fluency', label: 'なめらかさ' },
  { key: 'language', label: '文法と語彙' },
  { key: 'content', label: '内容' },
  { key: 'fit', label: '場面への合わせ方', onlyScenario: true }
]

// 繰り返す文は、自動採点ができるまで講師が4段階でつける（仮）
export const REPEAT_SCALE = [
  { value: 3, label: '3 そのまま言えた' },
  { value: 2, label: '2 ほぼ言えた' },
  { value: 1, label: '1 一部だけ' },
  { value: 0, label: '0 言えない' }
]

export const OPEN_ITEMS = [...ASK, PICTURE]
export const criteriaFor = item => CRITERIA.filter(c => !c.onlyScenario || item.scenario)

const LEVELS = [[85, 6], [70, 5], [55, 4], [40, 3], [20, 2], [0, 1]]
export const levelOf = points => LEVELS.find(([min]) => points >= min)[1]

const round1 = n => Math.round(n * 10) / 10

/* scores: { S01: 3, ..., S09: { clarity: 2, fluency: 1, ... }, ... }
   全部ついていなければ complete は false。そのときも途中の点は返す */
export function speakingPoints(scores) {
  let complete = true

  const rep = REPEAT.map(it => scores[it.id])
  if (rep.some(v => v == null)) complete = false
  const repGot = rep.reduce((a, v) => a + (v || 0), 0)
  const repeatPoints = (repGot / (REPEAT.length * 3)) * 10

  const marks = []
  for (const it of OPEN_ITEMS) {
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

/* 総合。話すだけで出したレベルの1つ上までに抑える */
export function overall(speaking, listening, reading) {
  const total = round1(speaking + (listening || 0) + (reading || 0))
  const byTotal = levelOf(total)
  const speakingLevel = levelOf(speaking * 2)   // 話す50点を100点に直して見る
  const level = Math.min(byTotal, speakingLevel + 1)
  return { total, level, speakingLevel, capped: level < byTotal }
}
