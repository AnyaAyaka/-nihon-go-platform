// 単語クイズの選択肢を作る。
// 自分の単語が少なくても4択にできるように、よく使う単語を足しておく。
const COMMON = `食べる:たべる:to eat|始める:はじめる:to begin|集める:あつめる:to collect|決める:きめる:to decide|閉める:しめる:to close|開ける:あける:to open|見せる:みせる:to show|覚える:おぼえる:to memorise|教える:おしえる:to teach|忘れる:わすれる:to forget|出かける:でかける:to go out|起きる:おきる:to get up|借りる:かりる:to borrow
飲む:のむ:to drink|読む:よむ:to read|休む:やすむ:to rest|書く:かく:to write|歩く:あるく:to walk|働く:はたらく:to work|泳ぐ:およぐ:to swim|話す:はなす:to speak|返す:かえす:to give back|探す:さがす:to look for|買う:かう:to buy|習う:ならう:to learn|洗う:あらう:to wash|待つ:まつ:to wait|持つ:もつ:to hold|遊ぶ:あそぶ:to play|作る:つくる:to make|送る:おくる:to send|座る:すわる:to sit
高い:たかい:expensive, tall|安い:やすい:cheap|新しい:あたらしい:new|古い:ふるい:old|忙しい:いそがしい:busy|楽しい:たのしい:fun|難しい:むずかしい:difficult|暑い:あつい:hot (weather)|寒い:さむい:cold (weather)|静か:しずか:quiet|便利:べんり:convenient|有名:ゆうめい:famous|元気:げんき:healthy, lively
学校:がっこう:school|会社:かいしゃ:company|電車:でんしゃ:train|天気:てんき:weather|料理:りょうり:cooking|約束:やくそく:promise|旅行:りょこう:trip|仕事:しごと:work, job|時間:じかん:time|問題:もんだい:problem|病院:びょういん:hospital|図書館:としょかん:library|駅:えき:station|朝:あさ:morning|傘:かさ:umbrella|荷物:にもつ:luggage
ちょっと:ちょっと:a little|たくさん:たくさん:a lot|ゆっくり:ゆっくり:slowly|もちろん:もちろん:of course|やっぱり:やっぱり:as expected|テレビ:テレビ:television|レストラン:レストラン:restaurant|パソコン:パソコン:computer|コーヒー:コーヒー:coffee`
  .split(/[|\n]/).map(x => { const [term, reading, meaning] = x.split(':'); return { term, reading, meaning } })

export const sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }
const KANJI = /[一-鿿]/
const low = s => String(s || '').trim().toLowerCase()

// 答えに似ている語を3つ選ぶ。似ているほどまぎらわしくて、いい練習になる。
function decoys(w, all, key) {
  const read = x => x.reading || x.term
  const near = x => {
    let n = Math.random() * 1.5
    if (read(x).slice(-1) === read(w).slice(-1)) n += 2
    if (Math.abs(read(x).length - read(w).length) <= 1) n += 1
    if (KANJI.test(x.term) === KANJI.test(w.term)) n += 3
    if (/^to /.test(low(x.meaning)) === /^to /.test(low(w.meaning))) n += 1
    if (x.id) n += 1.5   // 自分の単語を優先
    return n
  }
  const pool = [...all, ...COMMON].filter(x => x.id !== w.id && x[key] && x.term !== w.term && read(x) !== read(w)
    && low(x.meaning) !== low(w.meaning)).map(x => [near(x), x[key]]).sort((a, b) => b[0] - a[0])
  const out = []
  for (const [, v] of pool) { if (low(v) !== low(w[key]) && !out.some(o => low(o) === low(v))) out.push(v); if (out.length === 3) break }
  return out
}

const LABEL = { meaning: 'What does this mean?', word: 'Which word is it?', reading: 'How do you read this?', listen: 'Listen. What does it mean?' }
export function ask(w, kind, all) {
  const key = kind === 'word' ? 'term' : kind === 'reading' ? 'reading' : 'meaning'
  return { w, kind, label: LABEL[kind], q: kind === 'word' ? w.meaning : kind === 'listen' ? '' : w.term,
    sub: kind === 'meaning' && w.reading !== w.term ? w.reading : '', a: w[key], o: sh([w[key], ...decoys(w, all, key)]) }
}

// 1回分の問題。1つの単語が、形を変えて何度か出る（単語が多い日は、1語あたりの回数を減らす）。
// 1周目に意味、2周目からは語ごとに順番を混ぜる。同じ語が続けて出ないように、1周ずつ並べる。
export function makeQuiz(words, all) {
  const per = words.length <= 6 ? 4 : words.length <= 10 ? 3 : words.length <= 14 ? 2 : 1
  const plan = words.map((w, i) => {
    const kinds = ['listen', 'word', ...(KANJI.test(w.term) && w.reading ? ['reading'] : [])]
    // 1語1問の日は、覚え具合に合わせた問題にする
    if (per === 1) return [['meaning', ...kinds][Math.min(w.box, kinds.length)]]
    return ['meaning', ...(i % 2 ? sh(kinds) : sh(kinds).reverse())].slice(0, per)
  })
  const out = []
  for (let r = 0; r < per; r++) {
    let round = sh(words.map((w, i) => [w, plan[i][r]]).filter(x => x[1]))
    if (round.length > 1 && out.length && round[0][0].id === out[out.length - 1].w.id) round = [...round.slice(1), round[0]]
    round.forEach(([w, k]) => out.push(ask(w, k, all)))
  }
  return out
}
