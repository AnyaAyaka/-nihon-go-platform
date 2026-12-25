'use client'

import { useState, useEffect, useRef } from 'react'
import { strokesOf, pathPoints, judge } from '../../../lib/strokes'

const HINT = {
  reverse: 'Right line, other direction.',
  order: 'That line comes later. Another one goes first.',
  shape: 'Not quite. Try that stroke again.',
}
const line = pts => 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')

// 1字を書くマス。mode: 'trace'（お手本あり）/ 'memory'（お手本なし）
// 線を1本書くたびに、形、向き、順番を見る。書き終わると onDone(ミスの数, 書き順を見た回数)。
export default function WritePad({ ch, mode, onDone }) {
  const [paths, setPaths] = useState(null)
  const [ink, setInk] = useState([])        // 通った線（書いた人の字のまま残す）
  const [bad, setBad] = useState(null)      // 通らなかった線（すぐ消える）
  const [msg, setMsg] = useState('')
  const [miss, setMiss] = useState(0)       // この線のミス
  const [play, setPlay] = useState(0)       // 書き順の再生
  const live = useRef(null), svg = useRef(null), pts = useRef(null), models = useRef([]), total = useRef(0), peek = useRef(0)

  useEffect(() => {
    let on = true
    strokesOf(ch).then(p => { if (!on) return; models.current = p.map(pathPoints); setPaths(p) })
    return () => { on = false }
  }, [ch])
  useEffect(() => { if (!play) return; const t = setTimeout(() => setPlay(0), (paths?.length || 1) * 600 + 500); return () => clearTimeout(t) }, [play])
  useEffect(() => { if (!bad) return; const t = setTimeout(() => setBad(null), 450); return () => clearTimeout(t) }, [bad])

  const at = ink.length, finished = paths && paths.length > 0 && at >= paths.length

  const pos = e => { const r = svg.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 109, (e.clientY - r.top) / r.height * 109] }
  function down(e) {
    if (!paths?.length || finished || play || pts.current) return
    e.preventDefault()
    try { svg.current.setPointerCapture(e.pointerId) } catch {}
    pts.current = [pos(e)]; pts.current.id = e.pointerId
  }
  function move(e) {
    if (!pts.current || pts.current.id !== e.pointerId) return
    const p = pos(e), last = pts.current[pts.current.length - 1]
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.6) return
    pts.current.push(p)
    live.current.setAttribute('d', line(pts.current))
  }
  function up(e) {
    const s = pts.current
    if (!s || s.id !== e.pointerId) return
    pts.current = null; live.current.setAttribute('d', '')
    if (e.type === 'pointercancel' || s.length < 2) return
    const r = judge(s, models.current, at, mode === 'memory')
    if (r === 'ok') {
      const n = [...ink, line(s)]
      setInk(n); setMsg(''); setMiss(0)
      if (n.length === paths.length) onDone(total.current, peek.current)
    } else { total.current++; setMiss(m => m + 1); setMsg(HINT[r]); setBad(line(s)) }
  }

  if (paths && !paths.length) return (
    <div className="ng-msg">Could not load {ch}. Check your connection. <button className="ng-mini" onClick={() => onDone(0)}>Skip</button></div>
  )

  const hint = !finished && paths && miss >= 2   // 2回まちがえたら、次の線を見せる
  return (
    <div>
      <svg ref={svg} viewBox="0 0 109 109" className="ng-pad" role="img" aria-label={`Writing square for ${ch}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <path d="M54.5 0V109M0 54.5H109" stroke="#e2e8f0" strokeWidth=".6" strokeDasharray="2.5 2.5" />
        {(mode === 'trace' && !play) && paths?.map((d, i) => <path key={i} d={d} stroke="#dbe3ec" strokeWidth="5" />)}
        {finished && mode === 'memory' && paths.map((d, i) => <path key={'m' + i} d={d} stroke="#fda4af" strokeWidth="5" opacity=".55" />)}
        {!play && ink.map((d, i) => <path key={'i' + i} d={d} stroke="#1e293b" strokeWidth="4.2" />)}
        {hint && !play && <path key={'h' + miss} d={paths[at]} pathLength="1" className="ng-draw" stroke="#fb7185" strokeWidth="4.2" />}
        {play > 0 && paths.map((d, i) => <path key={'p' + play + i} d={d} pathLength="1" className="ng-draw" stroke="#1e293b" strokeWidth="4.2" style={{ animationDelay: i * 0.6 + 's' }} />)}
        {bad && <path d={bad} stroke="#e11d48" strokeWidth="4.2" opacity=".5" />}
        <path ref={live} d="" stroke="#1e293b" strokeWidth="4.2" />
      </svg>
      <div className="ng-padbar">
        <span role="status">{msg || (paths ? `Stroke ${Math.min(at + 1, paths.length)} of ${paths.length}` : 'Loading…')}</span>
        <button className="ng-mini" disabled={!paths} onClick={() => { if (!finished && mode === 'memory') { total.current++; peek.current++ } setPlay(p => p + 1) }}>Show stroke order</button>
      </div>
    </div>
  )
}
