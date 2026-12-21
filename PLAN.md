# PLAN — 寵物小家新畫風 + 新增 7 隻寵物

> 實作 agent 逐項做，每做完一項剔 `[x]` 並寫 commit hash。
> 規格見同資料夾 `SPEC.md`（Muse 撰寫，2026-12-16）。
> 開工前：工作鎖確認「無」→ 改自己個名；push 前問用戶。

## 任務
- [x] 1. 31 張批准版 sprite 入 `src/cat-room-art/`（24 覆蓋 + 7 新檔）（commit: `f584a84`）
- [x] 2. `src/screens-home.js`：10 隻舊寵物加 `rightFacing: true`，
      `petRoomCatalog` 尾加新 7 隻（commit: `a6c4e75`）
- [x] 3. `backend/PetRoom.gs`：`PET_CATALOG_IDS_` 尾加 7 個代號，
      待 push 時經 pre-push hook 部署 Apps Script（commit: `004ecde`）
- [x] 4. `src/learning.js`：進化系別 regex 加新動物（commit: `ed49025`）
- [x] 5. `src/ui-theme.css`：大圖 192px、主場景 64px、收藏 48px
      卡片格、未領養剪影、木地板色帶、鴨嘴獸放大（commit: `ee9c397`）
- [x] 6. `src/exploration.js` `EvolvedPet` 裝飾跟 `DESIGN-進化裝飾.md` 重繪（commit: `f0dce2c`）
- [ ] 7. 實測：朝向（小家／對戰／BOSS）、舊親密度冇移位、
      新寵物真帳號領養、進化冠飾、深色模式、手機／桌面（單元測試已覆蓋 31 隻 `rightFacing` 與 5 階渲染；真帳號領養與實機視覺待瀏覽器實測）
- [x] 8. `npm run check`、`node --test backend/arena/server.test.mjs`、
      `npm run build` 通過；`version.json` v96 + releaseNote（commit: `b68d37e`）
- [x] 9. `PROGRESS.md` 記錄、工作鎖改返「無」、問用戶先 push（commit: 同次提交）

## 審查意見（Muse）
<!-- 格式：- [ ] [必改|建議] 檔案:行 — 問題 — 建議做法 -->
- [ ] [建議] 收藏列鴨嘴獸 48px 偏細，獨立放大實測
- [ ] [建議] 進化冠飾留意黃豆粉頂帽、溫泉蜜柑遮擋

## 審查結果
- 未審查（通過 / 要修改）

## 跨裝置公開頭像（Codex 實作，v131）

基準：GitHub main `bc8d1400b8baeaf39e8547e0440c4b732c756e6d`。

- [x] Apps Script 頭像讀寫及批量讀取。沿用身份驗證、寫鎖同 Users 內既有帳戶綁定。格式上限、匿名拒絕、重名回退與跨工作階段已測試。
- [x] 首頁 `HomePulse` 加頭像掣和上傳介面，保留稱號入口。已驗證桌面及 390px 首頁。
- [x] 每日最強、本週最強同每週進步榜顯示頭像。已用本機測試帳戶核對另一工作階段讀取、其他玩家顯示同移除後回退。
- [x] `npm run check` 92 項、`npm run build`、`git diff --check` 通過。
- [x] 共用頭像擴展到其他具名介面。用戶已授權發佈 v131。
- [ ] 正式 Apps Script 與真帳戶跨裝置驗證。第二玩家正式站驗收需要另一個帳戶。
