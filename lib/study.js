import { supabase } from './supabase'
import { localDay } from './vocab'

// 勉強した日を記録する（連続記録のため）。1日1行、やった回数を数える。
const seen = new Set()
export async function markStudy() {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const uid = session?.user?.id
    if (!uid) return
    const day = localDay()
    if (seen.has(day)) return
    seen.add(day)
    const { error } = await supabase.from('study_days').insert({ user_id: uid, day })
    if (error) {
      const { data } = await supabase.from('study_days').select('actions').eq('user_id', uid).eq('day', day).maybeSingle()
      await supabase.from('study_days').update({ actions: (data?.actions || 1) + 1 }).eq('user_id', uid).eq('day', day)
    }
  } catch {}
}

// 今日まで（今日まだなら昨日まで）何日続いているか
export function streakFrom(days) {
  const set = new Set(days)
  let n = 0
  let d = set.has(localDay()) ? 0 : -1
  while (set.has(localDay(d))) { n++; d-- }
  return n
}
