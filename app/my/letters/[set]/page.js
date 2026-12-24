'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { getSet, choices, shuffle, record } from '../../../../lib/letters'
import { strokesOf } from '../../../../lib/strokes'
import { speak } from '../../../../lib/speak'
import WritePad from '../WritePad'
import '../../../ng-ui.css'
import '../letters.css'

const Say = ({ it, big }) => (
  <button className={'ng-say' + (big ? ' big' : '')} style={big ? { margin: '16px auto 8px' } : null} onClick={() => speak(it.say)} aria-label="Listen">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
    {big ? 'Play again' : null}
  </button>
)

export default function SetPage() {
  const router = useRouter(), { set: id } = useParams()
  const [set, setSet] = useState(undefined)
  const [mode, setMode] = useState(null)   // null | quiz | game | write
  const [run, setRun] = useState(0)
  const [only, setOnly] = useState(null)   // まちがえた字だけもう一度
  useEffect(() => { setSet(getSet(id)) }, [id])

  if (set === undefined) return <div className="ng"><div className="ng-wrap ng-app">Loading…</div></div>
  if (!set || !set.items.length) return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 560 }}><div className="ng-panel">
      <p style={{ margin: '0 0 14px' }}>Nothing to practise here right now.</p>
      <button className="ng-btn" onClick={() => router.push('/my/letters')}>All letters</button>
    </div></div></div>
  )

  const start = (m, list) => { setOnly(list || null); setMode(m); setRun(r => r + 1); window.scrollTo(0, 0) }
  const Body = { quiz: Quiz, game: Game, write: Write }[mode]
  const cur = only ? { ...set, items: only } : set
  return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 560 }}>
      <div className="ng-bar">
        <h1 className="ng-title">{{ quiz: 'Quiz', game: 'Guess it early', write: 'Write' }[mode] || set.name || set.title}<span>{mode ? set.name || set.title : set.group}</span></h1>
        <button className="ng-btn ghost" onClick={() => mode ? setMode(null) : router.push('/my/letters')}>{mode ? 'Stop' : 'Back'}</button>
      </div>
      {mode ? <Body key={run} set={cur} start={start} stop={() => setMode(null)} /> : (
        <>
          <div className="ng-chars">
            {set.items.map(it => <button key={it.ch} onClick={() => speak(it.say)} aria-label={`${it.ch}, ${it.label}. Listen`}>{it.ch}<small>{it.label}</small></button>)}
          </div>
          <div className="ng-modes">
            <button className="ng-mode" onClick={() => start('quiz')}><i>1</i><span><b>Quiz</b><small>Read it, then hear it and find it.</small></span></button>
            <button className="ng-mode" onClick={() => start('game')}><i>2</i><span><b>Guess it early</b><small>A character is drawn one stroke at a time. The sooner you know it, the more you score.</small></span></button>
            <button className="ng-mode" onClick={() => start('write')}><i>3</i><span><b>Write</b><small>Trace it once, then write it from memory.</small></span></button>
          </div>
        </>
      )}
    </div></div>
  )
}

function Done({ head, note, missed, mode, start, stop }) {
  const next = { quiz: ['game', 'Next: Guess it early'], game: ['write', 'Next: Write'] }[mode]
  return (
    <div className="ng-panel">
      <p style={{ fontSize: '1.7rem', fontWeight: 800, margin: 0, color: 'var(--ink)' }}>{head}</p>
      <p className="hint" style={{ margin: '6px 0 16px' }}>{note}</p>
      {missed.length > 0 && <p style={{ fontFamily: 'var(--read)', fontSize: '1.7rem', margin: '0 0 14px' }}>{missed.map(x => x.ch).join('　')}</p>}
      <div className="ng-cta">
        {missed.length > 0 && <button className="ng-btn" onClick={() => start(mode, missed)}>Practise these again</button>}
        {next && <button className={'ng-btn' + (missed.length ? ' ghost' : '')} onClick={() => start(next[0])}>{next[1]}</button>}
        <button className="ng-btn ghost" onClick={stop}>Finish</button>
      </div>
    </div>
  )
}

