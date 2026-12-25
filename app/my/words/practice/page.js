'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../../../lib/supabase'
import { GAP, localDay, same } from '../../../../lib/vocab'
import { useRouter } from 'next/navigation'
import KanjiStrokes from '../../../components/KanjiStrokes'
import { speak } from '../../../../lib/speak'
import '../../../ng-ui.css'
import { markStudy } from '../../../../lib/study'
import WriteWord, { canWrite, lettersOf } from '../WriteWord'

// 最後の「書く」問題を手書きにするか、キーボードにするか。スマホは手書き、パソコンはキーボードが最初。選んだほうを覚える。
const HAND = 'ng-write-by'
function prefersHand() {
  try { const v = localStorage.getItem(HAND); if (v) return v === 'hand' } catch {}
  return window.matchMedia?.('(pointer: coarse)').matches || false
}

// 単語のクイズ。1語につき1問。覚えてくるほど問題が難しくなる：
//   箱0 → 単語を見て意味を選ぶ
//   （漢字の語だけ）→ 漢字を見て読みを選ぶ
//   次 → 意味を見て単語を選ぶ
//   最後 → 意味を見て書く
// まちがえた語はこの回の最後にもう一度出る。記録に残るのは最初の答えだけ。
const sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }

function build(w, all) {
  const others = sh(all.filter(x => x.id !== w.id))
  // 漢字に読みが付いている語は、「読みを選ぶ」の段が1つ増える
  const kanji = /[\u4e00-\u9fff]/.test(w.term) && !!w.reading
  const readings = [...new Set(others.map(x => x.reading).filter(r => r && r !== w.reading))]
  const steps = kanji && readings.length ? ['meaning', 'listen', 'reading', 'word', 'write'] : ['meaning', 'listen', 'word', 'write']
  const kind = all.length < 2 ? 'write' : steps[Math.min(w.box, steps.length - 1)]
  if (kind === 'reading') {
    const o = sh([w.reading, ...readings.slice(0, 3)])
    return { w, kind, label: 'How do you read this?', q: w.term, o, a: w.reading }
  }
  if (kind === 'listen') {
    const o = sh([w.meaning, ...[...new Set(others.map(x => x.meaning))].filter(m => m !== w.meaning).slice(0, 3)])
    return { w, kind, label: 'Listen. What does it mean?', q: '', o, a: w.meaning }
  }
  if (kind === 'meaning') {
    const o = sh([w.meaning, ...[...new Set(others.map(x => x.meaning))].filter(m => m !== w.meaning).slice(0, 3)])
    return { w, kind, label: 'What does this mean?', q: w.term, sub: w.reading, o, a: w.meaning }
  }
  if (kind === 'word') {
    const o = sh([w.term, ...[...new Set(others.map(x => x.term))].filter(t => t !== w.term).slice(0, 3)])
    return { w, kind, label: 'Which word is it?', q: w.meaning, o, a: w.term }
  }
  return { w, kind, label: w.reading ? 'Write it in Japanese (kana is fine)' : 'Write the word', q: w.meaning, a: w.term }
}

