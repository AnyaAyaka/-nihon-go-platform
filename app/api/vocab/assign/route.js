import { Resend } from 'resend'
import { admin, send, userFrom } from '../../pass/_auth'

// 講師がレッスンのあとに単語を出す。クラス全員か、メールアドレスで個人の生徒に。
// 出した単語は生徒の「Words」に入り、生徒にメールが届く。講師が出した単語は無料の25語に数えない。
export const dynamic = 'force-dynamic'

const resend = new Resend(process.env.RESEND_API_KEY)
const APP = 'https://app.nihongo-world.com'
const FROM = 'Nihon GO! World <noreply@nihongo-world.com>'
const clean = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max)
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

async function isTeacher(userId) {
  const [{ data: t }, { data: p }] = await Promise.all([
    admin.from('teachers').select('is_active').eq('user_id', userId).maybeSingle(),
    admin.from('profiles').select('role').eq('user_id', userId).maybeSingle(),
  ])
  return !!((t && t.is_active) || (p && ['teacher', 'admin'].includes(p.role)))
}

export async function POST(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'sign in required' }, 401)

  let body = {}
  try { body = await req.json() } catch (e) { return send({ error: 'bad request' }, 400) }
  const { classId, emails } = body

  const seen = new Set()
  const words = (Array.isArray(body.words) ? body.words : []).slice(0, 60)
    .map(w => ({ term: clean(w.term, 60), reading: clean(w.reading, 60) || null, meaning: clean(w.meaning, 120) }))
    .filter(w => w.term && w.meaning && !seen.has(w.term) && seen.add(w.term))
  if (!words.length) return send({ error: '単語と意味を入れてください' }, 400)

  // 出す相手を決める
  let students = []   // { user_id, email }
  let missing = []
  if (classId) {
    const { data: klass } = await admin.from('classes').select('id, org_id').eq('id', classId).single()
    if (!klass) return send({ error: 'class not found' }, 404)
    const { count: mine } = await admin.from('org_members').select('org_id', { count: 'exact', head: true })
      .eq('org_id', klass.org_id).eq('user_id', user.id)
    if (!mine) return send({ error: 'not your class' }, 403)
    const { data: st } = await admin.from('class_students').select('user_id, email')
      .eq('class_id', classId).eq('status', 'active')
    students = (st || []).filter(s => s.user_id)
    missing = (st || []).filter(s => !s.user_id).map(s => s.email)
  } else {
    if (!(await isTeacher(user.id))) return send({ error: '講師のアカウントでサインインしてください' }, 403)
    const list = (Array.isArray(emails) ? emails : []).map(e => clean(e, 200).toLowerCase()).filter(Boolean).slice(0, 30)
    if (!list.length) return send({ error: '生徒のメールアドレスを入れてください' }, 400)
    const { data: pr } = await admin.from('profiles').select('user_id, email').in('email', list)
    students = (pr || []).filter(p => p.user_id).map(p => ({ user_id: p.user_id, email: String(p.email).toLowerCase() }))
    missing = list.filter(e => !students.some(s => s.email === e))
  }
  if (!students.length) return send({ sent: 0, missing }, 200)

  const rows = students.flatMap(s => words.map(w => ({
    ...w, user_id: s.user_id, source: 'teacher', set_by: user.id, class_id: classId || null,
  })))
  const { error } = await admin.from('vocab_words').upsert(rows, { onConflict: 'user_id,term', ignoreDuplicates: true })
  if (error) return send({ error: error.message }, 500)

  // 生徒にお知らせ。送れなくても単語は入っている
  const list = words.slice(0, 12).map(w =>
    `<li style="margin:2px 0"><strong>${esc(w.term)}</strong>${w.reading ? `（${esc(w.reading)}）` : ''}　${esc(w.meaning)}</li>`).join('')
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.7;color:#1C2226;max-width:520px;margin:0 auto">
    <p>Your teacher has added ${words.length} ${words.length === 1 ? 'word' : 'words'} from today's lesson.</p>
    <ul style="padding-left:18px">${list}</ul>${words.length > 12 ? `<p>and ${words.length - 12} more.</p>` : ''}
    <p style="margin:22px 0"><a href="${APP}/my/words" style="display:inline-block;background:#1C2226;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:700">Practise now</a></p>
    <p style="color:#5D6970;font-size:13px">A few minutes today, then the words come back on their own when it is time to review.</p>
    <p style="margin:28px 0 0;font-size:12px;color:#5D6970;border-top:1px solid #D9DEDB;padding-top:12px">Nihon GO! World　<a href="https://nihongo-world.com" style="color:#27477A">nihongo-world.com</a></p></div>`

  let sent = 0
  for (const s of students) {
    if (!s.email) continue
    try {
      const r = await resend.emails.send({ from: FROM, to: s.email, subject: 'New words from your lesson', html })
      if (!r?.error) sent++
    } catch (e) { /* 単語は入っているので続ける */ }
  }
  return send({ students: students.length, words: words.length, sent, missing }, 200)
}

// 講師が出した単語の、生徒ごとの覚え具合。管理者は全員分を見られる。
export async function GET(req) {
  const user = await userFrom(req)
  if (!user) return send({ error: 'sign in required' }, 401)
  if (!await isTeacher(user.id)) return send({ error: 'teachers only' }, 403)
  const { data: me } = await admin.from('profiles').select('role').eq('user_id', user.id).maybeSingle()
  let q = admin.from('vocab_words').select('user_id, term, reading, meaning, box, due_on, wrong_count, last_seen, created_at, set_by')
    .eq('source', 'teacher').order('created_at', { ascending: false }).limit(3000)
  if (me?.role !== 'admin') q = q.eq('set_by', user.id)
  const { data: rows } = await q
  const ids = [...new Set((rows || []).map(r => r.user_id))]
  const { data: profs } = ids.length ? await admin.from('profiles').select('user_id, email, full_name').in('user_id', ids) : { data: [] }
  const byId = Object.fromEntries((profs || []).map(p => [p.user_id, p]))
  const students = {}
  for (const r of rows || []) {
    const s = students[r.user_id] ||= { email: byId[r.user_id]?.email || '', name: byId[r.user_id]?.full_name || '', words: [], last: null }
    s.words.push({ term: r.term, reading: r.reading, meaning: r.meaning, box: r.box, due_on: r.due_on, wrong: r.wrong_count, seen: r.last_seen })
    if (r.last_seen && (!s.last || r.last_seen > s.last)) s.last = r.last_seen
  }
  return send({ students: Object.values(students).sort((a, b) => String(b.last || '').localeCompare(String(a.last || ''))) }, 200)
}
