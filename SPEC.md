# SPEC — 寵物小家新畫風 + 新增 7 隻寵物

> 由 Muse 撰寫（2026-12-16，用戶已批准寵物圖版本同本計劃範圍）。
> 實作 agent 照呢份做；有唔清楚就停低問用戶，唔好自己估。
> 開工前跟 `AGENTS.md`：工作鎖確認「無」→ 改自己個名；收工更新
> `PROGRESS.md`、工作鎖改返「無」；push `main` 前必須問用戶。

- 狀態：待審查
- 版本：v96（預計）
- 負責：規格 Muse · 實作 AGY / ChatGPT
- 基準：main v95（`5bd3e59`），工作鎖「無」

## 目標

將寵物小家換上用戶批准嘅新畫風（cozy pixel art、深啡描邊、柔和暖色、
頸巾配件，31 隻全部側面望右），新增 7 種動物俾學生領養，
介面尺寸同氛圍配合新圖，令寵物更吸引學生返嚟溫習。

## 範圍

- 要做：
  1. 換 31 張 sprite（24 同名覆蓋 + 7 新檔）
  2. 全部寵物 `rightFacing: true`；新 7 隻登記前後端 catalog（加最尾）
  3. 新寵物進化系別分配
  4. 介面：大圖 216px→192px、主場景 54px→64px、收藏列 36px→48px
     暖色卡片格、未領養剪影、房間奶油紙紋／木地板色帶
  5. 進化裝飾重新設計（見 `DESIGN-進化裝飾.md` 同設計圖）：
     森林芽／葉環花冠／葉翼、潮汐水滴／貝殼珊瑚冠／鰭翼、
     星空星夾／彎月／彗星翼，5 階金冠＋系別寶石＋閃粉
- 唔做：
  - 唔改領養價錢（1500）、餵食（40）、改名卡（3000）等任何數值
  - 唔改 Google Sheet 欄位次序同 concept key
  - 唔改 app icon、標題「軒軒陪你溫Bio」
  - 生物圖鑑（`fieldGuide`）暫不加新動物，等用戶確認章節 key 先
  - 唔好用之前三版已否決嘅圖（正面 chibi／程式側面／正面 cozy）

## 行為與規則

### 圖檔
- 批准版圖喺交接包 `sprites/`，31 張 PNG，每張 384×64
  （6 格 64×64：待機／睡覺／開心／摸摸／行路A／行路B），透明底。
- 全部 copy 去 `src/cat-room-art/`；24 張同名覆蓋，7 張新檔：
  `polarbear-snowcream.png`、`platypus-pudding.png`、
  `kangaroo-malt.png`、`koala-yukari.png`、`squirrel-hazelnut.png`、
  `sloth-matcha.png`、`capybara-onsen.png`。
- 水獺抱貝殼連珍珠、樹懶坐樹枝，唔好再改圖。
- CSS 切格靠 `background-size: 600%`，格序同舊版一致，唔使改切格邏輯。

### Catalog（親密度按 index 儲存，只可以加最尾，唔好插隊／調序）
- `src/screens-home.js`：`starterCatalog` 入面未有 `rightFacing` 嘅
  10 隻（mochi、mikan、goma、sakura、sora、daifuku、dog-chacha、
  dog-mallow、dog-cookie、dog-peach）全部加 `rightFacing: true`。
  原因：新圖全部望右，`cat-preview-pace` 動畫同對戰靠呢個值反轉，
  唔加會望錯邊。
- `petRoomCatalog` 最尾（penguin-snow 之後）加：
  ```js
  { name: '雪糕', art: 'polarbear-snowcream', species: '北極熊', rightFacing: true, coat: '雪白北極熊' },
  { name: '布甸', art: 'platypus-pudding', species: '鴨嘴獸', rightFacing: true, coat: '焦糖鴨嘴獸' },
  { name: '麥芽', art: 'kangaroo-malt', species: '袋鼠', rightFacing: true, coat: '麥芽色袋鼠' },
  { name: '尤加利', art: 'koala-yukari', species: '考拉', rightFacing: true, coat: '灰藍考拉' },
  { name: '榛子', art: 'squirrel-hazelnut', species: '松鼠', rightFacing: true, coat: '榛子色松鼠' },
  { name: '抹茶', art: 'sloth-matcha', species: '樹懶', rightFacing: true, coat: '抹茶色樹懶' },
  { name: '溫泉', art: 'capybara-onsen', species: '水豚', rightFacing: true, coat: '溫泉水豚' }
  ```
- `backend/PetRoom.gs` `PET_CATALOG_IDS_` 最尾加同樣 7 個代號，
  順序同前端一致。改完要部署 Apps Script（主資料夾 pre-push hook
  或 clasp，見 `BUILDING.md`）；未部署之前新寵物領養唔到，
  唔好喺未部署狀態 push 前端上 production。
- 留意：`petLimit` 隨等級同 catalog 長度走（後端
  `level < PET_CATALOG_IDS_.length`），加到 31 隻後上限自動變，
  唔使改公式，但要實測舊學生親密度 index 冇移位。

