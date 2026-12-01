// クリスマス・年末年始の休暇期間は、チケットの有効期限に数えない。
// 対象は 2026年12月21日 〜 2027年1月3日 の2週間（ロンドン時間。冬はGMTなのでUTCと同じ）。
//
// 購入ページの案内（app/subscription/page.js）と、
// 購入時の期限計算（app/api/webhooks/stripe/route.js）の両方がここを見る。
// 来年も同じ対応をするなら、下の2つの日付だけ書き換える。

export const HOLIDAY_START = Date.UTC(2026, 11, 21, 0, 0, 0) // 12月21日 0:00
export const HOLIDAY_END = Date.UTC(2027, 0, 4, 0, 0, 0)     // 1月4日 0:00（1月3日の終わり）

const DAY_MS = 24 * 60 * 60 * 1000

// start から「有効日数 days 日分」先の期限を返す。
// 期間が休暇にかかる場合、かかった休暇の日数だけ期限が後ろにずれる。
//   例）12月1日 + 28日  → 通常は12月29日。休暇14日を数えないので 1月12日
//   例）12月28日 + 28日 → 休暇の残り7日を数えないので 2月1日
//   例）1月10日 + 28日  → 休暇に関係なし。2月7日
export function addValidityDays(start, days) {
  const startMs = new Date(start).getTime()
  const rawEndMs = startMs + days * DAY_MS

  if (startMs >= HOLIDAY_END || rawEndMs <= HOLIDAY_START) {
    return new Date(rawEndMs)
  }

  const skippedMs = HOLIDAY_END - Math.max(startMs, HOLIDAY_START)
  return new Date(rawEndMs + skippedMs)
}

// 購入ページに休暇の案内を出す期間。1月3日が終わったら自動で消える。
export function showHolidayNotice(now = Date.now()) {
  return now < HOLIDAY_END
}
