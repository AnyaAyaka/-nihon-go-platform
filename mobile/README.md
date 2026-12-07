# Nihon GO! ストア版アプリ

App Store と Google Play に出すための殻。
中身は今の app.nihongo-world.com/my をそのまま読み込む。
なので多読ストーリーや復習を直したら、アプリの方も自動で新しくなる。ストアに出し直す必要なし。

## 動き方

・アプリを開くと app.nihongo-world.com/my が出る
・JLPT 模試パックと Reader Pass は、アプリの中では Stripe ではなく Google Play のアプリ内課金で買う
・RevenueCat などの外のサービスは使わない。アプリが Play の購入トークンを `/api/iap/google` に送り、サーバーが Google に直接確かめてから、サイトで買った時と同じ `reader_pass` / `jlpt_subscriptions` に入れる
・Google に確かめるための鍵（サービスアカウントの JSON）は Vercel の `GOOGLE_PLAY_SERVICE_ACCOUNT` に入れる
・iPhone 版のアプリ内課金はまだ（App Store の確認の仕組みを作るまで「準備中」と出る）
・サイトで買った人も、アプリでログインすればそのまま使える
・レッスンのチケットと学校向けライセンスは Apple の決まりでアプリ内課金にしなくていい（対面や個人レッスン、法人向けは対象外）

## Ayaka がやること

1. D-U-N-S 番号を取る（A-Digital Works Ltd 名義）
2. Apple Developer Program に登録（年 $99）
3. Google Play Console に登録（一回だけ $25）
4. Apple の登録が通ったら Small Business Program に申し込む（手数料15%になる）
5. Google Cloud でサービスアカウントを作って JSON の鍵を作り、Play Console の「ユーザーと権限」に招待する（財務データの閲覧、注文と定期購読の管理）
6. App Store Connect と Google Play で商品を作る。種類は「自動更新しない」もので、ID はこの5つ
   ・jlpt_n5_60d
   ・jlpt_n4_60d
   ・jlpt_n3_60d
   ・jlpt_n2_60d
   ・jlpt_n1_60d
   Reader Pass は「自動更新サブスクリプション」で、ID はこの2つ（同じサブスクリプショングループに入れる）
   ・reader_pass_month
   ・reader_pass_year
7. Vercel の環境変数 `GOOGLE_PLAY_SERVICE_ACCOUNT` に、5の JSON の中身をそのまま入れる
8. Android のファイル（.aab）は GitHub Actions の「Android AAB」で作る

## ビルド

iPhone 版は Mac と Xcode が必要。

```
cd mobile
npm install
npx cap sync
npx cap open ios       # Xcode が開く
npx cap open android   # Android Studio が開く
```

Xcode で一回だけやること
・Signing & Capabilities で自分のチームを選ぶ
・同じ画面で「In-App Purchase」を追加する

アプリの ID は今 `com.nihongoworld.app`。ストアに最初に出す前なら変えられる。出した後は変えられない。

## アプリだけの機能

サイトを包んだだけのアプリは Apple の審査で落とされることがあるので、アプリだけで使える機能を入れてある。

・毎日のリマインダー：「Today」画面で時間を決めると、毎日その時間に通知が来る
・オフラインで読む：「Pick a story」でレベルごとに「Save for offline」を押すと、本文と音声を端末に保存。電波がない時はアプリが自動で保存したストーリーの画面（`www/offline.html`）を開く。音声がない文は端末の読み上げで読む
・ストアの中では「ホーム画面に追加」の案内は出ない
・ストーリーの「Read」はアプリの中で開く（ブラウザに飛ばない）

## アイコンと起動画面

Nihon GO! World のロゴ（紺地に校舎と文字、nihongo-world.com と同じもの）から作ってある。元の画像は `assets/` に入っている。
ロゴを変えた時は `assets/` の画像を差し替えて、これを流す。

```
cd mobile
npx capacitor-assets generate --ios --android
```

Android の通知アイコン（白い校舎のマーク）は `android/app/src/main/res/drawable-*/ic_stat_icon.png`。

## WordPress 側に一回だけ貼るもの

`wordpress-in-app-snippet.html` の中身を nihongo-world.com に貼る（フッターなど、全ページに出る所）。
アプリの中で開いた時だけ、模試のサイト価格（£9.99 / £19.99）を隠す。
Apple は「サイトの方が安い」とアプリの中で見せるのを認めていないため。ブラウザで見る人には何も変わらない。

## 審査に出す前に残っていること

・ストア用のスクショ、説明文、プライバシーの申告（App Store Connect と Google Play Console で入力）
・実機でのテスト購入（RevenueCat のテスト環境で `REVENUECAT_ALLOW_SANDBOX=1` にしてから）