// ---- クイズ：字→読み（漢字は意味）を全部、そのあと 音→字 を全部 ----
function Quiz({ set, start, stop }) {
  const [qs, setQs] = useState(() => ['read', 'hear'].flatMap(kind => shuffle(set.items).map(it => ({ kind, it, o: choices(it, set) }))))
  const [at, setAt] = useState(0), [pick, setPick] = useState(null)
  const wrong = useRef(new Set())
  const q = qs[at]
  if (!q) {
    const missed = set.items.filter(i => wrong.current.has(i.ch))
    return <Done head={`${set.items.length - missed.length} of ${set.items.length} right first time`} missed={missed} mode="quiz" start={start} stop={stop}
      note={missed.length ? 'The ones you missed come back tomorrow.' : 'They come back later, with a longer gap each time.'} />
  }
  function answer(x) {
    if (pick) return
    setPick(x)
    const right = x.ch === q.it.ch
    if (!right) {
      wrong.current.add(q.it.ch)
      setQs(l => [...l, { ...q, o: shuffle(q.o), again: true }])
      record(q.it.ch, false)
    } else if (q.kind === 'hear' && !wrong.current.has(q.it.ch)) record(q.it.ch, true)
    if (q.kind === 'read') speak(q.it.say)
  }
  function next() {
    const n = qs[at + 1]
    if (n?.kind === 'hear') speak(n.it.say)
    setPick(null); setAt(at + 1)
  }
  return (
    <div className="ng-panel">
      <div className="ng-tag">{at + 1} / {qs.length}{q.again ? ' · once more' : ''}</div>
      {q.kind === 'read' ? <p className="ng-ask">{q.it.ch}</p> : <div style={{ display: 'grid' }}><Say it={q.it} big /></div>}
      <div className={'ng-opts' + (q.kind === 'hear' ? ' big' : '')}>
        {q.o.map(x => (
          <button key={x.ch} disabled={!!pick} onClick={() => answer(x)}
            className={pick ? (x.ch === q.it.ch ? 'ok' : x.ch === pick.ch ? 'no' : '') : ''}>{q.kind === 'read' ? x.label : x.ch}</button>
        ))}
      </div>
      {pick && (
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span><strong style={{ color: pick.ch === q.it.ch ? '#15803d' : 'var(--shu-dark)' }}>{pick.ch === q.it.ch ? '○ ' : '✕ '}</strong>
            <span style={{ fontFamily: 'var(--read)', fontSize: '1.3rem' }}>{q.it.ch}</span>　{q.it.say !== q.it.ch ? q.it.say + '　' : ''}{q.it.label}</span>
          <button className="ng-btn" autoFocus onClick={next}>Next</button>
        </div>
      )}
    </div>
  )
}

