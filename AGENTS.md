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
| 而家做緊嘅功能 | `SPEC.md`（規格）＋ `PLAN.md`（任務同審查意見） |

- 你喺 ChatGPT、AGY 或者 Muse 對話入面記得嘅進度**唔算數**。如果同 `git log` 或者 `PROGRESS.md` 有衝突，就以 git 同 `PROGRESS.md` 為準；仲有疑問就問用戶，唔好自己估。
- 下面呢啲 checkout 已經過時，唔好喺度改嘢：
  `~/.gemini/antigravity/scratch/hinhinstudywithyou`、`~/Documents/Codes/hinhinstudywithyou`、
  `~/Documents/Codex/2026-12-03/referenced-chatgpt-conversation-this-is-an/work/hinhinstudywithyou`（呢份仲有未 commit 嘅改動，見 `PROGRESS.md`）。

### 跨 AI 交接

- 無論由邊個 AI 實作，已同步嘅修改一律以剛從 GitHub 更新嘅 `origin/main` 提交歷史為準。其他分支、未 push 嘅 commit、未提交改動分開記錄。部署結果要另行確認。
- 同步後用 `git log --oneline <上次核對嘅完整SHA>..origin/main` 查漏，逐項核對版本、改動同測試。若舊 SHA 唔係祖先，先查分支同歷史深度。連線失敗就標明未核實。
- 收工將改動、驗證結果、未解決事項同下一步寫入 PROGRESS.md。已存在嘅提交附 SHA，同次提交用「同次提交」標示，下次同步再補 SHA。推送前確認交接文件已納入獲授權嘅提交。共享紀錄只會喺 push 後更新，本機工作鎖只對同一資料夾有效。
- 用戶指定其他 AI 實作時，實作同交接責任跟埋轉移。以下係預設分工。

## 2. 角色分工

| | ChatGPT | AGY | Muse |
| --- | --- | --- | --- |
| 主要工作 | 同用戶傾需求、寫 `SPEC.md`、拆 `PLAN.md`、審查 diff | 照 `SPEC.md`／`PLAN.md` 實作、跑測試、除錯、commit | 創意發想、UI/UX 同視覺文案設計、第二意見審查 |
| 改 `src/`、`backend/`、`apps/`、`assets/` | 預設唔改，除非用戶喺當次對話明確叫你寫 code | 可以 | 預設唔改，除非用戶喺當次對話明確叫你寫 code |
| 改 `SPEC.md`、`PLAN.md` | 可以 | 只可以剔任務、填 commit hash、喺審查意見後面寫「已修」 | 只提建議，除非用戶明確叫你改 |
| 改 `PROGRESS.md` | 可以（記低決定同審查結果） | 可以（記低實作結果） | 可以（記低設計決定同審查意見） |

如果用戶叫 ChatGPT 或者 Muse 寫 code，都要跟下面嘅開工收工流程，`PROGRESS.md` 照樣要寫。

## 3. 工作流程

1. **規格**（ChatGPT）：同用戶傾掂，寫入 `SPEC.md`，狀態改做「待實作」。
2. **拆任務**（ChatGPT）：喺 `PLAN.md` 寫細步驟，每步改動要小、可以獨立驗證。
3. **實作**（AGY）：一次做一個任務 → 跑檢查 → commit → 喺 `PLAN.md` 剔咗佢，寫埋 commit hash。全部做完就將 `SPEC.md` 狀態改做「待審查」。
4. **審查**（ChatGPT）：睇 `git diff`、`git show <hash>` 或者用戶貼過嚟嘅 diff，將意見寫入 `PLAN.md`「審查意見」，分「必改」同「建議」。
5. **修正**（AGY）：逐條處理，處理完喺嗰條意見後面寫「已修 + commit」。
6. **收尾**：喺 `PROGRESS.md` 加一行完成紀錄，清空 `SPEC.md` 同 `PLAN.md`，等下一個功能。

## 4. 開工（每次都要做）

1. `git status`：如果工作區唔乾淨，或者 `PROGRESS.md` 頂部「而家由邊個改緊」唔係「無」，就停低問用戶，因為可能係另一個 AI 未做完。
2. `git pull --ff-only origin main`（`main` 間中會有其他人 push）。
3. 讀 `PROGRESS.md`、`SPEC.md`、`PLAN.md`，核對上次同步後嘅提交，然後先用一兩句複述而家嘅進度，再開始做嘢。
4. 將 `PROGRESS.md` 頂部「而家由邊個改緊」改做自己（ChatGPT／AGY／Muse）。同一時間只可以有一個 AI 改檔案。

## 5. 收工（每次都要做）

1. 更新 `PROGRESS.md`：日期、邊個做、做咗乜、commit hash、下一步、未解決嘅問題。
2. 將「而家由邊個改緊」改返做「無」。
3. 用戶要求先 commit；commit 之前先俾用戶睇改動摘要。
4. **push 一定要先問用戶**：push `main` 即係正式發佈（GitHub Pages 會自動部署；改動 `backend/*.gs` 嘅話，pre-push hook 會發佈 Apps Script）。

## 6. 技術棧同指令

- React 18 + Vite 6 + Tailwind 3；後端係 Google Apps Script（Google Sheets）；PvP 對戰用 Node arena server（`backend/arena/`，部署喺 Render）；網站放喺 GitHub Pages。
- 用 Node 24。commit 之前一定要全部通過：

```sh
npm ci --ignore-scripts
npm run check
node --test backend/arena/server.test.mjs
npm run build
```

- 各個功能喺邊個檔案，睇 `README.md`；發佈同部署細節睇 `BUILDING.md`。

## 7. 規範（用戶已經定咗）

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
