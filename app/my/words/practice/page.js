'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../../../lib/supabase'
import { GAP, localDay } from '../../../../lib/vocab'
import { useRouter } from 'next/navigation'
import KanjiStrokes from '../../../components/KanjiStrokes'
import { speak } from '../../../../lib/speak'
import '../../../ng-ui.css'
import { markStudy } from '../../../../lib/study'
import { makeQuiz, ask } from '../../../../lib/quiz-words'

// 単語のクイズ。全部選択式。
// 1つの単語が、意味 → 聞き取り、逆向き、読み と形を変えて何度か出る。
// まちがえた問題は、この回の最後にもう一度出る。
// 記録：その語を全部まちがえずに答えたら次の箱へ。1回でもまちがえたら明日また出る。
// 手で書く練習は /my/words/write（クイズには混ぜない）。
export default function PracticePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [qs, setQs] = useState([])
  const [at, setAt] = useState(0)
  // 問題ごとの答え。前の問題に戻ったときは、そのときの答えを見せる（答え直しはしない）
  const [picks, setPicks] = useState({})
  const [tally, setTally] = useState({ ok: 0, no: 0 })
  const [extra, setExtra] = useState(false)
  const [pool, setPool] = useState([])
  const [missed, setMissed] = useState([])
  const done = useRef(new Set())

  useEffect(() => { load() }, [])
  // 意味を選ぶ問題と聞き取りは、出たらすぐに読み上げる
  const aloud = x => { if (x && (x.kind === 'listen' || x.kind === 'meaning')) speak(x.w) }
  useEffect(() => { if (!loading) setTimeout(() => aloud(qs[0]), 300) }, [loading])
  // 正解したら、少し待って自動で次へ進む。まちがえたときは、答えを見て自分で進む
  const auto = useRef(null)
  useEffect(() => () => clearTimeout(auto.current), [])

  async function load() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) { router.push('/auth?next=/my/words/practice'); return }
    const { data } = await supabase.from('vocab_words').select('*').eq('user_id', session.user.id).order('due_on')
    const all = data || []
    let pick = all.filter(w => w.due_on <= localDay())
    // 今日の分がなければ、近いうちに出る語で練習する（記録の間隔は変えない）
    if (!pick.length) { pick = all.slice(0, 10); setExtra(true) }
    setPool(all)
    setQs(makeQuiz(pick.slice(0, 20), all))
    setLoading(false)
  }

  const q = qs[at]
  const picked = picks[at] ?? null
  const setPicked = v => setPicks(p => ({ ...p, [at]: v }))

  async function answer(choice) {
    if (picked !== null) return
    const right = choice === q.a
    setPicked({ choice, right })
    const said = q.kind === 'listen' || q.kind === 'meaning'
    if (!said || !right) speak(q.w)
    if (right) { const n = qs[at + 1]; auto.current = setTimeout(() => { aloud(n); setAt(at + 1) }, said ? 900 : 1300) }
    if (q.again) return
    if (!right) setQs(list => [...list, { ...ask(q.w, q.kind, pool), again: true }])
    if (done.current.has(q.w.id)) return
    // 正解のときは、その語の問題が全部終わってから記録する。まちがえたらすぐ記録する
    if (right && qs.slice(at + 1).some(x => x.w.id === q.w.id && !x.again)) return
    done.current.add(q.w.id)
    setTally(t => ({ ok: t.ok + (right ? 1 : 0), no: t.no + (right ? 0 : 1) }))
    if (!right) setMissed(m => [...m, q.w])
    markStudy()
    if (extra && right) return   // 前倒しの練習で正解しても、次の予定は早めない

    const box = right ? Math.min(q.w.box + 1, GAP.length - 1) : 0
    await supabase.from('vocab_words').update({
      box,
      due_on: right ? localDay(GAP[box]) : localDay(1),
      right_streak: right ? q.w.right_streak + 1 : 0,
      wrong_count: right ? q.w.wrong_count : q.w.wrong_count + 1,
      last_seen: new Date().toISOString(),
    }).eq('id', q.w.id)
  }

  function back() {
    if (at === 0) return
    clearTimeout(auto.current)
    setAt(i => i - 1)
  }

  function next() {
    clearTimeout(auto.current)
    if (!picks[at + 1]) aloud(qs[at + 1])
    setAt(i => i + 1)
  }

  // もう一周（記録の間隔は変えない）。list を渡すと、その語だけ
  function again(list) {
    const ids = [...done.current]
    const words = list || pool.filter(w => ids.includes(w.id))
    done.current = new Set()
    clearTimeout(auto.current)
    setExtra('again'); setTally({ ok: 0, no: 0 }); setPicks({}); setMissed([])
    const list2 = makeQuiz(words, pool)
    setQs(list2); aloud(list2[0]); setAt(0); window.scrollTo(0, 0)
  }

  if (loading) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>

  if (!qs.length) return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 680 }}>
      <div className="ng-bar"><h1 className="ng-title">Practice<span>no words yet</span></h1></div>
      <div className="ng-panel">
        <p style={{ margin: '0 0 14px' }}>Add some words first.</p>
        <button className="ng-btn" onClick={() => router.push('/my/words')}>Words</button>
      </div>
    </div></div>
  )

  if (!q) return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 680 }}>
      <div className="ng-bar"><h1 className="ng-title">Practice<span>done</span></h1></div>
      <div className="ng-panel">
        <p style={{ fontSize: '1.7rem', fontWeight: 800, margin: 0, color: 'var(--ink)' }}>{tally.ok} of {tally.ok + tally.no} {tally.ok + tally.no === 1 ? 'word' : 'words'} with no mistakes</p>
        {missed.length > 0 && <p style={{ fontSize: '1.4rem', margin: '10px 0 0' }}>{missed.map(w => w.term).join('　')}</p>}
        <p className="hint" style={{ margin: '8px 0 16px' }}>
          {missed.length ? 'The ones you missed come back tomorrow.' : 'They come back later, with a longer gap each time.'}
        </p>
        <div className="ng-cta">
          {missed.length > 0 && <button className="ng-btn" onClick={() => again(missed)}>Practise the ones I missed</button>}
          <button className={'ng-btn' + (missed.length ? ' ghost' : '')} onClick={() => again()}>One more round</button>
          <button className="ng-btn ghost" onClick={() => router.push('/my/words')}>Back to Words</button>
        </div>
      </div>
    </div></div>
  )

  const total = qs.length
  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 680 }}>
        <div className="ng-bar">
          <h1 className="ng-title">Practice<span>{at + 1} / {total}</span></h1>
          <div style={{ display: 'flex', gap: 8 }}>
            {at > 0 && <button className="ng-btn ghost" onClick={back} aria-label="Previous question">← Back</button>}
            <button className="ng-btn ghost" onClick={() => router.push('/my/words')}>Stop</button>
          </div>
        </div>
        {extra === true && at === 0 && (
          <div className="ng-msg" style={{ marginBottom: 14 }}>Nothing is due today, so this is extra practice.</div>
        )}

        <div style={{ height: 8, borderRadius: 8, background: '#e2e8f0', overflow: 'hidden', margin: '0 0 14px' }} aria-hidden="true">
          <div style={{ height: '100%', width: (at + (picked ? 1 : 0)) / total * 100 + '%', background: 'linear-gradient(90deg,#fb7185,#f472b6)', transition: 'width .3s' }} />
        </div>
        <div className="ng-panel">
          <div className="ng-tag">{q.label}{q.again ? ' · once more' : ''}</div>
          {q.kind === 'listen' ? (
            <button className="ng-say big" onClick={() => speak(q.w)} aria-label="Play the word again">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></svg>
              Play again
            </button>
          ) : (
            <p style={{ fontWeight: 600, color: 'var(--ink)', fontSize: q.kind === 'meaning' || q.kind === 'reading' ? '2.2rem' : '1.4rem', lineHeight: 1.3, margin: '14px 0 4px' }}>
              {q.q}
              {q.kind === 'meaning' && (
                <button className="ng-say" onClick={() => speak(q.w)} aria-label="Listen">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
                </button>
              )}
            </p>
          )}
          {q.sub && <p className="hint" style={{ margin: '0 0 12px' }}>{q.sub}</p>}

          {q.o.map(o => {
            const shown = picked !== null
            const right = shown && o === q.a
            const wrong = shown && o === picked.choice && o !== q.a
            return (
              <button key={o} disabled={shown} onClick={() => answer(o)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', font: 'inherit',
                  fontFamily: q.kind === 'word' ? 'var(--read)' : 'inherit', fontSize: '1.08rem',
                  minHeight: 58, padding: '14px 16px', marginTop: 10, borderRadius: 14, fontWeight: 600, lineHeight: 1.35, background: right ? '#f0fdf4' : wrong ? 'var(--shu-soft)' : '#fff',
                  cursor: shown ? 'default' : 'pointer', color: 'var(--ink)',
                  border: '2px solid ' + (right ? '#15803d' : wrong ? 'var(--shu)' : 'var(--line)')
                }}>{o}</button>
            )
          })}

          {picked !== null && (
            <>
              <p style={{ fontSize: '.98rem', lineHeight: 1.8, margin: '14px 0 0', padding: '10px 12px', borderRadius: 8,
                background: picked.right ? '#f0fdf4' : 'var(--shu-soft)',
                border: '1px solid ' + (picked.right ? '#bbf7d0' : '#fecdd3') }}>
                <strong style={{ color: picked.right ? '#15803d' : 'var(--shu)' }}>{picked.right ? '○ ' : '✕ '}</strong>
                <span style={{ fontFamily: 'var(--read)' }}>{q.w.term}</span>
                <button className="ng-say" onClick={() => speak(q.w)} aria-label="Listen">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
                </button>
                {q.w.reading ? `（${q.w.reading}）` : ''}　{q.w.meaning}
                {!picked.right && !q.again ? <span className="hint">　You will see it again at the end.</span> : null}
              </p>
              <KanjiStrokes text={q.w.term} />
              <div style={{ marginTop: 14 }}>
                <button className="ng-btn" onClick={next} autoFocus>{at + 1 === total ? 'Finish' : 'Next'}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
