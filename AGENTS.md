---
description: 軒軒陪你溫Bio 嘅協作規則。ChatGPT（包括 Codex）、Antigravity（AGY）同 Muse 都要遵守：真相來源、角色分工、開工收工流程、技術規範。
---

# AGENTS.md — 軒軒陪你溫Bio（hinhinstudywithyou）

ChatGPT（ChatGPT App / Codex）、Antigravity（AGY）同 Muse 一齊做呢個項目，三邊都一定要跟呢份文件。
同用戶溝通用繁體中文（廣東話）。

## 1. 以邊度為準

| 內容 | 以呢度為準 |
| --- | --- |
| 程式碼 | GitHub `sohinrick-spec/hinhinstudywithyou` 嘅 `main` |
| 本機工作資料夾（只用呢一個） | `/Users/sohin/Documents/ChatGPT/HinHinRevisewithyou/revision-app`（只有呢度裝咗部署 Apps Script 嘅 pre-push hook） |
| 待辦、決定、交接摘要 | `PROGRESS.md` |
| 大功能規格同任務 | `SPEC.md`（規格）＋ `PLAN.md`（任務同審查意見） |

- 你喺 ChatGPT、AGY 或者 Muse 對話入面記得嘅進度**唔算數**。如果同 `git log` 或者 `PROGRESS.md` 有衝突，就以 git 同 `PROGRESS.md` 為準；仲有疑問就問用戶，唔好自己估。
- 下面呢啲 checkout 已經過時，唔好喺度改嘢：
  `~/.gemini/antigravity/scratch/hinhinstudywithyou`、`~/Documents/Codes/hinhinstudywithyou`、
  `~/Documents/Codex/2026-12-03/referenced-chatgpt-conversation-this-is-an/work/hinhinstudywithyou`（呢份仲有未 commit 嘅改動，見 `PROGRESS.md`）。

## 2. 開工同交接

1. 改檔前查 `git status` 同最新摘要嘅工作鎖。遇到未交接嘅修改或其他 AI 持鎖，停低同用戶核對。同一時間只由一個 AI 改檔。
2. 喺 main 執行 `git pull --ff-only origin main`。交接只讀最新摘要︰`sed -n '1,/^<!-- 摘要完 -->/p' PROGRESS.md`。如 origin/main 有新提交，只查摘要 SHA 之後嘅增量。連線失敗就標明未核實。部署結果另行確認。
3. 將摘要嘅工作鎖改做自己。按當前任務開相關檔案；只有摘要欠缺某項決定先搜尋相應歷史段落。

## 3. 按改動大小揀流程

- **小改動（預設）**：範圍清楚、可以獨立驗證嘅改字、樣式、局部修正或文件更新，由接單 AI 一手實作、驗證、收尾。用戶要求改程式即授權接單 AI 改相關程式碼。跳過 SPEC、PLAN 同跨 AI 審查。
- **大功能**：需要分階段交付、跨系統協調或更改重要資料流程時，ChatGPT 寫 SPEC 同 PLAN，AGY 按任務實作、驗證同更新 PLAN，ChatGPT 審查 diff，AGY 修正後收尾。各角色只讀自己當步需要嘅規格或任務段落。Muse 按需要提供設計意見。用戶指定分工優先。大功能完成後清空對應 SPEC 同 PLAN。

## 4. 收工

就地更新最新摘要，簡記結果、驗證、未解決事項、下一步同已核對嘅 origin/main 完整 SHA，工作鎖改返「無」。本機改動、已推送提交同已驗證部署分開記。歷史只保留日後要查嘅決定，免重複抄寫摘要。
用戶要求先 commit，之前先提供摘要。push 一定要先問用戶，因為 push main 會觸發正式發佈。

## 5. 技術棧同指令

- React 18 + Vite 6 + Tailwind 3；後端係 Google Apps Script（Google Sheets）；PvP 對戰用 Node arena server（`backend/arena/`，部署喺 Render）；網站放喺 GitHub Pages。
- 用 Node 24。commit 之前一定要全部通過：

```sh
npm ci --ignore-scripts
npm run check
node --test backend/arena/server.test.mjs
npm run build
```

- 各個功能喺邊個檔案，睇 `README.md`；發佈同部署細節睇 `BUILDING.md`。

## 6. 規範（用戶已經定咗）

- 新嘅共用檔案要同時登記喺 `vite.config.js`（lazy chunk 用到嘅 helper 要加入 `SHARED_CORE_EXPORTS`）同 `scripts/check.mjs`。
- 每次發佈都要更新 `version.json` 嘅 `version`（格式 `YYYY.MM.DD.vNN`）同 `releaseNote`（用廣東話寫）。
- 介面文字用繁體中文；所有地方嘅標題都要係「軒軒陪你溫Bio」；唔好改 app icon。
- 桌面版選單喺頂部，手機版喺底部。
- 練習入面唔可以有重複題目（用內容 fingerprint 去重，唔可以只靠 ID）。
- 中途退出練習唔儲存成績，但錯咗嘅題目照樣入錯題簿。
- Flashcard 同生物名詞要嚴格跟用戶筆記同 HKDSE 課程。
- 用戶講「DSE2006」即係 DSE 2020 第 6 題。
- Google Sheets 要保持私人；唔好改現有 sheet 嘅欄位次序；concept key 唔好改。
- 唔好 commit 任何憑證（clasp、script ID、`.env`）；匯出嘅 CSV 放喺 repo 外面。
- commit message 用英文、祈使句，跟現有寫法，例如 `feat: add …`、`Fix …`。
