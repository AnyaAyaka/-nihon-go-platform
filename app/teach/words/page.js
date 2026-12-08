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
    if (j.missing?.length) text += `　まだアカウントがない人（${j.missing.join(', ')}）には、単語をとっておいて登録の案内を送りました。登録すると単語リストに入ります。`
    if (!j.students && j.invited) text = `${j.words}語をとっておいて、登録の案内を送りました（${j.missing.join(', ')}）。登録すると単語リストに入ります。`
    setMsg({ err: !j.students && !j.invited, text })
    if (j.students) setList('')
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
      </div>
    </div>
  )
}
