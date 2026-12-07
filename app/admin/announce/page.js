'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import '../../ng-ui.css'

// 生徒へのお知らせメール。まず自分に試しに送り、確認してから全員に送る。
const KEY = 'app-launch-2026-12'
const SUBJECT = 'Your free Nihon GO! World study app is ready'
const TEXT = `Dear students,

Thank you for studying with Nihon GO! London.

We are pleased to let you know that our new study app, Nihon GO! World, is now open, and it is free for all Nihon GO! London students.

What you can do:

• Words: after your lesson, your teacher can send you the new words. They turn into short quizzes and come back when it is time to review them.
• Your own words: add any words you want to learn. You can also take a photo of your notes or textbook, and the app fills in the reading and meaning for you.
• Kanji: see the stroke order of every kanji in your word list.
• Stories: 199 short graded stories from N5 to N1, with audio for every sentence and a mini test after each one.
• Review: anything you get wrong comes back later so you can try again.

How to start:

1. Open app.nihongo-world.com/my on your phone or computer.
2. Sign in with the same email address you use to book your lessons.
3. Tap "Words" or "Stories" and begin.

On your phone, you can add the page to your home screen so it opens like an app. The Android app on Google Play is coming soon, and we will let you know when it is available.

If you have any questions, please reply to this email.

We hope it helps you between lessons.

Kind regards,
Nihon GO! London`

export default function Announce() {
  const [token, setToken] = useState(null)
  const [info, setInfo] = useState(null)
  const [subject, setSubject] = useState(SUBJECT)
  const [text, setText] = useState(TEXT)
  const [tested, setTested] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [show, setShow] = useState(false)

  useEffect(() => { (async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { location.href = '/auth?next=/admin/announce'; return }
    setToken(session.access_token)
    load(session.access_token)
  })() }, [])

  async function load(t = token) {
    const r = await fetch(`/api/admin/announce?key=${KEY}`, { headers: { Authorization: `Bearer ${t}` } })
    setInfo(r.ok ? await r.json() : { error: (await r.json().catch(() => ({}))).error || 'error' })
  }

  async function go(mode) {
    if (mode === 'all' && !confirm(`Send this email to ${info.waiting} people now? This cannot be undone.`)) return
    setBusy(true); setMsg('')
    const r = await fetch('/api/admin/announce', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: KEY, subject, text, mode }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (mode === 'test') { setTested(!!j.ok); setMsg(j.ok ? `テスト送信しました（${j.to}）。受信箱を確認してください。` : `送れませんでした：${j.why || j.error}`) }
    else { setMsg(j.ok ? `${j.sent}人に送りました。` : `${j.sent}人に送信。失敗：${(j.failed || []).length}人`); load() }
  }

  if (!info) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>
  if (info.error) return <div className="ng"><div className="ng-wrap ng-app"><div className="ng-msg">このページは管理者だけが使えます。</div></div></div>

  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 760 }}>
        <div className="ng-bar"><h1 className="ng-title">お知らせメール<span>生徒への一斉送信</span></h1></div>

        <div className="ng-panel">
          <h2>送り先</h2>
          <p className="hint" style={{ margin: '4px 0 8px' }}>
            今レッスンを受けている生徒と無料リストの人、{info.total} 人のうち、まだ送っていない人：<b>{info.waiting} 人</b>。一度送った人には二度送りません。
          </p>
          <button className="ng-mini" onClick={() => setShow(s => !s)}>{show ? '閉じる' : '一覧を見る'}</button>
          {show && <div style={{ marginTop: 8, fontSize: 13, color: 'var(--ink-2)', columns: '2 220px' }}>{info.emails.map(e => <div key={e}>{e}</div>)}</div>}
        </div>

        <div className="ng-panel">
          <h2>本文</h2>
          <input className="ng-input" style={{ width: '100%', margin: '8px 0' }} value={subject} onChange={e => { setSubject(e.target.value); setTested(false) }} aria-label="Subject" />
          <textarea className="ng-textarea" style={{ width: '100%' }} rows={18} value={text} onChange={e => { setText(e.target.value); setTested(false) }} aria-label="Message" />
        </div>

        {msg && <div className="ng-msg" style={{ marginBottom: 14 }}>{msg}</div>}
        <div className="ng-cta">
          <button className="ng-btn ghost" disabled={busy} onClick={() => go('test')}>1. 自分にテスト送信</button>
          <button className="ng-btn" disabled={busy || !tested || !info.waiting} onClick={() => go('all')}>
            2. {info.waiting} 人に送る
          </button>
        </div>
        {!tested && <p className="hint" style={{ marginTop: 8 }}>テスト送信をしてから、全員に送れるようになります。</p>}
      </div>
    </div>
  )
}
