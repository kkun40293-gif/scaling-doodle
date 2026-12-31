# TikTok 空きID検索

非公式ツール。公式 oEmbed とプロフィールページの両方で見つからないIDを「未使用」と表示します。
予約済み・停止・削除直後のIDも未使用と出ることがあり、取得は保証しません。

- 1件ずつ確認。全体で1秒間隔、1時間600件まで。TikTokに制限されたら10分停止し、回避はしません。
- 外部パッケージ・環境変数は不要（Node.js 22以上）。

```sh
cd tiktok-finder
node --test   # テスト
node server.mjs
```

Render: Root Directory `tiktok-finder` / Build `node --test` / Start `node server.mjs` / Health `/healthz`
