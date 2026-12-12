かびるんるんブラウザ（Render Web Service 用・変換済み一式）

このZIPは、Netlify専用だったプログラムを Render（Web Services）でそのまま動くように書き換えたものです。
検索（/api/search）、匿名ビュー（/api/view）、ログイン・ユーザー管理（/api/auth）、チャット・グループ（/api/chat）のすべてが動作します。

【含まれているファイル】
- index.html        : ブラウザ画面本体
- server.js         : Render用サーバー本体（追加インストール不要で高速起動）
- api/_db.js        : データベース処理（Render用にファイル保存方式へ変換済み）
- api/auth.js       : ログイン・アカウント登録・管理者承認API
- api/chat.js       : DM・グループチャットAPI
- api/search.js     : 検索API
- api/view.js       : 匿名ビュー・通信節約プロキシAPI
- package.json      : Node.js起動設定

【Render での公開手順】
1. このZIPファイルを右クリックして「すべて展開（解凍）」します。
2. GitHub（https://github.com/）にログインし、新しいリポジトリ（New repository）を作成します。
   ※「uploading an existing file」から、展開したフォルダの中身（index.html, server.js, package.json, apiフォルダ）をすべてアップロードして「Commit changes」を押します。
3. Render の画面で「Web Services」の「New Web Service →」をクリックします。
4. GitHub のリポジトリを選択し、設定画面で以下を確認・入力します。
   - Language        : Node
   - Build Command   : （空欄のままでOK。何か入っていたら消しても構いません）
   - Start Command   : npm start
   - Instance Type   : Free（無料プラン）
5. 画面一番下の「Deploy Web Service」をクリックします。
6. 数分後、画面左上が緑色の「Live」になったら、上部に表示される「https://〇〇.onrender.com」のURLを開いて完了です！

【補足：データ保存について】
- Render の無料プラン（Free）は、サーバーが再起動・再デプロイされると保存されたユーザーやチャット履歴がリセットされます。
- データを消えないように永続化したい場合は、Render の有料プランで Disk（マウント先例: /var/data）を追加し、Environment Variables に「DATA_DIR = /var/data」を設定してください。
