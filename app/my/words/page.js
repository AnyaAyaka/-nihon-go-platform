'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../../lib/supabase'
import { parseList, localDay } from '../../../lib/vocab'
import { useRouter } from 'next/navigation'
import '../../ng-ui.css'

// 自分の単語帳：講師が出した単語と、自分で足した単語。
// 自分で足すのは25語まで無料。そこから先は Reader Pass（レッスンの生徒は無料のまま）。
export default function WordsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [words, setWords] = useState([])
  const [use, setUse] = useState({ used: 0, limit: 25, unlimited: false })
  const [one, setOne] = useState({ term: '', reading: '', meaning: '' })
  const [bulk, setBulk] = useState('')
  const [bulkOpen, setBulkOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)   // { text, err, pass }

  useEffect(() => { load() }, [])

  async function token() {
    const { data: { session } } = await supabase.auth.getSession()
    return session
  }

  async function load() {
    const session = await token()
    if (!session?.user) { router.push('/auth?next=/my/words'); return }
    const [{ data }, res] = await Promise.all([
      supabase.from('vocab_words').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }),
      fetch('/api/vocab/words', { headers: { Authorization: `Bearer ${session.access_token}` } }),
    ])
    setWords(data || [])
    if (res.ok) setUse(await res.json())
    setLoading(false)
  }

  async function add(list) {
    if (!list.length) { setMsg({ text: 'Write the word and its meaning, one per line.', err: true }); return false }
    setBusy(true); setMsg(null)
    const session = await token()
    const res = await fetch('/api/vocab/words', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ words: list }),
    })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setMsg({ text: j.error || 'Could not add that. Try again.', err: true }); return false }
    const parts = []
    if (j.added) parts.push(`Added ${j.added} ${j.added === 1 ? 'word' : 'words'}.`)
    if (j.already) parts.push(`${j.already} ${j.already === 1 ? 'was' : 'were'} already in your list.`)
    if (j.over) parts.push(`${j.over} not added: your ${j.limit} free words are used up.`)
    setMsg({ text: parts.join(' '), err: !!j.over && !j.added, pass: !!j.over })
    await load()
    return true
  }

  async function addOne(e) {
    e.preventDefault()
    if (await add(one.term && one.meaning ? [one] : [])) setOne({ term: '', reading: '', meaning: '' })
  }

  async function addBulk(e) {
    e.preventDefault()
    if (await add(parseList(bulk))) setBulk('')
  }

  async function remove(id) {
    await supabase.from('vocab_words').delete().eq('id', id)
    load()
  }

  if (loading) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>

  const due = words.filter(w => w.due_on <= localDay()).length
  const mine = words.filter(w => w.source === 'self')
  const teacher = words.filter(w => w.source === 'teacher')
  const full = !use.unlimited && use.used >= use.limit

  const row = w => (
    <div key={w.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center',
      padding: '9px 0', borderTop: '1px solid var(--line)', flexWrap: 'wrap' }}>
      <span style={{ fontFamily: 'var(--read)', fontSize: '1.1rem', minWidth: 120 }}>
        {w.term}{w.reading ? <span className="hint" style={{ fontSize: '.85rem' }}>　{w.reading}</span> : null}
      </span>
      <span style={{ flex: 1, minWidth: 140 }}>{w.meaning}</span>
      <span className="ng-tag">{w.box >= 3 ? 'Known' : w.due_on <= localDay() ? 'Due' : `Next ${w.due_on}`}</span>
      {w.source === 'self' && <button className="ng-mini" onClick={() => remove(w.id)} aria-label={`Delete ${w.term}`}>Delete</button>}
    </div>
  )

  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 720 }}>
        <div className="ng-bar">
          <h1 className="ng-title">Words<span>{words.length} in your list</span></h1>
          <div className="ng-cta">
            <button className="ng-btn" disabled={!words.length} onClick={() => router.push('/my/words/practice')}>
              {due ? `Practise ${due}` : 'Practise'}
            </button>
            <button className="ng-btn ghost" onClick={() => router.push('/my')}>Today</button>
          </div>
        </div>

        {due > 0 && (
          <div className="ng-msg" style={{ marginBottom: 18 }}>
            {due} {due === 1 ? 'word is' : 'words are'} ready to practise. It takes a few minutes.
          </div>
        )}

        <form className="ng-panel" onSubmit={addOne}>
          <h2>Add your own words</h2>
          <p className="hint" style={{ margin: '4px 0 12px' }}>
            {use.unlimited
              ? 'Add as many as you like. Each one turns into quiz questions and comes back when it is time to review.'
              : `${use.used} of ${use.limit} free words used. Each one turns into quiz questions and comes back when it is time to review.`}
          </p>

          {full ? (
            <div className="ng-msg">
              Your {use.limit} free words are used up. With the Reader Pass you can add as many as you like.
              Lesson students at Nihon GO! get this free.
              <div style={{ marginTop: 10 }}><a className="ng-btn" href="/pass">See the Reader Pass</a></div>
            </div>
          ) : !bulkOpen ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                <input className="ng-input" placeholder="Word, e.g. 温める" value={one.term} aria-label="Word"
                  onChange={e => setOne(o => ({ ...o, term: e.target.value }))} />
                <input className="ng-input" placeholder="Reading (optional)" value={one.reading} aria-label="Reading"
                  onChange={e => setOne(o => ({ ...o, reading: e.target.value }))} />
                <input className="ng-input" placeholder="Meaning, e.g. to warm up" value={one.meaning} aria-label="Meaning"
                  onChange={e => setOne(o => ({ ...o, meaning: e.target.value }))} />
              </div>
              <div className="ng-cta" style={{ marginTop: 10 }}>
                <button className="ng-btn" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
                <button type="button" className="ng-btn ghost" onClick={() => setBulkOpen(true)}>Paste a list</button>
              </div>
            </>
          ) : (
            <>
              <textarea className="ng-textarea" rows={7} value={bulk} onChange={e => setBulk(e.target.value)}
                aria-label="Word list"
                placeholder={'One word per line:\n温める, あたためる, to warm up\n切る, きる, to cut\n夕食, dinner'} />
              <div className="ng-cta" style={{ marginTop: 10 }}>
                <button className="ng-btn" disabled={busy}>{busy ? 'Adding…' : `Add ${parseList(bulk).length || ''}`}</button>
                <button type="button" className="ng-btn ghost" onClick={() => setBulkOpen(false)}>One at a time</button>
              </div>
            </>
          )}

          {msg && (
            <div className={'ng-msg' + (msg.err ? ' ng-err' : '')} style={{ marginTop: 12 }}>
              {msg.text}{msg.pass && <> <a href="/pass">See the Reader Pass</a></>}
            </div>
          )}
        </form>

        {teacher.length > 0 && (
          <div className="ng-panel">
            <h2>From your teacher</h2>
            <p className="hint" style={{ margin: '4px 0 8px' }}>Words set after your lessons. These do not count towards your free words.</p>
            {teacher.map(row)}
          </div>
        )}

        {mine.length > 0 && (
          <div className="ng-panel">
            <h2>Your words</h2>
            {mine.map(row)}
          </div>
        )}

        {!words.length && (
          <div className="ng-panel">
            <h2>No words yet</h2>
            <p className="hint" style={{ margin: '6px 0 0' }}>
              Add a few words above, or wait for your teacher to set some after your lesson.
              Three or more words make the best quiz.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
