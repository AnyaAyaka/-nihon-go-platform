'use client'

/* OJLC 試作：結果の証明書。受けた本人と講師だけが開ける（データベースの決まり RLS で守る）。
   話すの点数は講師の採点が全部ついてから出る。「PDFで保存」はブラウザの印刷から PDF にする。 */

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '../../../../lib/supabase'
import '../../../ng-ui.css'
import '../../prototype/ojlc.css'
import '../certificate.css'
import { formOf, speakingFromRaters, overall, LEVEL_INFO } from '../../prototype/scoring'

// 紙幣のような細い線の模様（ギロシェ）。偽造防止の印刷によくある地紋を、薄く敷く
function Guilloche({ size = 360 }) {
  const c = size / 2
  const paths = []
  for (let k = 0; k < 7; k++) {
    const R = c * 0.62, r = c * (0.1 + k * 0.035), d = c * 0.3
    let p = ''
    for (let t = 0; t <= Math.PI * 2 * 9 + 0.01; t += 0.02) {
      const x = c + (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t)
      const y = c + (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t)
      p += (p ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
    }
    paths.push(p)
  }
  return (
    <svg className="cert-guilloche" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth=".35" />)}
    </svg>
  )
}

export default function OjlcCertificatePage() {
  const { id } = useParams()
  const [state, setState] = useState('loading')   // loading | guest | none | unfinished | pending | ready
  const [row, setRow] = useState(null)
  const [result, setResult] = useState(null)

  useEffect(() => {
    (async () => {
      // /ojlc/certificate/demo は見本。データベースは見ない
      if (id === 'demo') {
        setRow({ taker_name: 'Alex Taylor', completed_at: new Date().toISOString(), listening_points: 17.5, reading_points: 15.6 })
        const sp = { total: 28.4, repeat: 6.7, open: 21.7 }
        setResult({ sp, all: overall(sp.total, 17.5, 15.6) })
        setState('ready'); return
      }
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setState('guest'); return }
      const { data: a } = await supabase.from('ojlc_attempts').select('*').eq('id', id).maybeSingle()
      if (!a) { setState('none'); return }
      setRow(a)
      if (!a.completed_at) { setState('unfinished'); return }
      const { data: sc } = await supabase.from('ojlc_scores').select('scores, rater_id').eq('attempt_id', id)
      const sp = speakingFromRaters(sc || [], formOf(a.version))
      if (!sp) { setState('pending'); return }
      const all = overall(sp.total, a.listening_points, a.reading_points)
      setResult({ sp, all })
      setState('ready')
    })()
  }, [id])

  const date = row && new Date(row.completed_at || row.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const certNo = id ? `OJLC-${String(id).slice(0, 8).toUpperCase()}` : ''

  return (
    <div className="ng oj">
      <div className="oj-bar cert-noprint"><div className="oj-bar-in"><span><b>OJLC</b><span className="oj-tag">PROTOTYPE</span></span><span>Certificate</span></div></div>
      <div className="oj-main">
        {state !== 'ready' && (
          <div className="oj-card">
            <h1>Your OJLC result</h1>
            {state === 'loading' && <p>Loading.</p>}
            {state === 'guest' && <p>Please <a href="/auth">sign in</a> with the account you used for the test.</p>}
            {state === 'none' && <p>This result was not found, or it belongs to another account.</p>}
            {state === 'unfinished' && <p>This test was not finished, so there is no result.</p>}
            {state === 'pending' && (
              <>
                <p>Your speaking is being scored by a teacher.</p>
                <p>Listening and reading: {row.listening_points} / 25 and {row.reading_points} / 25 points.</p>
                <p className="oj-small">Your level and certificate will appear on this page when scoring is done. Please come back later.</p>
              </>
            )}
          </div>
        )}

        {state === 'ready' && (() => {
          const info = LEVEL_INFO[result.all.level]
          return (
            <>
              <div className="cert-noprint oj-row" style={{ marginBottom: 16 }}>
                <button type="button" className="oj-btn" onClick={() => window.print()}>Save as PDF</button>
                <span className="oj-small">In the print window, choose "Save as PDF".</span>
              </div>
              <div className="cert">
                <div className="cert-top">
                  <div className="cert-brand">
                    <img src="/logo-mark.svg" alt="" />
                    <span>Nihon GO! World</span>
                  </div>
                  <dl className="cert-meta">
                    <div><dt>Certificate no.</dt><dd>{certNo}</dd></div>
                    <div><dt>Date of test</dt><dd>{date}</dd></div>
                  </dl>
                </div>

                <h1 className="cert-title">Online Japanese Language Certificate</h1>
                <p className="cert-title-ja">オンライン日本語能力認定証</p>

                <p className="cert-label">Awarded to</p>
                <p className="cert-name">{row.taker_name || 'Test taker'}</p>

                <div className="cert-body">
                  <div className="cert-level">
                    <Guilloche />
                    <p className="cert-label">OJLC level</p>
                    <p className="cert-level-num">{result.all.level}</p>
                    <p className="cert-level-name">{info.name}</p>
                    <div className="cert-scale" aria-label={`Level ${result.all.level} of 6`}>
                      {[1, 2, 3, 4, 5, 6].map(n => <span key={n} className={n <= result.all.level ? 'on' : ''} />)}
                    </div>
                    <div className="cert-scale-ends"><span>1</span><span>6</span></div>
                  </div>

                  <div className="cert-detail">
                    <p className="cert-can">{info.can}</p>
                    <table className="cert-scores">
                      <tbody>
                        {[['Speaking', result.sp.total, 50], ['Listening', row.listening_points, 25], ['Reading', row.reading_points, 25]].map(([k, v, max]) => (
                          <tr key={k}>
                            <th>{k}</th>
                            <td className="cert-bar"><div><span style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} /></div></td>
                            <td className="cert-num">{v} / {max}</td>
                          </tr>
                        ))}
                        <tr className="cert-total"><th>Total</th><td /><td className="cert-num">{result.all.total} / 100</td></tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="cert-bottom">
                  <div className="cert-sign">
                    <div className="cert-sign-line" />
                    <span>Head of Assessment, Nihon GO! World</span>
                  </div>
                  <p className="cert-note">
                    Speaking is scored by trained teachers from recordings. Listening and reading are scored automatically.
                    {info.jlpt && ` For reference, this level is similar to JLPT ${info.jlpt}. OJLC is not connected with the JLPT.`}
                    {' '}Nihon GO! World is run by A-Digital Works Ltd, United Kingdom.
                  </p>
                </div>
              </div>
            </>
          )
        })()}
      </div>
    </div>
  )
}