### 進化系別
`src/learning.js` `companionForm` 而家：
```js
const route=/^(otter|penguin|snake|sora|yuki|ramune)/.test(art)?'tide':
  /^(dog|hamster|rabbit|mikan|kinako|anzu)/.test(art)?'leaf':'star';
```
改為潮汐加 `polarbear|platypus|capybara`，
森林加 `kangaroo|koala|squirrel|sloth`，其餘不變。

### 介面（`src/ui-theme.css` `.cat-preview-*` 為主）
- 面板大圖 `.cat-preview-sprite` 216px → 192px（64px 格嘅整數 3 倍，
  保留 `image-rendering: pixelated` 唔起格仔）。
- 主場景 `.cat-preview-scene .cat-preview-sprite` 54px → 64px；
  `.cat-preview-avatar` 高度同步調整，行路動畫距離
  `--cat-pace-distance` 實測唔好撞邊。
- 收藏列 `.cat-preview-cat .cat-preview-sprite` 36px → 48px；
  每隻改暖色卡片格：圓角、邊框 `#e8dacf`、底 `#fffdfa`，
  hover 輕微浮起（跟 `prefers-reduced-motion`）。
  鴨嘴獸圖比較扁細，48px 會好細，俾佢獨立放大（例如
  `background-size` 或 transform scale 1.3）實測。
- 未領養（`data-locked="true"`）：sprite 顯示剪影
  （例如 `filter: brightness(0) opacity(.35)`）加「？」，
  名同 coat 文字保留（等學生知領養目標），aria-label 不變。
- 房間氛圍：`.cat-preview-panel` 保留奶油底 `#fff9ef`，
  寵物腳下加木地板色帶（淺木色橫帶，唔好搶眼）；
  主介面紙感唔改，保住對比。
- 深色模式實測：面板維持奶油色，文字對比要夠。
- 進化 5 階冠飾／翅膀疊加：逐系別抽一隻實測，
  特別留意黃豆粉頂帽、溫泉頭頂蜜柑、頸巾位置，遮眼就微調偏移。

## 受影響檔案（預計）
- `src/cat-room-art/*.png`（31 張）
- `src/screens-home.js`（catalog、rightFacing）
- `src/learning.js`（進化系別 regex）
- `src/ui-theme.css`（尺寸、卡片格、剪影、地板色帶）
- `backend/PetRoom.gs`（PET_CATALOG_IDS_）
- `version.json`、`PROGRESS.md`

## 驗收標準
- [ ] 31 隻全部望右；主場景行路、對戰、世界 BOSS 朝向正確
- [ ] 舊學生親密度／已領養冇移位；新 7 隻可以正常領養（真帳號）
- [ ] 手機同桌面：寵物小家、收藏列、深色模式顯示正常
- [ ] 未領養剪影＋「？」；鴨嘴獸收藏列睇得清
- [ ] 進化冠飾唔遮眼／帽／蜜柑
- [ ] `npm run check`、`node --test backend/arena/server.test.mjs`、
      `npm run build` 全部通過
- [ ] `version.json` 更新 v96 同廣東話 releaseNote
- [ ] Apps Script 已部署；`PROGRESS.md` 記錄、工作鎖改返「無」
- [ ] push `main` 前已問用戶並獲批准

## 跨裝置公開頭像（v130 基準）

- 首頁上方「個人及全校進度」入面，頭像放喺名字同稱號左邊。頭像掣開上傳介面，名字同稱號沿用現有稱號入口。保留現有首頁同排行榜樣式。
- 登入者可以揀 JPEG、PNG 或 WebP，預覽正方形裁切效果後儲存、更換或移除。儲存前顯示「其他已登入玩家可以喺排行榜睇到你嘅頭像」。預設用名字首字，訪客維持現有流程。
- 客戶端將原圖重編碼成細尺寸點陣頭像，移除原圖中嘅中繼資料，只送處理後嘅圖。伺服器限制編碼大小、圖像格式及像素尺寸。若上傳失敗，畫面保留已儲存頭像，並可重試。
- 用驗證後嘅 Google 帳戶識別碼作擁有權，透過現有登入驗證做讀寫。採用獨立私人工作表儲存限長圖像資料，保留既有工作表欄次。只有本人可以修改及移除，回傳資料唔包含電郵或 Google 帳戶識別碼。
- 每日最強、本週最強同每週進步榜嘅玩家名字左邊顯示頭像。一般首頁資料只載入自己頭像。排行按畫面名單批量讀取細圖，設每次請求上限。由於現有排行榜按名稱對照，遇到重名或匹配唔明確時顯示首字，避免將頭像放落錯嘅紀錄。
- 換裝置登入後自動讀取伺服器版本。上傳或移除後刷新本人及榜單資料，避免已移除圖像繼續喺新請求出現。

- v131 共用頭像亦用於其他具名介面：答題結果、對戰、世界 BOSS、個人統計、教師及任務頁、翻轉課堂與具名課堂心得。匿名作者、原生文字選單及文字匯出保持原行為。
