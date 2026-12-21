# PROGRESS — 軒軒陪你溫Bio

## 最新摘要
- 而家由邊個改緊：無
- v131（基於 origin/main `bc8d1400b8baeaf39e8547e0440c4b732c756e6d`）：跨裝置頭像可喺首頁名字同稱號左邊上傳、更換及移除。排行榜、答題結果、對戰、世界 BOSS、個人統計、教師頁、任務、翻轉課堂及具名心得沿用同一頭像來源。匿名心得及文字匯出維持原行為。已通過 92 項檢查、build、diff 檢查、兩個本機測試帳戶與跨工作階段流程。正式站需另外核對部署與真帳戶；用戶現只有一個帳戶。
- v130：首頁區分續做進度同步同每日挑戰計入題數；MC 純文字選項移除首尾空白同縮減上下留白。已核對 GitHub main `c8a5f09dc86d288064df4323f15365791b10c847`；91 項檢查、build、diff 檢查同本機訪客 MC 預覽通過。登入後首頁文案按程式核對；正式部署另行核對。
- v128 發佈內容（基於 origin/main `aeeddbd3299426e975bd3f8a7d48f7fa1b766aa2`）：「⚡ 本週最強（本週累積答對）」改計全部 8 個 MCQ 模式（`daily`、`practice`、`campaign`、`world_boss`、`pvp`、`assignment`、`review`、`pet_room`）答對數。`backend/MainBackend_Unified.gs` 新增 `weeklyCorrectFromLogs_()`（喺 `getHomeData_` 回傳 `weeklyCorrect: [[name, count], ...]`），讀取本週所跨 `AnswerLog_YYYYMM` 並透過 `Users` 第 10 欄 `PetRoomV1.subject` 對應回顯示名（唔外洩 `accountKey`/`sub`），本週未有任何 `AnswerLog` 記錄嘅學生保留 `Data` `mc` 分數作回退且避免重複計算；`src/utils.js` `computeRankings()` 優先採用 `leaderboardData.weeklyCorrect` 並喺後端未提供時回退 `records`，有 `weeklyCorrect` 時唔再重複加上 `currentRunRecord.score`；`src/screens-practice.js`、`src/screens-result.js` 副標改為「本週累積答對（全模式）」；`scripts/answer-log.test.mjs` 補跨月、全 8 模式、私隱、去重及回退測試；`version.json` 升為 `2026.12.21.v128`。驗證：`npm run check`（28 前端模組＋主後端，91/91）、`node --test backend/arena/server.test.mjs`（2/2）、`npm run build` 及 `git diff --check` 通過。
- v127 發佈內容（基於 origin/main `5b63928a0e9b31000d8c75665ff6e3fe45466321`）：修復 `src/campaign.js` `Campaign` 元件漏咗解構 `onAnswer` prop（源自 v113 `6941f6e` 改動），導致進入闖關戰鬥渲染 `<CampaignBattle ... onAnswer={onAnswer} />` 時拋出 `ReferenceError: Can't find variable: onAnswer`；於 `scripts/milestones.test.mjs` 新增由 `Campaign` 啟動關卡並答題驗證 `onAnswer` 回呼嘅回歸測試；`version.json` 升為 `2026.12.21.v127`。驗證：`npm ci --ignore-scripts`、`npm run check`（28 前端模組＋主後端，89/89）、`node --test backend/arena/server.test.mjs`（2/2）、`npm run build`（`dist/assets/main-BjKoMmaZ.js`）及 `git diff --check` 通過。
- v126 發佈內容（基於 origin/main `265f3da52c3593741f42991de423568b5d2dc8c8`）：覆蓋 `src/cat-room-art/mochi.png` 為補畫眼睛後嘅 `1536×256` 高清圖，並將圖片版本參數 `?v=125` 全面提升為 `?v=126`（`src/exploration.js`、`src/learning.js`、`src/screen-arena.js`、`src/screens-home.js`）以更新 `PET_CACHE` 快取；另修復 `scripts/milestones.test.mjs` `DailyLearningCard` 測試寫死 `'2026-12-20'` 過午夜失效問題改用 `uiCtx.hkDay()`；`version.json` 升為 `2026.12.21.v126`。
- v125 發佈內容（基於 origin/main `0e3a6bf0bf18557d9350742b1443d5a442f54b57`）：`src/cat-room-art/*.png` 覆蓋為 31 張 `1536×256` 高清 sprite，並於 `src/cat-room-art/evolution/` 加入 21 張森林／潮汐／星空 2–5 階透明 PNG（隨 `src/cat-room-art` 複製至 `dist/` 與 `PET_CACHE`）；`src/ui-theme.css` `.cat-preview-sprite` 同 `.pet-arena-sprite` 改用 `image-rendering: auto`，圖片版本 `?v=98` 升為 `?v=125`（`src/exploration.js`、`src/learning.js`、`src/screen-arena.js`、`src/screens-home.js`）；`src/exploration.js` `EvolvedPet` 刪走 SVG 冠／翼，改以 `.pet-rig` 1:1 座標載入 `wing`（後）同 `headpiece`（前）PNG 並保留 5 階 CSS 閃粉與 `scaleX` 同步反轉，頭飾錨點跟 HANDOVER 定死（2 階 54/x150/y54、3 階 88/x158/y56、葉環 96/x158/y66、4 階 106/x160/y58、5 階 106/x162/y60；`otter-mochacream` 專屬 44/142/46 至 92/152/52；`platypus-pudding` 底 y172 且降低翼、`capybara-onsen` y52、`kinako` y44、`kangaroo-malt` y62、`squirrel-hazelnut` y66）；`src/styles/home.css` 保留 5 階翼動與閃粉 CSS 動畫及 `prefers-reduced-motion: reduce` 停用規則。未改寵物 catalog、系別邏輯及 Sheet；`scripts/milestones.test.mjs` 補高清圖尺寸、進化圖與錨點測試；`version.json` 升為 `2026.12.20.v125`。驗證：`npm ci --ignore-scripts`、`npm run check`（88/88）、`arena`（2/2）、`npm run build`、`git diff --check` 及本地預覽驗收通過。待跟進：`sprites-hd/mochi.png` 原檔 6 格面部未有眼睛，按指示原樣發佈，待日後補畫眼睛。
- v124 發佈內容（基於 origin/main `382ae658ecf9cbbb1f98d19d44f659002c50f4b5`）：`src/config.js` 嘅 `CONFIG.ELECTIVES` 加入 `'E3'`（`['E1', 'E2', 'E3', 'E4']`，對應 `E3 微生物學`）；`src/learning.js` 嘅 `chapterSettings` 支援 `E1`–`E4`；`src/app.js` 嘅 `startChapterDrill` 同 `src/screens-practice.js` 嘅 `StatsScreen` 弱項推薦／Top 3 弱項補全選修單元（`E3` 等）一鍵特訓；`src/assignment-screens.js` 嘅 `startEdit` 用 `parseScopeChapters`（已加入 `vite.config.js` `SHARED_CORE_EXPORTS`）兼容純選修任務如 `E3`；`buildDailyPlan`、`similarPractice`、`computeChapterStats`、`ChapterMasteryGrid`、`TeacherStatsScreen` 經核對均已支援 `E3 微生物學`／`E3`。未改 Sheet、亦未改 `src/concepts.js` concept keys（`assets/flashcards/deck.json` 暫無 E3 閃卡）。`scripts/learning.test.mjs`、`scripts/milestones.test.mjs` 補測試；`version.json` 升為 `2026.12.20.v124`。
- v123 發佈內容（基於 origin/main `b25e9e724542e17e1a714feac17425d1d6c66dc4`）：`backend/MainBackend_Unified.gs` 於 `doGet(e)` 新增 `?action=questions` 唯讀路由 `getQuestionBankFeed_()` 直讀 Unified Backend `MCQ_Pool`（預設 `doGet` 維持 `authRequired: true`、唔傳 `feedback_*`/`misconception_*`、保留欄位空白兼容 `image-corrections.json`，未改 Sheet 欄位次序／`category`／concept key，亦無改動舊 Apps Script）；`src/config.js`、`render.yaml`、`backend/WorldBoss.gs` fallback 指向主後端 `?action=questions`，`src/api.js` 升級 `bio_question_sync_at_v2` 讓舊快取即時重抓，並補測試於 `scripts/world-boss.test.mjs`／`scripts/learning.test.mjs`、`version.json` 升為 `2026.12.20.v123`。實測線上 Apps Script 回傳 3,531 題（含 889 題 `aristo_`、59 題 `E3 微生物學`、33 個統一新章節名、0 筆舊章節名、預設 `doGet` 仍需登入），經 `mergeQuestionBank`／`loadQuestionPool` 合併為 3,481 題完整題目。`npm run check`（85/85）、`arena`（2/2）、`build`（`2026.12.20.v123`）及 `git diff --check` 通過。
- v122：新增 MC PDF 匯入所需 1,361 張題圖及選項圖，九題有疑點暫不匯入。MCQ_Pool 寫入與題庫 API 更新獨立核對。
- v121：保留第 2 章題庫原有嘅實驗圖及數據表。v120 兩張圖表已經喺 GitHub Pages 核對，3 題已新增至 MCQ_Pool 第 2654–2656 列。
- v120：新增兩張由 MC PDF 頁面裁出嘅第 2 章圖表，保留印刷版標籤同箭嘴。題庫另行寫入與驗證。
- v119 發佈內容：PWA `SHELL`（`vite.config.js`）改為納入全部 `dist/assets/*.js|css` 懶載入分包與 `apps/flipped-classroom/index.html`，並於 `src/app.js` 為 `<React.Suspense>` 加入 `LazyChunkErrorBoundary` 防止版本更新或斷網時切頁白屏；`src/screens-home.js` 及 `apps/lesson-reflection/index.html` 清除殘留變數插值 `innerHTML`，心得頁補全 `html.dark` 深色樣式；`src/app.js`、`src/screens-result.js`、`src/screens-review-shop.js` 補齊 `role="dialog"`/`Esc`/`aria-expanded`；`ERROR_TAGS`、`addWrong`、`buildDailyPlan`/`selectPracticeQuestions` 與 `WrongBookScreen` 新增 `#自信誤區`（`sure_wrong`）同步標記與優先重溫；`apps/flipped-classroom/main.jsx` 附帶 Google `credential` 供外接後端擴充驗證；`backend/arena/server.mjs` 新增無人連線空置 lobby 5 分鐘回收（`IDLE_LOBBY_MS`）。`npm run check`（84/84）、`arena`（2/2）、`build`（`2026.12.20.v119`）及 `git diff --check` 通過。
- v118 發佈內容：移除死碼 `src/daily-quest.js` 並將 `WrongBookScreen`／`ShopScreen`（`src/screens-review-shop.js`）拆成 `virtual:hinhin-review-shop` 按需載入；錯題清零本新增「🖨️ 列印／另存溫習單」乾淨列印視窗；修復 `assets/flashcards/deck.json` 36 張 `Ch.13` 舊章節名「人的生殖」為「人體的生殖」；`sw.js` 排除 `.pdf` 大檔避免擠走圖片快取；`api.fetchQuestions`／`useQuestionPool` 新增 2 小時本機題庫 TTL（重整按鈕 `force = true` 可強制重抓）；後端 `MainBackend_Unified.gs` 加入 `getHomeData_` 90 日 `HOME_CUTOFF_ROW_V1` 快取索引、`handleEvaluateLongAnswer` 同答快取及每小時 30 次限流、以及 `LessonReflections` 第 12 欄 `TeacherHidden`＋`toggle_reflection_hidden` 跨機同步便利貼隱藏狀態，未登入提交心得時亦明確提示只存後備表。`npm run check`（83/83）、`arena`（1/1）、`build`（`2026.12.20.v118`）及 `git diff --check` 通過。
- v117 發佈內容：老師白名單改為 `Chi Hin So` 與 `Siu Yi Koo`（`backend/MainBackend_Unified.gs`、`apps/flipped-classroom/main.jsx`），`ADMIN_ACTIONS` 及 `handleCreateAssignment` 授權 `verifiedUser.isTeacher`；修復 `handleSubmitAssignment`／`getHomeData_` 班級格式 regex 雙反斜線誤寫、非老師略過 `wrongBookAll` 及 `playerRow` canonical 比對；停用 `wrongbook_reward`、`Double XP` 改由伺服器按 200 金幣＝20 題次數實扣、`handleWrongBookReview` 到期答對即計入每日錯題任務（門檻 5 題，手動刪題不計）、派發任務與計時挑戰新增獎勵；`PetRoom.gs` 用快取題庫抽題、盾牌保護缺席親密度並封頂扣 20、清理過期紀錄。前端 Font Awesome 非阻塞載入、`sw.js` 依版本號及分拆 `PET_CACHE`、先用本機題庫再背景合併遠端、`useAntiCheat` 只計分頁隱藏 ≥ 2 秒、`version-check` 改由更新提示條確認重整、學習模式「估中／不確定」亦睇詳解、`ResultScreen` 顯示被擋原因、`WrongBookScreen` 區分到期重溫及支援移除下架題、修復 `screen-arena.js` 個人獎勵同框被遮問題、`DailyLearningCard` 齊示三項每日挑戰及子應用 `iframe` 切分頁保留狀態。`npm run check`（81/81）、`arena`（1/1）、`build`（`2026.12.20.v117`）及 `git diff --check` 通過。
- v116 發佈內容：結果頁顯示每日獎勵待同步、入帳、已領或未能確認；同一提交重試核對同筆入帳。薄弱章節要最少 4 道不同題，少樣本安排確認題，隔週優先用同概念另一題重測。首頁按狀態顯示開始、續做或查看結果；60 題挑戰顯示已同步題數及已領狀態。76 項測試、首頁渲染斷言、build 同 diff 檢查通過。已核對 origin/main `854f5ffa5021a6912ba731681ea648c73b4bfae8`。v115 正式版學生實測待重新登入，Chrome 當時顯示老師身份及需要重新連接。
- v115 發佈內容：每日個人化計劃首次完成並同步加 60 金幣，保留寵物糧；首頁新增可收合嘅 60 題自選挑戰領獎入口。已核對 origin/main `330e291000243991b5a0fe1fed35ed1ccdf2218f`。73 項測試、build、diff 檢查通過；未實測學校帳戶領獎。
- 已核對 origin/main（2026-12-20）：`6941f6e`（v113，本機同 origin/main 一致；Apps Script／Pages 未另行核對本次改動部署）。
- v114（準備 commit 並 push，基於 origin/main `6941f6e`）：統一 MCQ_Pool 舊→新章節名遷移（40→32）。`src/utils.js` 新增 `LEGACY_CATEGORY_MAP` 同 `normalizeCategoryName()`（涵蓋全部 8 條舊→新對照及空白變體），並於 `computeChapterStats` 統一合併 `Ch.<N>` 同 `E<N>`（修復 `E4 生物工程的應用`／`E4 生物科技`／`E4` 分開計算）。`src/learning.js`（`readLearning`、`mergeLearning`、`buildDailyPlan`、`similarPractice`、`record`、`raidLearning`）、`src/campaign.js`（`campaignDraw`）、`src/api.js`（`mergeQuestionBank`）於讀取／合併時自動正規化，唔刪學生數據。`src/app.js` 篩選改用 regex 兼容 `E4` 無空格／`Ch. 11`。更新 `src/concepts.js`（Ch.11／Ch.13 標題）及 `apps/simulation/index.html`（Ch.11／E4 標題）。盤點所有後端表：`StudyProgress` 由前端讀取合併，`WorldBoss.gs`／arena 已用代碼 key，`AnswerLog_YYYYMM`／`QuestionStats`／`WrongBook`／`Data`／`Assignments`／`FlashcardProgress` 無以中文 `category` 做統計 key。`npm run check`（73/73，含新測試）、PvP（1/1）、build、`git diff --check` 通過。
- v113（已推送 `6941f6e`）：修復闖關模式「未能取得挑戰票」。
- 回報電郵修復：已於 Apps Script 實測確診缺少 `https://www.googleapis.com/auth/script.send_mail`；用戶重新授權後驗證 `MailApp.getRemainingDailyQuota() = 100`，暫存診斷檔已刪。`mcq_dse1206`（`cc78afd6...`）待於網站重按回報以補寄並確認 `sohinrick@muse.ai` 實收。
- 待驗收：Render 運行版本、`mcq_dse1206` 補寄實收、學校帳戶寫表、手機實機排版、闖關同步及獎勵、心得頁同世界 BOSS 存檔（`assets/flashcards/deck.json` 36 張 Ch.13 閃卡已更新為「人體的生殖」）。其他既有事項按需查「待處理／未解決」。
<!-- 摘要完 -->

