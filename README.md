# TECH.C. 入学説明会用 TECHクイズ

東京デザインテクノロジーセンター専門学校（TECH.C.）の入学説明会・オープンキャンパス向けグループ対抗TECHクイズアプリです。
参加する各グループ（想定8グループ）がスマホで回答・送信し、前の大スクリーンにランキングをリアルタイム集約します。

## 説明会当日の使い方

- **参加者スマホ用URL**：`https://<ドメイン>/?session=tech-2026`
- **大スクリーン用ランキングURL**：`https://<ドメイン>/ranking.html?session=tech-2026`

> `session` パラメータ（開催回コード）を開催回ごとに変える（例：`tech-2026-am`、`tech-2026-pm`）ことで、過去のスコアと混ぜずに運用できます。

### ホスト端末（司会者PC）での操作
1. ホスト認証（`HOST_PIN`）でロック解除すると、出題数コース（`short` / `all`）・シャッフル・タイマー設定（30 / 45 / 60秒）を変更できます。
2. 変更した設定は Neon（`quiz_settings`）に保存され、各グループのスマホに自動反映されます。
3. ランキングのリセットもホスト認証済みの端末からのみ実行できます。

## セットアップ（Vercel + Neon）

1. **Neon でテーブル作成**
   Neon Console の SQL Editor で `schema.sql` を実行し、`quiz_results` および `quiz_settings` テーブルを作成します。
2. **Vercel の環境変数を設定**
   Settings → Environment Variables に以下を登録します（`.env.example` 参照）。
   - `DATABASE_URL`：Neon の接続文字列（`postgresql://...`）
   - `HOST_PIN`：ホスト認証用パスコード（未設定時の開発用デフォルトは `1234`）
3. **デプロイ**
   GitHub へ Push すると Vercel に自動デプロイされます。

## ファイル構成

- `index.html` / `styles.css` / `quiz.js`：クイズ画面（スマホ最適化・ホスト設定・SE/タイマー演出）
- `questions.js`：出題データ
- `ranking.html` / `ranking.css` / `ranking.js`：大スクリーン向けライブランキング画面
- `api/scores.js`：スコア登録・取得・リセット API
- `api/settings.js`：開催回ごとの出題設定取得・更新 API
- `schema.sql`：Neon PostgreSQL 用テーブル定義
- `vercel.json`：API キャッシュ無効化設定（`Cache-Control: no-store`）
