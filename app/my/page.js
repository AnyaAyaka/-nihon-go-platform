'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { dueCount } from '../../lib/review'
import { localDay } from '../../lib/vocab'
import { useRouter } from 'next/navigation'
import { isNativeApp } from '../../lib/native'
import Reminder from './Reminder'
import '../ng-ui.css'

const STORIES_BASE = 'https://nihongo-world.com/materials/stories'

export default function MyWorkPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState([])
  const [catalog, setCatalog] = useState({})
  const [due, setDue] = useState(0)
  const [wordsDue, setWordsDue] = useState(0)
  const [mocks, setMocks] = useState({})
  const [history, setHistory] = useState([])
  const [native, setNative] = useState(false)
  const [guest, setGuest] = useState(false)

  useEffect(() => { load(); setNative(isNativeApp()) }, [])

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    // ログインしていなくても使える。読むのは無料、テストと復習はアカウントが要る
    if (!user) { setGuest(true); setLoading(false); return }

    // pick up any invitation sent to this address
    await supabase.from('class_students')
      .update({ user_id: user.id, status: 'active', joined_at: new Date().toISOString() })
      .eq('email', (user.email || '').toLowerCase())
      .is('user_id', null)

    const { data: mine } = await supabase
      .from('class_students')
      .select('class_id, classes(name, level)')
      .eq('user_id', user.id)
      .eq('status', 'active')

    const classIds = (mine || []).map(m => m.class_id)
    let asg = []
    if (classIds.length) {
      const { data } = await supabase.from('assignments').select('*')
        .in('class_id', classIds).order('due_on', { nullsFirst: false })
      asg = data || []
    }
    const { data: prog } = await supabase.from('progress').select('*').eq('user_id', user.id)
    setDue(await dueCount(user.id))
    const { count: wd } = await supabase.from('vocab_words').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).lte('due_on', localDay())
    setWordsDue(wd || 0)
    setHistory((prog || []).slice().sort((a, b) =>
      String(b.completed_at || '').localeCompare(String(a.completed_at || ''))))

    const cat = {}
    for (const s of await (await fetch('/data/stories-catalog.json')).json()) cat[s.id] = s
    setCatalog(cat)

    const mk = {}
    for (const m of await (await fetch('/data/mocks.json')).json().catch(() => [])) mk[m.id] = m
    setMocks(mk)

    setRows(asg.map(a => ({
      ...a,
      className: ((mine || []).find(m => m.class_id === a.class_id)?.classes || {}).name,
      done: (prog || []).find(p => p.kind === a.kind && p.ref_id === a.ref_id)
    })))
    setLoading(false)
  }

  async function markRead(refId) {
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from('progress').upsert({
      user_id: user.id, kind: 'story', ref_id: refId, completed_at: new Date().toISOString()
    }, { onConflict: 'user_id,kind,ref_id' })
    load()
  }

  if (loading) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>

  if (guest) return (
    <div className="ng">
      <div className="ng-wrap ng-app">
        <div className="ng-bar">
          <h1 className="ng-title">Today<span>Your study</span></h1>
          <div className="ng-cta">
            <button className="ng-btn" onClick={() => router.push('/my/stories')}>Pick a story</button>
            <a className="ng-btn ghost" href="/auth?next=/my">Sign in</a>
          </div>
        </div>

        <div className="ng-panel">
          <h2>Start with a story</h2>
          <p className="hint" style={{ margin: '6px 0 14px' }}>
            199 short stories from N5 to N1, with audio for every sentence. Pick your level and start reading.
            No account needed.
          </p>
          <button className="ng-btn" onClick={() => router.push('/my/stories')}>Pick a story</button>
        </div>

        <div className="ng-panel">
          <h2>Keep your progress</h2>
          <p className="hint" style={{ margin: '6px 0 14px' }}>
            With a free account you can take the mini test after each story, keep a review list of what you got wrong,
            see everything you have read, and turn up to 25 of your own words into quizzes.
          </p>
          <div className="ng-cta">
            <a className="ng-btn" href="/auth?mode=signup&next=/my">Create a free account</a>
            <a className="ng-btn ghost" href="/auth?next=/my">Sign in</a>
          </div>
        </div>

        <Reminder />
      </div>
    </div>
  )

  return (
    <div className="ng">
      <div className="ng-wrap ng-app">
        <div className="ng-bar">
          <h1 className="ng-title">Today<span>Your study</span></h1>
          <div className="ng-cta">
            <button className="ng-btn" onClick={() => router.push('/my/stories')}>Pick a story</button>
            <button className="ng-btn ghost" onClick={() => router.push('/my/review')}>
              Review{due > 0 ? ` ${due}` : ''}
            </button>
            <button className="ng-btn ghost" onClick={() => router.push('/my/words')}>
              Words{wordsDue > 0 ? ` ${wordsDue}` : ''}
            </button>
            <a className="ng-btn ghost" href="/dashboard">Dashboard</a>
            <a className="ng-btn ghost" href="/account">Account</a>
          </div>
        </div>

        {due > 0 && (
          <div className="ng-msg" style={{ marginBottom: 18 }}>
            You have {due} {due === 1 ? 'thing' : 'things'} to review. It takes a few minutes.
          </div>
        )}

        {rows.length === 0 && (
          <div className="ng-panel">
            <h2>Nothing set yet</h2>
            <p className="hint" style={{ margin: '6px 0 14px' }}>
              Work your teacher sets appears here. You do not have to wait for it: pick a story and start.
              Anything you get wrong in a mini test is added to your review on its own.
            </p>
            <div className="ng-cta">
              <button className="ng-btn" onClick={() => router.push('/my/stories')}>Pick a story</button>
              {due > 0 && (
                <button className="ng-btn ghost" onClick={() => router.push('/my/review')}>Review {due}</button>
              )}
            </div>
          </div>
        )}

        <Reminder />

        {history.length > 0 && (
          <div className="ng-panel">
            <h2>What you have done</h2>
            <p className="hint" style={{ margin: '4px 0 12px' }}>Most recent first. {history.length} in total.</p>
            {history.slice(0, 12).map(h => (
              <div key={h.kind + h.ref_id} style={{ display: 'flex', justifyContent: 'space-between',
                gap: 12, flexWrap: 'wrap', padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                <span style={{ fontFamily: 'var(--read)', minWidth: 200 }}>
                  {catalog[h.ref_id]?.title || mocks[h.ref_id]?.title || h.ref_id}
                </span>
                <span className="ng-tag">
                  {h.kind === 'story_test' ? 'Mini test' : h.kind === 'grammar_drill' ? 'Grammar practice' : h.kind === 'mock' ? 'Mock test' : 'Read'}
                </span>
                <span className={h.max_score && h.score / h.max_score >= .8 ? 'ng-ok' : ''}>
                  {h.max_score ? `${h.score} / ${h.max_score}` : 'Done'}
                </span>
              </div>
            ))}
          </div>
        )}

        {rows.map(r => {
          const s = catalog[r.ref_id]
          const mk = mocks[r.ref_id]
          const href = s ? `${STORIES_BASE}/${s.lv}/${s.slug}/` : `${STORIES_BASE}/`
          return (
            <div className="ng-panel" key={r.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                <div>
                  <h2 style={{ fontFamily: 'var(--read)', fontSize: '1.25rem', margin: 0 }}>{s ? s.title : (mk ? mk.title : (r.title || r.ref_id))}</h2>
                  <p className="hint" style={{ margin: '4px 0 0' }}>
                    {s?.en}
                    {r.kind === 'story_test' ? ' · Mini test, 8 questions'
                      : r.kind === 'grammar_drill' ? ' · Grammar practice, 5 questions'
                      : r.kind === 'mock' ? ` · Mock test, ${(mocks[r.ref_id]?.questions) || ''} questions`
                      : ' · Read'}
                    {r.className ? `　${r.className}` : ''}
                    {r.due_on ? ` · due ${r.due_on}` : ''}
                  </p>
                </div>
                <div className="ng-cta">
                  {r.done && (
                    <span className="ng-ok">
                      {r.done.max_score ? `${r.done.score} / ${r.done.max_score}` : 'Done'}
                    </span>
                  )}
                  {r.kind === 'mock' ? (
                    <a className="ng-btn" href={mocks[r.ref_id]?.path || '/jlpt/n3/'}>
                      {r.done ? 'Again' : 'Start'}
                    </a>
                  ) : r.kind === 'story_test' ? (
                    <button className="ng-btn" onClick={() => router.push(`/my/test/${r.ref_id}`)}>
                      {r.done ? 'Again' : 'Start'}
                    </button>
                  ) : r.kind === 'grammar_drill' ? (
                    <button className="ng-btn" onClick={() => router.push(`/my/drill/${r.ref_id}`)}>
                      {r.done ? 'Again' : 'Start'}
                    </button>
                  ) : (
                    <>
                      {native
                        ? <a className="ng-btn" href={href}>Read</a>
                        : <a className="ng-btn" href={href} target="_blank" rel="noopener">Read</a>}
                      {!r.done && (
                        <button className="ng-btn ghost" onClick={() => markRead(r.ref_id)}>Read</button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
