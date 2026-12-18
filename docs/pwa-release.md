# RTS PWA 更新手順 (cache014)
- `sw.js` の CACHE 名を更新ごとに変更する。
- index.html, drive.html の rts-release と game.js の更新案内を同じ版に更新し、sw.js の MARKERS も同期する。
- 本体・地図・車両・バランスの変更分類をゲーム内メニューに記載する。
- GitHub Pages CDN の旧ファイル混在を防ぐためインストール時はバージョン付きURLと cache: reload で取得し、マーカーが不一致なら新キャッシュを有効化しない。
- localStorage の所持金・保有車・配送セーブは既存キーを維持する。古いキャッシュは削除しない。
- node tests/kyoto-game.test.cjs と node tests/kyoto-sw.test.cjs を再実行する。

- cache013: 走行は連続座標の手動操舵に変更。前進/後退とハンドルは長押しで同時操作。ルートは案内のみ。無配送でも利用車両で自由走行できる。路外は速度制限、建物・他車との物理衝突は未実装。
- 旧配送セーブの道路ノード・オフセットを連続座標へ移行。既存キー、所持金、保有車両、配送案件を維持。
- 近接後方視点を標準にし、自車の車体方向に即時同期（後退時は車体の向きは保持）。北固定の斜め・真上視点は引き続き選択可能。
- `node tests/kyoto-free-drive.test.cjs` と `node tests/kyoto-camera.test.cjs` も実行する。
- cache014: 近接視点の道路・建物・小物を近距離に絞り、道路線を世界座標で描画。描画速度と走行時間を分離。
