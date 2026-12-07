// Reader Pass：何が無料で、何に Pass が要るか。サーバー側で使う。
// ・N5 のミニテストと文法練習は無料
// ・N4〜N1 は、各レベル最初の5話のミニテストだけ無料
// ・それ以外のミニテスト、N4〜N1 の文法練習、JLPT 模試（Mock 02 以降）は Pass が要る
// ・自分で足す単語は25語まで無料。26語目からは Pass が要る（講師が出した単語は数えない）

export const FREE_WORDS = 25

export const PASS_PRICES = {
  month: { amount: 499, interval: 'month', label: '£4.99 a month' },
  year: { amount: 2999, interval: 'year', label: '£29.99 a year' },
}

export function storyIsFree(id) {
  const m = /^(n[1-5])-(\d+)$/.exec(String(id || ''))
  if (!m) return false
  return m[1] === 'n5' || Number(m[2]) <= 5
}

export function grammarIsFree(lv) {
  return String(lv || '').toLowerCase() === 'n5'
}

export async function hasPass(admin, userId) {
  if (!userId) return false
  const { data } = await admin.from('reader_pass')
    .select('status, current_period_end, source')
    .eq('user_id', userId).maybeSingle()
  if (data && data.status === 'active' && new Date(data.current_period_end) > new Date()) return true
  // Google Play の定期購読は、期限が来たら Google に聞き直す（自動更新されていれば延びている）
  if (data && data.source === 'play_store' && process.env.VERCEL_ENV === 'production') {
    try {
      if (await refreshPlayPass(admin, userId)) return true
    } catch (e) { console.error('Play refresh failed:', e?.message) }
  }
  // 先生のクラスに入っている生徒、個人レッスンの生徒、学校・会社のライセンス、講師と管理者は Pass なしで使える
  // 個人レッスンの生徒も：この120日のうちにレッスンを受けたか、これから予約がある人
  const since = new Date(Date.now() - 120 * 864e5).toISOString()
  const [{ count: inClass }, { count: inOrg }, { data: prof }, { count: lessons }] = await Promise.all([
    admin.from('class_students').select('user_id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'active'),
    admin.from('org_members').select('user_id', { count: 'exact', head: true }).eq('user_id', userId),
    admin.from('profiles').select('role, email').eq('user_id', userId).maybeSingle(),
    admin.from('bookings').select('id', { count: 'exact', head: true }).eq('student_id', userId).eq('status', 'confirmed').gte('end_time', since),
  ])
  if (inClass || inOrg || lessons || (prof && ['teacher', 'admin'].includes(prof.role))) return true
  // 学校が無料にした人（メールで登録。まだアカウントがない人も、登録した時点で無料になる）
  const email = (prof?.email || '').toLowerCase()
  if (!email) return false
  const { count: free } = await admin.from('free_access').select('email', { count: 'exact', head: true }).eq('email', email)
  return !!free
}

async function refreshPlayPass(admin, userId) {
  const { checkSubscription } = await import('./play')
  const { data: rows } = await admin.from('play_purchases').select('purchase_token, product_id')
    .eq('user_id', userId).eq('kind', 'subs').order('updated_at', { ascending: false }).limit(3)
  for (const r of rows || []) {
    const sub = await checkSubscription(r.purchase_token)
    await admin.from('play_purchases').update({
      expires_at: sub.expires ? sub.expires.toISOString() : null, updated_at: new Date().toISOString(),
    }).eq('purchase_token', r.purchase_token)
    if (sub.usable) {
      await admin.from('reader_pass').update({
        status: 'active', current_period_end: sub.expires.toISOString(), updated_at: new Date().toISOString(),
      }).eq('user_id', userId)
      return true
    }
  }
  await admin.from('reader_pass').update({ status: 'ended', updated_at: new Date().toISOString() })
    .eq('user_id', userId).eq('source', 'play_store')
  return false
}
