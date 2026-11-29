/* OJLC 話すパート 試作問題セット（14問）
   出どころ: https://claude.ai/artifact/3onb6fcfjTcpYa5RmBZ11j
   日本語の文は画面に出さない。音声だけで出す。 */

export const PRACTICE = { id: 'S00', text: 'こんにちは。', recordSec: 5 }

export const REPEAT = [
  { id: 'S01', level: '入門', text: '今日は寒いですね。', recordSec: 5 },
  { id: 'S02', level: '入門', text: '駅まで歩いて十分です。', recordSec: 5 },
  { id: 'S03', level: '初級', text: '昨日、友達と映画を見に行きました。', recordSec: 6 },
  { id: 'S04', level: '初級', text: 'すみません、この電車は空港に行きますか。', recordSec: 7 },
  { id: 'S05', level: '中級', text: '雨が降りそうなので、傘を持っていったほうがいいですよ。', recordSec: 9 },
  { id: 'S06', level: '中級', text: '来週の会議は、木曜日の午後三時に変更になりました。', recordSec: 9 },
  { id: 'S07', level: '上級', text: '予約していた者ですが、人数が一人増えても大丈夫でしょうか。', recordSec: 10 },
  { id: 'S08', level: '上級', text: 'お忙しいところ恐れ入りますが、資料を明日までに送っていただけますか。', recordSec: 11 }
]

export const ASK = [
  { id: 'S09', text: '休みの日は、たいてい何をしていますか。', thinkSec: 5, recordSec: 30 },
  { id: 'S10', text: '最近行った場所の中で、一番よかった所はどこですか。どうしてですか。', thinkSec: 5, recordSec: 30 },
  { id: 'S11', text: '家で仕事をするのと、会社に行って仕事をするのと、どちらがいいと思いますか。理由も話してください。', thinkSec: 5, recordSec: 30 },
  {
    id: 'S12', thinkSec: 5, recordSec: 45,
    scenario: 'You are talking to your boss at work. You need to go to the hospital tomorrow morning, so you want to take the morning off. Ask your boss.'
  },
  {
    id: 'S13', thinkSec: 5, recordSec: 45,
    scenario: 'You are talking to a close friend. Your friend invited you to see a film this weekend, but you cannot go that day. Say no, and suggest another day.'
  }
]

export const PICTURE = {
  id: 'S14', image: '/ojlc/cafe.svg', viewSec: 10, recordSec: 60,
  text: 'この絵で何が起きていますか。このあと、どうなると思いますか。',
  english: 'What is happening in this picture? What do you think will happen next?'
}
