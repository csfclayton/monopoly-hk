# 香港地產大富翁 · 多人線上連線大富翁

經典大富翁（Monopoly）網頁遊戲，支援多裝置（手機／平板／電腦）即時連線對戰。

## ✨ 特色

- **多人連線**：房長建立房間（4 位數字房間號碼），其他玩家輸入房號或掃描 QR Code 加入，支援 2–6 人＋AI 電腦玩家。
- **完整規則**：首圈禁買、首次買地不可起屋、怪獸咭、天災、均富、均貧、路障、嫁禍、換位、天使、搶奪、陷害、烏龜等多種功能咭，踏中「探監」要付 $50，坐牢期間不能收租，建屋與酒店已取消上限。
- **3D 立體棋盤**：可切換 2D／3D 視角、放大 300% 拖曳檢視、點擊骰子擲骰、即時動態、結束回合按鍵。
- **即時資產總覽**：各玩家即時總資產、房屋數（綠色小屋／紅色酒店圖示）、租金與咭牌數（名稱保密）。

## 🛠️ 技術選型

- Next.js 16（App Router）+ React 19 + TypeScript
- Tailwind CSS
- PostgreSQL + Drizzle ORM

## 🚀 本地開發

### 1. 安裝依賴

```bash
npm install
```

### 2. 設定環境變數

```bash
cp .env.example .env
# 編輯 .env，填入你的 DATABASE_URL
```

### 3. 同步資料庫 schema

```bash
npx drizzle-kit push
```

### 4. 啟動開發伺服器

```bash
npm run dev
```

開啟 http://localhost:3000 ，建立房間即可遊玩。

## ☁️ 部署到 Vercel + GitHub（推薦）

### 步驟 1：上載到 GitHub

```bash
git init
git add .
git commit -m "Monopoly HK multiplayer game"
git branch -M main
git remote add origin https://github.com/你的用戶名/monopoly-hk.git
git push -u origin main
```

### 步驟 2：建立雲端 PostgreSQL

任選其一建立免費 PostgreSQL 並取得連線字串：

- [Neon](https://neon.tech)（推薦，免費）
- [Supabase](https://supabase.com)
- [Railway](https://railway.app)

### 步驟 3：連結 Vercel

1. 前往 [vercel.com](https://vercel.com) → Import Git Repository → 選你的 repo。
2. 在 **Environment Variables** 加入：
   - `DATABASE_URL` = 上一步的連線字串
3. Deploy。

部署完成後，在資料庫執行一次 schema 同步（本機指令，指向雲端 URL）：

```bash
DATABASE_URL="你的雲端連線字串" npx drizzle-kit push
```

## 🔐 注意事項

- `.env` 已加入 `.gitignore`，**切勿上載真實密鑰到 GitHub**。
- 遊戲資料（房間、玩家、地契、交易、聊天）全部儲存在 PostgreSQL；本地沙盒的 `app_db` 無法直接搬到雲端，請在雲端建立新庫。
