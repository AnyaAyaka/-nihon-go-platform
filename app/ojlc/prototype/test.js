'use client'

/* OJLC 試作の受験画面（v0.1）
   ・どこからもリンクしない。検索にも出さない（layout.js で noindex）。
   ・講師のアカウントでサインインした人だけが開ける。
   ・話す11問、聞く10問、読む10問を、設計図の順番でつなぐ。
   ・録音は非公開の置き場所に保存する。聞けるのは本人と講師だけ。
   設計図: https://claude.ai/artifact/DsptwcpvELUF5XMmf3zLdQ */

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import '../../ng-ui.css'
import './ojlc.css'
import LR from './lr-items.json'
import { PRACTICE, SPEAKING_FORMS, REPEAT_GAP_SEC } from './speaking'
import { TRY, TRY_ORDER } from './practice-items'

// 聞く・読むの組（A、B…）。受けるたびにランダムに1組を選ぶ。どの組も問題数とレベルの並びは同じ
const FORM_KEYS = Object.keys(LR.forms)
let LISTENING = LR.forms[FORM_KEYS[0]].filter(i => i.skill === 'listening')
let READING = LR.forms[FORM_KEYS[0]].filter(i => i.skill === 'reading')
// 話すも同じ組から出す
let { REPEAT, ASK, PICTURE } = SPEAKING_FORMS.A
function chooseForm() {
  // 先生が組を決めて試したいときは ?form=B のように付ける
  const asked = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('form') : null
  const key = FORM_KEYS.includes(asked) ? asked : FORM_KEYS[Math.floor(Math.random() * FORM_KEYS.length)]
  LISTENING = LR.forms[key].filter(i => i.skill === 'listening')
  READING = LR.forms[key].filter(i => i.skill === 'reading')
  ;({ REPEAT, ASK, PICTURE } = SPEAKING_FORMS[key] || SPEAKING_FORMS.A)
  return key
}

/* ---------- 小さな道具 ---------- */

const sleep = ms => new Promise(r => setTimeout(r, ms))

// 1秒ずつ数える。alive() が false になったら途中でやめる
async function countdown(sec, onTick, alive) {
  const end = Date.now() + sec * 1000
  while (alive()) {
    const left = Math.max(0, end - Date.now())
    onTick(Math.ceil(left / 1000), 1 - left / (sec * 1000))
    if (left <= 0) return true
    await sleep(200)
  }
  return false
}

function loadVoices() {
  return new Promise(resolve => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return resolve([])
    const now = window.speechSynthesis.getVoices()
    if (now.length) return resolve(now)
    let done = false
    const finish = () => { if (!done) { done = true; resolve(window.speechSynthesis.getVoices()) } }
    window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true })
    setTimeout(finish, 1500)
  })
}

// 読み上げ。試作では端末の音声を使う。本番は録音した音声に差し替える
async function speak(text, lang) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return false
  const voices = await loadVoices()
  const voice = voices.find(v => v.lang === lang) || voices.find(v => v.lang && v.lang.startsWith(lang.slice(0, 2)))
  return new Promise(resolve => {
    let done = false
    const finish = ok => { if (!done) { done = true; resolve(ok) } }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    if (voice) u.voice = voice
    u.rate = lang.startsWith('ja') ? 0.95 : 1
    u.onend = () => finish(true)
    u.onerror = () => finish(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
    // 終わりの合図が来ない端末があるので、長さから見積もった時間で必ず先へ進む
    setTimeout(() => finish(true), 3000 + text.length * (lang.startsWith('ja') ? 380 : 110))
  })
}

// 録音した音声ファイルを1回だけ流す。ファイルがなければ端末の読み上げで代わりに流す
function playPrompt(item, lang = 'ja-JP') {
  return new Promise(resolve => {
    if (!item.audio) { speak(item.text || item.scenario, lang).then(resolve); return }
    const a = new Audio(item.audio)
    let done = false
    const finish = () => { if (!done) { done = true; resolve(true) } }
    a.onended = finish
    a.onerror = () => { if (!done) { done = true; speak(item.text, lang).then(resolve) } }
    a.play().catch(() => { if (!done) { done = true; speak(item.text, lang).then(resolve) } })
  })
}

// 録音が始まる合図の短い音
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = new Ctx()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = 880
    g.gain.value = 0.15
    o.connect(g); g.connect(ctx.destination)
    o.start(); o.stop(ctx.currentTime + 0.18)
    o.onended = () => ctx.close()
  } catch { /* 合図が鳴らなくても試験は進める */ }
}

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(m)) return m
  }
  return ''
}

function startRecorder(stream) {
  const mime = pickMime()
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const chunks = []
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data) }
  const stopped = new Promise(resolve => {
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }))
  })
  rec.start()
  return {
    stop: () => { if (rec.state !== 'inactive') rec.stop(); return stopped }
  }
}

const BUCKET = 'ojlc-recordings'
const mimeOf = blob => (blob.type || 'audio/webm').split(';')[0]

