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

// 金の丸い認定シール（縁はギザギザ、中に OJLC と CERTIFIED）
function GoldSeal({ level }) {
  const teeth = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2
    const r = i % 2 ? 58 : 64
    return `${(70 + r * Math.cos(a)).toFixed(1)},${(70 + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')
  return (
    <svg className="cert-seal" viewBox="0 0 140 140" aria-hidden="true">
      <defs>
        <radialGradient id="g" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#F6E3A1" />
          <stop offset=".6" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#A07C1C" />
        </radialGradient>
        <path id="arc" d="M 70 70 m -40 0 a 40 40 0 1 1 80 0" />
        <path id="arc2" d="M 70 70 m -40 0 a 40 40 0 0 0 80 0" />
      </defs>
      <polygon points={teeth} fill="url(#g)" />
      <circle cx="70" cy="70" r="52" fill="none" stroke="#8A6A12" strokeWidth="1.5" />
      <circle cx="70" cy="70" r="47" fill="none" stroke="#8A6A12" strokeWidth=".8" />
      <text fontSize="8.5" fontWeight="700" fill="#5E4708" letterSpacing="1.6"><textPath href="#arc" startOffset="50%" textAnchor="middle">NIHON GO! WORLD</textPath></text>
      <text fontSize="8" fontWeight="700" fill="#5E4708" letterSpacing="2"><textPath href="#arc2" startOffset="50%" textAnchor="middle" dominantBaseline="hanging">CERTIFIED</textPath></text>
      <text x="70" y="66" textAnchor="middle" fontSize="17" fontWeight="800" fill="#5E4708">OJLC</text>
      <text x="70" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5E4708">LEVEL {level}</text>
    </svg>
  )
}

// 赤い角判（はんこ）。右の列から「能力認定」と読む
function Hanko() {
  return (
    <svg className="cert-hanko" viewBox="0 0 80 80" aria-hidden="true">
      <rect x="4" y="4" width="72" height="72" rx="6" fill="none" stroke="#C0322B" strokeWidth="4" />
      <g fill="#C0322B" fontSize="27" fontWeight="700" textAnchor="middle" style={{ fontFamily: '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP","Noto Serif CJK SC",serif' }}>
        <text x="56" y="36">能</text><text x="56" y="66">力</text>
        <text x="25" y="36">認</text><text x="25" y="66">定</text>
      </g>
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
                <div className="cert-in">
                  <p className="cert-org">Nihon GO! World</p>
                  <h1 className="cert-title">Online Japanese Language Certificate</h1>
                  <p className="cert-line">This is to certify that</p>
                  <p className="cert-name">{row.taker_name || 'Test taker'}</p>
                  <p className="cert-line">took the OJLC on {date} and reached</p>
                  <p className="cert-level">Level {result.all.level}<span>{info.name}</span></p>
                  <p className="cert-can">{info.can}</p>
                  <table className="cert-scores">
                    <tbody>
                      <tr><th>Speaking</th><td>{result.sp.total} / 50</td></tr>
                      <tr><th>Listening</th><td>{row.listening_points} / 25</td></tr>
                      <tr><th>Reading</th><td>{row.reading_points} / 25</td></tr>
                      <tr className="cert-total"><th>Total</th><td>{result.all.total} / 100</td></tr>
                    </tbody>
                  </table>
                  {info.jlpt && <p className="cert-note">For reference, this level is similar to JLPT {info.jlpt}. OJLC is not connected with the JLPT.</p>}
                  <div className="cert-sign">
                    <div className="cert-sign-box">
                      <GoldSeal level={result.all.level} />
                    </div>
                    <div className="cert-sign-box">
                      <div className="cert-sign-line"><Hanko /></div>
                      <span>Examinations Office</span>
                      <span>Nihon GO! World</span>
                    </div>
                    <div className="cert-sign-box">
                      <div className="cert-sign-line cert-date">{date}</div>
                      <span>Date of issue</span>
                    </div>
                  </div>
                  <div className="cert-foot">
                    <span>Certificate no. {certNo}</span>
                    <span>Nihon GO! World is run by A-Digital Works Ltd, United Kingdom</span>
                  </div>
                </div>
              </div>
            </>
          )
        })()}
      </div>
    </div>
  )
}
