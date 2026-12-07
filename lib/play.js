// Google Play に「本当に払われたか」を直接聞く（サーバー側だけで使う）。
// Google Cloud のサービスアカウントの鍵（JSON）を、Vercel の環境変数 GOOGLE_PLAY_SERVICE_ACCOUNT に入れておく。
// そのサービスアカウントは Play Console の「ユーザーと権限」で、財務データの閲覧と注文・定期購読の管理を許可しておく。

import { google } from 'googleapis'

export const PACKAGE_NAME = 'com.nihongoworld.app'
export const ACCESS_DAYS = 60

let client = null
function publisher() {
  if (client) return client
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT
  if (!raw) throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT is not set')
  const credentials = JSON.parse(raw)
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/androidpublisher'],
  })
  client = google.androidpublisher({ version: 'v3', auth })
  return client
}

// 定期購読。いつまで使えるかと、今の状態を返す
export async function checkSubscription(token) {
  const { data } = await publisher().purchases.subscriptionsv2.get({ packageName: PACKAGE_NAME, token })
  const item = (data.lineItems || [])[0] || {}
  const state = data.subscriptionState || ''
  const expires = item.expiryTime ? new Date(item.expiryTime) : null
  // 有効、猶予期間中、解約済みだが期限前、は使える
  const usable = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'].includes(state)
    && expires && expires > new Date()
  return {
    productId: item.productId || null,
    expires,
    usable: !!usable,
    state,
    account: data.externalAccountIdentifiers?.obfuscatedExternalAccountId || null,
    acknowledged: data.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  }
}

export async function acknowledgeSubscription(productId, token) {
  await publisher().purchases.subscriptions.acknowledge({
    packageName: PACKAGE_NAME, subscriptionId: productId, token, requestBody: {},
  })
}

// 買い切り（模試パック）
export async function checkProduct(productId, token) {
  const { data } = await publisher().purchases.products.get({ packageName: PACKAGE_NAME, productId, token })
  return {
    paid: data.purchaseState === 0,
    purchasedAt: data.purchaseTimeMillis ? new Date(Number(data.purchaseTimeMillis)) : new Date(),
    account: data.obfuscatedExternalAccountId || null,
    acknowledged: data.acknowledgementState === 1,
  }
}

export async function acknowledgeProduct(productId, token) {
  await publisher().purchases.products.acknowledge({
    packageName: PACKAGE_NAME, productId, token, requestBody: {},
  })
}