## v104 交接（2026-12-18）

- **正式發佈**：功能提交 `baa7d18f87315132a41b52af05f605227958d240` 已推送 main。Apps Script @38 加入 pet_room 白名單，pre-push 後正式部署為 @39（HinHin v104 baa7d18）。Pages version.json 已回傳 2026.12.18.v104。
- **入口**：每日計劃、自由練習、闖關、世界 BOSS、PvP、老師任務、錯題簿複習均接入 `recordAnswer`、逐選項回饋及回報。練習及任務沿用現有模式節奏，快速模式在結果頁展開錯題查看。錯題簿單題詳解亦可回報。登入寵物小家的真實題庫隱藏任務另接 `pet_room`，錯後再選沿用現有重試，記為 retry。訪客小家示範題沒有 MCQ_Pool ID，不當作題庫作答。訪客的一般練習作答先留本機，登入後合併；回報須學校帳戶。
- **資料傳輸**：原有題庫 feed 實測 1,552 題、855,328 bytes／8.74 秒（單次網絡樣本，另有既有本機補充題）。按同 ID 的 S–AA 原值計算，若全部嵌入 JSON，增加 1,142,548 bytes，合共 1,997,876 bytes；這是大小計算，沒有部署全庫內嵌版量度時間。所採方案維持原首載 feed，新增 0 bytes。已知本局題目時按 ID 批取，每批最多 100 題；逐輪派題則答錯時按 ID 取，結果及進行中請求共用快取。後端按表頭讀資料，只傳 reviewed。@37 實際 20 題回應 16,132 bytes／6.81 秒；五題逐欄與 Sheet 相符，包括原暫緩三題。回饋失敗沿用現有詳解。
- **AnswerLog_YYYYMM**（香港作答月份）：`eventId, answeredAt, submittedAt, accountKey, classGroup, questionId, category, conceptKey, mode, sessionId, attemptType, selectedIndex, correctIndex, isCorrect, confidence, durationMs, hintUsed, explanationViewed, questionHash`。已登入帳戶由後端驗證身分推導假名 key。單局／離頁批交，離線佇列上限 500 筆。伺服器驗證、月份內 eventId 去重、批量寫入，使用可重播的絕對範圍處理 log 與彙總之間的中斷。
- **QuestionStats**：`questionId, category, conceptKey, attempts, correct, opt0, opt1, opt2, opt3, totalDurationMs, sureCount, unsureCount, guessCount, lastAnsweredAt, updatedAt`。日後以題目 ID 對接題庫選項及 misconception；本期沒有熱圖介面。
- **QuestionReports**：已驗證帳戶的回報先寫 open，再通知 `sohinrick@muse.ai`。原因白名單、說明最多 500 字、同人同題 24 小時一次、每人每小時最多十次。郵件失敗仍保留紀錄，錯誤記下 reportId。
- **驗證結果**：Node 24，npm ci、npm run check（69/69）、PvP 本機伺服器（1/1）、production build 通過。測試涵蓋畫面打亂後第一格的原始編號、原文及 draft 門檻、請求快取、訪客離線後登入補交、模式與統計、五筆模擬資料逐筆比對、重交及中斷復原、回報重複／限流／寄信失敗，以及 log 與通知無自動附帶姓名電郵。Chrome 375px 深色實際練習元件通過：答錯診斷原文正確、選項及下一題按鈕可見可按、模擬回報成功及 24 小時提示。
- **待驗收**：2026-12-19 核對 Render 服務 hinhin-quiz-battle 的 /time，只回傳 now，未有 v104 新增的 commit 欄位。無法從此端點判定運行版本；待以 Render 部署紀錄核對實際 SHA。學校帳戶逐模式寫表及通知電郵實收仍待驗證。

