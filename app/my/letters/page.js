'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { SETS, progress, dueItems } from '../../../lib/letters'
import '../../ng-ui.css'
import './letters.css'

// 文字の練習の入口。ログインなしでも使える。
const GROUPS = ['Hiragana', 'Katakana', 'N5 kanji']

export default function LettersPage() {
  const router = useRouter()
  const [group, setGroup] = useState('Hiragana')
  const [p, setP] = useState({})
  const [due, setDue] = useState(0)
  useEffect(() => {
    setP(progress()); setDue(dueItems().length)
    try { const g = sessionStorage.getItem('ng-letters-tab'); if (GROUPS.includes(g)) setGroup(g) } catch {}
  }, [])
  const pick = g => { setGroup(g); try { sessionStorage.setItem('ng-letters-tab', g) } catch {} }

  return (
    <div className="ng"><div className="ng-wrap ng-app" style={{ maxWidth: 720 }}>
      <div className="ng-bar"><h1 className="ng-title">Kana and kanji<span>Hiragana, katakana and N5 kanji</span></h1>
        <button className="ng-btn ghost ng-tabnav" onClick={() => router.push('/my')}>Today</button></div>
      {due > 0 && (
        <div className="ng-feature">
          <small>Due today</small>
          <b>{due} {due === 1 ? 'character' : 'characters'} to review</b>
          <p>These come back just before you would forget them.</p>
          <button className="ng-btn" onClick={() => router.push('/my/letters/review')}>Review</button>
        </div>
      )}
      <div className="ng-seg">{GROUPS.map(g => <button key={g} aria-pressed={g === group} onClick={() => pick(g)}>{g}</button>)}</div>
      <div className="ng-sets">
        {SETS.filter(s => s.group === group).map(s => {
          const n = s.items.filter(i => p[i.ch]?.box > 0).length
          return (
            <button key={s.id} className="ng-set" onClick={() => router.push('/my/letters/' + s.id)}>
              <b>{s.name || s.title}</b>
              {s.name && <span style={{ fontFamily: 'var(--read)', display: 'block', fontSize: 15 }}>{s.title}</span>}
              <small>{n ? `${n} of ${s.items.length} learnt` : `${s.items.length} characters`}</small>
            </button>
          )
        })}
      </div>
      <p className="hint" style={{ margin: '22px 0 0', fontSize: '.78rem' }}>Stroke data: KanjiVG © Ulrich Apel, CC BY-SA 3.0</p>
    </div></div>
  )
}
