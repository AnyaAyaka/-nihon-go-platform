// 2027年1月1日からのレッスン新価格。
// ロンドン時間 2027-01-01 00:00（1月はGMTなのでUTCと同じ）を過ぎると自動で新価格に切り替わる。
// トライアルは据え置きなのでここには入れない。
// 旧価格のStripe価格IDは消さない（年内に買ったチケットの付与に使う）。

export const NEW_PRICING_FROM = Date.UTC(2027, 0, 1, 0, 0, 0)

export function isNewPricing(now = Date.now()) {
  return now >= NEW_PRICING_FROM
}

// 購入ページのプランid → 新価格
export const PRICING_2027 = {
  premium_single:       { price: 48,  oldPriceId: 'price_1UG25BD1Jzw9CFosBTowJkZL', priceId: 'price_1Ugm8ZD1Jzw9CFosJNA8FPFj' },
  online_single:        { price: 39,  oldPriceId: 'price_1THK0jD1Jzw9CFosdvfDwLmB', priceId: 'price_1Ugm4WD1Jzw9CFosTJOd5QE3' },
  online:               { price: 136, oldPriceId: 'price_1SKoMdD1Jzw9CFossg3r23ni', priceId: 'price_1Ugm5ND1Jzw9CFosg3zMUlg5', description: '£34/lesson - Save £20 - 55 min' },
  online_pair_single:   { price: 55,  oldPriceId: 'price_1TzfxKD1Jzw9CFos2aN50tfv', priceId: 'price_1Ugm6tD1Jzw9CFos5r5RP5Tz', description: 'Pay as you go - £27.50 each - 55 min' },
  online_pair:          { price: 188, oldPriceId: 'price_1TzfyPD1Jzw9CFos3GjCTV28', priceId: 'price_1Ugm7HD1Jzw9CFosDKd46XbN', description: '£23.50 each per lesson - 55 min' },
  inperson_single:      { price: 55,  oldPriceId: 'price_1THK10D1Jzw9CFosCXP59bx0', priceId: 'price_1Ugm65D1Jzw9CFosnSB3l2AQ' },
  inperson:             { price: 196, oldPriceId: 'price_1SKoNHD1Jzw9CFos5bXzv5br', priceId: 'price_1Ugm6VD1Jzw9CFosukxkUMYn', description: '£49/lesson - Save £24 - London or Manchester - 55 min' },
  inperson_pair_single: { price: 77,  oldPriceId: 'price_1TzfgLD1Jzw9CFosW5qXrqMn', priceId: 'price_1Ugm7fD1Jzw9CFos7b87w27A', description: 'Pay as you go - £38.50 each - London or Manchester - 55 min' },
  inperson_pair:        { price: 280, oldPriceId: 'price_1TzfhND1Jzw9CFospXLOaebd', priceId: 'price_1Ugm83D1Jzw9CFosoKzeeYTk', description: '£35 each per lesson - London or Manchester - 55 min' }
}

// 購入ページ用: 切り替え後は新しい値段・説明・価格IDに差し替える
export function applyPricing(plans, now = Date.now()) {
  if (!isNewPricing(now)) return plans
  return plans.map((plan) => {
    const next = PRICING_2027[plan.id]
    if (!next) return plan
    const { oldPriceId, ...rest } = next
    return { ...plan, ...rest }
  })
}

// サーバー用: 端末の時計がずれていても、その時点で正しい価格IDで決済させる
export function resolvePriceId(priceId, now = Date.now()) {
  const useNew = isNewPricing(now)
  for (const p of Object.values(PRICING_2027)) {
    if (priceId === p.oldPriceId || priceId === p.priceId) {
      return useNew ? p.priceId : p.oldPriceId
    }
  }
  return priceId
}