## 待處理／未解決
- [x] v100 已核對前後端 CUTOVER_DAY = 20806（香港 2026-12-19 05:00），用戶已批准 commit 同 push。已確認 v100 Pages 同 Apps Script @31。
- [ ] v100 發佈前再次核對切換日。前後端 CUTOVER_DAY = 20806（香港 2026-12-19 05:00），如果延遲到該日開戰後先部署，兩端同測試要一齊順延至未開始嘅討伐日。待用戶批准 commit、push，未部署。
- [ ] 用學校測試帳戶驗證跨裝置同步、訪客合併、實際派獎同舊圖鑑，實機確認手機直橫排版。現階段只做本機自動測試。每關星數取最高，歷代七隻獨立保存。章節統計採用 learning 最近 150 筆歷史內嘅闖關作答。
- [ ] 規格取捨：精英同第十關交換位置，非連擊關抽到毒霧改用迷霧。未見現成寶箱獎池，暫每 10 星獎 30 金幣、首過加 1 份食物、失敗按答啱數最多 3 金幣。獎勵限登入挑戰，由後端按題庫覆核，限時餘秒由前端提供，結算票據快取 1 小時。

- [ ] **Codex 舊 checkout 有未 commit 嘅改動（12 月 4 日）**，位置：`~/Documents/Codex/2026-12-03/referenced-chatgpt-conversation-this-is-an/work/hinhinstudywithyou`
  - 改咗：`assets/past-paper-mcq/questions.json`、`image-corrections.json`、`src/api.js`、`src/screens-practice.js`（+17/−7 行）
  - 另有未追蹤嘅 `ce9312-ce9313-teeth.webp`，已核實同 main 完全相同。
  - GitHub 冇嘅新圖：`ce0059-ce0060-growth`、`ce0640-ce0641-retina`、`ce9727-ce9728-posture`、`ce9931-ce9932-dancer`、`dse1722-embryo-stages`（全部係 `.webp`）
  - 要用戶決定：搬入主資料夾，定係放棄（之後嘅 commit 可能已經用第二種方法修好咗）。決定之前唔好刪呢個資料夾。
