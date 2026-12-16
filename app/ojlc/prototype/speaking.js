/* OJLC 話すパート 試作問題セット（v0.2、11問。12/13 に B組 S12〜S22 を追加）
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
  { id: 'S06', audio: A('S06'), text: '休みの日は、たいてい何をしていますか。', english: 'What do you usually do on your days off?', thinkSec: 5, recordSec: 30 },
  { id: 'S07', audio: A('S07'), text: '最近行った場所の中で、一番よかった所はどこですか。どうしてですか。', english: 'Of the places you went to recently, which was the best? Why?', thinkSec: 5, recordSec: 30 },
  { id: 'S08', audio: A('S08'), text: '家で仕事をするのと、会社に行って仕事をするのと、どちらがいいと思いますか。理由も話してください。', english: 'Which is better: working from home, or going to the office to work? Give your reasons.', thinkSec: 5, recordSec: 30 },
  {
    id: 'S09', thinkSec: 10, recordSec: 45, points: ['Say that you need to go to the hospital tomorrow morning', 'Ask if you can take the morning off', 'Use polite Japanese, because you are talking to your boss'],
    scenario: 'You are talking to your boss at work. You need to go to the hospital tomorrow morning, so you want to take the morning off. Ask your boss.'
  },
  {
    id: 'S10', thinkSec: 10, recordSec: 45, points: ['Thank your friend for inviting you', 'Say that you cannot go that day, and why', 'Suggest another day', 'Use casual Japanese, because this is a close friend'],
    scenario: 'You are talking to a close friend. Your friend invited you to see a film this weekend, but you cannot go that day. Say no, and suggest another day.'
  }
]

export const PICTURE = {
  id: 'S11', audio: A('S11'), image: '/ojlc/cafe.svg', viewSec: 10, recordSec: 60,
  text: 'この絵で何が起きていますか。このあと、どうなると思いますか。',
  english: 'What is happening in this picture? What do you think will happen next?'
}

/* B組（12/13）。A組と同じ形：繰り返す5、質問3、場面2、絵1。
   絵の問いの音声は A組の S11 と同じ文なので、同じ音声を使う。 */
export const REPEAT_B = [
  { id: 'S12', audio: A('S12'), level: '初級', text: '週末は友達と駅の近くのレストランで、晩ご飯を食べました。', recordSec: 9 },
  { id: 'S13', audio: A('S13'), level: '中級', text: 'バスが遅れているので、会議には十分ほど遅れると思います。', recordSec: 9 },
  { id: 'S14', audio: A('S14'), level: '中級', text: 'この荷物を、来週の月曜日までに大阪の会社に送ってください。', recordSec: 9 },
  { id: 'S15', audio: A('S15'), level: '上級', text: '申し訳ありませんが、本日は予約がいっぱいで、お席をご用意できません。', recordSec: 11 },
  { id: 'S16', audio: A('S16'), level: '上級', text: 'ご連絡が遅くなってしまい、大変失礼いたしました。改めてご確認いただけますか。', recordSec: 12 }
]

export const ASK_B = [
  { id: 'S17', audio: A('S17'), text: 'あなたの国で人気がある食べ物について、教えてください。', english: 'Tell me about a popular food in your country.', thinkSec: 5, recordSec: 30 },
  { id: 'S18', audio: A('S18'), text: '今までで一番大変だった仕事や勉強は何ですか。どうやって乗り越えましたか。', english: 'What was the hardest job or study you have ever done? How did you get through it?', thinkSec: 5, recordSec: 30 },
  { id: 'S19', audio: A('S19'), text: '子どもがスマートフォンを持つことについて、どう思いますか。理由も話してください。', english: 'What do you think about children having smartphones? Give your reasons.', thinkSec: 5, recordSec: 30 },
  {
    id: 'S20', thinkSec: 10, recordSec: 45, points: ['Say which room you are in', 'Explain that the air conditioner is not working', 'Ask them to fix it, or to give you another room', 'Use polite Japanese'],
    scenario: 'You are at the front desk of a hotel. The air conditioner in your room is not working. Explain the problem and ask the staff to do something about it.'
  },
  {
    id: 'S21', thinkSec: 10, recordSec: 45, points: ['Say that you broke the umbrella', 'Apologise', 'Offer to buy a new one, or to pay for it', 'Use polite Japanese, because this person is older than you'],
    scenario: 'You are talking to a colleague who is older than you. Last week you borrowed their umbrella, and you broke it by accident. Apologise, and offer to do something about it.'
  }
]