const ext = blob => (blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm')

/* ---------- 画面の部品 ---------- */

// 何を話せばいいかを、録音の前から画面に出しておく（DET や TOEFL と同じく、問いの英訳と話すポイント）
function WhatToSay({ kind, item, hideQuestion }) {
  let title = 'What to say'
  let lines = []
  let q = null
  if (kind === 'repeat') {
    lines = ['Say the same Japanese sentence that you heard.', 'Try to say every word, in the same order.']
  } else if (kind === 'picture') {
    q = item.english
    lines = ['Say who is in the picture and what they are doing.', 'Say what you think will happen next, and why.', 'Try to speak for about 1 minute.']
  } else if (item.scenario) {
    lines = [...(item.points || []), 'Try to speak for about 30 seconds.']
    title = 'What to include'
  } else {
    q = item.english
    lines = ['Answer the question in Japanese.', 'Give a reason or an example.', 'Try to speak for about 20 to 30 seconds.']
  }
  return (
    <div className="oj-say">
      <b>{title}</b>
      {q && !hideQuestion && <p className="oj-say-q">Question: {q}</p>}
      <ul>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>
  )
}

// 話す問題の流れを、いつも上に出しておく。今どこか、次に何が来るかが分かるように
function Steps({ kind, scenario, phase }) {
  const list = kind === 'repeat' ? [['listen', 'Listen'], ['wait', 'Get ready'], ['record', 'Repeat']]
    : kind === 'picture' ? [['listen', 'Listen'], ['view', 'Look'], ['record', 'Speak']]
      : scenario ? [['read', 'Read and think'], ['record', 'Speak']]
        : [['listen', 'Listen'], ['think', 'Think'], ['record', 'Speak']]
  const keys = list.map(x => x[0])
  const map = { ready: -1, think: scenario ? 0 : keys.indexOf('think'), done: keys.length }
  const at = phase in map ? map[phase] : keys.indexOf(phase)
  return (
    <ol className="oj-steps">
      {list.map(([k, label], i) => (
        <li key={k} className={i === at ? 'now' : i < at ? 'past' : ''}>
          <span>{i + 1}</span>{label}
        </li>
      ))}
    </ol>
  )
}

function Phase({ kind, label, left, ratio }) {
  return (
    <>
      <div className={'oj-phase' + (kind === 'record' ? ' rec' : '')}>
        {kind === 'record' && <span className="oj-dot" />}
        {kind === 'listen' && <span className="oj-ear" />}
        <span className="oj-phase-label">{label}</span>
        {left != null && <span className="oj-count">{left}</span>}
      </div>
      {ratio != null && <div className="oj-meter"><i style={{ width: `${Math.round(ratio * 100)}%` }} /></div>}
    </>
  )
}

/* 話すパートの1問。聞く → 考える → 録音 → 次へ、を自動で進める */
function SpeakItem({ item, kind, heading, stream, onDone }) {
  const [phase, setPhase] = useState('ready')
  const [left, setLeft] = useState(null)
  const [ratio, setRatio] = useState(null)
  const [canFinish, setCanFinish] = useState(false)
  // ボタンで先に進めたかどうか。準備の時間も録音も、ボタンで早めに切り上げられる（DET の Record now と同じ考え方）
  const skipRef = useRef(false)
  const press = () => { skipRef.current = true }

  useEffect(() => {
    let live = true
    const alive = () => live
    let recorder = null
    const tick = (l, r) => { setLeft(l); setRatio(r) }
    // 時間切れか、ボタンが押されるまで待つ。閉じられたら false
    const waitOrPress = async sec => {
      skipRef.current = false
      await countdown(sec, tick, () => live && !skipRef.current)
      skipRef.current = false
      return live
    }

    ;(async () => {
      // いきなり音が出ないように、問題を読む時間をとる（3秒。ボタンで早めに始められる）
      if (!item.scenario) {
        setPhase('ready')
        if (!(await waitOrPress(3))) return
      }

      if (kind === 'picture') {
        setPhase('listen'); setLeft(null); setRatio(null)
        await playPrompt(item)
        if (!live) return
        setPhase('view')
        if (!(await waitOrPress(item.viewSec))) return
      } else if (item.scenario) {
        // 場面の説明は画面の英語で読んでもらう。音声は流さない
        setPhase('read'); setLeft(null); setRatio(null)
      } else {
        setPhase('listen'); setLeft(null); setRatio(null)
        await playPrompt(item)
        if (!live) return
      }

      if (kind === 'repeat') {
        setPhase('wait')
        if (!(await waitOrPress(REPEAT_GAP_SEC))) return
      }

      if (item.thinkSec) {
        setPhase('think')
        if (!(await waitOrPress(item.thinkSec))) return
      }

      setPhase('record')
      setCanFinish(false)
      beep()
      recorder = startRecorder(stream)
      // 2秒たったら「Done」で早めに終われる
      const early = setTimeout(() => { if (live) setCanFinish(true) }, 2000)
      await waitOrPress(item.recordSec)
      clearTimeout(early)
      const blob = await recorder.stop()
      recorder = null
      if (!live) return
      setPhase('done')
      onDone({ id: item.id, blob, seconds: item.recordSec })
    })()

    return () => {
      live = false
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel()
      if (recorder) recorder.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const label = {
    ready: 'Read the instructions. The audio plays in',
    listen: 'Listen',
    view: 'Look at the picture. Recording starts in',
    think: item.scenario ? 'Read and think. Recording starts in' : 'Think. Recording starts in',
    read: 'Read the situation',
    wait: 'Recording starts in',
    record: kind === 'repeat' ? 'Recording. Say the sentence now' : 'Recording. Speak now',
    done: 'Saved'
  }[phase]

  return (
    <div className="oj-card">
      <h2>{heading}</h2>
      <Steps kind={kind} scenario={!!item.scenario} phase={phase} />
      {item.scenario && <div className="oj-scenario">{item.scenario}</div>}
      {kind === 'picture' && phase !== 'ready' && phase !== 'listen' && (
        <>
          <img className="oj-pic" src={item.image} alt={item.alt || (item.image.includes('park') ? 'A scene in a park' : 'A scene in a cafe')} />
          <p className="oj-small">{item.english}</p>
        </>
      )}
      <Phase
        kind={phase === 'record' ? 'record' : phase === 'listen' ? 'listen' : ''}
        label={label}
        left={phase === 'ready' || phase === 'think' || phase === 'record' || phase === 'view' || phase === 'wait' ? left : null}
        ratio={phase === 'record' ? ratio : null}
      />
      {phase !== 'done' && <WhatToSay kind={kind} item={item} hideQuestion={phase === 'ready' || phase === 'listen'} />}
      {phase === 'ready' && (
        <div className="oj-row">
          <button type="button" className="oj-btn" onClick={press}>Play the audio now</button>
          <span className="oj-small">The audio plays only once.</span>
        </div>
      )}
      {(phase === 'wait' || phase === 'think' || phase === 'view') && (
        <div className="oj-row">
          <button type="button" className="oj-btn rec" onClick={press}>Start recording now</button>
          <span className="oj-small">Press when you are ready. If you do not press it, recording starts by itself when the time runs out. You will hear a beep.</span>
        </div>
      )}
      {phase === 'record' && (
        <div className="oj-row">
          <button type="button" className="oj-btn" disabled={!canFinish} onClick={press}>I have finished</button>
          <span className="oj-small">Press when you finish speaking. If you do not press it, recording stops when the time runs out.</span>
        </div>
      )}
      {(phase === 'ready' || phase === 'listen' || phase === 'read') && (
        <p className="oj-small">
          {kind === 'repeat' ? 'Listen to the sentence. It plays once. Then you say the same sentence.' : item.scenario ? 'Read the situation. Then you speak in Japanese.' : 'Listen to the question. It plays once. Then you answer in Japanese.'}
        </p>
      )}
    </div>
  )
}

function Options({ item, value, onPick }) {
  const pic = item.options.some(o => o.svg)
  return (
    <div className={'oj-opts' + (pic ? ' pic' : '')}>
      {item.options.map(o => (
        <button type="button" key={o.value} className={'oj-opt' + (value === o.value ? ' on' : '')} onClick={() => onPick(o.value)}>
          <span className="n">{o.value}</span>
          {o.svg
            ? <span aria-label={o.alt} dangerouslySetInnerHTML={{ __html: o.svg }} />
            : <span>{o.text || `Reply ${o.value}`}</span>}
        </button>
      ))}
    </div>
  )
}

/* 聞くパートの1問。音声は1回だけ。終わってから制限時間が動く */
function ListenItem({ item, heading, onDone }) {
  const [phase, setPhase] = useState('pre')   // pre | loading | blocked | playing | answer | failed
  const [value, setValue] = useState(null)
  const [left, setLeft] = useState(item.answerSeconds)
  const [preLeft, setPreLeft] = useState(5)
  const skipRef = useRef(false)
  const valueRef = useRef(null)
  const audioRef = useRef(null)
  const doneRef = useRef(false)
  const failedRef = useRef(false)

  const pick = v => { valueRef.current = v; setValue(v) }
  const finish = () => {
    if (doneRef.current) return
    doneRef.current = true
    onDone({ id: item.id, value: valueRef.current, audioFailed: failedRef.current })
  }

  useEffect(() => {
    let live = true
    const a = new Audio(item.audio)
    audioRef.current = a
    a.preload = 'auto'

    const answerPhase = async () => {
      if (!live) return
      setPhase(p => (p === 'failed' ? 'failed' : 'answer'))
      const ok = await countdown(item.answerSeconds, l => setLeft(l), () => live)
      if (ok && live) finish()
    }
    a.onended = answerPhase
    a.onerror = () => { if (live) { failedRef.current = true; setPhase('failed'); answerPhase() } }
    a.onplaying = () => { if (live) setPhase('playing') }
    // 先に問いと選択肢を読む時間をとる（5秒。ボタンですぐ流せる）
    ;(async () => {
      await countdown(5, l => setPreLeft(l), () => live && !skipRef.current)
      if (!live) return
      setPhase('loading')
      a.play().catch(() => { if (live) setPhase('blocked') })
    })()

    return () => { live = false; a.pause(); a.onended = null; a.onerror = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="oj-card">
      <h2>{heading}</h2>
      {phase === 'pre' && (
        <>
          <Phase label="Read the question and the choices. The audio plays in" left={preLeft} />
          <div className="oj-row" style={{ marginTop: 0, marginBottom: 12 }}>
            <button type="button" className="oj-btn" onClick={() => { skipRef.current = true }}>Play the audio now</button>
            <span className="oj-small">The audio plays only once.</span>
          </div>
        </>
      )}
      {phase === 'blocked' && (
        <div className="oj-row" style={{ marginTop: 0, marginBottom: 12 }}>
          <button type="button" className="oj-btn" onClick={() => audioRef.current && audioRef.current.play()}>Play the audio</button>
        </div>
      )}
      {phase === 'loading' && <Phase kind="listen" label="Loading the audio" />}
      {phase === 'playing' && <Phase kind="listen" label="Listen. The audio plays once." />}
      {phase === 'answer' && <Phase label="Choose your answer" left={left} />}
      {phase === 'failed' && <div className="oj-warn">The audio could not be played. This question will be skipped in the score.</div>}
      {item.scenario && <p className="oj-small">{item.scenario}</p>}
      <p className="oj-q">{item.question}</p>
      <Options item={item} value={value} onPick={pick} />
      <div className="oj-row">
        <button type="button" className="oj-btn" disabled={!(phase === 'answer' || phase === 'failed') || (value == null && phase !== 'failed')} onClick={finish}>Next</button>
        <span className="oj-small">You cannot go back.</span>
      </div>
    </div>
  )
}

function Passage({ item }) {
  const t = item.passageTable
  return (
    <>
      {t && (
        <table className="oj-table">
          <caption>{t.title}</caption>
          {t.head && <thead><tr>{t.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>}
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}</tr>
            ))}
          </tbody>
        </table>
      )}
      {item.passage && <div className="oj-passage">{item.passage}</div>}
      {t && t.notes && <div className="oj-passage" style={{ fontSize: '.95rem' }}>{t.notes.join('\n')}</div>}
    </>
  )
}

/* 読むパートの1問。1問ごとに制限時間 */
function ReadItem({ item, heading, onDone, onTime }) {
  const [value, setValue] = useState(null)
  const valueRef = useRef(null)
  const doneRef = useRef(false)
  const pick = v => { valueRef.current = v; setValue(v) }
  const finish = () => {
    if (doneRef.current) return
    doneRef.current = true
    onDone({ id: item.id, value: valueRef.current })
  }

  useEffect(() => {
    let live = true
    countdown(item.seconds, l => onTime(l), () => live).then(ok => { if (ok && live) finish() })
    return () => { live = false; onTime(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="oj-card">
      <h2>{heading}</h2>
      <Passage item={item} />
      <p className="oj-q">{item.question}</p>
      <Options item={item} value={value} onPick={pick} />
      <div className="oj-row">
        <button type="button" className="oj-btn" disabled={value == null} onClick={finish}>Next</button>
        <span className="oj-small">You cannot go back.</span>
      </div>
    </div>
  )
}

/* マイクの確認と、採点しない練習1問 */
function MicCheck({ stream, setStream, onDone, doneLabel = 'Yes, start the test' }) {
  const [state, setState] = useState('idle')   // idle | asking | denied | ready | voice | record | play
  const [left, setLeft] = useState(null)
  const [url, setUrl] = useState(null)
  const [jaVoice, setJaVoice] = useState(true)
  const liveRef = useRef(true)
  useEffect(() => { liveRef.current = true; return () => { liveRef.current = false } }, [])

  const ask = async () => {
    setState('asking')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      setStream(s)
      const voices = await loadVoices()
      setJaVoice(voices.some(v => v.lang && v.lang.startsWith('ja')))
      setState('ready')
    } catch {
      setState('denied')
    }
  }

  const practice = async () => {
    // 押してすぐ音が出ないように、3秒数えてから流す
    setState('pre')
    await countdown(3, l => setLeft(l), () => liveRef.current)
    if (!liveRef.current) return
    setState('voice')
    await playPrompt(PRACTICE)
    if (!liveRef.current) return
    setState('wait')
    await countdown(REPEAT_GAP_SEC, l => setLeft(l), () => liveRef.current)
    if (!liveRef.current) return
    setState('record')
    beep()
    const rec = startRecorder(stream)
    await countdown(PRACTICE.recordSec, l => setLeft(l), () => liveRef.current)
    const blob = await rec.stop()
    if (!liveRef.current) return
    setUrl(URL.createObjectURL(blob))
    setState('play')
  }

  return (
    <div className="oj-card">
      <h1>Microphone check and practice</h1>
      <p>This part is not scored. It checks that we can hear you.</p>
      <ol className="oj-how">
        <li>You hear one short Japanese sentence.</li>
        <li>3 seconds later, you hear a beep and recording starts. The box turns red.</li>
        <li>Say the same sentence. Then play your recording to check it.</li>
      </ol>
      {state === 'idle' && <div className="oj-row"><button className="oj-btn" onClick={ask}>Allow the microphone</button></div>}
      {state === 'asking' && <p className="oj-small">Waiting for permission.</p>}
      {state === 'denied' && (
        <div className="oj-warn">
          The microphone is blocked. Allow it in your browser settings for this site, then reload this page.
        </div>
      )}
      {state === 'ready' && (
        <>
          {!jaVoice && (
            <div className="oj-warn">
              This device has no Japanese voice installed. The speaking questions may be read in the wrong voice. Chrome on a computer works best for this prototype.
            </div>
          )}
          <p className="oj-small">Read the 3 steps above first. When you are ready, press the button.</p>
          <div className="oj-row"><button className="oj-btn" onClick={practice}>Start the practice</button></div>
        </>
      )}
      {state === 'pre' && <Phase label="Get ready. The sentence plays in" left={left} />}
      {state === 'voice' && <Phase kind="listen" label="Listen" />}
      {state === 'wait' && <Phase label="Recording starts in" left={left} />}
      {state === 'record' && <Phase kind="record" label="Recording. Say the sentence now" left={left} />}
      {state === 'play' && (
        <>
          <p>Play your recording. Can you hear your voice clearly?</p>
          <audio controls src={url} />
          <div className="oj-row">
            <button className="oj-btn" onClick={onDone}>{doneLabel}</button>
            <button className="oj-btn ghost" onClick={practice}>Try again</button>
          </div>
        </>
      )}
    </div>
  )
}

/* ---------- 結果 ---------- */

function Result({ answers, recordings, saving, uploads, onRetry, attemptId }) {
  const mark = list => list.map(it => {
    const a = answers[it.id]
    return { it, value: a ? a.value : null, ok: !!a && a.value === it.answer, failed: !!(a && a.audioFailed) }
  })
  const lis = mark(LISTENING)
  const rea = mark(READING)
  const pts = rows => Math.round(rows.filter(r => r.ok).length / rows.length * 25 * 10) / 10
  const speakingItems = [...REPEAT, ...ASK, PICTURE]

  const table = (title, rows) => (
    <>
      <h2>{title}: {rows.filter(r => r.ok).length} / {rows.length} correct, {pts(rows)} / 25 points</h2>
      <table className="oj-res">
        <thead><tr><th>Question</th><th>Level guide</th><th>Your answer</th><th>Result</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.it.id}>
              <td>{r.it.id}</td>
              <td>{r.it.level}</td>
              <td>{r.value == null ? 'No answer' : r.value}</td>
              <td>{r.failed ? 'Audio failed' : r.ok ? 'Correct' : 'Wrong'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )

  return (
    <div className="oj-card">
      <h1>Your result</h1>
      <p className="oj-small">Listening and reading are scored now. Speaking is scored by a teacher from the recordings below. The total score and level come after that.</p>
      {attemptId && saving !== 'off' && (
        <p>Your certificate will be on this page when a teacher has scored your speaking: <a href={`/ojlc/certificate/${attemptId}`}>/ojlc/certificate/{attemptId.slice(0, 8)}</a></p>
      )}
      <p>
        <span className="oj-big">{pts(lis) + pts(rea)}</span> / 50 points for listening and reading
      </p>
      {table('Listening', lis)}
      {table('Reading', rea)}
      <h2>Speaking: {speakingItems.filter(s => recordings[s.id]).length} / {speakingItems.length} recordings</h2>
      {saving === 'off' && (
        <div className="oj-warn">
          The recordings are kept in this browser only. They disappear when you close or reload this page.
        </div>
      )}
      {saving !== 'off' && (() => {
        const ids = speakingItems.map(s => s.id).filter(id => recordings[id])
        const ok = ids.filter(id => uploads[id] === 'ok').length
        const bad = ids.filter(id => uploads[id] === 'failed').length
        return (
          <div className="oj-warn">
            Saved for scoring: {ok} of {ids.length} recordings.
            {ok < ids.length && bad === 0 && ' Please keep this page open until all are saved.'}
            {bad > 0 && <> {bad} could not be saved. <button type="button" className="oj-btn ghost" style={{ padding: '4px 12px', marginLeft: 8 }} onClick={onRetry}>Try again</button></>}
            {saving === 'failed' && ' The result could not be saved. Please tell your teacher.'}
          </div>
        )
      })()}
      {speakingItems.map(s => {
        const r = recordings[s.id]
        return (
          <div className="oj-rec" key={s.id}>
            <b>{s.id}</b>
            {r
              ? <>
                  <audio controls src={r.url} />
                  <a href={r.url} download={`ojlc-${s.id}.${ext(r.blob)}`}>Download</a>
                  {saving !== 'off' && <span className="oj-small">{uploads[s.id] === 'ok' ? 'Saved' : uploads[s.id] === 'failed' ? 'Not saved' : 'Saving'}</span>}
                </>
              : <span className="oj-small">No recording</span>}
          </div>
        )
      })}
    </div>
  )
}

/* ---------- ページ本体 ---------- */

// 練習の1問（点数なし）。説明 → 問題 → ふり返り の3画面
function tryBlock(key, mode) {
  const t = TRY[key]
  return [
    { type: 'try-intro', key, part: 'Practice' },
    { type: 'try', key, part: 'Practice', heading: `Practice: ${t.title}` },
    { type: 'try-done', key, part: 'Practice', last: mode === 'practice' && key === TRY_ORDER[TRY_ORDER.length - 1] }
  ]
}

function buildSteps(mode) {
  if (mode === 'practice') {
    const steps = [{ type: 'intro' }, { type: 'mic' }]
    TRY_ORDER.forEach(k => steps.push(...tryBlock(k, mode)))
    steps.push({ type: 'practice-end' })
    return steps
  }
  const OPEN = ASK.filter(it => !it.scenario)
  const SCENE = ASK.filter(it => it.scenario)
  const steps = [{ type: 'intro' }, { type: 'mic' }, { type: 'sp-intro' }]
  let n = 0
  steps.push(...tryBlock('repeat', mode))
  REPEAT.forEach((it, i) => steps.push({ type: 'speak', kind: 'repeat', item: it, part: 'Speaking', n: ++n, heading: `Repeat the sentence (${i + 1} of ${REPEAT.length})` }))
  steps.push(...tryBlock('ask', mode))
  OPEN.forEach((it, i) => steps.push({ type: 'speak', kind: 'ask', item: it, part: 'Speaking', n: ++n, heading: `Answer the question (${i + 1} of ${OPEN.length})` }))
  steps.push(...tryBlock('scenario', mode))
  SCENE.forEach((it, i) => steps.push({ type: 'speak', kind: 'ask', item: it, part: 'Speaking', n: ++n, heading: `Speak in this situation (${i + 1} of ${SCENE.length})` }))
  steps.push(...tryBlock('picture', mode))
  steps.push({ type: 'speak', kind: 'picture', item: PICTURE, part: 'Speaking', n: ++n, heading: 'Describe the picture' })
  steps.push({ type: 'lis-intro' })
  steps.push(...tryBlock('listening', mode))
  LISTENING.forEach((it, i) => steps.push({ type: 'listen', item: it, part: 'Listening', n: i + 1, heading: `Listening ${i + 1} of ${LISTENING.length}` }))
  steps.push({ type: 'read-intro' })
  steps.push(...tryBlock('reading', mode))
  READING.forEach((it, i) => steps.push({ type: 'read', item: it, part: 'Reading', n: i + 1, heading: `Reading ${i + 1} of ${READING.length}` }))
  steps.push({ type: 'result' })
  return steps
}

/* 練習のふり返り。話す問題は自分の録音を聞ける。選ぶ問題は正解を出す */
// テストの最後のアンケート。答えは ojlc_feedback に1回だけ保存
function Feedback({ attemptId }) {
  const [f, setF] = useState({ difficulty: '', jlpt: '', unclear: '', tech: '', other: '' })
  const [state, setState] = useState('idle')   // idle | sending | done | failed
  const set = k => e => setF({ ...f, [k]: e.target.value })
  async function submit() {
    setState('sending')
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setState('failed'); return }
    const row = { attempt_id: attemptId, user_id: user.id }
    for (const k of Object.keys(f)) row[k] = f[k].trim() || null
    const { error } = await supabase.from('ojlc_feedback').insert(row)
    setState(error && error.code !== '23505' ? 'failed' : 'done')
  }
  if (state === 'done') return <div className="oj-card"><h2>Thank you</h2><p>Thank you for your feedback. It helps us make the test better.</p></div>
  const box = { font: 'inherit', padding: '8px 10px', border: '1px solid #B6AF9D', width: '100%', boxSizing: 'border-box' }
  return (
    <div className="oj-card">
      <h2>Tell us what you thought</h2>
      <p className="oj-small">This takes about 1 minute. Every question is optional.</p>
      <p><b>How difficult was the test for you?</b><br />
        {[['too_easy', 'Too easy'], ['about_right', 'About right'], ['too_hard', 'Too hard']].map(([v, l]) => (
          <label key={v} style={{ marginRight: 16 }}><input type="radio" name="difficulty" value={v} checked={f.difficulty === v} onChange={set('difficulty')} /> {l}</label>
        ))}
      </p>
      <p><label><b>Do you have a JLPT certificate?</b><br />
        <select value={f.jlpt} onChange={set('jlpt')} style={{ ...box, width: 'auto' }}>
          <option value="">Choose</option>
          <option value="none">No</option>
          {['N5', 'N4', 'N3', 'N2', 'N1'].map(n => <option key={n} value={n}>{n}</option>)}
        </select></label>
      </p>
      <p><label><b>Was any question or instruction hard to understand?</b><br /><textarea rows={3} maxLength={2000} value={f.unclear} onChange={set('unclear')} style={box} /></label></p>
      <p><label><b>Did you have any problems with the audio, microphone or page?</b><br /><textarea rows={3} maxLength={2000} value={f.tech} onChange={set('tech')} style={box} /></label></p>
      <p><label><b>Anything else you would like to tell us?</b><br /><textarea rows={3} maxLength={2000} value={f.other} onChange={set('other')} style={box} /></label></p>
      {state === 'failed' && <div className="oj-warn">Your feedback could not be sent. Please try again.</div>}
      <div className="oj-row"><button className="oj-btn" disabled={state === 'sending'} onClick={submit}>{state === 'sending' ? 'Sending' : 'Send feedback'}</button></div>
    </div>
  )
}

function TryDone({ t, result, isPractice, last, onNext }) {
  const speaking = !t.item.skill
  const url = useMemo(() => (result && result.blob ? URL.createObjectURL(result.blob) : null), [result])
  const opt = v => { const o = t.item.options && t.item.options.find(x => x.value === v); return o ? `${o.value}. ${o.text}` : 'No answer' }
  return (
    <div className="oj-card">
      <h2>Practice finished: {t.title}</h2>
      {speaking && url && (
        <>
          <p>Listen to your answer. In the real test, nobody checks it at this point. It moves on by itself.</p>
          <audio controls src={url} />
        </>
      )}
      {!speaking && result && (
        <>
          <p>Your answer: {opt(result.value)}</p>
          <p>Correct answer: {opt(t.item.answer)}</p>
          {result.value === t.item.answer ? <p>Well done.</p> : <p>That is all right. This one is not scored.</p>}
        </>
      )}
      <p className="oj-small">{isPractice ? 'This was a practice question. Nothing is saved.' : 'This was a practice question. It is not scored.'}</p>
      <div className="oj-row">
        <button className="oj-btn" onClick={onNext}>{isPractice ? (last ? 'Finish' : 'Next practice question') : 'Start the real questions'}</button>
      </div>
    </div>
  )
}

export default function OjlcTest({ mode = 'test' }) {
  const isPractice = mode === 'practice'
  // 組を先に決めてから、問題の並びを作る
  const [formKey] = useState(() => chooseForm())
  const steps = useMemo(() => buildSteps(mode), [mode, formKey])
  const [tryResult, setTryResult] = useState(null)
  const [gate, setGate] = useState('checking')   // checking | guest | used | ok
  // 講師は何回でも受けられる。生徒は無料体験版として1人1回まで（最後まで終えた受験が1回あれば終わり）
  const [isTeacher, setIsTeacher] = useState(false)
  const [usedId, setUsedId] = useState(null)
  const [idx, setIdx] = useState(0)
  const [stream, setStream] = useState(null)
  const [answers, setAnswers] = useState({})
  const [recordings, setRecordings] = useState({})
  const [time, setTime] = useState(null)
  const [name, setName] = useState('')
  const [uploads, setUploads] = useState({})        // 問題番号 → 'ok' | 'failed'
  const [saving, setSaving] = useState('off')       // off | on | failed
  const userRef = useRef(null)
  const attemptRef = useRef(null)
  const pathsRef = useRef({})
  const blobsRef = useRef({})

  useEffect(() => {
    (async () => {
      // 手元で動かすとき（開発用）はサインインなしで開ける。保存もしない。本番では講師だけ
      if (isPractice || process.env.NODE_ENV !== 'production') { setGate('ok'); return }
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setGate('guest'); return }
      userRef.current = user
      const { data } = await supabase.from('teachers').select('id').eq('user_id', user.id).maybeSingle()
      if (data) { setIsTeacher(true); setGate('ok'); return }
      const { data: done } = await supabase.from('ojlc_attempts').select('id').eq('user_id', user.id)
        .not('completed_at', 'is', null).order('completed_at', { ascending: false }).limit(1)
      if (done && done.length) { setUsedId(done[0].id); setGate('used'); return }
      setGate('ok')
    })()
  }, [])

  // 試験が終わったらマイクを止める
  const step = steps[idx]
  useEffect(() => {
    const micDone = step.type === 'lis-intro' || step.type === 'practice-end' || (isPractice && step.type === 'try-intro' && step.key === 'listening')
    if (micDone && stream) stream.getTracks().forEach(t => t.stop())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.type, step.key, stream])

  // 途中で閉じそうになったら確認を出す
  useEffect(() => {
    if (idx === 0 || step.type === 'result' || step.type === 'practice-end') return
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [idx, step.type])

  const next = () => { setIdx(i => Math.min(i + 1, steps.length - 1)); window.scrollTo(0, 0) }
  const saveAnswer = a => { setAnswers(prev => ({ ...prev, [a.id]: a })); next() }
  // 練習の答えは保存しない。ふり返りの画面で見せるだけ
  const saveTry = r => { setTryResult(r); next() }

  // 受験の記録を1行作る。話すパートを始める直前に呼ぶ
  const startAttempt = async () => {
    const user = userRef.current
    if (!user) return
    const id = crypto.randomUUID()
    const { error } = await supabase.from('ojlc_attempts').insert({
      id, user_id: user.id, version: `${LR.version}-${formKey}`, taker_name: name.trim() || null,
      user_agent: navigator.userAgent.slice(0, 300)
    })
    if (error) { setSaving('failed'); return }
    attemptRef.current = id
    setSaving('on')
  }

  // 録音を1本送る。試験の進行は止めない
  const upload = async (id, blob) => {
    const user = userRef.current
    if (!user || !attemptRef.current) return
    const path = `${user.id}/${attemptRef.current}/${id}.${ext(blob)}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: mimeOf(blob), upsert: false })
    const ok = !error || /exists/i.test(error.message || '')
    if (ok) {
      pathsRef.current[id] = path
      // 途中でやめても採点ページに出るよう、1本ごとに記録へ書き足す
      await supabase.from('ojlc_attempts').update({ recordings: { ...pathsRef.current } }).eq('id', attemptRef.current)
    }
    setUploads(prev => ({ ...prev, [id]: ok ? 'ok' : 'failed' }))
  }

  const saveRecording = r => {
    blobsRef.current[r.id] = r.blob
    setRecordings(prev => ({ ...prev, [r.id]: { ...r, url: URL.createObjectURL(r.blob) } }))
    upload(r.id, r.blob)
    next()
  }

  const retryUploads = async () => {
    const failed = Object.keys(uploads).filter(id => uploads[id] === 'failed')
    setUploads(prev => { const n = { ...prev }; failed.forEach(id => delete n[id]); return n })
    for (const id of failed) await upload(id, blobsRef.current[id])
  }

  // 結果の画面に来たら、答えと点数を記録する。録音が送り終わるたびに場所も書き足す
  const uploadedCount = Object.values(uploads).filter(v => v === 'ok').length
  useEffect(() => {
    if (step.type !== 'result' || !attemptRef.current) return
    // 聞く・読むはそれぞれ25点満点。問題数が違っても25点にそろえる
    const points = list => Math.round(list.filter(it => answers[it.id] && answers[it.id].value === it.answer).length / list.length * 25 * 10) / 10
    const plain = {}
    for (const k of Object.keys(answers)) plain[k] = { value: answers[k].value, audioFailed: !!answers[k].audioFailed }
    supabase.from('ojlc_attempts').update({
      completed_at: new Date().toISOString(),
      answers: plain,
      listening_points: points(LISTENING),
      reading_points: points(READING),
      recordings: { ...pathsRef.current }
    }).eq('id', attemptRef.current).then(({ error }) => { if (error) setSaving('failed') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.type, uploadedCount])

  if (gate !== 'ok') {
    return (
      <div className="ng oj">
        <div className="oj-main">
          <div className="oj-card">
            <h1>Online Japanese Language Certificate</h1>
            {gate === 'checking' && <p>Checking your account.</p>}
            {gate === 'guest' && <p>Please <a href="/auth">sign in</a> to your Nihon GO! account, then open this page again.</p>}
            {gate === 'used' && (
              <>
                <p>You have already taken the free trial test. It can be taken once.</p>
                <p><a href={`/ojlc/certificate/${usedId}`}>See your result</a></p>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  const scored = steps.filter(s => s.type === 'speak' || s.type === 'listen' || s.type === 'read')
  const doneCount = steps.slice(0, idx).filter(s => s.type === 'speak' || s.type === 'listen' || s.type === 'read').length

  return (
    <div className="ng oj">
      <div className="oj-bar">
        <div className="oj-bar-in">
          <span><b>OJLC</b><span className="oj-tag">{isPractice ? 'PRACTICE' : isTeacher ? 'PROTOTYPE' : 'FREE TRIAL'}</span></span>
          <span>
            {step.part ? (step.n ? `${step.part} ${step.n}` : step.part) : ''}
            {time != null && <span className={'oj-timer' + (time <= 10 ? ' low' : '')}>{'  '}{Math.floor(time / 60)}:{String(time % 60).padStart(2, '0')}</span>}
          </span>
        </div>
        <div className="oj-prog"><i style={{ width: `${(doneCount / scored.length) * 100}%` }} /></div>
      </div>

      <div className="oj-main">
        {step.type === 'intro' && isPractice && (
          <div className="oj-card">
            <h1>OJLC practice</h1>
            <p>Try one question of each type before you take the test. Nothing is scored and nothing is saved.</p>
            <ul>
              <li>Speaking: repeat a sentence, answer a question, speak in a situation, describe a picture</li>
              <li>Listening: one question</li>
              <li>Reading: one question</li>
            </ul>
            <p>It takes about 5 minutes. Use a quiet room and a computer with a microphone. Chrome works best.</p>
            <p className="oj-small">Your voice is recorded only so you can listen to it on this page. It is not sent anywhere.</p>
            <div className="oj-row"><button className="oj-btn" onClick={next}>Start the practice</button></div>
          </div>
        )}

        {step.type === 'intro' && !isPractice && (
          <div className="oj-card">
            <h1>Online Japanese Language Certificate</h1>
            {isTeacher
              ? <p>This is a prototype for teachers. It is not the live test.</p>
              : <p>This is the free trial version of the test. You can take it once. A teacher scores your speaking, and then your result appears on your result page.</p>}
            <ul>
              <li>Speaking: {REPEAT.length + ASK.length + 1} questions, about 10 minutes</li>
              <li>Listening: {LISTENING.length} questions, about 12 minutes</li>
              <li>Reading: {READING.length} questions, up to 15 minutes</li>
            </ul>
            <p>The whole test takes about 40 minutes. Please do it in one go.</p>
            <p>Use a quiet room and a computer with a microphone. Chrome works best.</p>
            <p>Every audio plays once. You cannot go back to an earlier question.</p>
            <p className="oj-small">Your voice is recorded and saved. Only you and Nihon GO! teachers can listen to it. It is used to score this test and to improve the test.</p>
            <p>
              <label>Your name<br />
                <input value={name} onChange={e => setName(e.target.value)} maxLength={80} style={{ font: 'inherit', padding: '8px 10px', border: '1px solid #B6AF9D', width: '100%', maxWidth: 320 }} />
              </label>
            </p>
            <div className="oj-row"><button className="oj-btn" onClick={next}>Continue</button></div>
          </div>
        )}

        {step.type === 'mic' && <MicCheck stream={stream} setStream={setStream} onDone={next} doneLabel={isPractice ? 'Yes, continue' : 'Yes, start the test'} />}

        {step.type === 'try-intro' && (
          <div className="oj-card">
            <h1>{isPractice ? TRY[step.key].title : `Practice first: ${TRY[step.key].title}`}</h1>
            <ol className="oj-how">{TRY[step.key].how.map((h, i) => <li key={i}>{h}</li>)}</ol>
            <p className="oj-small">{isPractice ? 'Practice question. Nothing is saved.' : 'You will try one practice question first. It is not scored. Then the real questions start.'}</p>
            <div className="oj-row"><button className="oj-btn" onClick={next}>Try it</button></div>
          </div>
        )}

        {step.type === 'try' && (TRY[step.key].item.skill === 'listening'
          ? <ListenItem key={TRY[step.key].item.id} item={TRY[step.key].item} heading={step.heading} onDone={saveTry} />
          : TRY[step.key].item.skill === 'reading'
            ? <ReadItem key={TRY[step.key].item.id} item={TRY[step.key].item} heading={step.heading} onDone={saveTry} onTime={setTime} />
            : <SpeakItem key={TRY[step.key].item.id} item={TRY[step.key].item} kind={TRY[step.key].kind} heading={step.heading} stream={stream} onDone={saveTry} />
        )}

        {step.type === 'try-done' && <TryDone t={TRY[step.key]} result={tryResult} isPractice={isPractice} last={step.last} onNext={() => { setTryResult(null); next() }} />}

        {step.type === 'practice-end' && (
          <div className="oj-card">
            <h1>All done</h1>
            <p>Now you know every question type in the test.</p>
            <ul>
              <li>Speaking: 11 questions, about 8 minutes</li>
              <li>Listening: 10 questions</li>
              <li>Reading: 10 questions</li>
            </ul>
            <p>The whole test takes about 40 minutes. Before each part, you get one practice question like these.</p>
            <div className="oj-row"><button className="oj-btn ghost" onClick={() => { setIdx(0); window.scrollTo(0, 0) }}>Practice again</button></div>
          </div>
        )}

        {step.type === 'sp-intro' && (
          <div className="oj-card">
            <h1>Part 1: Speaking</h1>
            <ul>
              <li>Repeat the sentence: {REPEAT.length} questions. Listen, then say the same sentence.</li>
              <li>Answer the question: 3 questions. You have 5 seconds to think and 30 seconds to speak.</li>
              <li>Speak in a situation: 2 questions. You have 10 seconds to read the situation, then speak for up to 45 seconds.</li>
              <li>Describe the picture: 1 question. Look for 10 seconds, then speak for 60 seconds.</li>
            </ul>
            <p>Answer in Japanese. You can start recording with a button when you are ready. If you do not press it, recording starts by itself and you hear a beep. When recording, the box turns red.</p>
            <p>Each question type starts with one practice question. It is not scored.</p>
            <div className="oj-row"><button className="oj-btn" onClick={async () => { await startAttempt(); next() }}>Start speaking</button></div>
          </div>
        )}

        {step.type === 'speak' && (
          <SpeakItem key={step.item.id} item={step.item} kind={step.kind} heading={step.heading} stream={stream} onDone={saveRecording} />
        )}

        {step.type === 'lis-intro' && (
          <div className="oj-card">
            <h1>Part 2: Listening</h1>
            <p>10 questions. Each audio plays once. You can read the question and the choices while you listen.</p>
            <p>After the audio ends, you have 15 or 20 seconds to answer. Then the test moves on.</p>
            <div className="oj-row"><button className="oj-btn" onClick={next}>Start listening</button></div>
          </div>
        )}

        {step.type === 'listen' && <ListenItem key={step.item.id} item={step.item} heading={step.heading} onDone={saveAnswer} />}

        {step.type === 'read-intro' && (
          <div className="oj-card">
            <h1>Part 3: Reading</h1>
            <p>10 questions. Each question has its own time limit, from 1 to 3 minutes. The time left is shown at the top.</p>
            <div className="oj-row"><button className="oj-btn" onClick={next}>Start reading</button></div>
          </div>
        )}

        {step.type === 'read' && <ReadItem key={step.item.id} item={step.item} heading={step.heading} onDone={saveAnswer} onTime={setTime} />}

        {step.type === 'result' && <Result answers={answers} recordings={recordings} saving={saving} uploads={uploads} onRetry={retryUploads} attemptId={attemptRef.current} />}
        {step.type === 'result' && attemptRef.current && saving !== 'off' && <Feedback attemptId={attemptRef.current} />}
      </div>
    </div>
  )
}
