import { admin, send, userFrom } from '../../pass/_auth'
import { hasPass, FREE_WORDS } from '../../../../lib/pass'

// 生徒が自分で単語を足す。25語までは無料、そこから先は Pass（またはレッスン生）が要る。
export const dynamic = 'force-dynamic'

const clean = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max)

async function usage(userId) {
  const [{ count }, unlimited] = await Promise.all([
    admin.from('vocab_words').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('source', 'self'),
    hasPass(admin, userId),
  ])
  return { used: count || 0, limit: FREE_WORDS, unlimited }
}

export async function GET(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'sign in required' }, 401)
  const claimed = await claimPending(user)
  return send({ ...(await usage(user.id)), claimed }, 200)
}

// アカウントを作る前に講師が出してくれていた単語を、自分のリストに移す（講師の単語は無料の上限に数えない）
async function claimPending(user) {
  const email = String(user.email || '').toLowerCase()
  if (!email) return 0
  const { data: pend } = await admin.from('vocab_pending').select('term, reading, meaning, set_by').eq('email', email)
  if (!pend?.length) return 0
  const rows = pend.map(w => ({ term: w.term, reading: w.reading, meaning: w.meaning, set_by: w.set_by, user_id: user.id, source: 'teacher' }))
  const { error } = await admin.from('vocab_words').upsert(rows, { onConflict: 'user_id,term', ignoreDuplicates: true })
  if (error) return 0
  await admin.from('vocab_pending').delete().eq('email', email)
  return pend.length
}

export async function POST(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'sign in required' }, 401)

  let body = {}
  try { body = await req.json() } catch (e) { return send({ error: 'bad request' }, 400) }

  const seen = new Set()
  const words = (Array.isArray(body.words) ? body.words : []).slice(0, 100)
    .map(w => ({ term: clean(w.term, 60), reading: clean(w.reading, 60) || null, meaning: clean(w.meaning, 120) }))
    .filter(w => w.term && w.meaning && !seen.has(w.term) && seen.add(w.term))
  if (!words.length) return send({ error: 'Add a word and its meaning.' }, 400)

  // もう入っている単語は数えない
  const { data: have } = await admin.from('vocab_words').select('term')
    .eq('user_id', user.id).in('term', words.map(w => w.term))
  const fresh = words.filter(w => !(have || []).some(h => h.term === w.term))

  const u = await usage(user.id)
  const room = u.unlimited ? fresh.length : Math.max(0, FREE_WORDS - u.used)
  const take = fresh.slice(0, room)

  if (take.length) {
    const { error } = await admin.from('vocab_words').insert(take.map(w => ({ ...w, user_id: user.id, source: 'self' })))
    if (error) return send({ error: error.message }, 500)
  }
  return send({
    added: take.length,
    already: words.length - fresh.length,
    over: fresh.length - take.length,
    used: u.used + take.length,
    limit: FREE_WORDS,
    unlimited: u.unlimited,
  }, 200)
}
