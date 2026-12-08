'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { speak } from '../../../../lib/speak'
import '../../../ng-ui.css'

// ストーリーのページから単語を受け取って、自分の単語リストに入れる。
// 例：/my/words/add?w=温める|あたためる|to warm up&w=…&back=https://nihongo-world.com/materials/stories/…
function readParams() {
  const q = new URLSearchParams(window.location.search)
  const words = q.getAll('w').map(s => {
    const [term, reading, meaning] = s.split('|')
    return { term: (term || '').trim(), reading: (reading || '').trim(), meaning: (meaning || '').trim() }
  }).filter(w => w.term && w.meaning).slice(0, 60)
  let back = q.get('back') || ''
  try { const u = new URL(back); if (!/(^|\.)nihongo-world\.com$/.test(u.hostname)) back = '' } catch { back = '' }
  return { words, back, title: (q.get('from') || '').slice(0, 80) }
}

export default function AddWords() {
  const [p, setP] = useState(null)
  const [state, setState] = useState('loading')   // loading | ready | saving | done | error
  const [res, setRes] = useState(null)
  const [token, setToken] = useState(null)

  useEffect(() => { (async () => {
    const params = readParams(); setP(params)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      location.href = '/auth?mode=signup&next=' + encodeURIComponent(location.pathname + location.search)
      return
    }
    setToken(session.access_token)
    setState(params.words.length ? 'ready' : 'error')
  })() }, [])

  async function save() {
    setState('saving')
    const r = await fetch('/api/vocab/words', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ words: p.words }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setRes({ error: j.error || 'Could not add the words.' }); setState('error'); return }
    setRes(j); setState('done')
  }

  if (!p || state === 'loading') return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>

  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 640 }}>
        <div className="ng-bar"><h1 className="ng-title">Add to Words<span>{p.title || 'From a story'}</span></h1></div>

        {state === 'done' ? (
          <div className="ng-feature">
            <small>{res.added ? 'Added' : 'Nothing new'}</small>
            <b>{res.added ? `${res.added} ${res.added === 1 ? 'word' : 'words'} added to your list` : 'These words are already in your list'}</b>
            <p>
              {res.already ? `${res.already} already there. ` : ''}
              {res.over ? `${res.over} not added: you have used your ${res.limit} free words. ` : ''}
              They come back as short quizzes when it is time to review.
            </p>
            <div className="ng-cta">
              <a className="ng-btn" href="/my/words/practice">Practise now</a>
              {p.back && <a className="ng-btn ghost" href={p.back} style={{ background: '#fff' }}>Back to the story</a>}
            </div>
            {res.over > 0 && <p style={{ marginTop: 12 }}><a href="/pass" style={{ color: '#fda4af' }}>Get the Reader Pass for unlimited words</a></p>}
          </div>
        ) : (
          <>
            <div className="ng-panel">
              {p.words.map(w => (
                <div key={w.term} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontFamily: 'var(--read)', fontSize: 18 }}>{w.term}</b>
                    {w.reading && w.reading !== w.term ? <span style={{ color: 'var(--muted)' }}>（{w.reading}）</span> : null}
                    <span style={{ display: 'block', fontSize: 14, color: 'var(--ink-2)' }}>{w.meaning}</span>
                  </span>
                  <button className="ng-say" onClick={() => speak(w.reading || w.term)} aria-label={`Listen to ${w.term}`}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
                  </button>
                </div>
              ))}
              {state === 'error' && <div className="ng-msg" style={{ marginTop: 10 }}>{res?.error || 'No words to add.'}</div>}
            </div>
            <div className="ng-cta">
              <button className="ng-btn" disabled={state === 'saving' || !p.words.length} onClick={save}>
                {state === 'saving' ? 'Adding…' : `Add ${p.words.length} ${p.words.length === 1 ? 'word' : 'words'}`}
              </button>
              {p.back && <a className="ng-btn ghost" href={p.back}>Back to the story</a>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
