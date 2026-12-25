'use client'

import { useState, useRef, useEffect } from 'react'
import WritePad from '../letters/WritePad'
import '../letters/letters.css'

// 手で書ける語か：かなと漢字だけで、長すぎないもの
const OK = /^[ぁ-ゖァ-ヺー々一-鿿]{1,8}$/
const clean = t => String(t || '').replace(/[\s　・〜~。、]/g, '')
export const canWrite = w => OK.test(clean(w?.term))
export const lettersOf = w => Array.from(clean(w?.term))

// 1語を1字ずつ書く。書けた字は上のマスに入っていく。
// 全部書けたら onDone({ miss, peek })。pause を渡すと、お手本と重ねた字を少し見せてから呼ぶ。peek は書き順を見た回数。
export default function WriteWord({ word, mode, onDone, pause = 0 }) {
  const chars = lettersOf(word)
  const [at, setAt] = useState(0)
  const sum = useRef({ miss: 0, peek: 0 }), timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  function one(miss, peek = 0) {
    sum.current.miss += miss; sum.current.peek += peek
    if (at + 1 >= chars.length) { setAt(at + 1); const r = { ...sum.current }
      if (pause) timer.current = setTimeout(() => onDone(r), pause); else onDone(r)
      return }
    // 書いた字を少し見せてから次の字へ
    timer.current = setTimeout(() => setAt(at + 1), 700)
  }
  const now = Math.min(at, chars.length - 1)
  return (
    <div>
      {chars.length > 1 && (
        <div className="ng-cells" aria-label={`Character ${now + 1} of ${chars.length}`}>
          {chars.map((c, i) => <span key={i} className={i < at ? 'done' : i === at ? 'now' : ''}>{i < at || mode === 'trace' ? c : ''}</span>)}
        </div>
      )}
      <WritePad key={now + mode} ch={chars[now]} mode={mode} onDone={one} />
    </div>
  )
}