export const PICTURE_B = {
  id: 'S22', audio: A('S11'), image: '/ojlc/station.svg', alt: 'A scene at a train station', viewSec: 10, recordSec: 60,
  text: 'この絵で何が起きていますか。このあと、どうなると思いますか。',
  english: 'What is happening in this picture? What do you think will happen next?'
}

/* C組（12/16） */
export const REPEAT_C = [
  { id: 'S23', audio: A('S23'), level: '初級', text: '毎日、駅まで自転車で行って、そこから電車に乗ります。', recordSec: 9 },
  { id: 'S24', audio: A('S24'), level: '中級', text: '天気がよければ、明日は友達と山に登る予定です。', recordSec: 9 },
  { id: 'S25', audio: A('S25'), level: '中級', text: '先週買ったシャツが小さかったので、取り替えてもらいました。', recordSec: 9 },
  { id: 'S26', audio: A('S26'), level: '上級', text: 'お忙しいところ恐れ入りますが、来週の打ち合わせの日程を変更していただけないでしょうか。', recordSec: 13 },
  { id: 'S27', audio: A('S27'), level: '上級', text: 'この件につきましては、担当の者に確認したうえで、改めてご連絡いたします。', recordSec: 12 }
]

export const ASK_C = [
  { id: 'S28', audio: A('S28'), text: '最近、新しく始めたことはありますか。どうして始めましたか。', english: 'Have you started anything new recently? Why did you start it?', thinkSec: 5, recordSec: 30 },
  { id: 'S29', audio: A('S29'), text: 'あなたの町で、旅行者におすすめしたい場所はどこですか。どうしてですか。', english: 'In your town, which place would you recommend to tourists? Why?', thinkSec: 5, recordSec: 30 },
  { id: 'S30', audio: A('S30'), text: '大きい町に住むのと、小さい町に住むのと、どちらがいいと思いますか。理由も話してください。', english: 'Which is better: living in a big town, or living in a small town? Give your reasons.', thinkSec: 5, recordSec: 30 },
  {
    id: 'S31', thinkSec: 10, recordSec: 45,
    points: ['Say that your food has not come', 'Say how long you have been waiting', 'Ask them to check your order', 'Use polite Japanese'],
    scenario: 'You are at a restaurant. You ordered your food 30 minutes ago, but it has not come yet. Talk to the staff.'
  },
  {
    id: 'S32', thinkSec: 10, recordSec: 45,
    points: ['Thank your friend for inviting you', 'Say that you have a cold and cannot go', 'Apologise', 'Suggest meeting another time', 'Use casual Japanese, because this is a close friend'],
    scenario: 'A close Japanese friend invited you to their home for dinner tomorrow, but you have a cold. Call your friend.'
  }
]

export const PICTURE_C = {
  id: 'S33', audio: A('S11'), image: '/ojlc/supermarket.svg', alt: 'A scene at a supermarket checkout', viewSec: 10, recordSec: 60,
  text: 'この絵で何が起きていますか。このあと、どうなると思いますか。',
  english: 'What is happening in this picture? What do you think will happen next?'
}

// 組ごとの話す問題。聞く・読むと同じ組（A なら A）を出す
export const SPEAKING_FORMS = {
  A: { REPEAT, ASK, PICTURE },
  B: { REPEAT: REPEAT_B, ASK: ASK_B, PICTURE: PICTURE_B },
  C: { REPEAT: REPEAT_C, ASK: ASK_C, PICTURE: PICTURE_C }
}