// ---- ゲーム：一画ずつ出てくる字を、早く当てるほど高得点 ----
const ROUNDS = 8
function Game({ set, start, stop }) {
  const [rounds] = useState(() => { let l = []; while (l.length < ROUNDS) l = l.concat(shuffle(set.items)); return l.slice(0, ROUNDS).map(it => ({ it, o: choices(it, set) })) })
  const [at, setAt] = useState(0), [paths, setPaths] = useState(null), [n, setN] = useState(0), [pick, setPick] = useState(null), [score, setScore] = useState(0), [gain, setGain] = useState(0)
  const wrong = useRef(new Set())
  const r = rounds[at]
  useEffect(() => { if (!r) return; let on = true; setPaths(null); setN(0); strokesOf(r.it.ch).then(p => { if (on) { setPaths(p); setN(1) } }); return () => { on = false } }, [at])
  // 画数が多い字は少し速く出す。どの字もだいたい7秒以内に出そろう
  useEffect(() => {
    if (!paths || pick || n >= paths.length) return
    const t = setTimeout(() => setN(n + 1), Math.min(1500, 7000 / paths.length)); return () => clearTimeout(t)
  }, [paths, n, pick])
  if (!r) return <Done head={`${score} points`} note={`Out of ${ROUNDS * 100}. Early answers are worth more.`} missed={set.items.filter(i => wrong.current.has(i.ch))} mode="game" start={start} stop={stop} />

  function answer(x) {
    if (pick || !paths) return
    setPick(x); setN(paths.length); speak(r.it.say)
    if (x.ch !== r.it.ch) { wrong.current.add(r.it.ch); setGain(0); return }
    const g = paths.length < 2 ? 100 : Math.round(100 - 70 * (n - 1) / (paths.length - 1))
    setGain(g); setScore(s => s + g)
  }
  return (
    <div className="ng-panel">
      <div className="ng-score"><span>{at + 1} / {ROUNDS}</span><span>{score} points</span></div>
      <svg viewBox="0 0 109 109" className="ng-pad" style={{ maxWidth: 230, cursor: 'default' }} role="img" aria-label="A character being drawn">
        <path d="M54.5 0V109M0 54.5H109" stroke="#e2e8f0" strokeWidth=".6" strokeDasharray="2.5 2.5" />
        {(paths || []).slice(0, n).map((d, i) => <path key={at + '-' + i} d={d} pathLength="1" className="ng-draw" stroke="#1e293b" strokeWidth="4.2" />)}
      </svg>
      <div className="ng-opts">
        {r.o.map(x => <button key={x.ch} disabled={!!pick} onClick={() => answer(x)} className={pick ? (x.ch === r.it.ch ? 'ok' : x.ch === pick.ch ? 'no' : '') : ''}>{x.label}</button>)}
      </div>
      {pick && (
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ color: gain ? '#15803d' : 'var(--shu-dark)' }}>{gain ? `+${gain}` : `It was ${r.it.label}`}</strong>
          <button className="ng-btn" autoFocus onClick={() => { setPick(null); setPaths(null); setN(0); setAt(at + 1) }}>Next</button>
        </div>
      )}
    </div>
  )
}

// ---- 書く：なぞる → お手本なしで書く ----
function Write({ set, start, stop }) {
  const [at, setAt] = useState(0), [mode, setMode] = useState('trace'), [done, setDone] = useState(null), [take, setTake] = useState(0)
  const wrong = useRef(new Set())
  const it = set.items[at]
  useEffect(() => { if (it && at > 0) speak(it.say) }, [at])
  if (!it) {
    const missed = set.items.filter(i => wrong.current.has(i.ch))
    return <Done head={`${set.items.length - missed.length} of ${set.items.length} from memory`} missed={missed} mode="write" start={start} stop={stop}
      note={missed.length ? 'These needed some help. They come back tomorrow.' : 'All written without help.'} />
  }
  function finish(miss) {
    setDone({ miss })
    if (mode !== 'memory') return
    const right = miss < 2
    if (!right) wrong.current.add(it.ch)
    record(it.ch, right)
  }
  const again = () => { setDone(null); setTake(t => t + 1) }
  const next = () => { setDone(null); setTake(t => t + 1); if (mode === 'trace') setMode('memory'); else { setMode('trace'); setAt(at + 1) } }
  return (
    <div className="ng-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="ng-tag">{at + 1} / {set.items.length} · {mode === 'trace' ? 'Trace' : 'From memory'}</span><Say it={it} />
      </div>
      <p className="ng-ask text" style={{ margin: '8px 0 0' }}>{it.label}{it.say !== it.ch && <span style={{ fontWeight: 400, fontSize: 18, marginLeft: 10, color: 'var(--muted)' }}>{it.say}</span>}</p>
      <WritePad key={it.ch + mode + take} ch={it.ch} mode={mode} onDone={finish} />
      <div style={{ minHeight: 50, display: 'flex', gap: 10, justifyContent: 'center' }}>
        {done && <>
          <button className="ng-btn ghost" onClick={again}>Write it again</button>
          <button className="ng-btn" autoFocus onClick={next}>{mode === 'trace' ? 'Now from memory' : at + 1 === set.items.length ? 'Finish' : 'Next'}</button>
        </>}
      </div>
    </div>
  )
}
