/* OJLC 本番の試験で使う組み合わせ
   方針：難しさは JLPT に合わせる。長さは合わせない。
   ・読むは短文中心8問、情報検索は2問まで。合計約14分
   ・聞くは10問。合計約12分
   ・話すが芯。試験全体は約40分に収める
   問題の中身は items.js の在庫から番号で選ぶ。
   受けるたびに、A と B のどちらかがランダムに出る。
   どちらの組も、レベルと問題の型の並びは同じにしてある（N5 2問、N4 1問、N3 2問、N2 2問、N1 1問 など）。 */

export const FORMS = {
  A: {
    reading: ['R1', 'R2', 'R3', 'R5', 'R6', 'R8', 'R13', 'R14'],
    listening: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L11']
  },
  B: {
    reading: ['R15', 'R16', 'R17', 'R18', 'R19', 'R20', 'R21', 'R22'],
    listening: ['L13', 'L14', 'L15', 'L16', 'L17', 'L18', 'L19', 'L20', 'L21', 'L22']
  }
}

export const FORM_VERSION = 'ojlc-0.4-draft'

// 前の形で読んでいるところのため
export const TEST_FORM = { version: FORM_VERSION, ...FORMS.A }
