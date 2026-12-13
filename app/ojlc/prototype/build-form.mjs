// 在庫（lesson/items.js）と組み合わせ（lesson/form.js）から、受験画面用の lr-items.json を作る
// 使い方：node app/ojlc/prototype/build-form.mjs
import { ITEMS } from './lesson/items.js'
import { FORMS, FORM_VERSION } from './lesson/form.js'
import fs from 'fs'
const by = Object.fromEntries(ITEMS.map(i => [i.id, i]))
const forms = {}
for (const [key, form] of Object.entries(FORMS)) {
  const out = []
  for (const id of form.reading) {
    const it = by[id]
    out.push({ id, skill: 'reading', level: it.level, jlpt: it.jlpt, question: it.question, passage: it.passage,
      options: it.options.map((t, i) => ({ value: i + 1, text: t })), answer: it.answer, seconds: it.sec })
  }
  for (const id of form.listening) {
    const it = by[id]
    const easy = it.level === '入門' || it.level === '初級'
    out.push({ id, skill: 'listening', level: it.level, jlpt: it.jlpt,
      question: it.readOptions ? 'Listen and choose the best reply.' : it.question,
      options: it.options.map((t, i) => ({ value: i + 1, text: it.readOptions ? '' : t })),
      answer: it.answer, audio: `/ojlc/audio/${id}.mp3`, answerSeconds: easy ? 15 : 20 })
  }
  forms[key] = out
}
fs.writeFileSync(new URL('./lr-items.json', import.meta.url), JSON.stringify({ version: FORM_VERSION, forms }, null, 1))
console.log(Object.entries(forms).map(([k, v]) => `${k}: ${v.length}`).join(', '))
