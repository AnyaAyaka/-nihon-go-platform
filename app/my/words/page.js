'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../../lib/supabase'
import { parseList, localDay } from '../../../lib/vocab'
import { useRouter } from 'next/navigation'
import KanjiStrokes, { kanjiIn } from '../../components/KanjiStrokes'
import '../../ng-ui.css'
import { speak } from '../../../lib/speak'
import { canWrite } from './WriteWord'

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
  const [open, setOpen] = useState(null)  // 書き順を開いている語
  const [found, setFound] = useState(null) // 写真から拾った語 [{term, reading, meaning, on}]
  const [ai, setAi] = useState('')         // 'fill' | 'photo' | ''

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
    let u = res.ok ? await res.json() : null
    let list = data || []
    if (u?.claimed) {
      // 講師がとっておいてくれた単語が今入った
      const { data: again } = await supabase.from('vocab_words').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false })
      list = again || list
    }
    setWords(list)
    if (u) setUse(u)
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
    setMsg({ text: parts.join(' '), err: !!j.over && !j.added, pass: !!j.over, added: j.added || 0 })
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

  async function suggest(payload) {
    const session = await token()
    const res = await fetch('/api/vocab/suggest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(payload),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setMsg({ text: j.error || 'Could not do that. Try again.', err: true }); return null }
    return j.words || []
  }

  // 単語だけ入れて「Fill in」：読みと意味をAIが入れる
  async function fill() {
    if (!one.term.trim()) return
    setAi('fill'); setMsg(null)
    const w = await suggest({ terms: [one.term.trim()] })
    setAi('')
    if (w && w[0]) setOne(o => ({ term: o.term, reading: o.reading || w[0].reading, meaning: o.meaning || w[0].meaning }))
  }

  // 写真を小さくしてから送る（長い辺 1600px の JPEG）
  function shrink(file) {
    return new Promise((ok, ng) => {
      const img = new Image()
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        URL.revokeObjectURL(img.src)
        ok(c.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = ng
      img.src = URL.createObjectURL(file)
    })
  }

  async function photo(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    setAi('photo'); setMsg(null); setFound(null)
    try {
      const w = await suggest({ image: await shrink(file) })
      if (w) setFound(w.map(x => ({ ...x, on: true })))
      if (w && !w.length) setMsg({ text: 'No words found in that photo. Try a closer, brighter shot.', err: true })
    } catch (err) {
      setMsg({ text: 'Could not open that photo.', err: true })
    }
    setAi('')
  }

  async function addFound() {
    const pick = (found || []).filter(w => w.on)
    if (await add(pick)) setFound(null)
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
    <div key={w.id} style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--ink)' }}>
            {w.term}
            <button className="ng-say" onClick={() => speak(w)} aria-label={`Listen to ${w.term}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
            </button>
            {w.reading ? <span style={{ fontSize: '.85rem', fontWeight: 400, color: 'var(--muted)', marginLeft: 8 }}>{w.reading}</span> : null}
          </div>
          <div style={{ color: 'var(--ink-2)' }}>{w.meaning}</div>
        </div>
        <span className="ng-tag" style={{ flex: 'none', marginTop: 4 }}>{w.box >= 3 ? 'Known' : w.due_on <= localDay() ? 'Due' : `Next ${w.due_on}`}</span>
      </div>
      <div style={{ display: 'flex', gap: 4, marginTop: 2, marginLeft: -8 }}>
        {kanjiIn(w.term).length > 0 && (
          <button className="ng-mini" onClick={() => setOpen(o => o === w.id ? null : w.id)}>{open === w.id ? 'Close strokes' : 'Stroke order'}</button>
        )}
        {canWrite(w) && <button className="ng-mini" onClick={() => router.push('/my/words/write?id=' + w.id)} aria-label={`Write ${w.term} by hand`}>Write it</button>}
        {w.source === 'self' && <button className="ng-mini" style={{ color: 'var(--muted)' }} onClick={() => remove(w.id)} aria-label={`Delete ${w.term}`}>Delete</button>}
      </div>
      {open === w.id && <KanjiStrokes text={w.term} />}
    </div>
  )

  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 720 }}>
        <div className="ng-bar">
          <h1 className="ng-title">Words<span>{words.length} in your list</span></h1>
          <button className="ng-btn ghost ng-tabnav" onClick={() => router.push('/my')}>Today</button>
        </div>

        {words.length > 0 && (
          <div className="ng-feature">
            <small>{due ? 'Due today' : 'Extra practice'}</small>
            <b>{due ? `${due} ${due === 1 ? 'word' : 'words'} to practise` : 'All caught up'}</b>
            <p>{due ? 'A short quiz. It takes a few minutes.' : 'Nothing is due today. You can still practise.'}</p>
            <div className="ng-cta" style={{ position: 'relative', zIndex: 1 }}>
            <button className="ng-btn" onClick={() => router.push('/my/words/practice')}>Start practice</button>
            {words.some(canWrite) && (
              <button className="ng-btn ghost" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.45)' }}
                onClick={() => router.push('/my/words/write')}>Write by hand</button>
            )}
            </div>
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 8 }}>
                <input className="ng-input" style={{ minWidth: 0, width: '100%' }} placeholder="Word, e.g. 温める" value={one.term} aria-label="Word"
                  onChange={e => setOne(o => ({ ...o, term: e.target.value }))} />
                <input className="ng-input" style={{ minWidth: 0, width: '100%' }} placeholder="Reading (optional)" value={one.reading} aria-label="Reading"
                  onChange={e => setOne(o => ({ ...o, reading: e.target.value }))} />
                <input className="ng-input" style={{ minWidth: 0, width: '100%' }} placeholder="Meaning, e.g. to warm up" value={one.meaning} aria-label="Meaning"
                  onChange={e => setOne(o => ({ ...o, meaning: e.target.value }))} />
              </div>
              <div className="ng-cta" style={{ marginTop: 10 }}>
                <button className="ng-btn" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
                {one.term.trim() && !one.meaning.trim() && (
                  <button type="button" className="ng-btn ghost" onClick={fill} disabled={!!ai}>
                    {ai === 'fill' ? 'Looking up…' : 'Fill in reading and meaning'}
                  </button>
                )}
                <label className="ng-btn ghost" style={{ cursor: 'pointer', position: 'relative', overflow: 'hidden', background: 'transparent', color: 'var(--ink)' }}>
                  {ai === 'photo' ? 'Reading the photo…' : 'From a photo'}
                  <input type="file" accept="image/*" onChange={photo} disabled={!!ai}
                    style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
                </label>
                <button type="button" className="ng-btn ghost" onClick={() => setBulkOpen(true)}>Paste a list</button>
              </div>
            </>
          ) : (
            <>
              <textarea className="ng-textarea" style={{ width: '100%' }} rows={7} value={bulk} onChange={e => setBulk(e.target.value)}
                aria-label="Word list"
                placeholder={'One word per line:\n温める, あたためる, to warm up\n切る, きる, to cut\n夕食, dinner'} />
              <div className="ng-cta" style={{ marginTop: 10 }}>
                <button className="ng-btn" disabled={busy}>{busy ? 'Adding…' : `Add ${parseList(bulk).length || ''}`}</button>
                <button type="button" className="ng-btn ghost" onClick={() => setBulkOpen(false)}>One at a time</button>
              </div>
            </>
          )}

          {found && found.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p className="hint" style={{ margin: '0 0 6px' }}>
                Found {found.length}. Untick any you do not want, fix anything that looks wrong, then add.
              </p>
              {found.map((w, i) => {
                const set = (k, v) => setFound(f => f.map((x, j) => j === i ? { ...x, [k]: v } : x))
                return (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '28px minmax(0,1fr) minmax(0,1fr) minmax(0,1.4fr)',
                    gap: 6, alignItems: 'center', padding: '4px 0', borderTop: '1px solid var(--line)', opacity: w.on ? 1 : .45 }}>
                    <input type="checkbox" checked={w.on} onChange={e => set('on', e.target.checked)} aria-label={`Keep ${w.term}`} />
                    <input className="ng-input" style={{ minWidth: 0 }} value={w.term} onChange={e => set('term', e.target.value)} aria-label="Word" />
                    <input className="ng-input" style={{ minWidth: 0 }} value={w.reading} onChange={e => set('reading', e.target.value)} aria-label="Reading" />
                    <input className="ng-input" style={{ minWidth: 0 }} value={w.meaning} onChange={e => set('meaning', e.target.value)} aria-label="Meaning" />
                  </div>
                )
              })}
              <div className="ng-cta" style={{ marginTop: 10 }}>
                <button type="button" className="ng-btn" onClick={addFound} disabled={busy || !found.some(w => w.on)}>
                  Add {found.filter(w => w.on).length}
                </button>
                <button type="button" className="ng-btn ghost" onClick={() => setFound(null)}>Cancel</button>
              </div>
            </div>
          )}

          {msg && (
            <div className={'ng-msg' + (msg.err ? ' ng-err' : '')} style={{ marginTop: 12 }}>
              {msg.text}{msg.pass && <> <a href="/pass">See the Reader Pass</a></>}
              {msg.added > 0 && (
                <div style={{ marginTop: 10 }}>
                  <button type="button" className="ng-btn" onClick={() => router.push('/my/words/practice')}>Practise them now</button>
                </div>
              )}
            </div>
          )}
        </form>

        {teacher.length > 0 && (
          <div className="ng-panel">
            <h2>From your teacher</h2>
            <p className="hint" style={{ margin: '4px 0 8px' }}>Words set after your lessons. These do not count towards your free words.</p>
            {teacher.some(canWrite) && (
              <button className="ng-btn ghost" style={{ margin: '4px 0 12px' }} onClick={() => router.push('/my/words/write?from=teacher')}>Write these by hand</button>
            )}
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

        <p className="hint" style={{ margin: '20px 2px 0' }}>
          New to Japanese? <a href="/my/letters">Practise hiragana, katakana and N5 kanji</a>
        </p>
      </div>
    </div>
  )
}
