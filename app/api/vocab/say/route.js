import { admin } from '../../pass/_auth'

// 単語の音声（mp3）。誰かの単語リストに入っている語だけ作る。一度作った音声は CDN に長く残る。
export const dynamic = 'force-dynamic'

export async function GET(req) {
  const t = (new URL(req.url).searchParams.get('t') || '').trim()
  if (!t || t.length > 40 || !/[぀-ヿ一-鿿]/.test(t)) return new Response('bad', { status: 400 })
  if (!process.env.OPENAI_API_KEY) return new Response('off', { status: 503 })
  const { count } = await admin.from('vocab_words').select('id', { count: 'exact', head: true }).or(`term.eq.${JSON.stringify(t)},reading.eq.${JSON.stringify(t)}`)
  if (!count) return new Response('unknown word', { status: 404 })

  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'nova', input: t, response_format: 'mp3',
      instructions: 'Read this Japanese word clearly at a natural, slightly slow pace, in standard Tokyo Japanese.' }),
  })
  if (!r.ok) return new Response('tts failed', { status: 502 })
  return new Response(await r.arrayBuffer(), {
    headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable' },
  })
}