export default function PracticePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [qs, setQs] = useState([])
  const [at, setAt] = useState(0)
  // 問題ごとの答え。前の問題に戻ったときは、そのときの答えを見せる（答え直しはしない）
  const [picks, setPicks] = useState({})
  const [typed, setTyped] = useState('')
  const [tally, setTally] = useState({ ok: 0, no: 0 })
  const [extra, setExtra] = useState(false)
  const [pool, setPool] = useState([])
  const done = useRef(new Set())
  const input = useRef(null)
  const [hand, setHand] = useState(false)
  useEffect(() => { setHand(prefersHand()) }, [])
  const by = h => { setHand(h); try { localStorage.setItem(HAND, h ? 'hand' : 'type') } catch {} }

  useEffect(() => { load() }, [])
  useEffect(() => { if (input.current) input.current.focus() }, [at])
  // 聞き取りの問題は、出たらすぐに読み上げる
  // 最初の問題が聞き取りなら、少し待って読み上げる（2問目からは「次へ」を押したときに読む）
  useEffect(() => { if (at === 0 && qs[0]?.kind === 'listen') setTimeout(() => speak(qs[0].w), 300) }, [qs.length])

  async function load() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) { router.push('/auth?next=/my/words/practice'); return }
    const { data } = await supabase.from('vocab_words').select('*').eq('user_id', session.user.id).order('due_on')
    const all = data || []
    let pick = all.filter(w => w.due_on <= localDay())
    // 今日の分がなければ、近いうちに出る語で練習する（記録の間隔は変えない）
    if (!pick.length) { pick = all.slice(0, 10); setExtra(true) }
    setPool(all)
    setQs(sh(pick.slice(0, 20)).map(w => build(w, all)))
    setLoading(false)
  }

  const q = qs[at]
  const picked = picks[at] ?? null
  const setPicked = v => setPicks(p => ({ ...p, [at]: v }))

  async function answer(choice, drawn) {
    if (picked !== null) return
    const right = drawn !== undefined ? drawn : q.kind === 'write'
      ? same(choice, q.w.term) || (q.w.reading && same(choice, q.w.reading))
      : choice === q.a
    setPicked({ choice, right, drawn: drawn !== undefined })

    if (!right && !q.again) setQs(list => [...list, { ...build(q.w, pool), again: true }])
    if (done.current.has(q.w.id)) return
    done.current.add(q.w.id)
    setTally(t => ({ ok: t.ok + (right ? 1 : 0), no: t.no + (right ? 0 : 1) }))
    if (extra && right) return   // 前倒しの練習で正解しても、次の予定は早めない

    const box = right ? Math.min(q.w.box + 1, GAP.length - 1) : 0
    markStudy()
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
    const b = qs[at - 1]
    if (b && b.kind === 'listen') speak(b.w)
    setTyped(''); setAt(i => i - 1)
  }

  function next() {
    const n = qs[at + 1]
    if (n && n.kind === 'listen') speak(n.w)   // ボタンを押した流れで鳴らす（スマホは自動再生を止めるため）
    setTyped(''); setAt(i => i + 1)
  }

  // 同じ単語でもう一周（記録の間隔は変えない）
  function again() {
    const ids = [...done.current]
    const words = pool.filter(w => ids.includes(w.id))
    done.current = new Set()
    setExtra(true); setTally({ ok: 0, no: 0 }); setPicks({}); setTyped('')
    const list = sh(words).map(w => build(w, pool))
    setQs(list); setAt(0)
    if (list[0]?.kind === 'listen') speak(list[0].w)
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
        <p style={{ fontFamily: 'var(--read)', fontSize: '1.6rem', margin: 0 }}>{tally.ok} / {tally.ok + tally.no}</p>
        <p className="hint" style={{ margin: '8px 0 16px' }}>
          Words you knew come back later, with a longer gap each time. Words you missed come back tomorrow.
        </p>
        <div className="ng-cta">
          <button className="ng-btn" onClick={again}>Practise these again</button>
          <button className="ng-btn ghost" onClick={() => router.push('/my/words')}>Back to Words</button>
        </div>
      </div>
    </div></div>
  )

  const total = qs.length
  // この問題を手書きで出すか（答えたあとは、答えたときのやり方のまま）
  const draw = q.kind === 'write' && canWrite(q.w) && (picked ? !!picked.drawn : hand)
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
        {extra && at === 0 && (
          <div className="ng-msg" style={{ marginBottom: 14 }}>Nothing is due today, so this is extra practice.</div>
        )}

        <div className="ng-panel">
          <div className="ng-tag">{draw ? 'Write it by hand' : q.label}{q.again ? ' · once more' : ''}</div>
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

          {q.kind !== 'write' ? q.o.map(o => {
            const shown = picked !== null
            const right = shown && o === q.a
            const wrong = shown && o === picked.choice && o !== q.a
            return (
              <button key={o} disabled={shown} onClick={() => answer(o)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', font: 'inherit',
                  fontFamily: q.kind === 'word' ? 'var(--read)' : 'inherit', fontSize: '1.08rem',
                  minHeight: 48, padding: '11px 13px', marginTop: 8, borderRadius: 8, background: right ? '#f0fdf4' : wrong ? 'var(--shu-soft)' : '#fff',
                  cursor: shown ? 'default' : 'pointer', color: 'var(--ink)',
                  border: '1px solid ' + (right ? '#15803d' : wrong ? 'var(--shu)' : 'var(--line)')
                }}>{o}</button>
            )
          }) : draw ? (picked === null && (
            <>
              {q.w.reading && q.w.reading !== q.w.term && <p className="hint" style={{ margin: 0 }}>{q.w.reading}</p>}
              <WriteWord key={at} word={q.w} mode="memory" pause={900}
                onDone={({ miss, peek }) => answer(q.w.term, !peek && miss <= lettersOf(q.w).length)} />
              <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button className="ng-mini" onClick={() => answer('', false)}>I don’t know</button>
                <button className="ng-mini" onClick={() => by(false)}>Type instead</button>
              </div>
            </>
          )) : (<>
            <form onSubmit={e => { e.preventDefault(); if (typed.trim()) answer(typed) }}
              style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <input ref={input} className="ng-input" style={{ flex: 1, minWidth: 0, fontSize: 18 }} value={picked ? picked.choice : typed}
                disabled={picked !== null} onChange={e => setTyped(e.target.value)} aria-label="Your answer"
                autoComplete="off" autoCapitalize="off" spellCheck={false} lang="ja" />
              <button className="ng-btn" disabled={picked !== null}>Check</button>
            </form>
            {picked === null && canWrite(q.w) && <button className="ng-mini" style={{ marginTop: 6 }} onClick={() => by(true)}>Write by hand instead</button>}
          </>
          )}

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
