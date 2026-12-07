import { admin, send, userFrom } from '../../pass/_auth'
import { checkSubscription, acknowledgeSubscription, checkProduct, acknowledgeProduct, ACCESS_DAYS, playReady, listSubscriptionIds } from '../../../../lib/play'

// アプリで Google Play の購入が終わったら、ここに購入トークンが届く。
// Google に直接確かめてから、Reader Pass や JLPT 模試パックを有効にする。
// 同じ購入を別の人のアカウントに使い回せないように、トークンは最初の持ち主に結びつける。
export const dynamic = 'force-dynamic'

const PASS = { reader_pass_month: 'month', reader_pass_year: 'year' }
const PACK = /^jlpt_(n[1-5])_60d$/

async function claim(token, userId, productId, kind, expires) {
  const { data: have } = await admin.from('play_purchases').select('user_id').eq('purchase_token', token).maybeSingle()
  if (have && have.user_id !== userId) return false
  await admin.from('play_purchases').upsert({
    purchase_token: token, user_id: userId, product_id: productId, kind,
    expires_at: expires ? expires.toISOString() : null, updated_at: new Date().toISOString(),
  }, { onConflict: 'purchase_token' })
  return true
}

async function one(p, user) {
  const productId = String(p.productId || '')
  const token = String(p.token || '')
  if (!token || token.length > 1000) return { productId, ok: false, why: 'no token' }

  if (PASS[productId]) {
    const s = await checkSubscription(token)
    if (s.account && s.account !== user.id) return { productId, ok: false, why: 'other account' }
    if (!s.usable) return { productId, ok: false, why: s.state || 'not active' }
    if (!(await claim(token, user.id, s.productId || productId, 'subs', s.expires))) return { productId, ok: false, why: 'other account' }
    if (!s.acknowledged) { try { await acknowledgeSubscription(s.productId || productId, token) } catch (e) { } }
    // サイトで払っている Pass のほうが長く残っていれば、そちらを消さない
    const { data: cur } = await admin.from('reader_pass').select('source, status, current_period_end').eq('user_id', user.id).maybeSingle()
    if (!(cur && cur.status === 'active' && cur.source === 'stripe' && new Date(cur.current_period_end) > s.expires)) {
      await admin.from('reader_pass').upsert({
        user_id: user.id, plan: PASS[s.productId] || PASS[productId], status: 'active',
        current_period_end: s.expires.toISOString(), source: 'play_store', updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
    }
    return { productId, ok: true, until: s.expires }
  }

  const m = PACK.exec(productId)
  if (m) {
    const c = await checkProduct(productId, token)
    if (c.account && c.account !== user.id) return { productId, ok: false, why: 'other account' }
    if (!c.paid) return { productId, ok: false, why: 'not paid' }
    const expires = new Date(c.purchasedAt); expires.setDate(expires.getDate() + ACCESS_DAYS)
    if (!(await claim(token, user.id, productId, 'inapp', expires))) return { productId, ok: false, why: 'other account' }
    if (!c.acknowledged) { try { await acknowledgeProduct(productId, token) } catch (e) { } }
    const { error } = await admin.from('jlpt_subscriptions').upsert({
      user_id: user.id, level: m[1].toUpperCase(),
      purchased_at: c.purchasedAt.toISOString(), expires_at: expires.toISOString(),
      stripe_payment_id: 'play:' + token.slice(0, 120), customer_email: user.email || null,
    }, { onConflict: 'stripe_payment_id' })
    if (error) return { productId, ok: false, why: 'save failed' }
    return { productId, ok: true, until: expires }
  }

  return { productId, ok: false, why: 'unknown product' }
}

export async function POST(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'Please sign in again.' }, 401)
  if (!playReady()) return send({ error: 'In-app purchases are not switched on yet.' }, 503)

  let body = {}
  try { body = await req.json() } catch (e) { return send({ error: 'bad request' }, 400) }
  const list = (Array.isArray(body.purchases) ? body.purchases : []).slice(0, 20)
  if (!list.length) return send({ error: 'Nothing to check.' }, 400)

  const results = []
  for (const p of list) {
    try { results.push(await one(p, user)) }
    catch (e) { console.error('Play check failed:', e?.message); results.push({ productId: p.productId, ok: false, why: 'check failed' }) }
  }
  const okCount = results.filter(r => r.ok).length
  if (!okCount) return send({ error: 'We could not confirm the purchase with Google Play. Please try again in a minute.', results }, 402)
  return send({ results }, 200)
}

// 講師・管理者用の確認：Google Play とつながっているか
export async function GET(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'sign in required' }, 401)
  const { data: p } = await admin.from('profiles').select('role').eq('user_id', user.id).maybeSingle()
  if (!p || !['teacher', 'admin'].includes(p.role)) return send({ error: 'staff only' }, 403)
  if (!playReady()) return send({ ok: false, why: 'not production' }, 200)
  try {
    return send({ ok: true, subscriptions: await listSubscriptionIds() }, 200)
  } catch (e) {
    return send({ ok: false, why: String(e?.message || e).slice(0, 300) }, 200)
  }
}
