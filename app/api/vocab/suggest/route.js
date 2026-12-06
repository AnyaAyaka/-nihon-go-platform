import { admin, send, userFrom } from '../../pass/_auth'
import { hasPass } from '../../../../lib/pass'

// AIで単語を埋める。
//   { terms: ['温める', ...] }  → 読みと英語の意味を付けて返す
//   { image: 'data:image/jpeg;base64,...' } → 教科書やノートの写真から単語を拾って返す
// ここでは保存しない。生徒が確かめてから /api/vocab/words で足す（25語の上限はそちらで見る）。
// 費用を抑えるため、1日に使える回数を決めておく。
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const LIMITS = { free: { photos: 3, lookups: 30 }, pass: { photos: 20, lookups: 200 } }

const SYSTEM = `You help learners build vocabulary lists. Reply with JSON only, in the form
{"words":[{"term":"","reading":"","meaning":""}]}.
term: the word exactly as written (dictionary form for verbs and adjectives).
reading: for Japanese words that contain kanji, the reading in hiragana; otherwise "".
meaning: a short English gloss, 1 to 5 words, the sense a learner at this level would need.
Never invent words that are not there.`

async function ask(content) {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new Error('not set up')
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content }],
    }),
  })
  if (!r.ok) throw new Error('ai ' + r.status)
  const j = await r.json()
  const out = JSON.parse(j.choices?.[0]?.message?.content || '{}')
  const clean = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n)
  return (Array.isArray(out.words) ? out.words : []).slice(0, 60)
    .map(w => ({ term: clean(w.term, 60), reading: clean(w.reading, 60), meaning: clean(w.meaning, 120) }))
    .filter(w => w.term && w.meaning)
}

export async function POST(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'sign in required' }, 401)
  if (!process.env.OPENAI_API_KEY) return send({ error: 'This is not switched on yet.' }, 503)

  let body = {}
  try { body = await req.json() } catch (e) { return send({ error: 'bad request' }, 400) }
  const photo = typeof body.image === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(body.image)
  const terms = (Array.isArray(body.terms) ? body.terms : []).map(t => String(t || '').trim().slice(0, 60)).filter(Boolean).slice(0, 30)
  if (!photo && !terms.length) return send({ error: 'Nothing to look up.' }, 400)
  if (photo && body.image.length > 4_000_000) return send({ error: 'That photo is too large.' }, 400)

  // 今日の回数
  const day = new Date().toISOString().slice(0, 10)
  const lim = (await hasPass(admin, user.id)) ? LIMITS.pass : LIMITS.free
  const { data: u } = await admin.from('vocab_ai_usage').select('photos, lookups').eq('user_id', user.id).eq('day', day).maybeSingle()
  const used = u || { photos: 0, lookups: 0 }
  if (photo && used.photos >= lim.photos) return send({ error: `You can scan ${lim.photos} photos a day. Try again tomorrow.` }, 429)
  if (!photo && used.lookups + terms.length > lim.lookups) return send({ error: 'That is enough look-ups for today. Try again tomorrow.' }, 429)

  let words
  try {
    words = photo
      ? await ask([
          { type: 'text', text: 'List the vocabulary on this textbook page or note: the words being taught, not every word on the page.' },
          { type: 'image_url', image_url: { url: body.image } },
        ])
      : await ask(`Give the reading and meaning for each of these words:\n${terms.join('\n')}`)
  } catch (e) {
    return send({ error: 'Could not read that. Try again.' }, 502)
  }

  await admin.from('vocab_ai_usage').upsert({
    user_id: user.id, day,
    photos: used.photos + (photo ? 1 : 0),
    lookups: used.lookups + (photo ? 0 : terms.length),
  }, { onConflict: 'user_id,day' })

  return send({ words }, 200)
}
