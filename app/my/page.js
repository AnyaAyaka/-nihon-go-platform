'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { dueCount } from '../../lib/review'
import { localDay } from '../../lib/vocab'
import { useRouter } from 'next/navigation'
import { isNativeApp } from '../../lib/native'
import Reminder from './Reminder'
import '../ng-ui.css'
import { markStudy, streakFrom } from '../../lib/study'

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
  const [days, setDays] = useState([])

  useEffect(() => { load(); setNative(isNativeApp()) }, [])

  // サーバー（ロンドン）との往復を減らすため、取れるものは全部いっぺんに取る。
  // 前回の内容をこの端末に覚えておき、開いた瞬間はそれを出して、裏で新しくする。
  function apply(d) {
    setDays(d.days); setDue(d.due); setWordsDue(d.wordsDue); setHistory(d.history)
    setCatalog(d.catalog); setMocks(d.mocks); setRows(d.rows); setLoading(false)
  }

  async function load() {
    const { data: { session } } = await supabase.auth.getSession()
    const user = session?.user
    // ログインしていなくても使える。読むのは無料、テストと復習はアカウントが要る
    if (!user) { setGuest(true); setLoading(false); return }

    const KEY = 'ng-today-' + user.id
    try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c) apply(c) } catch {}

    // 講師がとっておいてくれた単語があれば、先に自分のリストに移す
    const claim = fetch('/api/vocab/words', { headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => null)

    const classes = (async () => {
      // pick up any invitation sent to this address
      await supabase.from('class_students')
        .update({ user_id: user.id, status: 'active', joined_at: new Date().toISOString() })
        .eq('email', (user.email || '').toLowerCase())
        .is('user_id', null)
      const { data: mine } = await supabase.from('class_students')
        .select('class_id, classes(name, level)').eq('user_id', user.id).eq('status', 'active')
      const classIds = (mine || []).map(m => m.class_id)
      if (!classIds.length) return { mine: mine || [], asg: [] }
      const { data } = await supabase.from('assignments').select('*')
        .in('class_id', classIds).order('due_on', { nullsFirst: false })
      return { mine: mine || [], asg: data || [] }
    })()

    const [{ mine, asg }, { data: prog }, { data: sd }, due, { count: wd }, catList, mockList] = await Promise.all([
      classes,
      supabase.from('progress').select('*').eq('user_id', user.id),
      supabase.from('study_days').select('day').eq('user_id', user.id).gte('day', localDay(-120)),
      dueCount(user.id),
      claim.then(() => supabase.from('vocab_words').select('id', { count: 'exact', head: true }).eq('user_id', user.id).lte('due_on', localDay())),
      fetch('/data/stories-catalog.json').then(r => r.json()).catch(() => []),
      fetch('/data/mocks.json').then(r => r.json()).catch(() => []),
    ])

    const catalog = {}
    for (const s of catList) catalog[s.id] = { id: s.id, title: s.title, en: s.en, lv: s.lv, slug: s.slug }
    const mocks = {}
    for (const m of mockList) mocks[m.id] = m
    const history = (prog || []).slice().sort((a, b) => String(b.completed_at || '').localeCompare(String(a.completed_at || '')))
    const rows = asg.map(a => ({
      ...a,
      className: (mine.find(m => m.class_id === a.class_id)?.classes || {}).name,
      done: (prog || []).find(p => p.kind === a.kind && p.ref_id === a.ref_id)
    }))
    const d = { days: (sd || []).map(x => x.day), due, wordsDue: wd || 0, history, catalog, mocks, rows }
    apply(d)
    try {
      // 端末に覚えておくのは、表示に使う分だけ
      const used = new Set([...history.slice(0, 8), ...rows].map(x => x.ref_id))
      const small = { ...d, history: history.slice(0, 8), catalog: Object.fromEntries(Object.entries(catalog).filter(([k]) => used.has(k))) }
      localStorage.setItem(KEY, JSON.stringify(small))
    } catch {}
  }

  async function markRead(refId) {
    const { data: { user } } = await supabase.auth.getUser()
    markStudy()
    await supabase.from('progress').upsert({
      user_id: user.id, kind: 'story', ref_id: refId, completed_at: new Date().toISOString()
    }, { onConflict: 'user_id,kind,ref_id' })
    load()
  }

  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const todo = rows.filter(r => !r.done)
  const go = href => router.push(href)
  const streak = streakFrom(days)
  const studiedToday = days.includes(localDay())
  const week = (() => {
    const now = new Date(); const dow = (now.getDay() + 6) % 7   // 月曜はじまり
    return [0, 1, 2, 3, 4, 5, 6].map(i => {
      const day = localDay(i - dow)
      return { day, label: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i], on: days.includes(day), today: i === dow }
    })
  })()

  // 次にやることを1つだけ大きく出す
  const next = due > 0 ? { label: `Review ${due} ${due === 1 ? 'item' : 'items'}`, sub: 'Things you got wrong, back for another go.', href: '/my/review' }
    : wordsDue > 0 ? { label: `Practise ${wordsDue} ${wordsDue === 1 ? 'word' : 'words'}`, sub: 'A short quiz on the words that are due today.', href: '/my/words/practice' }
    : todo.length ? { label: 'Do your homework', sub: `${todo.length} ${todo.length === 1 ? 'thing' : 'things'} from your teacher.`, href: '#homework' }
    : { label: 'Read a story', sub: 'Short stories from N5 to N1, with audio for every sentence.', href: '/my/stories' }

  const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
  const ICON = {
    story: 'M5 4.5h9.5A2.5 2.5 0 0 1 17 7v13H7.5A2.5 2.5 0 0 1 5 17.5zM17 7h2v13M8.5 9h5M8.5 12.5h5',
    words: 'M4 6h11v12H4zM15 9h5v9h-5M7 10h5M7 13.5h3.5',
    review: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5',
    pen: 'M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3',
    test: 'M7 4h10v16H7zM9.5 8.5h5M9.5 12h5M9.5 15.5h3',
    chevron: 'M9 6l6 6-6 6',
  }
  const kindOf = r => r.kind === 'story_test' ? ['Mini test', 'test'] : r.kind === 'grammar_drill' ? ['Grammar', 'test']
    : r.kind === 'mock' ? ['Mock test', 'test'] : ['Read', 'story']

  const styles = (
    <style>{`
      .td{max-width:760px;margin:0 auto;padding:28px 18px 40px}
      .td svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
      .td-hi{font-size:14px;color:var(--muted);margin:0}
      .td-h1{font-size:28px;line-height:1.15;font-weight:800;color:var(--ink);margin:2px 0 18px;letter-spacing:-.01em}
      .td-hero{position:relative;overflow:hidden;border-radius:20px;padding:22px 20px;color:#fff;
        background:linear-gradient(135deg,#1e293b 0%,#334155 100%);box-shadow:0 12px 30px -12px rgba(15,23,42,.45)}
      .td-hero::after{content:"";position:absolute;right:-40px;top:-40px;width:170px;height:170px;border-radius:50%;
        background:radial-gradient(circle,rgba(251,113,133,.45),rgba(244,114,182,0) 70%)}
      .td-hero small{display:block;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#fda4af}
      .td-hero b{display:block;font-size:22px;line-height:1.25;margin:6px 0 4px}
      .td-hero p{margin:0 0 16px;color:#cbd5e1;font-size:14px;line-height:1.5;max-width:34ch}
      .td-hero .ng-btn{position:relative;z-index:1}
      .td-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0}
      .td-stat{background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px 12px 10px;text-align:left;cursor:pointer;
        font:inherit;color:inherit;min-height:44px}
      .td-stat strong{display:block;font-size:24px;font-weight:800;color:var(--ink);line-height:1.1}
      .td-stat span{display:block;margin-top:4px;font-size:12px;line-height:1.35;color:var(--muted)}
      .td-stat.hot strong{color:#e11d48}
      .td-sec{display:flex;justify-content:space-between;align-items:baseline;margin:28px 2px 12px;line-height:1.3}
      .td-sec h2{font-size:17px;font-weight:800;margin:0;color:var(--ink)}
      .td-sec a{font-size:13px;color:var(--muted);text-decoration:none}
      .td-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr;gap:12px}
      .td-card{margin-top:28px}
      .td-card + .td-card{margin-top:12px}
      .td .ng-panel{margin-bottom:0}
      .td-tile{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px;
        text-decoration:none;color:var(--ink);font-weight:700;font-size:15px;line-height:1.35;min-height:72px;cursor:pointer;font-family:inherit;text-align:left}
      .td-tile i{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;flex:none}
      .td-tile small{display:block;margin-top:2px;font-weight:500;font-size:12px;line-height:1.4;color:var(--muted)}
      .td-list{background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden}
      .td-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--line);text-decoration:none;color:var(--ink);
        width:100%;background:none;border-left:0;border-right:0;border-bottom:0;font:inherit;text-align:left;cursor:pointer;min-height:60px}
      .td-row:first-child{border-top:0}
      .td-row i{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:#f1f5f9;color:#334155;flex:none}
      .td-row .t{flex:1;min-width:0}
      .td-row .t b{display:block;font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .td-row .t span{font-size:12px;color:var(--muted)}
      .td-row .r{font-size:13px;font-weight:700;color:var(--muted);white-space:nowrap}
      .td-row .r.ok{color:#15803d}
      .td-row > svg{color:#cbd5e1;width:18px;height:18px}
      .td-stat.fire strong{color:#ea580c}
      .td-week{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 14px 12px;margin:0}
      .td-week-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:10px}
      .td-week-h b{font-size:15px;color:var(--ink)}.td-week-h span{font-size:12px;color:var(--muted);text-align:right}
      .td-week-row{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
      .td-day{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:var(--muted);font-weight:700}
      .td-day i{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#f1f5f9;border:2px solid transparent}
      .td-day.today i{border-color:#fda4af}
      .td-day.on i{background:linear-gradient(135deg,#fb7185,#f472b6);color:#fff}
      .td-day.on i svg{width:16px;height:16px;stroke:#fff;stroke-width:2.6}
      .td-day.today span{color:#e11d48}
      .c1{background:#ffe4e6;color:#e11d48}.c2{background:#e0f2fe;color:#0369a1}.c3{background:#fef3c7;color:#b45309}.c4{background:#ede9fe;color:#6d28d9}.c5{background:#dcfce7;color:#15803d}
    `}</style>
  )

  if (loading) return (
    <div className="ng">{styles}
      <div className="td" aria-busy="true">
        <p className="td-hi">&nbsp;</p><div className="td-h1" style={{ width: 160, height: 30, background: '#e2e8f0', borderRadius: 8 }} />
        <div className="td-hero" style={{ height: 150, opacity: .6 }} />
      </div>
    </div>
  )

  const Tiles = () => (
    <div className="td-grid">
      <button className="td-tile" onClick={() => go('/my/stories')}><i className="c1"><Icon d={ICON.story} /></i><span>Stories<small>N5 to N1, with audio</small></span></button>
      <button className="td-tile" onClick={() => go('/my/words')}><i className="c2"><Icon d={ICON.words} /></i><span>Words<small>{guest ? 'Your own word list' : wordsDue ? `${wordsDue} due today` : 'Your word list'}</small></span></button>
      <button className="td-tile" onClick={() => go('/my/review')}><i className="c3"><Icon d={ICON.review} /></i><span>Review<small>{guest ? 'What you got wrong' : due ? `${due} waiting` : 'All caught up'}</small></span></button>
      <a className="td-tile" href="/jlpt/purchase"><i className="c4"><Icon d={ICON.test} /></i><span>Mock tests<small>JLPT, with listening</small></span></a>
      <button className="td-tile" style={{ gridColumn: '1 / -1' }} onClick={() => go('/my/letters')}><i className="c5"><Icon d={ICON.pen} /></i><span>Kana and kanji<small>Handwriting, quiz and a stroke game</small></span></button>
    </div>
  )

  if (guest) return (
    <div className="ng">{styles}
      <div className="td">
        <p className="td-hi">{hello}</p>
        <h1 className="td-h1">Learn Japanese, a little every day</h1>
        <div className="td-hero">
          <small>Start here</small>
          <b>Read a short story</b>
          <p>199 graded stories from N5 to N1, with audio for every sentence. No account needed.</p>
          <button className="ng-btn" onClick={() => go('/my/stories')}>Pick a story</button>
        </div>
        <div className="td-sec"><h2>What you can do</h2></div>
        <Tiles />
        <div className="td-sec"><h2>Keep your progress</h2></div>
        <div className="td-list" style={{ padding: 16 }}>
          <p style={{ margin: '0 0 12px', color: 'var(--ink-2)', fontSize: 15 }}>
            A free account keeps your mini test scores, a review list of what you got wrong, and up to 25 of your own words as quizzes.
          </p>
          <div className="ng-cta">
            <a className="ng-btn" href="/auth?mode=signup&next=/my">Create a free account</a>
            <a className="ng-btn ghost" href="/auth?next=/my">Sign in</a>
          </div>
        </div>
        <Reminder />

        <a className="td-tile td-card" href="https://nihongo-world.com/lesson/" style={{ background: '#1e293b', color: '#fff', border: 0 }}>
          <i style={{ background: 'rgba(251,113,133,.18)', color: '#fda4af' }}><Icon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /></i>
          <span>Learn with a teacher<small style={{ color: '#cbd5e1' }}>Lessons online or in London and Manchester, all teachers raised in Japan</small></span>
        </a>
      </div>
    </div>
  )

  return (
    <div className="ng">{styles}
      <div className="td">
        <p className="td-hi">{hello}</p>
        <h1 className="td-h1">Your study today</h1>

        <div className="td-hero">
          <small>Up next</small>
          <b>{next.label}</b>
          <p>{next.sub}</p>
          {next.href.startsWith('#')
            ? <a className="ng-btn" href={next.href}>Start</a>
            : <button className="ng-btn" onClick={() => go(next.href)}>Start</button>}
        </div>

        <div className="td-stats">
          <button className={'td-stat' + (due ? ' hot' : '')} onClick={() => go('/my/review')}><strong>{due}</strong><span>to review</span></button>
          <button className={'td-stat' + (wordsDue ? ' hot' : '')} onClick={() => go('/my/words')}><strong>{wordsDue}</strong><span>words due</span></button>
          <button className={'td-stat' + (streak ? ' fire' : '')} onClick={() => document.getElementById('week')?.scrollIntoView({ behavior: 'smooth' })}><strong>{streak}</strong><span>{streak === 1 ? 'day in a row' : 'days in a row'}</span></button>
        </div>

        <div className="td-week" id="week">
          <div className="td-week-h"><b>This week</b><span>{studiedToday ? 'Done for today' : streak ? 'Study today to keep your streak' : 'Do one thing today to start a streak'}</span></div>
          <div className="td-week-row">
            {week.map(d => (
              <div key={d.day} className={'td-day' + (d.on ? ' on' : '') + (d.today ? ' today' : '')}>
                <i>{d.on ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" /></svg> : null}</i>
                <span>{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        {rows.length > 0 && (
          <>
            <div className="td-sec" id="homework"><h2>From your teacher</h2><span className="td-hi">{todo.length} to do</span></div>
            <div className="td-list">
              {rows.map(r => {
                const s = catalog[r.ref_id]
                const mk = mocks[r.ref_id]
                const href = (s ? `${STORIES_BASE}/${s.lv}/${s.slug}/` : `${STORIES_BASE}/`) + (native ? '?app=1' : '')
                const [kind, ic] = kindOf(r)
                const title = s ? s.title : (mk ? mk.title : (r.title || r.ref_id))
                const meta = [kind, r.className, r.due_on ? `due ${r.due_on}` : ''].filter(Boolean).join(' · ')
                const right = r.done ? <span className="r ok">{r.done.max_score ? `${r.done.score}/${r.done.max_score}` : 'Done'}</span> : <span className="r">Start</span>
                const inner = (<><i><Icon d={ICON[ic]} /></i><span className="t"><b>{title}</b><span>{meta}</span></span>{right}<Icon d={ICON.chevron} /></>)
                if (r.kind === 'mock') return <a key={r.id} className="td-row" href={mk?.path || '/jlpt/n3/'}>{inner}</a>
                if (r.kind === 'story_test') return <button key={r.id} className="td-row" onClick={() => go(`/my/test/${r.ref_id}`)}>{inner}</button>
                if (r.kind === 'grammar_drill') return <button key={r.id} className="td-row" onClick={() => go(`/my/drill/${r.ref_id}`)}>{inner}</button>
                return (
                  <a key={r.id} className="td-row" href={href} target={native ? undefined : '_blank'} rel="noopener"
                    onClick={() => { if (!r.done) markRead(r.ref_id) }}>{inner}</a>
                )
              })}
            </div>
          </>
        )}

        <div className="td-sec"><h2>Practise</h2></div>
        <Tiles />

        <Reminder />

        <a className="td-tile td-card" href="https://nihongo-world.com/lesson/" style={{ background: '#1e293b', color: '#fff', border: 0 }}>
          <i style={{ background: 'rgba(251,113,133,.18)', color: '#fda4af' }}><Icon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /></i>
          <span>Learn with a teacher<small style={{ color: '#cbd5e1' }}>Lessons online or in London and Manchester, all teachers raised in Japan</small></span>
        </a>

        {history.length > 0 && (
          <>
            <div className="td-sec" id="recent"><h2>Recent</h2><a href="/dashboard">Lessons and bookings</a></div>
            <div className="td-list">
              {history.slice(0, 8).map(h => {
                const kind = h.kind === 'story_test' ? 'Mini test' : h.kind === 'grammar_drill' ? 'Grammar practice' : h.kind === 'mock' ? 'Mock test' : 'Read'
                const good = h.max_score && h.score / h.max_score >= .8
                return (
                  <div key={h.kind + h.ref_id} className="td-row" style={{ cursor: 'default' }}>
                    <i><Icon d={h.kind === 'story' ? ICON.story : ICON.test} /></i>
                    <span className="t"><b>{catalog[h.ref_id]?.title || mocks[h.ref_id]?.title || h.ref_id}</b><span>{kind}</span></span>
                    <span className={'r' + (good ? ' ok' : '')}>{h.max_score ? `${h.score}/${h.max_score}` : 'Done'}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
        {history.length === 0 && rows.length === 0 && (
          <p className="td-hi" style={{ marginTop: 18 }}>Work your teacher sets appears here. You do not have to wait for it: pick a story and start.</p>
        )}
      </div>
    </div>
  )
}
