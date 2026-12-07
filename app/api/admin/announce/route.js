import { Resend } from 'resend'
import { admin, send, userFrom } from '../../pass/_auth'

// 生徒へのお知らせメール。送れるのは管理者だけ。
// 送り先は今レッスンを受けている生徒と無料リストの人。一度送った人には同じお知らせを二度送らない。
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const FROM = 'Nihon GO! London <noreply@nihongo-world.com>'  // nihongolondon.com を Resend に登録したら info@nihongolondon.com に戻す
const REPLY_TO = 'info@nihongolondon.com'
const OWNERS = ['ayaka911.u@gmail.com']

async function staff(req) {
  const user = await userFrom(req)
  if (!user) return null
  const { data: p } = await admin.from('profiles').select('role').eq('user_id', user.id).maybeSingle()
  const email = (user.email || '').toLowerCase()
  return (p?.role === 'admin' || OWNERS.includes(email)) ? { ...user, email } : null
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
function html(text) {
  const body = esc(text)
    .replace(/(https?:\/\/[^\s<]+|app\.nihongo-world\.com[^\s<]*)/g, m => `<a href="${m.startsWith('http') ? m : 'https://' + m}" style="color:#e11d48">${m}</a>`)
    .split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`).join('')
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.6;color:#1e293b;max-width:560px">${body}
<p style="margin:24px 0 0;font-size:12px;color:#94a3b8">You are receiving this because you are a Nihon GO! London student. Reply to this email if you would rather not hear from us.</p></div>`
}

// 送り先：今レッスンを受けている生徒（この30日にレッスンがあった人か、これから予約がある人）、クラスの生徒、無料リストの人
async function recipients(key) {
  const since = new Date(Date.now() - 30 * 864e5).toISOString()
  const [{ data: books }, { data: cls }, { data: free }, { data: done }] = await Promise.all([
    admin.from('bookings').select('student_id').eq('status', 'confirmed').gte('end_time', since),
    admin.from('class_students').select('user_id, email').eq('status', 'active'),
    admin.from('free_access').select('email'),
    admin.from('announcement_sends').select('email').eq('announcement', key),
  ])
  const ids = [...new Set([...(books || []).map(b => b.student_id), ...(cls || []).map(c => c.user_id)].filter(Boolean))]
  const { data: profs } = ids.length ? await admin.from('profiles').select('email').in('user_id', ids) : { data: [] }
  const all = [...new Set([...(profs || []), ...(cls || []), ...(free || [])]
    .map(r => (r.email || '').toLowerCase().trim()).filter(e => e.includes('@')))].sort()
  const sent = new Set((done || []).map(d => d.email))
  return { all, todo: all.filter(e => !sent.has(e)) }
}

// 送り先の確認
export async function GET(req) {
  if (!await staff(req)) return send({ error: 'admin only' }, 403)
  const key = new URL(req.url).searchParams.get('key') || ''
  const r = await recipients(key)
  return send({ total: r.all.length, waiting: r.todo.length, emails: r.todo }, 200)
}

// mode: 'test'（自分にだけ）または 'all'（リスト全員）
export async function POST(req) {
  const me = await staff(req)
  if (!me) return send({ error: 'admin only' }, 403)
  const { key, subject, text, mode } = await req.json().catch(() => ({}))
  if (!key || !subject || !text || subject.length > 200 || text.length > 20000) return send({ error: 'subject and text required' }, 400)
  const resend = new Resend(process.env.RESEND_API_KEY)
  const mail = to => ({ from: FROM, to, reply_to: REPLY_TO, subject, html: html(text), text })

  if (mode === 'test') {
    const r = await resend.emails.send(mail(me.email))
    return send({ ok: !r.error, sent: r.error ? 0 : 1, to: me.email, why: r.error?.message }, 200)
  }
  if (mode !== 'all') return send({ error: 'mode' }, 400)

  const { todo } = await recipients(key)
  let sent = 0, failed = []
  for (let i = 0; i < todo.length; i += 100) {
    const chunk = todo.slice(i, i + 100)
    const r = await resend.batch.send(chunk.map(mail))
    if (r.error) { failed.push(...chunk); continue }
    await admin.from('announcement_sends').insert(chunk.map(email => ({ announcement: key, email })))
    sent += chunk.length
  }
  return send({ ok: failed.length === 0, sent, failed }, 200)
}
