/* OJLC 練習問題（点数なし）
   本番の各パートの前に1問ずつ出す。/ojlc/practice でも同じ問題を使う。
   音声は Chirp 3 HD（本番と同じ声）。 */

const A = id => `/ojlc/audio/${id}.mp3`

export const TRY = {
  repeat: {
    kind: 'repeat',
    title: 'Repeat the sentence',
    how: [
      'You hear one Japanese sentence. It plays once.',
      'You have 3 seconds to get ready. Press "Start recording now" when you are ready. If you do not press it, recording starts by itself.',
      'When recording starts, you hear a beep and the box turns red. Say the same sentence.',
      'Press "I have finished" when you finish. If you do not, the next question starts when the time runs out.'
    ],
    item: { id: 'P01', audio: A('P01'), text: '毎朝、駅の近くのカフェでコーヒーを飲みます。', recordSec: 9 }
  },
  ask: {
    kind: 'ask',
    title: 'Answer the question',
    how: [
      'You hear a question in Japanese. It plays once.',
      'You have 5 seconds to think. Press "Start recording now" when you are ready. If you do not press it, recording starts by itself.',
      'When recording starts, you hear a beep and the box turns red. Answer in Japanese. Say as much as you can.',
      'Press "I have finished" when you finish.'
    ],
    item: { id: 'P02', audio: A('P02'), text: '好きな食べ物は何ですか。どうしてですか。', english: 'What is your favourite food? Why?', thinkSec: 5, recordSec: 20 }
  },
  scenario: {
    kind: 'ask',
    title: 'Speak in a situation',
    how: [
      'You read a situation in English. There is no audio.',
      'You have 10 seconds to think. Press "Start recording now" when you are ready.',
      'After the beep, speak in Japanese as if you are really there. Use polite or casual Japanese to fit the person.',
      'Press "I have finished" when you finish.'
    ],
    item: {
      id: 'P03', thinkSec: 10, recordSec: 30,
      scenario: 'You are in a shop. You want to buy a bag, but you want a smaller one. Ask the shop assistant.',
      points: ['Say that you like this bag', 'Ask if they have a smaller one', 'Use polite Japanese, because this is a shop']
    }
  },
  picture: {
    kind: 'picture',
    title: 'Describe the picture',
    how: [
      'You hear a question in Japanese. Then you see a picture.',
      'You have 10 seconds to look. Press "Start recording now" when you are ready.',
      'After the beep, say what is happening in the picture and what may happen next.',
      'Press "I have finished" when you finish.'
    ],
    item: {
      id: 'P04', audio: A('S11'), image: '/ojlc/park.svg', viewSec: 10, recordSec: 40,
      text: 'この絵で何が起きていますか。このあと、どうなると思いますか。',
      english: 'What is happening in this picture? What do you think will happen next?'
    }
  },
  listening: {
    title: 'Listening',
    how: [
      'The audio plays by itself, once.',
      'You can read the question and the choices while you listen.',
      'Choose an answer, then press Next.'
    ],
    item: {
      id: 'PL1', skill: 'listening', audio: A('PL1'), answerSeconds: 20,
      question: '市役所は　どこに　ありますか。',
      options: [
        { value: 1, text: '駅の　となり' },
        { value: 2, text: '銀行の　となり' },
        { value: 3, text: '信号の　前' },
        { value: 4, text: '病院の　となり' }
      ],
      answer: 2
    }
  },
  reading: {
    title: 'Reading',
    how: [
      'Read the text and the question.',
      'Choose an answer, then press Next.',
      'Each question has a time limit. The time left is shown at the top.'
    ],
    item: {
      id: 'PR1', skill: 'reading', seconds: 60,
      passage: '（お店の　入り口に）\n\nきょうは　ごご　3時に　お店を　しめます。\nあしたは　いつもと　おなじ　10時から　あいています。',
      question: 'あした、お店は　何時から　あいていますか。',
      options: [
        { value: 1, text: '3時から' },
        { value: 2, text: '10時から' },
        { value: 3, text: 'ごご　1時から' },
        { value: 4, text: 'あしたは　休みです' }
      ],
      answer: 2
    }
  }
}

export const TRY_ORDER = ['repeat', 'ask', 'scenario', 'picture', 'listening', 'reading']
