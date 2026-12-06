'use client'

import { useState, useEffect } from 'react'

// 漢字の書き順を、一画ずつ線が引かれるアニメーションで見せる。
// 書き順のデータは KanjiVG（CC BY-SA 3.0）を jsDelivr から読む。
const SRC = [
  'https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/',
  'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/',
]
const cache = {}

export const kanjiIn = s => [...new Set(Array.from(String(s || '')).filter(c => /[一-鿿]/.test(c)))]

async function strokes(ch) {
  if (cache[ch]) return cache[ch]
  const hex = ch.codePointAt(0).toString(16).padStart(5, '0')
  const get = i => i >= SRC.length ? Promise.resolve('')
    : fetch(SRC[i] + hex + '.svg').then(r => r.ok ? r.text() : get(i + 1)).catch(() => get(i + 1))
  cache[ch] = get(0).then(txt => {
    if (!txt) return []
    const doc = new DOMParser().parseFromString(txt, 'image/svg+xml')
    return Array.from(doc.querySelectorAll('path')).map(p => p.getAttribute('d')).filter(Boolean)
  }).catch(() => [])
  return cache[ch]
}

function One({ ch, run }) {
  const [paths, setPaths] = useState(null)
  useEffect(() => { let on = true; strokes(ch).then(p => on && setPaths(p)); return () => { on = false } }, [ch])
  const box = { width: 116, height: 116, background: '#fff', border: '1px solid var(--line)', borderRadius: 8 }
  if (!paths) return <div style={box} />
  if (!paths.length) return <div style={{ ...box, display: 'grid', placeItems: 'center', fontSize: 64, fontFamily: 'var(--read)' }}>{ch}</div>
  return (
    <svg viewBox="0 0 109 109" style={box} role="img" aria-label={`${ch}, ${paths.length} strokes`}>
      <path d="M54.5 0V109M0 54.5H109" stroke="var(--line)" strokeDasharray="3 3" fill="none" />
      {paths.map((d, i) => (
        <path key={run + '-' + i} d={d} pathLength="1" fill="none" stroke="var(--ink)" strokeWidth="4"
          strokeLinecap="round" strokeLinejoin="round"
          style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: `ngStroke .55s ease-out ${i * 0.6}s forwards` }} />
      ))}
    </svg>
  )
}

export default function KanjiStrokes({ text }) {
  const [run, setRun] = useState(0)
  const list = kanjiIn(text)
  if (!list.length) return null
  return (
    <div style={{ margin: '12px 0 0' }}>
      <style>{`@keyframes ngStroke{to{stroke-dashoffset:0}}
        @media (prefers-reduced-motion:reduce){[style*="ngStroke"]{animation:none!important;stroke-dashoffset:0!important}}`}</style>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {list.map(ch => <One key={ch} ch={ch} run={run} />)}
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 6 }}>
        <button type="button" className="ng-mini" onClick={() => setRun(r => r + 1)}>Play again</button>
        <span className="hint" style={{ fontSize: '.75rem' }}>Stroke order: KanjiVG, CC BY-SA 3.0</span>
      </div>
    </div>
  )
}
