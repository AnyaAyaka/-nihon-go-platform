'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../../lib/supabase'
import { parseList } from '../../../lib/vocab'
import '../../ng-ui.css'

// 講師用：個人レッスンのあとに、生徒へ単語を出す。
// グループクラスの生徒には、クラスのページから出す。
export default function TeachWordsPage() {
  const [emails, setEmails] = useState('')
  const [list, setList] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const words = parseList(list)
  const [students, setStudents] = useState(null)
  const [open, setOpen] = useState(null)

  useEffect(() => { loadProgress() }, [])
  async function loadProgress() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const r = await fetch('/api/vocab/assign', { headers: { Authorization: `Bearer ${session.access_token}` } })
    if (r.ok) setStudents((await r.json()).students || [])
  }
  const today = new Date().toISOString().slice(0, 10)
  const ago = t => {
    if (!t) return 'まだ練習していない'
    const d = Math.floor((Date.now() - new Date(t)) / 864e5)
    return d <= 0 ? '今日練習' : d === 1 ? '昨日練習' : `${d}日前に練習`
  }

  // ダッシュボードのレッスンから来たときは、その生徒のアドレスを入れておく
  useEffect(() => {
    try {
      const e = new URLSearchParams(window.location.search).get('email')
      if (e) setEmails(e)
    } catch (err) { }
  }, [])

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { window.location.href = '/auth?next=/teach/words'; return }
    const res = await fetch('/api/vocab/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ emails: emails.split(/[\s,、;]+/).filter(Boolean), words }),
    })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setMsg({ err: true, text: j.error || 'うまく出せませんでした。もう一度試してください。' }); return }
    let text = j.students
      ? `${j.students}人に ${j.words}語を出しました。メールは ${j.sent}通送りました。`
      : '出せる生徒がいませんでした。'
    if (j.missing?.length) text += `　アカウントが見つからなかったアドレス：${j.missing.join(', ')}`
    setMsg({ err: !j.students, text })
    if (j.students) { setList(''); loadProgress() }
  }

  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 720 }}>
        <div className="ng-bar">
          <h1 className="ng-title">単語を出す<span>レッスンのあとに</span></h1>
          <a className="ng-btn ghost" href="/dashboard/teacher">ダッシュボード</a>
        </div>

        <form className="ng-panel" onSubmit={submit}>
          <h2>生徒</h2>
          <p className="hint" style={{ margin: '4px 0 10px' }}>
            予約に使っているメールアドレス。複数ならカンマか改行で区切る。
            グループクラスの生徒には、クラスのページから出せます。
          </p>
          <input className="ng-input" style={{ width: '100%' }} value={emails} onChange={e => setEmails(e.target.value)}
            placeholder="student@example.com" aria-label="生徒のメールアドレス" />

          <h2 style={{ marginTop: 22 }}>単語</h2>
          <p className="hint" style={{ margin: '4px 0 10px' }}>
            1行に1語。「単語, 読み, 意味」か「単語, 意味」。意味は英語で。
          </p>
          <textarea className="ng-textarea" rows={8} value={list} onChange={e => setList(e.target.value)} aria-label="単語の一覧"
            placeholder={'温める, あたためる, to warm up\n切る, きる, to cut\n夕食, ゆうしょく, dinner'} />

          {words.length > 0 && (
            <div style={{ margin: '12px 0 0' }}>
              {words.map((w, i) => (
                <div key={i} style={{ display: 'flex', gap: 14, padding: '6px 0', borderTop: '1px solid var(--line)', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--read)', minWidth: 90 }}>{w.term}</span>
                  <span className="hint" style={{ minWidth: 90 }}>{w.reading}</span>
                  <span>{w.meaning}</span>
                </div>
              ))}
            </div>
          )}

          <div className="ng-cta" style={{ marginTop: 14 }}>
            <button className="ng-btn" disabled={busy || !words.length || !emails.trim()}>
              {busy ? '出しています…' : `${words.length || ''}語を出す`}
            </button>
          </div>
          {msg && <div className={'ng-msg' + (msg.err ? ' ng-err' : '')} style={{ marginTop: 12 }}>{msg.text}</div>}
        </form>

        <div className="ng-panel">
          <h2>生徒の覚え具合</h2>
          <p className="hint" style={{ margin: '4px 0 10px' }}>
            自分が出した単語を、生徒ごとに表示。「覚えた」は3回続けて正解した語。
          </p>
          {students === null && <p className="hint">読み込み中…</p>}
          {students && !students.length && <p className="hint">まだ単語を出した生徒はいません。</p>}
          {(students || []).map(st => {
            const known = st.words.filter(w => w.box >= 3).length
            const due = st.words.filter(w => w.box < 3 && w.due_on <= today).length
            const hard = st.words.filter(w => w.wrong >= 2).sort((a, b) => b.wrong - a.wrong)
            const pct = Math.round(known / st.words.length * 100)
            const isOpen = open === st.email
            return (
              <div key={st.email} style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>
                <button onClick={() => setOpen(isOpen ? null : st.email)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' }}>
                    <b style={{ color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{st.name || st.email}</b>
                    <span style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{ago(st.last)}</span>
                  </div>
                  <div style={{ height: 8, background: '#f1f5f9', borderRadius: 99, margin: '8px 0 6px', overflow: 'hidden' }}>
                    <div style={{ width: pct + '%', height: '100%', background: 'linear-gradient(90deg,#fb7185,#f472b6)' }} />
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                    {st.words.length}語中 {known}語 覚えた　・　復習待ち {due}語{hard.length ? `　・　苦手 ${hard.length}語` : ''}
                  </div>
                </button>
                {isOpen && (
                  <div style={{ marginTop: 10 }}>
                    {st.words.map(w => (
                      <div key={w.term} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', fontSize: 14, borderTop: '1px dashed var(--line)' }}>
                        <span style={{ minWidth: 0 }}><b style={{ fontFamily: 'var(--read)' }}>{w.term}</b>{w.reading ? `（${w.reading}）` : ''}　<span style={{ color: 'var(--muted)' }}>{w.meaning}</span></span>
                        <span style={{ whiteSpace: 'nowrap', fontWeight: 700, color: w.box >= 3 ? '#15803d' : w.wrong >= 2 ? '#e11d48' : 'var(--muted)' }}>
                          {w.box >= 3 ? '覚えた' : w.wrong >= 2 ? `苦手（${w.wrong}回ミス）` : w.seen ? '練習中' : 'まだ'}
                        </span>
                      </div>
                    ))}
                    <a className="ng-btn ghost" style={{ marginTop: 10 }} href={`/teach/words?email=${encodeURIComponent(st.email)}`}
                      onClick={e => { e.preventDefault(); setEmails(st.email); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>この生徒に単語を出す</a>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
