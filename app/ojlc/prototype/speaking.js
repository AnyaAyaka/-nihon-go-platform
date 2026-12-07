/* OJLC 話すパート 試作問題セット（v0.2、11問）
   出どころ: https://claude.ai/artifact/3onb6fcfjTcpYa5RmBZ11j
   12/3 の変更：繰り返す文を、長めの5本にした。聞いたあと2秒あけてから言わせる。
   日本語の文は画面に出さない。音声だけで出す。
   audio のファイルが置かれていればそれを流し、なければ端末の読み上げで代わりに流す。 */

const A = id => `/ojlc/audio/${id}.mp3`

export const PRACTICE = { id: 'S00', audio: A('S00'), text: 'こんにちは。', recordSec: 5 }

// 繰り返す文。聞いたあと gapSec 秒あけてから録音を始める（音のまま返すのを防ぐため）
export const REPEAT_GAP_SEC = 3

export const REPEAT = [
  { id: 'S01', audio: A('S01'), level: '初級', text: '昨日は雨だったので、どこにも行かないで、家で本を読みました。', recordSec: 9 },
  { id: 'S02', audio: A('S02'), level: '中級', text: '雨が降りそうなので、傘を持っていったほうがいいですよ。', recordSec: 9 },
  { id: 'S03', audio: A('S03'), level: '中級', text: '来週の会議は、木曜日の午後三時に変更になりました。', recordSec: 9 },
  { id: 'S04', audio: A('S04'), level: '上級', text: '予約していた者ですが、人数が一人増えても大丈夫でしょうか。', recordSec: 10 },
  { id: 'S05', audio: A('S05'), level: '上級', text: 'お忙しいところ恐れ入りますが、資料を明日までに送っていただけますか。', recordSec: 11 }
]

export const ASK = [
  { id: 'S06', audio: A('S06'), text: '休みの日は、たいてい何をしていますか。', thinkSec: 5, recordSec: 30 },
  { id: 'S07', audio: A('S07'), text: '最近行った場所の中で、一番よかった所はどこですか。どうしてですか。', thinkSec: 5, recordSec: 30 },
  { id: 'S08', audio: A('S08'), text: '家で仕事をするのと、会社に行って仕事をするのと、どちらがいいと思いますか。理由も話してください。', thinkSec: 5, recordSec: 30 },
  {
    id: 'S09', thinkSec: 10, recordSec: 45,
    scenario: 'You are talking to your boss at work. You need to go to the hospital tomorrow morning, so you want to take the morning off. Ask your boss.'
  },
  {
    id: 'S10', thinkSec: 10, recordSec: 45,
    scenario: 'You are talking to a close friend. Your friend invited you to see a film this weekend, but you cannot go that day. Say no, and suggest another day.'
  }
]

export const PICTURE = {
  id: 'S11', audio: A('S11'), image: '/ojlc/cafe.svg', viewSec: 10, recordSec: 60,
  text: 'この絵で何が起きていますか。このあと、どうなると思いますか。',
  english: 'What is happening in this picture? What do you think will happen next?'
}
