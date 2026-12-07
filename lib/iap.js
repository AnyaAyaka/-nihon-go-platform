// アプリ内課金（Google Play）。RevenueCat などの外のサービスは使わず、Play と直接やりとりする。
// サイトのブラウザ版では読み込まれない（アプリの中で、使う時だけ import する）。
//
// 流れ
//   1. アプリが Play の購入画面を出す（@capgo/native-purchases）
//   2. 買えたら、Play が出した「購入トークン」を /api/iap/google に送る
//   3. サーバーが Google に直接「本当に払われたか」を確かめて、Reader Pass や模試パックを有効にする
//
// 商品ID（Play Console に同じ名前で作ってある、または作る）
//   定期購読：reader_pass_month（基本プラン monthly）、reader_pass_year（基本プラン yearly）
//   買い切り：jlpt_n5_60d, jlpt_n4_60d, jlpt_n3_60d, jlpt_n2_60d, jlpt_n1_60d
// iPhone 版はまだ。App Store の確認の仕組みを作るまで、iPhone では「準備中」と出す。

import { nativePlatform } from './native'
import { supabase } from './supabase'

export function jlptProductId(level) {
  return `jlpt_${String(level).toLowerCase()}_60d`
}

export function passProductId(plan) {
  return plan === 'year' ? 'reader_pass_year' : 'reader_pass_month'
}

const PLAN_ID = { reader_pass_month: 'monthly', reader_pass_year: 'yearly' }

async function plugin() {
  if (nativePlatform() !== 'android') throw new Error('In-app purchases are coming soon on this device.')
  return import('@capgo/native-purchases')
}

async function product(id, type) {
  const { NativePurchases, PURCHASE_TYPE } = await plugin()
  const { products } = await NativePurchases.getProducts({
    productIdentifiers: [id],
    productType: type === 'subs' ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
  })
  return products && products[0] ? products[0] : null
}

// 買えたあと、サーバーで確かめてもらう
async function verify(items) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  const r = await fetch('/api/iap/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ purchases: items }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'We could not confirm the purchase. Please try Restore purchases.')
  return j
}

async function buy(id, type, userId) {
  const p = await product(id, type)
  if (!p) throw new Error('This is not available in the store yet.')
  const { NativePurchases, PURCHASE_TYPE } = await plugin()
  let t
  try {
    t = await NativePurchases.purchaseProduct({
      productIdentifier: id,
      planIdentifier: type === 'subs' ? PLAN_ID[id] : undefined,
      productType: type === 'subs' ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
      // 模試パックは60日たったらまた買えるように「使い切り」にする
      isConsumable: type === 'inapp',
      // 誰が買ったかを Google 側の記録にも残す（Supabase のユーザーID）
      appAccountToken: userId,
    })
  } catch (e) {
    const msg = String((e && (e.message || e.code)) || '')
    if (/cancel/i.test(msg) || e?.code === '1' || e?.code === 1) return { cancelled: true }
    throw e
  }
  if (!t || !t.purchaseToken) throw new Error('The store did not return a receipt. Please try Restore purchases.')
  await verify([{ productId: id, token: t.purchaseToken, type }])
  return { ok: true }
}

// ---- JLPT 模試パック（買い切り、60日） ----

export async function jlptStorePrice(level, _userId) {
  try {
    const p = await product(jlptProductId(level), 'inapp')
    return p ? p.priceString : null
  } catch (e) {
    return null
  }
}

export function buyJlptPack(level, userId) {
  return buy(jlptProductId(level), 'inapp', userId)
}

// ---- Reader Pass（定期購読） ----

export async function passStorePrice(plan, _userId) {
  try {
    const p = await product(passProductId(plan), 'subs')
    return p ? p.priceString : null
  } catch (e) {
    return null
  }
}

export function buyPass(plan, userId) {
  return buy(passProductId(plan), 'subs', userId)
}

// 機種変更や再インストールのあと、Play で買ったものを取り戻す
export async function restorePurchases(_userId) {
  const { NativePurchases, PURCHASE_TYPE } = await plugin()
  const items = []
  for (const type of ['subs', 'inapp']) {
    const { purchases } = await NativePurchases.getPurchases({
      productType: type === 'subs' ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
    })
    for (const p of purchases || []) {
      if (p.purchaseToken) items.push({ productId: p.productIdentifier, token: p.purchaseToken, type })
    }
  }
  if (items.length) await verify(items)
  return { ok: true, found: items.length }
}
