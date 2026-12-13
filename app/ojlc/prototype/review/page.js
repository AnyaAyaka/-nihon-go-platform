'use client'

/* OJLC 試作：講師が録音を聞くページ。講師だけが開ける。
   記録と録音は、データベースの決まり（RLS）で講師と本人にしか返らない。 */

import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import '../../../ng-ui.css'
import '../ojlc.css'
import { SPEAKING_FORMS } from '../speaking'

// 受けた組（version の末尾 -A / -B）の話す問題を出す。古い記録は A
const itemsFor = r => {
  const key = (r.version || '').split('-').pop()
  const f = SPEAKING_FORMS[key] || SPEAKING_FORMS.A
  return [...f.REPEAT, ...f.ASK, f.PICTURE]
}
const BUCKET = 'ojlc-recordings'

export default function OjlcReviewPage() {
  const [state, setState] = useState('checking')   // checking | guest | denied | ok
  const [rows, setRows] = useState([])
  const [open, setOpen] = useState(null)
  const [urls, setUrls] = useState({})

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setState('guest'); return }
      const { data: t } = await supabase.from('teachers').select('id').eq('user_id', user.id).maybeSingle()
      if (!t) { setState('denied'); return }
      const { data } = await supabase.from('ojlc_attempts').select('*').order('started_at', { ascending: false }).limit(100)
      setRows(data || [])
      setState('ok')
    })()
  }, [])

  const show = async row => {
    setOpen(row.id); setUrls({})
    const paths = Object.values(row.recordings || {})
    if (!paths.length) return
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
    const map = {}
    for (const [id, path] of Object.entries(row.recordings)) {
      const hit = (data || []).find(d => d.path === path)
      if (hit && hit.signedUrl) map[id] = hit.signedUrl
    }
    setUrls(map)
  }

  return (
    <div className="ng oj">
      <div className="oj-bar"><div className="oj-bar-in"><span><b>OJLC</b><span className="oj-tag">PROTOTYPE</span></span><span>録音を聞く</span></div></div>
      <div className="oj-main">
        <div className="oj-card">
          <h1>受験の記録</h1>
          {state === 'checking' && <p>確認中。</p>}
          {state === 'guest' && <p>講師専用のページ。<a href="/auth">サインイン</a> してから開く。</p>}
          {state === 'denied' && <p>講師専用のページ。</p>}
          {state === 'ok' && rows.length === 0 && <p>まだ記録がない。</p>}
          {state === 'ok' && rows.map(r => (
            <div key={r.id} style={{ borderBottom: '1px solid var(--line)', padding: '12px 0' }}>
              <div className="oj-row" style={{ marginTop: 0 }}>
                <b>{r.taker_name || '名前なし'}</b>
                <span className="oj-small">{new Date(r.started_at).toLocaleString('ja-JP')}</span>
                <span className="oj-small">{r.completed_at ? `聞く ${r.listening_points} / 25　読む ${r.reading_points} / 25` : '途中まで'}</span>
                <span className="oj-small">録音 {Object.keys(r.recordings || {}).length} 本</span>
                <button type="button" className="oj-btn ghost" style={{ padding: '4px 14px' }} onClick={() => show(r)}>聞く</button>
              </div>
              {open === r.id && itemsFor(r).map(it => (
                <div className="oj-rec" key={it.id}>
                  <b>{it.id}</b>
                  {urls[it.id] ? <audio controls src={urls[it.id]} /> : <span className="oj-small">録音なし</span>}
                  <span className="oj-small" style={{ flex: '1 1 260px' }}>{it.text || it.scenario}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
