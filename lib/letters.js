// 文字の練習（ひらがな、カタカナ、N5の漢字）のセットと、復習の記録
import { GAP, localDay } from './vocab'

const ROWS = [
  ['a', 'あいうえお', 'a i u e o'], ['ka', 'かきくけこ', 'ka ki ku ke ko'], ['sa', 'さしすせそ', 'sa shi su se so'],
  ['ta', 'たちつてと', 'ta chi tsu te to'], ['na', 'なにぬねの', 'na ni nu ne no'], ['ha', 'はひふへほ', 'ha hi fu he ho'],
  ['ma', 'まみむめも', 'ma mi mu me mo'], ['ya', 'やゆよわをん', 'ya yu yo wa o n'], ['ra', 'らりるれろ', 'ra ri ru re ro'],
  ['ga', 'がぎぐげご', 'ga gi gu ge go'], ['za', 'ざじずぜぞ', 'za ji zu ze zo'], ['da', 'だぢづでど', 'da ji zu de do'],
  ['ba', 'ばびぶべぼ', 'ba bi bu be bo'], ['pa', 'ぱぴぷぺぽ', 'pa pi pu pe po'],
]
const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60))
const kana = (k, f) => ROWS.map(([id, chars, ro]) => {
  const r = ro.split(' ')
  return { id: k + '-' + id, group: f ? 'Katakana' : 'Hiragana', title: f ? kata(chars) : chars,
    items: Array.from(f ? kata(chars) : chars).map((ch, i) => ({ ch, label: r[i], say: ch })) }
})

// N5の漢字。公式の一覧は公開されていないので、よく使われる字を意味のまとまりで選んだもの。
// 字:よみ:意味
const KANJI = [
  ['numbers', 'Numbers', '一:いち:one 二:に:two 三:さん:three 四:よん:four 五:ご:five 六:ろく:six 七:なな:seven 八:はち:eight 九:きゅう:nine 十:じゅう:ten'],
  ['days', 'Days', '日:ひ:day, sun 月:つき:month, moon 火:ひ:fire 水:みず:water 木:き:tree 金:かね:money, gold 土:つち:earth'],
  ['time', 'Time', '年:とし:year 時:とき:time, hour 分:ふん:minute 半:はん:half 今:いま:now 毎:まい:every 午:ご:noon 前:まえ:before, front 後:あと:after 間:あいだ:between 先:さき:ahead, previous 週:しゅう:week'],
  ['people', 'People', '人:ひと:person 男:おとこ:man 女:おんな:woman 子:こ:child 父:ちち:father 母:はは:mother 友:とも:friend 名:な:name 何:なに:what'],
  ['study', 'School and words', '学:がく:study 校:こう:school 生:せい:life, student 本:ほん:book 語:ご:language 読:よむ:read 書:かく:write 話:はなす:speak 聞:きく:listen 見:みる:see'],
  ['doing', 'Everyday actions', '食:たべる:eat 飲:のむ:drink 行:いく:go 来:くる:come 出:でる:go out 入:はいる:enter 休:やすむ:rest'],
  ['where', 'Where things are', '上:うえ:up, above 下:した:down, below 左:ひだり:left 右:みぎ:right 中:なか:inside 外:そと:outside 東:ひがし:east 西:にし:west 南:みなみ:south 北:きた:north'],
  ['size', 'Size and price', '大:おおきい:big 小:ちいさい:small 高:たかい:tall, expensive 長:ながい:long 新:あたらしい:new 古:ふるい:old 白:しろ:white 百:ひゃく:hundred 千:せん:thousand 万:まん:ten thousand 円:えん:yen'],
  ['places', 'Nature and places', '山:やま:mountain 川:かわ:river 天:てん:sky, heaven 気:き:spirit, air 雨:あめ:rain 電:でん:electricity 車:くるま:car 駅:えき:station 国:くに:country'],
].map(([id, name, s]) => {
  // 意味には空白が入るので、「空白＋漢字＋:」の手前で区切る
  const items = s.split(/ (?=[一-鿿]:)/).map(x => { const [ch, say, label] = x.split(':'); return { ch, say, label } })
  return { id: 'n5-' + id, group: 'N5 kanji', name, title: items.map(x => x.ch).join(''), items }
})

export const SETS = [...kana('h', false), ...kana('k', true), ...KANJI]
export const ALL = SETS.flatMap(s => s.items.map(it => ({ ...it, group: s.group })))

export const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }

// まぎらわしい選択肢を作る：同じセット、足りなければ同じ種類から。
// 読みや意味が同じもの（じ と ぢ など）は選択肢に並べない。
export function choices(it, set, n = 4) {
  const group = it.group || set.group
  const pool = [...shuffle(set.items), ...shuffle(ALL.filter(x => x.group === group))]
  const out = [it]
  for (const x of pool) {
    if (out.length >= n) break
    if (!out.some(o => o.ch === x.ch || o.label === x.label || o.say === x.say)) out.push(x)
  }
  return shuffle(out)
}

// ---- 復習の記録（ログインなしでも使えるように、端末の中だけに残す）----
const KEY = 'ng-letters-v1'
export function progress() { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
export function record(ch, right) {
  const p = progress(), old = p[ch] || { box: 0, due: localDay() }
  // 同じ日に何度正解しても、先に進むのは1回だけ
  const box = !right ? 0 : old.due <= localDay() ? Math.min(old.box + 1, GAP.length - 1) : old.box
  const due = !right ? localDay(1) : old.due <= localDay() ? localDay(GAP[box]) : old.due
  p[ch] = { box, due }
  try { localStorage.setItem(KEY, JSON.stringify(p)) } catch {}
}
export function dueItems() { const p = progress(), t = localDay(); return ALL.filter(x => p[x.ch] && p[x.ch].due <= t) }

export function getSet(id) {
  if (id === 'review') return { id, group: 'Review', name: 'Due today', title: '', items: dueItems().slice(0, 12) }
  return SETS.find(s => s.id === id) || null
}
