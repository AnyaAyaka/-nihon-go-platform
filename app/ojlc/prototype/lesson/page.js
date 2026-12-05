'use client'

/* OJLC 新作問題を、レッスンで使いながら確かめるページ。講師だけが開ける。
   ・レベルを選ぶと、そのレベルの問題が出る
   ・画面共有するときは「生徒に見せる画面」にすると、答えとスクリプトが隠れる
   ・聞く問題は、先生がスクリプトを読み上げる */

import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import '../../../ng-ui.css'
import '../ojlc.css'
import { LEVELS, ITEMS } from './items'

const DOC_URL = 'https://claude.ai/artifact/TJ4Byo2FHYQpgCZeyDrTzC'

function Item({ it, n, total, student, onPrev, onNext }) {
  const [picked, setPicked] = useState(null)
  const [show, setShow] = useState(false)
  useEffect(() => { setPicked(null); setShow(false) }, [it.id])

  const hideOptionText = it.readOptions && student   // すぐ返事の問題は、選択肢も耳で聞く
  return (
    <div className="oj-card">
      <div className="oj-row" style={{ marginTop: 0, justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>{it.skill}　{n} / {total}</h2>
        <span className="oj-small">
          {it.type}・{it.level}（{it.jlpt}くらい）
          {!student && `・${it.id}`}
          {!student && it.passage && `・${it.passage.replace(/\s/g, '').length}字（JLPT ${it.target}）`}
          {it.sec ? `・目安 ${it.sec}秒` : ''}
        </span>
      </div>

      {it.skill === '読む' && <div className="oj-passage" style={{ marginTop: 14 }}>{it.passage}</div>}

      {it.skill === '聞く' && (
        <>
          <div style={{ marginTop: 14 }}>
            <audio controls preload="none" src={`/ojlc/audio/${it.id}.mp3`} style={{ width: '100%', maxWidth: 480 }} />
            <div className="oj-small">再生すると、音声が流れる。先生が読み上げてもいい。</div>
          </div>
          {it.scene && <p style={{ marginTop: 14 }}>{it.scene}</p>}
          {!student && (
            <div className="oj-scenario" style={{ whiteSpace: 'pre-line' }}>
              <div className="oj-small" style={{ marginBottom: 6 }}>先生が読む（1回だけ）</div>
              {it.script.join('\n')}
              {it.readOptions && <div style={{ marginTop: 8 }}>{it.options.map((o, i) => `${i + 1}　${o}`).join('\n')}</div>}
            </div>
          )}
          {student && <p className="oj-small" style={{ marginTop: 6 }}>Listen to your teacher.</p>}
        </>
      )}

      {it.question && <p className="oj-q" style={{ marginTop: 10 }}>{it.question}</p>}

      <div className="oj-opts" style={{ marginTop: it.question ? 0 : 12 }}>
        {it.options.map((o, i) => {
          const v = i + 1
          const right = show && v === it.answer
          return (
            <button type="button" key={v} className={'oj-opt' + (picked === v || right ? ' on' : '')} onClick={() => setPicked(v)}
              style={show && picked === v && v !== it.answer ? { borderColor: '#999', background: '#eee' } : undefined}>
              <span className="n">{v}</span>
              <span>{hideOptionText ? '' : o}{right ? '　正解' : ''}</span>
            </button>
          )
        })}
      </div>

      <div className="oj-row">
        <button type="button" className="oj-btn ghost" onClick={onPrev} disabled={n === 1}>前へ</button>
        <button type="button" className="oj-btn" onClick={() => setShow(s => !s)}>{show ? '答えを隠す' : '答えを見る'}</button>
        <button type="button" className="oj-btn ghost" onClick={onNext} disabled={n === total}>次へ</button>
      </div>

      {show && !student && <p className="oj-small" style={{ marginTop: 12 }}>ねらい：{it.aim}</p>}
    </div>
  )
}

export default function OjlcLessonPage() {
  const [gate, setGate] = useState('checking')
  const [level, setLevel] = useState('中級')
  const [skill, setSkill] = useState('すべて')
  const [student, setStudent] = useState(false)
  const [i, setI] = useState(0)

  useEffect(() => {
    (async () => {
      if (process.env.NODE_ENV !== 'production') { setGate('ok'); return }
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setGate('guest'); return }
      const { data } = await supabase.from('teachers').select('id').eq('user_id', user.id).maybeSingle()
      setGate(data ? 'ok' : 'denied')
    })()
  }, [])

  const list = ITEMS.filter(it => (level === 'すべて' || it.level === level) && (skill === 'すべて' || it.skill === skill))
  useEffect(() => { setI(0) }, [level, skill])

  const chip = (on, label, onClick) => (
    <button type="button" key={label} className={'oj-btn' + (on ? '' : ' ghost')} style={{ padding: '6px 14px' }} onClick={onClick}>{label}</button>
  )

  if (gate !== 'ok') {
    return (
      <div className="ng oj"><div className="oj-main"><div className="oj-card">
        <h1>OJLC 新作問題</h1>
        {gate === 'checking' && <p>確認中。</p>}
        {gate === 'guest' && <p>講師専用のページ。<a href="/auth">サインイン</a> してから開く。</p>}
        {gate === 'denied' && <p>講師専用のページ。</p>}
      </div></div></div>
    )
  }

  return (
    <div className="ng oj">
      <div className="oj-bar"><div className="oj-bar-in">
        <span><b>OJLC</b><span className="oj-tag">PROTOTYPE</span></span>
        <span>{student ? 'Practice' : 'レッスンで試す'}</span>
      </div></div>
      <div className="oj-main">
        {!student && (
          <div className="oj-card" style={{ marginBottom: 16 }}>
            <div className="oj-row" style={{ marginTop: 0 }}>
              <span className="oj-small">レベル</span>
              {LEVELS.map(l => chip(level === l.key, `${l.key}（${l.jlpt}くらい）`, () => setLevel(l.key)))}
              {chip(level === 'すべて', 'すべて', () => setLevel('すべて'))}
            </div>
            <div className="oj-row" style={{ marginTop: 10 }}>
              <span className="oj-small">技能</span>
              {['すべて', '読む', '聞く'].map(s => chip(skill === s, s, () => setSkill(s)))}
            </div>
            <p className="oj-small" style={{ marginTop: 12, marginBottom: 0 }}>
              JLPT のレベルはおおよその目安。直したいところは <a href={DOC_URL} target="_blank" rel="noreferrer">問題の doc</a> にコメントで。
            </p>
          </div>
        )}

        <div className="oj-row" style={{ marginTop: 0, marginBottom: 12 }}>
          <button type="button" className="oj-btn ghost" style={{ padding: '6px 14px' }} onClick={() => setStudent(s => !s)}>
            {student ? '先生の画面に戻す' : '生徒に見せる画面にする（答えとスクリプトを隠す）'}
          </button>
        </div>

        {list.length === 0
          ? <div className="oj-card"><p>このレベルの問題はまだない。</p></div>
          : <Item it={list[i]} n={i + 1} total={list.length} student={student}
              onPrev={() => setI(x => Math.max(0, x - 1))} onNext={() => setI(x => Math.min(list.length - 1, x + 1))} />}
      </div>
    </div>
  )
}
