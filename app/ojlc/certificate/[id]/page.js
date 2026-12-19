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
                  <div className="cert-foot">
                    <span>Certificate no. {certNo}</span>
                    <span>Issued by Nihon GO! World, A-Digital Works Ltd</span>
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
