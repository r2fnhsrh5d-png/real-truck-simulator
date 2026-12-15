# RTS アイコンとデータ取得対策

## アイコン仕様
- 1枚のiPhone向けアプリアイコンに、2025年10月改良のいすゞギガと2026年7月改良の日野プロフィアを2台並べる。車両を主役にし、RTSを識別できる構図とする。
- 参考: https://www.isuzu-global.com/ja/newsroom/20251029_1.html と https://www.hino.co.jp/corp/news/2026/20260716-004711.shtml
- 画像制作後のアプリへの組み込み、PWA manifest と各サイズへの反映は別途検証する。

## データ取得障害
- 2026-12-15の開発環境で download.geofabrik.de、overpass-api.de、api.plateau.reearth.io、cyberjapandata.gsi.go.jp、api.github.com の名前解決を再試験し、5件とも一時的な名前解決失敗（EAI_AGAIN）。
- GitHub連携経由ではRTS v0.7のblob SHA 780e99b6af45073c67f9ebc7262ccb88133e360b を再確認し、PLATEAU公開CityGMLサンプルの先頭25行を取得できた。
- 直接通信とWeb経由のOSM小範囲API・国土地理院標高APIの取得は未成功。全国実データ取得は未完了。
- 今後は公式データの地域別取得、接続可能な環境での変換、GitHubへの検証済みパック登録を優先する。GitHub Actionsを利用する場合は無料枠と課金条件を確認するまで実行しない。リポジトリは非公開を維持し、秘密情報を埋め込まない。
