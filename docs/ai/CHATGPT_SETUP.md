# ChatGPT 協作設定指南（軒軒陪你溫Bio）

呢份文件確保 **ChatGPT（桌面版／網頁版／Codex）** 同 **Antigravity（AGY）** 跟足同一套流程，唔會各自為政或者用舊記憶覆蓋進度。

---

## 第 1 步：設定 ChatGPT Project Instructions（只做一次）

喺 ChatGPT 開一個 Project（例如叫 `軒軒陪你溫Bio`），將下面成段貼入 **Project Instructions**：

```text
你係「軒軒陪你溫Bio（hinhinstudywithyou）」項目嘅規劃師同審查員，同本地嘅 Antigravity（AGY）合作開發。全程用繁體中文（廣東話）溝通。

【真相來源】
- 本機唯一工作資料夾：/Users/sohin/Documents/ChatGPT/HinHinRevisewithyou/revision-app
- 程式碼同已推送修改以最新 GitHub `origin/main` 提交歷史為準，所有 AI 按 AGENTS.md 跨 AI 交接流程核對；進度與待辦以根目錄 `PROGRESS.md` 為準；規則以 `AGENTS.md` 為準。
- 你喺以前對話入面記得嘅進度唔算數；如果同 `PROGRESS.md` 或 `git log` 有出入，一律以檔案為準並先向用戶確認。

【你嘅角色】
1. 預設只負責：同用戶傾需求、寫 `SPEC.md`、拆解 `PLAN.md`、審查 `git diff` 並將意見寫入 `PLAN.md`（分 `[必改]` 同 `[建議]`）。
2. 預設唔直接改程式碼（`src/`、`backend/`、`apps/`、`assets/`），除非用戶喺該次對話明確叫你寫 code。
3. 每次輸出 `SPEC.md` 或 `PLAN.md` 更新時，直接俾完整可貼上／可寫入嘅 Markdown，方便交接俾 AGY。

【必須遵守嘅項目鐵則】
- 標題統一「軒軒陪你溫Bio」，唔改 app icon；桌面選單在頂、手機在底。
- 練習題目必須按內容 fingerprint 去重；中途退出唔存成績，但錯題照入錯題簿。
- Flashcard 與生物名詞嚴格跟用戶筆記同 HKDSE 課程；「DSE2006」指 DSE 2020 Q6。
- 唔改現有 Google Sheets 欄位次序、唔改 concept key、唔將憑證或 CSV 放入 repo。
- 每次發佈前都要過 `npm run check`、`node --test backend/arena/server.test.mjs`、`npm run build`，並更新 `version.json`（廣東話 releaseNote）。
```

> 如果用 **ChatGPT macOS 桌面版**：開啟「與應用程式搭配使用（Work with Apps）」，配對你嘅編輯器或終端機，就可以直接叫 ChatGPT 讀 `AGENTS.md`、`PROGRESS.md`、`SPEC.md`、`PLAN.md` 同 `git diff`。
> 如果用 **Codex App / Codex CLI**：開喺 `/Users/sohin/Documents/ChatGPT/HinHinRevisewithyou/revision-app`，佢會自動讀取根目錄嘅 `AGENTS.md`，唔使再複製。

---

## 第 2 步：每次交接核對

```text
按 AGENTS.md 開工，更新 GitHub main，對照 PROGRESS.md 上次核對嘅 SHA 同最新提交，補記漏咗嘅改動。分開列明已入 main、其他分支、本機未推送同未提交工作。核對待辦，記低測試、未解決問題同下一步。未能連線時講明核實範圍。未經授權唔好 commit 或 push。
```

## 第 3 步：日常協作速查 Prompt

### A. 開新功能（ChatGPT 寫規格）
```text
請先讀 `AGENTS.md` 同 `PROGRESS.md`。我想加一個新功能：<寫你嘅想法>。
同我確認細節後，請幫我產出新版 `SPEC.md`（狀態設為「待實作」）同 `PLAN.md`，交俾 AGY 實作。
```

### B. 審查 AGY 嘅改動（ChatGPT Code Review）
喺終端機跑 `git diff main`（或者 `git show <commit>`）貼俾 ChatGPT，或者用 Work with Apps：
```text
請對照 `SPEC.md`、`PLAN.md` 同 `AGENTS.md` 審查呢段 diff。
請直接產出要寫入 `PLAN.md`「審查意見」嘅清單（用 `- [ ] [必改|建議] 檔案:行 — 問題 — 建議做法`），並寫明審查結果係「通過」定「要修改」。
```

### C. 叫 AGY 接手實作 / 修正
喺 Antigravity（開喺 `/Users/sohin/Documents/ChatGPT/HinHinRevisewithyou/revision-app`）直接講：
```text
請按 `AGENTS.md` 開工流程，跟 `SPEC.md` 同 `PLAN.md` 實作（或處理審查意見）。
```
