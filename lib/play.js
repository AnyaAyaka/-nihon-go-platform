// Google Play に「本当に払われたか」を直接聞く（サーバー側だけで使う）。
//
// 鍵ファイルは使わない。Vercel が本番のサーバーに配る「身分証」（OIDC トークン）を Google に見せて、
// Google Cloud の専用アカウント play-purchases として Play に問い合わせる（Workload Identity Federation）。
// Google 側の設定（プロジェクト nihon-go-platform）
//   ・プール vercel / プロバイダ vercel：発行元 https://oidc.vercel.com/anyaayakas-projects、
//     受け取るのは Vercel の nihon-go-platform の本番（production）だけ
//   ・play-purchases@nihon-go-platform.iam.gserviceaccount.com に「Workload Identity User」を付与
//   ・Play Console の「ユーザーと権限」で play-purchases に、財務データの閲覧と注文・定期購読の管理を許可
// 鍵ファイル（JSON）を GOOGLE_PLAY_SERVICE_ACCOUNT に入れた場合は、そちらを使う（今は使っていない）。

import { google } from 'googleapis'
import { getVercelOidcToken } from '@vercel/oidc'

export const PACKAGE_NAME = 'com.nihongoworld.app'
export const ACCESS_DAYS = 60

const SCOPES = ['https://www.googleapis.com/auth/androidpublisher']
const WIF = {
  type: 'external_account',
  audience: '//iam.googleapis.com/projects/283715351788/locations/global/workloadIdentityPools/vercel/providers/vercel',
  subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
  token_url: 'https://sts.googleapis.com/v1/token',
  service_account_impersonation_url:
    'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/play-purchases@nihon-go-platform.iam.gserviceaccount.com:generateAccessToken',
}

// Play に問い合わせできる状態か（本番の Vercel か、鍵ファイルがあるか）
export function playReady() {
  return !!(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT || process.env.VERCEL_ENV === 'production')
}

let client = null
function publisher() {
  if (client) return client
  let auth
  if (process.env.GOOGLE_PLAY_SERVICE_ACCOUNT) {
    auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT), scopes: SCOPES })
  } else {
    // googleapis に同梱の版を使う（別の版を混ぜると、認証が付かずに Login Required になる）
    auth = google.auth.ExternalAccountClient.fromJSON({
      ...WIF,
      subject_token_supplier: { getSubjectToken: () => getVercelOidcToken() },
    })
    auth.scopes = SCOPES
  }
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

// つながっているかの確認用（管理者だけ）：Play に登録してある定期購読の ID を返す
export async function listSubscriptionIds() {
  const { data } = await publisher().monetization.subscriptions.list({ packageName: PACKAGE_NAME })
  return (data.subscriptions || []).map(s => s.productId)
}
