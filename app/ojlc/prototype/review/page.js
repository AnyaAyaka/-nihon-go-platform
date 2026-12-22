'use client'

/* OJLC 試作：講師が録音を聞いて、話すパートに点をつけるページ。講師だけが開ける。
   記録、録音、点数は、データベースの決まり（RLS）で講師と本人にしか返らない。 */

import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import '../../../ng-ui.css'
import '../ojlc.css'
import { REPEAT_SCALE, criteriaFor, speakingPoints, overall, formOf, formKeyOf, openItems } from '../scoring'

const BUCKET = 'ojlc-recordings'
const pick = { font: 'inherit', padding: '4px 6px', border: '1px solid #B6AF9D', background: '#fff' }

function ScoreForm({ row, me, myName, urls, others, onSaved }) {
  const mine = others.find(o => o.rater_id === me)
  const [scores, setScores] = useState(mine ? mine.scores : {})
  const [note, setNote] = useState(mine ? mine.note || '' : '')
  const [state, setState] = useState('idle')   // idle | saving | saved | failed

  const setRepeat = (id, v) => { setScores(p => ({ ...p, [id]: v })); setState('idle') }
  const setOpen = (id, key, v) => { setScores(p => ({ ...p, [id]: { ...(p[id] || {}), [key]: v } })); setState('idle') }
  const num = v => (v === '' ? null : Number(v))

  // 受けた組（A・B・C）の問題で採点する
  const form = formOf(row.version)
  const sp = speakingPoints(scores, form)
  const all = overall(sp.total, row.listening_points, row.reading_points)

  const save = async () => {
    setState('saving')
    const { error } = await supabase.from('ojlc_scores').upsert({
      attempt_id: row.id, rater_id: me, rater_name: myName, scores, note: note.trim() || null,
      updated_at: new Date().toISOString()
    })
    setState(error ? 'failed' : 'saved')
    if (!error) onSaved()
  }

  const player = id => (urls[id] ? <audio controls src={urls[id]} /> : <span className="oj-small">録音なし</span>)

  return (
    <div style={{ marginTop: 12 }}>
      <p className="oj-small">組：{formKeyOf(row.version)}</p>
      <h2>繰り返す文（{form.REPEAT.length}本）</h2>
      {form.REPEAT.map(it => (
        <div className="oj-rec" key={it.id}>
          <b>{it.id}</b>
          {player(it.id)}
          <select style={pick} value={scores[it.id] ?? ''} onChange={e => setRepeat(it.id, num(e.target.value))}>
            <option value="">点数</option>
            {REPEAT_SCALE.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <span className="oj-small" style={{ flex: '1 1 240px' }}>{it.level}：{it.text}</span>
        </div>
      ))}

      <h2 style={{ marginTop: 20 }}>答える{openItems(form).length}問（各観点 0 から 5）</h2>
      {openItems(form).map(it => (
        <div key={it.id} style={{ borderBottom: '1px solid var(--line)', padding: '10px 0' }}>
          <div className="oj-row" style={{ marginTop: 0 }}>
            <b>{it.id}</b>
            {player(it.id)}
          </div>
          <p className="oj-small" style={{ margin: '6px 0' }}>{it.text || it.scenario}</p>
          <div className="oj-row" style={{ marginTop: 0 }}>
            {criteriaFor(it).map(c => (
              <label key={c.key} className="oj-small">
                {c.label}{' '}
                <select style={pick} value={(scores[it.id] || {})[c.key] ?? ''} onChange={e => setOpen(it.id, c.key, num(e.target.value))}>
                  <option value="">-</option>
                  {[0, 1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>
      ))}

      <p style={{ marginTop: 16 }}>
        <label className="oj-small">メモ<br />
          <textarea value={note} onChange={e => { setNote(e.target.value); setState('idle') }} rows={2} maxLength={1000} style={{ ...pick, width: '100%' }} />
        </label>
      </p>

      <div className="oj-warn">
        話す {sp.total} / 50（繰り返す文 {sp.repeat} / 10、答える6問 {sp.open} / 40）
        {!sp.complete && '　まだ全部ついていない。途中の点数。'}
        <br />
        聞く {row.listening_points ?? '未'} / 25　読む {row.reading_points ?? '未'} / 25　総合 {all.total} / 100　レベル {all.level}
        {all.capped && '（話すのレベルで上限がかかっている）'}
      </div>

      <div className="oj-row">
        <button type="button" className="oj-btn" onClick={save} disabled={state === 'saving'}>点数を保存する</button>
        <span className="oj-small">
          {state === 'saving' && '保存中'}
          {state === 'saved' && '保存した'}
          {state === 'failed' && '保存できなかった。もう一度押す'}
        </span>
      </div>

      {others.filter(o => o.rater_id !== me).length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h2>ほかの講師の点数</h2>
          {others.filter(o => o.rater_id !== me).map(o => {
            const p = speakingPoints(o.scores || {}, form)
            return (
              <p key={o.rater_id} className="oj-small">
                {o.rater_name || '講師'}：話す {p.total} / 50（繰り返す文 {p.repeat}、答える6問 {p.open}）{!p.complete && '　途中'}
                {o.note ? `　メモ：${o.note}` : ''}
              </p>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function OjlcReviewPage() {
  const [state, setState] = useState('checking')   // checking | guest | denied | ok
  const [me, setMe] = useState(null)
  const [myName, setMyName] = useState('')
  const [rows, setRows] = useState([])
  const [scored, setScored] = useState([])
  const [feedback, setFeedback] = useState({})
  const [open, setOpen] = useState(null)
  const [urls, setUrls] = useState(null)

  const loadScores = async () => {
    const { data } = await supabase.from('ojlc_scores').select('*')
    setScored(data || [])
    const { data: fb } = await supabase.from('ojlc_feedback').select('*')
    setFeedback(Object.fromEntries((fb || []).map(f => [f.attempt_id, f])))
  }

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setState('guest'); return }
      const { data: t } = await supabase.from('teachers').select('id, display_name').eq('user_id', user.id).maybeSingle()
      if (!t) { setState('denied'); return }
      setMe(user.id); setMyName(t.display_name || '')
      const { data } = await supabase.from('ojlc_attempts').select('*').order('started_at', { ascending: false }).limit(100)
      setRows(data || [])
      await loadScores()
      setState('ok')
    })()
  }, [])

  const show = async row => {
    if (open === row.id) { setOpen(null); return }
    setOpen(row.id); setUrls(null)
    const paths = Object.values(row.recordings || {})
    const map = {}
    if (paths.length) {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
      for (const [id, path] of Object.entries(row.recordings)) {
        const hit = (data || []).find(d => d.path === path)
        if (hit && hit.signedUrl) map[id] = hit.signedUrl
      }
    }
    setUrls(map)
  }

  return (
    <div className="ng oj">
      <div className="oj-bar"><div className="oj-bar-in"><span><b>OJLC</b><span className="oj-tag">PROTOTYPE</span></span><span>採点</span></div></div>
      <div className="oj-main">
        <div className="oj-card">
          <h1>受験の記録と採点</h1>
          {state === 'checking' && <p>確認中。</p>}
          {state === 'guest' && <p>講師専用のページ。<a href="/auth">サインイン</a> してから開く。</p>}
          {state === 'denied' && <p>講師専用のページ。</p>}
          {state === 'ok' && rows.length === 0 && <p>まだ記録がない。</p>}
          {state === 'ok' && rows.map(r => {
            const forRow = scored.filter(s => s.attempt_id === r.id)
            return (
              <div key={r.id} style={{ borderBottom: '1px solid var(--line)', padding: '12px 0' }}>
                <div className="oj-row" style={{ marginTop: 0 }}>
                  <b>{r.taker_name || '名前なし'}</b>
                  <span className="oj-small">{new Date(r.started_at).toLocaleString('ja-JP')}</span>
                  <span className="oj-small">{r.completed_at ? `聞く ${r.listening_points} / 25　読む ${r.reading_points} / 25` : '途中まで'}</span>
                  <span className="oj-small">録音 {Object.keys(r.recordings || {}).length} 本</span>
                  <span className="oj-small">採点した講師 {forRow.length} 人</span>
                  <button type="button" className="oj-btn ghost" style={{ padding: '4px 14px' }} onClick={() => show(r)}>{open === r.id ? '閉じる' : '聞いて採点する'}</button>
                  {forRow.length > 0 && <a className="oj-small" href={`/ojlc/certificate/${r.id}`}>証明書を見る</a>}
                </div>
                {feedback[r.id] && (() => {
                  const f = feedback[r.id]
                  const diff = { too_easy: '簡単すぎ', about_right: 'ちょうどいい', too_hard: '難しすぎ' }[f.difficulty]
                  return (
                    <div className="oj-small" style={{ background: '#F6F3EA', padding: '8px 12px', marginTop: 8 }}>
                      <b>アンケート</b>
                      {diff && <div>難しさ：{diff}</div>}
                      {f.jlpt && <div>JLPT：{f.jlpt === 'none' ? 'なし' : f.jlpt}</div>}
                      {f.unclear && <div>分かりにくかったところ：{f.unclear}</div>}
                      {f.tech && <div>音声・マイクの問題：{f.tech}</div>}
                      {f.other && <div>その他：{f.other}</div>}
                    </div>
                  )
                })()}
                {open === r.id && urls == null && <p className="oj-small">録音を読み込み中。</p>}
                {open === r.id && urls != null && (
                  <ScoreForm row={r} me={me} myName={myName} urls={urls} others={forRow} onSaved={loadScores} />
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
