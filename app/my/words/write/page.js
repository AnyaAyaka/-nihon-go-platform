'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../../../lib/supabase'
import { speak } from '../../../../lib/speak'
import { markStudy } from '../../../../lib/study'
import WriteWord, { canWrite, lettersOf } from '../WriteWord'
import '../../../ng-ui.css'

// 単語を手で書く練習：なぞる → お手本なしで書く。
//   ?id=…        その語だけ
//   ?from=teacher 講師が出した単語（新しい順）
//   なし          単語リスト全部（新しい順）
// 1回10語まで。クイズの予定（次に出る日）は変えない。
export default function WriteWordsPage() {
  const router = useRouter()
  const [words, setWords] = useState(null)
  const [at, setAt] = useState(0), [mode, setMode] = useState('trace'), [take, setTake] = useState(0), [done, setDone] = useState(null)
  const missed = useRef(new Set()), studied = useRef(false)

  useEffect(() => { load() }, [])
  async function load() {
    const q = new URLSearchParams(window.location.search)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) { router.push('/auth?next=/my/words/write'); return }
    let ask = supabase.from('vocab_words').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false })
    if (q.get('id')) ask = ask.eq('id', q.get('id'))
    if (q.get('from') === 'teacher') ask = ask.eq('source', 'teacher')
    const { data } = await ask
    setWords((data || []).filter(canWrite).slice(0, 10))
  }

  const w = words?.[at]
  function finish({ miss, peek }) {
    setDone(true)
    if (mode !== 'memory') return
    if (peek || miss > lettersOf(w).length) missed.current.add(w.id)
    if (!studied.current) { studied.current = true; markStudy() }
  }
  const reset = () => { setDone(null); setTake(t => t + 1); window.scrollTo(0, 0) }
  const next = () => {
    reset()
    if (mode === 'trace') { setMode('memory'); return }
    setMode('trace'); setAt(at + 1)
    if (words[at + 1]) speak(words[at + 1])
  }
  function redo(list) { missed.current = new Set(); setWords(list); setAt(0); setMode('trace'); reset() }

  if (!words) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>

  const back = <button className="ng-btn ghost" onClick={() => router.push('/my/words')}>{w ? 'Stop' : 'Words'}</button>
  if (!w) {
    const again = words.filter(x => missed.current.has(x.id))
    return (
      <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 560 }}>
        <div className="ng-bar"><h1 className="ng-title">Write by hand<span>{words.length ? 'done' : 'no words yet'}</span></h1>{back}</div>
        <div className="ng-panel">
          {!words.length ? <p style={{ margin: 0 }}>Add some words in kana or kanji first.</p> : (
            <>
              <p style={{ fontSize: '1.7rem', fontWeight: 800, margin: 0, color: 'var(--ink)' }}>{words.length - again.length} of {words.length} from memory</p>
              {again.length > 0 && <p style={{ fontSize: '1.4rem', margin: '10px 0 0' }}>{again.map(x => x.term).join('　')}</p>}
              <div className="ng-cta" style={{ marginTop: 16 }}>
                {again.length > 0 && <button className="ng-btn" onClick={() => redo(again)}>Practise these again</button>}
                <button className={'ng-btn' + (again.length ? ' ghost' : '')} onClick={() => router.push('/my/words')}>Finish</button>
              </div>
            </>
          )}
        </div>
      </div></div>
    )
  }

  return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 560 }}>
      <div className="ng-bar"><h1 className="ng-title">Write by hand<span>{at + 1} / {words.length}</span></h1>{back}</div>
      <div className="ng-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="ng-tag">{mode === 'trace' ? 'Trace' : 'From memory'}</span>
          <button className="ng-say" onClick={() => speak(w)} aria-label="Listen">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
          </button>
        </div>
        <p style={{ textAlign: 'center', fontWeight: 700, fontSize: '1.3rem', lineHeight: 1.35, color: 'var(--ink)', margin: '8px 0 0' }}>{w.meaning}</p>
        {w.reading && w.reading !== w.term && <p className="hint" style={{ textAlign: 'center', margin: '2px 0 0' }}>{w.reading}</p>}
        <WriteWord key={w.id + mode + take} word={w} mode={mode} onDone={finish} />
        <div style={{ minHeight: 50, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {done && <>
            <button className="ng-btn ghost" onClick={reset}>Write it again</button>
            <button className="ng-btn" autoFocus onClick={next}>{mode === 'trace' ? 'Now from memory' : at + 1 === words.length ? 'Finish' : 'Next'}</button>
          </>}
        </div>
        <p className="hint" style={{ fontSize: '.75rem', margin: '10px 0 0', textAlign: 'center' }}>Stroke order: KanjiVG, CC BY-SA 3.0</p>
      </div>
    </div></div>
  )
}