- [ ] GitHub Actions「Deploy Apps Script backend」未設定 secrets（`CLASPRC_JSON`、`GAS_SCRIPT_ID`），所以後端只可以靠主資料夾嘅 pre-push hook 或者本機 clasp 部署。
- [ ] 老師便利貼牆、學生「我的心得」頁未用真實老師同學生 Google 帳號完整測試過（`127.0.0.1` 唔支援 Google 登入）。
- [ ] 隱藏便利貼只係存喺各自嘅瀏覽器（localStorage），換部機就唔記得。
- [ ] 冇登入時交嘅舊心得，唔會喺「我的心得」顯示。
- [ ] v90–v92：要喺 staging sheet 用學校帳號驗證世界 BOSS 嘅討伐紀錄同存檔（見 `BUILDING.md`）。

## 歷史完成紀錄

| 日期 | 邊個 | 版本 | 內容 | commit |
| --- | --- | --- | --- | --- |
| 2026-12-19 | ChatGPT | v108 | 主頁安全時自動更新，底部顯示運行版本；模擬延遲回應、離開主頁及開啟寵物小家，check 69/69、PvP 1/1、build 通過。已獲批准發佈。 | 同次提交 |
| 2026-12-19 | AGY（Codex） | v105 | 世界 BOSS 切題時，以題目 token 識別整組答題介面，移除回報按鈕與選項區的重複 key。回歸測試由 ce0033 轉到 dse1435，修正前出現 3 個按鈕，修正後只剩新題的 1 個。npm ci、check 69/69、PvP 1/1、build 通過。 | 同次提交 |
| 2026-12-18 | AGY（Codex） | v104 Pages／主 Apps Script @39 | AnswerLog、逐選項回饋、題目回報及日後熱圖所需彙總。測試及 PvP 核對狀態見上方 v104 交接。 | baa7d18 |
| 2026-12-18 | AGY（Codex） | v103 | 用戶已確認第一期。第二期按 02-SPEC 及附錄四，奶油牆木地板、九槽、300 件 WebP（≤256px，共 4.30 MB）、搜尋篩選排序、每頁 12 件 lazy load、試擺及二次確認、香港星期一 3 件八折、按月上架。附錄四 F 漏列 owl-lamp 中文名，用戶確認「貓頭鷹燈」。舊錢包保留原有選項，舊季節映射吊飾，開花盆栽保留章節解鎖。原槽沿用學習進度，新增 roomOwned、roomLayout，伺服器核價及防重複扣款。Node 24 npm ci、check 64/64、PvP 1/1、build 通過。Chrome 375/1280 訪客試擺，模擬 Sheet 深色舊帳戶、餘額不足、購買、左右同擺及移除通過，未用真實師生帳戶付款。主 Apps Script 初次部署 @34，push main 時 hook 再跑 check、build 通過，已核實主部署 @35 及 Pages v103。五批 WebP 各抽查一張，線上與本機一致。 | 3bd31a6 |
| 2026-12-18 | AGY（Codex） | v102 | 第一期。開局及派獎驗證連續過關星數，核實老師例外。香港 05:00 重置每關重玩 5 幣一次、失敗共 10 幣。限時用票起點及較低餘秒，每段詳解寬限 15 秒，總上限 180 秒。弱點關本章優先，相鄰補題有提示，83 關本章只得 10 題，重試不足達標時補回舊題，局內去重。技能按目標輪換，三星全對兼限時餘 ≥30%，二星 ≥85%。Node 24 npm ci、check 59/59、PvP 1/1（沙盒外）、build 通過。Apps Script 初次部署 @32，push main 時 hook 再跑 check、build 通過，已核實主部署 @33 及 Pages v102。未用真人帳號實測。第二期未開始。 | 90db70b |
| 2026-12-18 | AGY（Codex） | v101 | 修正 campaign.js 未匯入 monsters 引致主頁崩潰。加 core 匯入檢查，反向測試重現 v100 缺漏。npm ci、check 57/57、PvP、build、本機 Chrome 正式產物主頁顯示血刺之眼及挑戰按鈕通過。用戶已批准 commit 同 push，待核實 Pages。 | 同次提交 |
| 2026-12-18 | AGY（Codex 實作） | v100 | 同步 main 7d5b2fc（v99 世界 BOSS 平衡、143 題修正）。接入 100 隻怪獸同新舊圖鑑、首頁入口、地圖、100 關、閃卡、RaidImage、learning、錯題簿、章節統計及寵物錢包。Sheet 欄位次序、category 同 concept key 不變。Node 24 npm ci --ignore-scripts --offline、npm run check 57/57（包括 100 關勝負及重試、10 類 React 結算、切換日前後、舊圖迴歸、去重派獎）、PvP 1/1、Vite build、git diff --check 通過。 | `33ba4f6` |
| 2026-12-18 | Codex | — | 統一首頁及戰鬥頁 BOSS 階段。已備份及修復 MCQ_Pool 59 題與批次文字，共 143 題 181 格回讀一致。章節名涉及弱項統計，暫緩 167 題。正式 API 仍舊（1423、ch22_49 答案仍 3，缺 evolution2_7），本機補正合併 2642 題，143 題核對通過。npm run check 52 項、PvP 整合、Vite 建置通過。已批准提交及發佈，另需核對獨立題庫 API。 | 同次提交 |
| 2026-12-17 | AGY | — | 將世界 BOSS 每日血量上限由 1,500 調低至 1,000（[WorldBoss.gs](backend/WorldBoss.gs)、[world-boss.jsx](src/world-boss.jsx)、[screens-home.js](src/screens-home.js)），同步更新四階段血量門檻及將討伐獎勵由 200 調高至 500 金幣，並更新 [world-boss.test.mjs](scripts/world-boss.test.mjs) 與 [milestones.test.mjs](scripts/milestones.test.mjs)。`npm run check`（52 項測試）、PvP 整合測試及 Vite 建置全部通過；待用戶批准 commit 與 push（會經 pre-push hook 部署 Apps Script）。 | 同次提交 |
| 2026-12-16 | AGY | — | 修復 World Boss `RaidImage` 換題時因 `useEffect` 延遲重設及未加 `key` 導致嘅舊圖／已載入狀態殘留（[world-boss.jsx](src/world-boss.jsx)），並補上 `ce0033` → `dse1435` 換題回歸測試（[milestones.test.mjs](scripts/milestones.test.mjs)）。`npm run check`（52 項測試）、PvP 整合測試及 Vite 建置通過；純前端修復無須部署 Apps Script，待用戶批准 commit 與 push。 | 同次提交 |
| 2026-12-16 | AGY | v98 | 修復 31 張寵物圖檔內部透底問題（重點修補 `mochi` 臉部、`polarbear-snowcream` 頭部、`sora` 臉頰及所有角色內部半透明／透明洞），並更新圖檔快取參數至 `?v=98`。51 項測試、PvP 測試及建置通過；待用戶批准 commit 與 push。 | 同次提交 |
| 2026-12-16 | AGY | v97 | 移除 `.cat-preview-scene` 黑白濾鏡；為所有 `src/cat-room-art/*.png` 加上 `?v=97` 防舊圖快取引致行路反方向並預設 `--cat-facing-right: 1`；主頁「今日溫習計劃」開始按鈕左邊加上當前寵物圖標；更新未登入小家文案為 31 隻。51 項測試、PvP 測試及建置通過；待用戶批准 commit 與 push。 | 同次提交 |
| 2026-12-16 | AGY | — | [PetRoom.gs](backend/PetRoom.gs)：老師身份（`user.isTeacher`）自動解鎖 `PET_CATALOG_IDS_` 全部寵物並將 `petLimit` 設為全部數量。`npm run check`（51 項測試）、PvP 整合測試及建置通過；待用戶批准 commit 與 push（經 pre-push hook 部署 Apps Script）。 | 同次提交 |
| 2026-12-16 | AGY | v96 | 換上 31 張批准版寵物 sprite（24 覆蓋 + 7 新檔）；`starterCatalog` 全加 `rightFacing: true`、`petRoomCatalog` 及 `backend/PetRoom.gs` 尾加 7 隻新動物；`companionForm` 更新潮汐/森林系別；更新 `ui-theme.css` 尺寸、暖色卡片格、未領養「？」剪影、木地板色帶及鴨嘴獸放大；重繪 `EvolvedPet` 三系五階裝飾與物種錨點。Node 24 `npm run check`（51 項測試）、PvP 整合測試及 Vite 建置通過；待用戶批准後 push（經 pre-push hook 部署 Apps Script）及實機/真帳號實測。 | `f584a84`–`b68d37e`、同次提交 |
| 2026-12-16 | AGY | v95 | 修復 `WorldBoss` 內 `refreshDay` 喺宣告前被 `useEffect` 參照引致嘅 ReferenceError，並補上 `WorldBoss` 元件渲染測試。51 項測試及建置通過。 | 同次提交 |
| 2026-12-16 | AGY | — | 更新 `AGENTS.md` 加入 Muse 角色分工及工作鎖規則（`npm run check`、PvP 整合測試及 Vite 建置通過） | `3afc73e` |
| 2026-12-16 | AGY | v94 | 世界 BOSS 加入背景預載隊列（`prepare`）及圖片預載、`RaidImage`（`no-referrer`＋同源 fallback＋重試）、按錯題簿推斷已學課題抽題並記住近 30 題防重複；個人學習月曆加入綠黃紅顏色標示與圖例。51 項單元測試、PvP 整合測試及 Vite 建置全部通過。下一步待核對線上部署與實測預載提速。 | `5158abc` |
| 2026-12-16 | ChatGPT/Codex | v93 | 精簡主頁姓名、稱號、30 日溫習格及 BOSS 血量。寵物面向 BOSS，答啱自動接題，優先載入快取題庫。Node 24 全新安裝、48 項測試、PvP 整合測試、建置及模擬資料 Chrome 七種尺寸通過。下一步核對正式部署，實際網絡提速待量度。 | `29eb1c5` |
| 2026-12-16 | ChatGPT | — | 納入五份協作文件，45 項單元測試、對戰測試及建置通過。下次開工由上次核對嘅 SHA 起查新增提交。 | `852bbe9` |
| 2026-12-16 | ChatGPT | — | 核對已列提交同舊圖，更新跨 AI 交接規則。只核對 Git 同本機檔案，未測試部署 | `852bbe9` |
| 2026-12-16 | AGY | — | 建立協作檔案：`AGENTS.md`、`SPEC.md`、`PLAN.md`、`PROGRESS.md`、`docs/ai/CHATGPT_SETUP.md` | `852bbe9` |
| 2026-12-16 | ChatGPT/Codex | v90–v92 | 世界 BOSS 討伐紀錄、病原圖鑑、錯題詳解；寵物五階外觀；可以揀成就稱號 | `2341e30` |
| 2026-12-16 | ChatGPT/Codex | v85 | 簡化 PvP 對戰；全校每日世界 BOSS（`WorldBoss.gs`） | `2666d22` |
| 2026-12-14 | ChatGPT/Codex | v83 | 概念地圖、精簡版溫習主頁 | `5ef54f8` |
| 2026-12-14 | ChatGPT/Codex | v81 | 個人學習日曆（每日結果、複習日期） | `3be6303` |
| 2026-12-14 | ChatGPT/Codex | v74–v80 | 每日計劃、間隔複習、信心度複習、練習同步、活動統計、紙張風格介面、寵物獎勵、恢復練習、重試功課、主頁分組同軒軒頭像 | `2813c20`、`9261804`、`cfd0be1`、`cfcaebc` |
| 2026-12-14 | Git 紀錄 | — | 五個 E1 模擬器加入插圖同主題支援 | `c6cdcb4` |
| 2026-12-12～13 | ChatGPT/Codex | — | 生物模擬器升級（3D 細胞圖鑑、定量實驗）、兔後腳題目圖 | `8d1f123`、`c4b61f3`、`e7faf6a` 等 |
| 2026-12-11 | ChatGPT/Codex | — | 第 12–30 章同選修部分工作紙圖片還原同修正 | `0728c91`…`5abe4b4` |
| 2026-12-10～11 | AGY | v70–v73 | 課堂反思老師便利貼牆（按 F.4/F.5/F.6 分組、可以隱藏）、學生「我的心得」頁同「我已經學會了」切換 | `b82860d`、`054a02e`、`ae4e182`、`6c34c3a` |
| 2026-12-07～09 | AGY | — | HKDSE Leitner Flashcard（1,210 張卡，32 章）、三步溫習流程、減少重複出卡 | `bfca2c6`、`9c5a42a` |
| 2026-12-06～09 | AGY | v67–v69 | 轉用 Vite 6 + Tailwind、PWA、push main 自動部署 Pages、返回主頁按鈕、統計頁重新設計、修好對戰 crash、PetArena、題目按內容去重 | `ca230a2`、`2fbc15c`、`7bcfbc9`、`0f1ef4e`、`f78bde1`、`7464edc` |
| 12 月 6 日之前 | ChatGPT/Codex | ≤ v66 | 錯題簿、寵物房、登入恢復、題庫圖片修正等 | 見 `git log` |

- 2026-12-19 ChatGPT：修復關卡地圖讀取未定義變數，並將跨章補題提示移到實際戰鬥畫面。check、build 通過，待發佈。
