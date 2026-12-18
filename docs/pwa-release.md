# RTS PWA 更新手順 (cache012)
- `sw.js` の CACHE 名を更新ごとに変更する。
- index.html, drive.html の rts-release と game.js の更新案内を同じ版に更新し、sw.js の MARKERS も同期する。
- 本体・地図・車両・バランスの変更分類をゲーム内メニューに記載する。
- GitHub Pages CDN の旧ファイル混在を防ぐためインストール時はバージョン付きURLと cache: reload で取得し、マーカーが不一致なら新キャッシュを有効化しない。
- localStorage の所持金・保有車・配送セーブは既存キーを維持する。古いキャッシュは削除しない。
- node tests/kyoto-game.test.cjs と node tests/kyoto-sw.test.cjs を再実行する。
