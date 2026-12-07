'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../../lib/supabase'
import { useRouter } from 'next/navigation'
import '../../ng-ui.css'
import { markStudy } from '../../../lib/study'

// 箱が上がるほど、次に出るまでの間隔が長くなる
const GAP = [1, 3, 7, 21, 60, 150]
const today = () => new Date().toISOString().slice(0, 10)
const plus = d => { const t = new Date(); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10) }

function ruby(s) {
  return (s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>')
    .replace(/&lt;u&gt;/g, '<u>').replace(/&lt;\/u&gt;/g, '</u>')
}
const R = s => <span dangerouslySetInnerHTML={{ __html: ruby(s) }} />

export default function ReviewPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [cards, setCards] = useState([])
  const [later, setLater] = useState([])
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState(null)
  const [tally, setTally] = useState({ ok: 0, no: 0 })

  useEffect(() => { load() }, [])

  async function load() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) { router.push('/auth'); return }

    const { data: rows } = await supabase.from('review_items')
      .select('*').eq('user_id', session.user.id).order('due_on')

    const due = (rows || []).filter(r => r.due_on <= today()).slice(0, 20)
    setLater((rows || []).filter(r => r.due_on > today()))

    if (!due.length) { setCards([]); setLoading(false); return }

    const res = await fetch('/api/content/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ items: due.map(r => ({ kind: r.kind, ref: r.ref, box: r.box })) })
    })
    const json = res.ok ? await res.json() : { items: [] }
    // 問題が引けたものだけ、DBの行と組にする
    setCards(json.items.map(x => ({ ...x, row: due.find(r => r.kind === x.kind && r.ref === x.ref) })).filter(x => x.row))
    setLoading(false)
  }

  const card = cards[at]

  function correct() {
    if (!card || picked === null) return false
    const q = card.question
    if (q.t === 'judge') return picked === q.a
    return picked === q.a
  }

  async function answer(choice) {
    setPicked(choice)
    const q = card.question
    const right = choice === q.a
    const row = card.row
    const box = right ? Math.min(row.box + 1, GAP.length - 1) : 0
    setTally(t => ({ ok: t.ok + (right ? 1 : 0), no: t.no + (right ? 0 : 1) }))

    if (right && box >= GAP.length - 1 && row.right_streak + 1 >= 3) {
      // 3回続けて正解したら、復習から外す
      await supabase.from('review_items').delete().eq('id', row.id)
      return
    }
    markStudy()
    await supabase.from('review_items').update({
      box,
      due_on: right ? plus(GAP[box]) : plus(1),   // まちがえたものは明日もう一度
      right_streak: right ? row.right_streak + 1 : 0,
      wrong_count: right ? row.wrong_count : row.wrong_count + 1,
      last_seen: new Date().toISOString()
    }).eq('id', row.id)
  }

  function next() { setPicked(null); setAt(i => i + 1) }

  if (loading) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>

  if (!cards.length) return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 680 }}>
      <div className="ng-bar">
        <h1 className="ng-title">Review<span>nothing due</span></h1>
        <button className="ng-btn ghost ng-tabnav" onClick={() => router.push('/my')}>Today</button>
      </div>
      <div className="ng-panel">
        <p style={{ margin: 0 }}>Nothing is due right now.</p>
        <p className="hint" style={{ margin: '8px 0 0' }}>
          {later.length
            ? `${later.length} waiting. The first one comes back on ${later[0].due_on}.`
            : 'Anything you get wrong in a mini test or in grammar practice collects here on its own.'}
        </p>
      </div>
    </div></div>
  )

  if (!card) return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 680 }}>
      <div className="ng-bar"><h1 className="ng-title">Review<span>done</span></h1></div>
      <div className="ng-panel">
        <p style={{ fontFamily: 'var(--read)', fontSize: '1.4rem', margin: 0 }}>{tally.ok} / {tally.ok + tally.no}</p>
        <p className="hint" style={{ margin: '8px 0 16px' }}>
          What you got right comes back later, with a longer gap each time. What you got wrong comes back tomorrow.
        </p>
        <button className="ng-btn" onClick={() => router.push('/my')}>Today</button>
      </div>
    </div></div>
  )

  const q = card.question
  const opts = q.t === 'judge' ? [true, false] : (q.tiles ? null : q.o)

  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 680 }}>
        <div className="ng-bar">
          <h1 className="ng-title">Review<span>{at + 1} / {cards.length}</span></h1>
          <button className="ng-btn ghost" onClick={() => router.push('/my')}>Stop</button>
        </div>

        <div className="ng-panel">
          <div className="ng-tag">
            {card.kind === 'grammar' ? 'Grammar' : 'Vocabulary and kanji'}　{R(card.label)}
            {card.en ? `　${card.en}` : ''}
            {card.row.wrong_count > 1 ? ` · wrong ${card.row.wrong_count} times so far` : ''}
          </div>
          <p style={{ fontFamily: 'var(--read)', fontSize: '1.15rem', lineHeight: 2.2, margin: '8px 0 16px' }}>{R(q.q)}</p>

          {!opts && (
            <p className="hint">This one cannot be shown in review.<button className="ng-mini" onClick={next}>Next</button></p>
          )}

          {opts && opts.map((o, m) => {
            const val = q.t === 'judge' ? o : m
            const shown = picked !== null
            const right = shown && val === q.a
            const wrong = shown && val === picked && val !== q.a
            return (
              <button key={String(val)} disabled={shown} onClick={() => answer(val)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', font: 'inherit', fontFamily: 'var(--read)',
                  fontSize: '1.02rem', padding: '11px 13px', marginBottom: 6, background: '#fff', borderRadius: 8,
                  cursor: shown ? 'default' : 'pointer',
                  border: '1px solid ' + (right ? '#15803d' : wrong ? 'var(--shu)' : 'var(--line)')
                }}>
                {q.t !== 'judge' && <span className="ng-tag" style={{ marginRight: 10 }}>{m + 1}</span>}
                {q.t === 'judge' ? (o ? '○ Correct' : '✕ Not correct') : R(o)}
              </button>
            )
          })}

          {picked !== null && (
            <>
              <p style={{ fontSize: '.92rem', lineHeight: 1.9, margin: '12px 0 0', padding: '10px 12px', borderRadius: 8,
                background: correct() ? '#f0fdf4' : 'var(--shu-soft)',
                border: '1px solid ' + (correct() ? '#bbf7d0' : '#fecdd3') }}>
                <strong style={{ color: correct() ? '#15803d' : 'var(--shu)' }}>{correct() ? '○　' : '✕　'}</strong>
                {R(q.why)}
              </p>
              <div style={{ marginTop: 14 }}>
                <button className="ng-btn" onClick={next}>{at + 1 === cards.length ? 'Finish' : 'Next'}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
