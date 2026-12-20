// Stable chapter keys and concept labels. Rules only operate inside the
// source chapter. Append new concepts rather than changing an existing key.
const bioUnits = [
  ['細胞與分子', '2 3 4 11 20 21'],
  ['營養與物質轉運', '5 6 7 8 9 10'],
  ['生殖與發育', '12 13 14'],
  ['感應與協調', '15 16 17 18'],
  ['健康與防禦', '22 23 24'],
  ['遺傳與生物科技', '25 26 27 E4'],
  ['多樣性與生態', '19 28 29 30'],
  ['選修專題', 'E1 E2']
];
const bioChapters = {
  2:['生命的基本單位', '細胞結構 細胞器 細胞核 細胞壁 細胞膜 液泡 線粒體 葉綠體 動物細胞 植物細胞 核糖體 原核 真核 細胞質 細胞構造 亞細胞 溶酶體 細胞學說 高爾基 內質網',
    '顯微觀察 顯微 目鏡 物鏡 放大率 放大倍 蓋玻片 視野 玻片 載玻 染色 微米',
    '生命分子 水的 特性 溶劑 比熱 糖類 脂質 蛋白質 碳水化合物 氨基酸 胺基酸 核酸 無機鹽 無機離子 鐵離子 多醣',
    '細胞分工 特化 組織 器官 分工 紅血球 表面積與體積 分化'],
  3:['物質穿越細胞膜','滲透作用 滲透 水勢 質壁 膨壓 膨脹 鬆弛 水分子 蔗糖 重量 透析 塊莖 皺縮 高滲 低滲 濃鹽水 高濃度溶液',
    '擴散與主動轉運 擴散 主動運輸 主動轉運 主動吸收 逆濃度 濃度梯度 載體 能量 ATP 微絨毛',
    '細胞膜結構 流動鑲嵌 磷脂 雙層 選擇透性 選擇性透過 膜蛋白 糖蛋白 流動性 細胞膜的結構 胞吞 胞吐 吞噬'],
  4:['酶和新陳代謝','影響酶活性的因素 抑制劑 最適溫度 溫度 酸鹼 pH 煮沸 變性 最適 活性 酶濃度 反應速率',
    '酶的作用與專一性 專一 特異 活性部位 活動部位 鎖匙 酶的組成 酶的主要 酶的功能 酶的作用 纖維素酶 哪種酶 鎖鑰 底物 受質 酵素 催化 活化能 澱粉酶 蛋白酶 過氧化氫',
    '代謝反應 新陳代謝 分解代謝 合成代謝 水解 縮合'],
  5:['食物和人類','食物測試 本立德 斐林 碘液 雙縮脲 檢測 測試 班氏 試劑 乳濁 沉澱 還原糖 濾紙',
    '營養素與缺乏症 維他命 維生素 缺乏 夜盲 壞血 佝僂 貧血 礦物 鈣 鐵質 蛋白質 纖維素 脂質 氨基酸 碳水化合物 脂肪 雙糖 單糖 多糖',
    '均衡飲食與能量 熱量 能量 燃燒 均衡 飲食 肥胖 食物金字塔 千焦 膳食 餐單 營養標籤 超重 癡肥',
    '生物的營養方式 營養方式 營養模式 腐生 動物式 自養 異養 寄生'],
  6:['人的營養','牙齒與口腔 牙 齒 蛀 琺瑯 口腔 咀嚼',
    '消化過程 會厭 食團 消化 蠕動 分解 唾液 胃 胰 膽 乳化 澱粉酶 蛋白酶 食道 酶 吞嚥 會厭',
    '吸收與同化 吸收 絨毛 微絨 乳糜管 同化 肝門 肝臟 大腸 結腸 小腸壁 尿素 脫氨'],
  7:['人體的氣體交換','通氣機制 呼吸中樞 吸氣 呼氣 肋間 肋骨 膈 肺活量 胸腔 壓力 氣壓 呼吸率 肺容量 肺的體積',
    '肺部與氣體交換 肺泡 氣體交換 擴散 氣管 纖毛 鼻腔 氧氣 二氧化碳 毛細血管 呼出 氧轉運',
    '吸煙與呼吸健康 吸煙 煙草 肺氣腫 焦油 尼古丁 一氧化碳 支氣管炎'],
  8:['人體內的物質轉運','心臟與血液循環 心臟 心房 心室 心搏 心跳 心瓣 心肌 脈搏 循環 肺動脈 冠狀',
    '血管與組織液 血管 動脈 靜脈 微血管 毛細血管 組織液 淋巴 血壓 瓣膜',
    '血液成分 血球 紅細胞 血小板 血漿 血紅 血色素 凝血 血液凝固 血型'],
  9:['植物的營養和氣體交換','葉片與氣孔 葉片 氣孔 保衛細胞 葉的 葉肉 表皮 氣體交換 柵欄',
    '植物礦物營養 礦物 無機鹽 缺乏 氮 硝酸 鎂 根毛 培養液 營養液 礦物質 根吸收 水耕',
    '製造食物 光合 澱粉 碘液 葉綠素 脫色 黑暗 指示劑 二氧化碳'],
  10:['植物的蒸騰、轉運和支持','蒸騰作用 蒸騰 蒸發 濕度 氣孔 風速 水分散失 鉀離子 計泡器 蒸散 吸水速率',
    '植物運輸 木質部 韌皮部 導管 篩管 轉運 環割 剝去 根毛 維管束 染料 枝條 木質枝 蔗糖',
    '植物的支持 支持 木質素 膨壓 膨脹 萎蔫 枯萎 草本 木本'],
  11:['細胞週期和分裂','減數分裂 減數 配子 同源 交叉互換 互換 單倍 精子 卵子 遺傳變異',
    '有絲分裂 有絲 核分裂 紡錘 赤道 前期 中期 後期 末期 染色單體 分裂期',
    '細胞週期與染色體 胞質分裂 染色體數目 細胞週期 細胞周期 間期 複製 DNA 染色體 細胞分裂'],
  12:['有花植物的生殖','傳粉與花的構造 花萼 萼片 花蕾 傳粉 授粉 風媒 昆蟲 花粉 花瓣 雄蕊 雌蕊 柱頭 花藥 花朵',
    '受精與種子 受精 胚珠 子房 種子 果實 胚囊 散播 發芽 萌發 子葉',
    '無性與有性生殖 二分裂 無性 營養繁殖 扦插 有性生殖 塊莖 匍匐莖 繁殖'],
  13:['人體的生殖','月經週期與激素 月經 排卵 黃體 濾泡 第二性徵 雌激素 孕酮 子宮內膜 荷爾蒙 激素 青春期',
    '配子與受精 生殖系統 精子 卵子 受精 睪丸 卵巢 輸卵管 精液 陰囊 輸精管',
    '妊娠與分娩 植入 胚泡 著床 胎 產前 懷孕 懷妊 妊娠 臍帶 羊水 胚 發育 分娩 母乳 哺乳',
    '生育控制與性健康 避孕 節育 安全套 性病 性傳播 不育 結紮'],
  14:['生長與發育','種子萌發 萌發 發芽 種子 子葉 胚根 胚乳 乾重 乾質量',
    '植物生長 分生 次生木質部 頂芽 根尖 生長素 伸長 幼苗 莖尖 幼根 根毛 植物生長 形成層',
    '生長的量度與模式 年齡 growth 生長曲線 生長速率 量度 濕重 重量 身高 體重 生長率 發育 生長 青春期'],
  15:['環境狀況的探測','眼睛與視覺 脈絡膜 眼 視覺 視網膜 瞳孔 視力 晶體 晶狀體 虹膜 睫狀肌 視杆 視錐 近視 遠視 盲點',
    '耳朵與聽覺 耳 鼓膜 聽 半規管 聲音 平衡 聲波 耳蝸',
    '感受器與刺激 皮膚 感受器 感覺 受器 刺激 味覺 嗅覺 神經 衝動',
    '植物的感應 向性 向光 生長素 幼苗 胚芽鞘 向地 胚芽 幼根 旋轉器 芽鞘'],
  16:['人體的協調','反射與神經傳導 髓鞘 神經纖維 隨意動作 反射 神經元 神經細胞 衝動 突觸 軸突 樹突 反應時間 反射弧',
    '中樞神經系統 腦 脊髓 延髓 中樞 神經系統',
    '激素協調 激素 內分泌 荷爾蒙 腎上腺 甲狀腺 胰島素',
    '植物的感應 向性 向光 生長素 幼苗 胚芽鞘 向地 先端'],
  17:['人體的運動','關節與骨骼 關節 骨骼 韌帶 軟骨 滑液 骨頭 脊柱 骨髓 骨質',
    '肌肉與槓桿 骨骼肌 肌纖維 肌肉 肱 肌腱 收縮 拮抗 屈肌 伸肌 槓桿 舒張 伸直 彎曲'],
  18:['體內平衡','血糖調節 血糖 胰島素 糖尿 葡萄糖 糖原 肝糖 胰高血糖 胰臟',
    '體溫調節 體溫 散熱 皮膚 汗 毛細血管 血管 寒顫 顫抖 產熱 蒸發',
    '穩態與調節 含水量 穩定 負反饋 負回饋 體內平衡 恆定 內環境 水分平衡'],
  19:['生態系','食物網與能量流動 食物鏈 食物網 營養級 能量 金字塔 生物量 生產者 消費者 捕食',
    '物質循環 碳循環 氮循環 固氮 硝化 分解者 腐生 細菌 二氧化碳 循環',
    '生物關係與種群 競爭 寄生 互利 共生 群落 種群 演替 族群 適應 棲息 生境 非生物 數量 生態系'],
  20:['光合作用','光合作用的速率 光照 光強 光度 光強度 光的強度 限制因素 限制因子 光合作用速率 光合速率 氣泡 溫度',
    '光反應與碳固定 光反應 暗反應 光解 卡爾文 碳固定 光合作用的過程 能量轉換 自養生物 ATP NADP 葉綠體 類囊體 光系統 氧氣',
    '光合作用實驗 澱粉 碘液 葉綠素 實驗 脫色 放射性 黑暗 二氧化碳'],
  21:['呼吸作用','無氧呼吸與發酵 無氧 缺氧 發酵 酒精 乙醇 酵母 乳酸 氧債',
    '有氧呼吸與能量 有氧 呼吸作用 線粒體 糖酵 糖解 需氧 丙酮酸 克雷布斯 氧化 磷酸化 葡萄糖 ATP 能量 電子傳遞',
    '呼吸速率實驗 呼吸計 呼吸商 萌發 實驗 呼吸速率 氧氣消耗'],
  22:['非傳染病','癌症與風險 癌 腫瘤 致癌 煙草 吸煙',
    '心血管疾病 心臟 心血管 心病 冠心 冠狀 動脈 血壓 膽固醇 中風',
    '代謝疾病與生活習慣 糖尿 胰島 肥胖 飲食 運動 生活習慣 非傳染',
    '健康與疾病 健康的定義 社交健康 精神健康 情緒健康 生理健康 發燒 症狀'],
  23:['傳染病','病原體與傳播 病原 病毒 細菌 真菌 傳染 傳播 感染 瘧疾 流感 肺結核 愛滋 艾滋 媒介',
    '預防與治療 預防 控制 消毒 抗生素 抗藥 疫苗 接種 治療 滅菌'],
  24:['身體的防禦機制','非特異性防禦 眼淚 屏障 非特異 非專一 發炎 炎症 吞噬 皮膚 黏液 粘液 溶菌酶 纖毛',
    '免疫反應 抗原 抗體 淋巴 免疫 記憶細胞 白血球 病原體',
    '疫苗與免疫類型 疫苗 接種 主動免疫 被動免疫 人工免疫 天然免疫 血清 母乳'],
  25:['基礎遺傳學','遺傳規律與推算 顯性 隱性 基因型 表現型 表型 比例 機率 概率 雜交 遺傳圖譜 系譜 家族 子代 後代 等位',
    '血型與共顯性 血型 共顯 等顯性 輸血 血清 凝集',
    '性別與伴性遺傳 性染色體 伴性 性聯 色盲 血友 性別 X染色體 Y染色體',
    '變異與突變 變異 變種 突變 連續變異 環境',
    '不完全顯性 不完全顯性 中間表型 粉紅花'],
  26:['分子遺傳學','核酸與複製 DNA 鹼基 核苷酸 核酸 雙螺旋 複製 脫氧',
    '蛋白質合成 遺傳密碼 轉錄 翻譯 密碼子 蛋白質 氨基酸 胺基酸 核糖體 RNA 多肽',
    '基因與染色體突變 染色體未能分離 核型 唐氏 突變 變異 缺失 取代 插入'],
  27:['生物工程','基因工程 基因工程 連接酶 基因轉移 基因改造 轉基因 重組 限制酶 質粒 載體 胰島素 基因改造',
    '遺傳技術的應用 指紋 DNA分析 電泳 親子 鑑定 克隆 複製 羊 治療 幹細胞 PCR 倫理 風險 基因組'],
  28:['生物多樣性','生物分類 分類 生物界 動物界 植物界 脊椎 哺乳 環節動物 刺胞動物 裸子 種子繁殖 species 節肢 真菌 原生 原核 學名 二名法 檢索表 物種 特徵',
    '生物多樣性與保育 多樣性 保育 保護 絕種 滅絕 保留區 棲息 生境'],
  29:['進化 I','進化的證據 化石 同源 同功 痕跡 蛋白質 鹼基 解剖 證據 胚胎 祖先',
    '自然選擇與演化 天擇 物競天擇 自然選擇 自然淘汰 適應 進化 演化 達爾文 拉馬克 變異',
    '生命的起源 米勒 尤理 原始地球 電火花'],
  30:['進化 II','選擇壓力與適應 斑點蛾 保護色 抗藥 抗生素 選擇 淘汰 適應 生存 繁殖 天擇 變異 突變',
    '物種形成與隔離 物種 隔離 地理 基因庫 演化 進化 祖先 種群 族群'],
  E1:['人類生理學','排泄與滲透調節 排泄 ADH 亨利氏套 近曲小管 集尿管 腎 尿液 尿素 濾液 超濾 重吸收 水勢 抗利尿 滲透 水分平衡 透析',
    '氣體交換與呼吸調節 呼吸 氧氣 氧分壓 肺活量 通氣 二氧化碳 血紅 氧合 延髓 肺泡 化學感受器 肺活量',
    '血液循環與運動 心臟 心搏 心率 心跳 心房 心室 血壓 運動 心輸出 血流量',
    '體溫與激素調節 體溫 體温 散熱 產熱 溫度 戰慄 發抖 汗 激素 內分泌 荷爾蒙 胰島 甲狀腺 腎上腺',
    '皮膚構造與功能 皮膚 皮脂腺 真皮 表皮 汗腺',
    '生殖激素與生育控制 月經 卵泡 排卵 受精 黃體 雌激素 子宮 垂體 FSH LH IVF 避孕 試管嬰兒'],
  E2:['應用生態學','生態調查 樣方 樣帶 取樣 抽樣 標記 重捕 密度 估計 種群數目',
    '環境影響與保育 污染 環境 保育 廢物 物種多樣性 棲息地 生物放大 殺蟲劑 濕地 填海',
    '水污染與富營養化 富營養 污水 溶氧 溶解氧 紅潮 藻類 生物需氧量 氮肥',
    '空氣污染與氣候變化 酸雨 全球暖化 全球變暖 溫室 光化毒霧 空氣污染 臭氧層 低碳 廢氣',
    '資源與可持續生產 可持續 資源回收 可再生 單細胞蛋白質 SCP 耕作 漁業 捕魚 捕撈 農作物 單種栽培'],
  E4:['生物科技','遺傳分析 DNA PCR 電泳 鑑定 基因組 指紋 分析 核酸',
    '生物科技應用 基因工程 轉基因 基因改造 質粒 重組 蛋白質 抗體 幹細胞 組織培養 遺傳工程 克隆 治療 胰島素 生物科技 倫理']
};

// Fixed by question ID after content review. A concept may belong to a
// different chapter from the original practice category.
const reviewedByConcept = {
  '2.1': [
    'mcq_CT I',
  ],
  '3.1': [
    'pastpaper_10_ce0628',
  ],
  '4.2': [
    'mcq_9601',
  ],
  '5.2': [
    'mcq_18', 'pastpaper_05_ce0736',
  ],
  '5.3': [
    'pastpaper_05_ce9322', 'pastpaper_05_ce9612', 'pastpaper_05_ce9806', 'pastpaper_05_ce9910',
    'mcq_19', 'mcq_20', 'pastpaper_e1-ch03_ce0922',
  ],
  '5.4': [
    'pastpaper_05_ce9213', 'pastpaper_05_ce9411', 'pastpaper_05_ce9708', 'pastpaper_05_ce0213',
    'mcq_22', 'mcq_ch6_17',
  ],
  '6.2': [
    'mcq_ch6_q26', 'pastpaper_08_ce0149',
  ],
  '6.3': [
    'pastpaper_05_ce9005',
  ],
  '8.1': [
    'pastpaper_08_ce9928', 'pastpaper_08_ce0818', 'pastpaper_08_ce1128',
  ],
  '8.2': [
    'mcq_12', 'pastpaper_08_dse1834',
  ],
  '8.3': [
    'pastpaper_08_ce0234',
  ],
  '9.1': [
    'mcq_34', 'mcq_ch10_10', 'pastpaper_10_ce9201', 'pastpaper_10_ce9202',
    'pastpaper_10_ce0303', 'pastpaper_10_ce0627', 'pastpaper_10_ce0702', 'mcq_ch20_13',
    'mcq_ch20_14', 'mcq_ch20_24', 'mcq_photosynthesis_3', 'pastpaper_20_ce9510',
  ],
  '9.2': [
    'mcq_27', 'mcq_47', 'mcq_50',
  ],
  '9.3': [
    'mcq_24', 'mcq_38', 'pastpaper_09_ce9716', 'pastpaper_10_ce9616',
    'pastpaper_10_ce9617', 'pastpaper_12_ce0442',
  ],
  '10.1': [
    'mcq_ch10_ce1146', 'mcq_46', 'pastpaper_10_ce9520', 'pastpaper_10_dse1714',
    'pastpaper_10_dse1715',
  ],
  '10.2': [
    'mcq_ch10_ce9929', 'mcq_ch10_ce1119', 'mcq_ch20_22', 'pastpaper_20_ce0542',
  ],
  '11.1': [
    'mcq_ch11_2', 'mcq_80',
  ],
  '11.2': [
    'mcq_71',
  ],
  '11.3': [
    'mcq_69', 'pastpaper_25_ce9851',
  ],
  '12.1': [
    'mcq_ch12_9546', 'mcq_91', 'mcq_92',
  ],
  '12.2': [
    'mcq_ch12_dse1524', 'pastpaper_12_ce0202', 'pastpaper_12_ce0258',
  ],
  '12.3': [
    'mcq_ch11_35', 'mcq_ch12_dse1404', 'mcq_83', 'mcq_84',
    'mcq_85', 'mcq_86', 'mcq_88', 'pastpaper_12_ce9044',
    'pastpaper_12_ce9743', 'pastpaper_12_ce0224', 'mcq_9052', 'pastpaper_13_ce9022',
    'pastpaper_13_ce9052', 'pastpaper_25_ce9342', 'pastpaper_25_ce0318',
  ],
  '13.1': [
    'mcq_ch13_q6',
  ],
  '13.2': [
    'pastpaper_13_ce9837', 'mcq_ch13_ce0455',
  ],
  '13.3': [
    'mcq_ch13_q9', 'mcq_ch13_q10', 'pastpaper_25_ce0342',
  ],
  '13.4': [
    'mcq_ch13_35', 'pastpaper_25_ce0752',
  ],
  '14.1': [
    'mcq_ch14_35', 'mcq_ch14_36', 'pastpaper_14_ce0145',
  ],
  '14.2': [
    'mcq_ch14_39', 'mcq_ch14_40', 'mcq_ch14_42',
  ],
  '14.3': [
    'mcq_ch14_44',
  ],
  '15.1': [
    'mcq_ch15_26', 'mcq_ch15_27',
  ],
  '15.2': [
    'pastpaper_15_ce9536',
  ],
  '16.1': [
    'mcq_0531',
  ],
  '16.2': [
    'mcq_ch15_q3', 'mcq_ch16_34', 'mcq_9429', 'mcq_ch16_52',
    'mcq_ch16_53',
  ],
  '17.1': [
    'mcq_CH17_bones_1', 'mcq_CH17_bones_2', 'mcq_CH17_bones_3', 'mcq_CH17_bones_4',
    'mcq_CH17_bones_6', 'pastpaper_17_ce9517', 'pastpaper_17_ce0029', 'pastpaper_17_ce0247',
  ],
  '17.2': [
    'mcq_ch17_ce9830', 'pastpaper_17_ce9129', 'pastpaper_17_ce0334', 'pastpaper_17_ce0734',
  ],
  '18.1': [
    'mcq_ch18_19',
  ],
  '18.2': [
    'mcq_ch18_4',
  ],
  '18.3': [
    'mcq_ch18_18', 'mcq_homeostasis_6', 'mcq_e1_41', 'mcq_e1_47',
  ],
  '19.2': [
    'pastpaper_19_ce9357', 'pastpaper_19_ce9358', 'pastpaper_19_ce0141', 'pastpaper_19_ce0739',
    'pastpaper_19_dse1530', 'pastpaper_e2-ch01_ce0341', 'mcq_ecosystem_2',
  ],
  '19.3': [
    'mcq_ch19_19', 'mcq_ch19_22', 'mcq_ecosystem_3', 'mcq_ecosystem_5',
    'pastpaper_e2-ch02_ce0743',
  ],
  '20.1': [
    'mcq_ch20_21',
  ],
  '20.2': [
    'mcq_ch20_33', 'mcq_9323', 'mcq_photosynthesis_5',
  ],
  '21.1': [
    'pastpaper_21_ce1010',
  ],
  '21.3': [
    'mcq_respiration_5',
  ],
  '22.3': [
    'mcq_ch22_49', 'pastpaper_22_dse1534',
  ],
  '22.4': [
    'mcq_ch22_40', 'mcq_ch22_41',
  ],
  '23.2': [
    'mcq_ch22_45', 'mcq_ch23_39', 'mcq_ch23_40',
  ],
  '24.1': [
    'mcq_ch24_42', 'pastpaper_24_dse1236', 'pastpaper_24_dse1536',
  ],
  '24.2': [
    'mcq_ch24_47', 'pastpaper_24_ce9732',
  ],
  '25.2': [
    'pastpaper_25_ce9722', 'pastpaper_25_ce0355', 'pastpaper_25_dse1412', 'mcq_ch25_12',
    'mcq_ch25_20', 'mcq_DSE1229', 'pastpaper_25_ce9950', 'pastpaper_25_ce9951',
    'pastpaper_25_ce0512', 'pastpaper_25_dse1708',
  ],
  '25.3': [
    'pastpaper_25_dse1914',
  ],
  '25.4': [
    'pastpaper_14_ce9056', 'mcq_9250', 'pastpaper_25_ce9350', 'pastpaper_25_ce9853',
  ],
  '25.5': [
    'mcq_ch25_13', 'mcq_DSE1429',
  ],
  '26.1': [
    'mcq_ch25_9', 'mcq_ch25_10', 'pastpaper_25_ce9741', 'pastpaper_25_dse1304',
    'pastpaper_25_dse1312', 'pastpaper_25_dse1604', 'pastpaper_25_dse1828', 'pastpaper_25_dse2018',
    'pastpaper_25_dse2019',
  ],
  '26.3': [
    'mcq_ch26_40', 'pastpaper_26_ce0634', 'pastpaper_26_ce0908',
  ],
  '27.1': [
    'pastpaper_27_ce1145',
  ],
  '28.1': [
    'mcq_ch28_31', 'mcq_ch28_35', 'mcq_ch28_39', 'pastpaper_28_ce9502',
    'pastpaper_28_ce9702', 'pastpaper_28_ce9903',
  ],
  '28.2': [
    'pastpaper_29_ce0831',
  ],
  '29.1': [
    'mcq_0552', 'pastpaper_29_ce0552',
  ],
  '29.3': [
    'mcq_evolution_1', 'mcq_evolution_2',
  ],
  '30.1': [
    'mcq_9349', 'mcq_evolution2_3', 'mcq_evolution2_4', 'pastpaper_30_ce1129',
  ],
  'E1.1': [
    'mcq_e1_4', 'mcq_e1_6', 'mcq_e1_9', 'mcq_e1_10',
    'mcq_e1_14', 'mcq_e1_15', 'mcq_e1_17', 'mcq_e1_23',
    'mcq_e1_25', 'mcq_e1_31', 'pastpaper_e1-ch01_ce9615', 'mcq_e1_28',
    'mcq_e2_26', 'pastpaper_e1-ch01_ce9039', 'pastpaper_e1-ch01_ce9045', 'pastpaper_e1-ch01_ce9334',
    'pastpaper_e1-ch01_ce9935', 'pastpaper_e1-ch01_ce0117', 'pastpaper_e1-ch02_ce0528', 'mcq_e1_13',
    'pastpaper_e1-ch01_ce9420',
  ],
  'E1.2': [
    'mcq_e1_37',
  ],
  'E1.3': [
    'mcq_e1_70',
  ],
  'E1.4': [
    'mcq_e1_52', 'mcq_e2_10', 'mcq_e2_11', 'mcq_e2_15',
    'mcq_e2_17', 'mcq_e2_19', 'mcq_e2_21', 'mcq_e2_23',
    'mcq_body_temp_2', 'mcq_e2_8', 'mcq_e2_9', 'mcq_thermoregulation_structures_2',
    'pastpaper_e1-ch02_ce1026', 'mcq_e2_18', 'mcq_body_temp_1', 'pastpaper_e1-ch02_ce9049',
    'pastpaper_e1-ch02_ce0618',
  ],
  'E1.5': [
    'mcq_e2_24', 'mcq_thermoregulation_skin_1', 'pastpaper_e1-ch02_ce9906', 'pastpaper_e1-ch02_ce9907',
    'pastpaper_e1-ch02_ce0253', 'pastpaper_e1-ch02_ce0254', 'pastpaper_e1-ch02_ce0821', 'pastpaper_e1-ch02_ce1027',
    'pastpaper_e1-ch01_ce0533', 'pastpaper_e1-ch02_ce9425', 'pastpaper_e1-ch02_ce0617',
  ],
  'E1.6': [
    'mcq_e1_80', 'mcq_e1_91', 'pastpaper_e1-ch04_ce9344', 'mcq_e1_73',
    'mcq_e1_74', 'mcq_e1_75', 'mcq_e1_76', 'mcq_e1_77',
    'mcq_e1_78', 'mcq_e1_79', 'mcq_e1_81', 'mcq_e1_82',
    'mcq_e1_83', 'mcq_e1_84', 'mcq_e1_85', 'mcq_e1_86',
    'mcq_e1_87', 'mcq_e1_88', 'mcq_e1_89', 'mcq_e1_90',
    'mcq_e1_92', 'mcq_reproduction_hormone_1', 'mcq_reproduction_hormone_2', 'mcq_heart_rate_3',
    'mcq_heart_rate_4', 'pastpaper_e1-ch04_ce0037', 'pastpaper_e1-ch04_ce0038', 'pastpaper_e1-ch04_ce0039',
  ],
  'E2.2': [
    'mcq_e2_1', 'mcq_dolphin_threats_1', 'mcq_wetland_park_purpose_2', 'pastpaper_e2-ch01_ce9458',
    'pastpaper_e2-ch01_ce0541',
  ],
  'E2.3': [
    'mcq_human_impact_2', 'pastpaper_e2-ch01_ce9154', 'pastpaper_e2-ch01_ce9352', 'pastpaper_e2-ch01_ce9460',
    'pastpaper_e2-ch01_ce0055', 'pastpaper_e2-ch01_ce0240', 'pastpaper_e2-ch01_ce9858', 'pastpaper_e2-ch01_ce9859',
  ],
  'E2.4': [
    'mcq_e2_2', 'mcq_e2_4', 'mcq_e2_5', 'pastpaper_e2-ch01_ce9036',
    'pastpaper_e2-ch01_ce0514', 'pastpaper_e2-ch02_ce0340', 'mcq_e2_3', 'mcq_environmental_impact_2',
    'pastpaper_e2-ch01_ce9459', 'pastpaper_e2-ch01_ce9554', 'pastpaper_e2-ch01_ce9656', 'pastpaper_e2-ch01_ce9657',
    'pastpaper_e2-ch01_ce0151', 'pastpaper_e2-ch01_ce0434', 'pastpaper_e2-ch01_ce0724', 'pastpaper_e2-ch01_ce0802',
    'pastpaper_e2-ch01_ce0904', 'pastpaper_e2-ch02_ce1107',
  ],
  'E2.5': [
    'mcq_e2_6', 'pastpaper_e2-ch01_ce9857', 'pastpaper_e2-ch01_ce9954', 'pastpaper_e2-ch01_ce9955',
    'pastpaper_e2-ch01_ce0443', 'pastpaper_e2-ch01_ce0704', 'pastpaper_e2-ch02_ce0905', 'mcq_human_impact_3',
    'pastpaper_e2-ch01_ce9340', 'pastpaper_e2-ch01_ce0159', 'pastpaper_e2-ch01_ce0346', 'pastpaper_e2-ch01_ce0508',
    'pastpaper_e2-ch02_ce0951', 'pastpaper_e2-ch02_ce0952',
  ],
};
const conceptRules = Object.fromEntries(Object.entries(bioChapters).map(([chapter, [, ...rules]]) =>
  [chapter, rules.map((rule,i) => {
    const [label, ...terms] = rule.split(' ');
    return {key:chapter+'.'+(i+1), label, terms:[...new Set([label,...terms].map(t=>t.toLowerCase()))]};
  })]));

const reviewedConcepts = new Map();
for (const [key,ids] of Object.entries(reviewedByConcept)) {
  const chapter = key.split('.')[0];
  const {label} = conceptRules[chapter].find(rule=>rule.key===key);
  const tag = {chapter,key,label,source:'逐題分類'};
  for (const id of ids) reviewedConcepts.set(id,tag);
}

function conceptChapter(category) {
  const name = String(category || '').trim();
  if (/非傳+染病/.test(name)) return '22';
  const match = name.match(/^(?:ch\.?\s*|第\s*)(\d+)|^(E\d+)\b/i);
  return match ? (match[1] || match[2].toUpperCase()) : '';
}

function classifyQuestion(question) {
  const reviewed = reviewedConcepts.get(String(question.id));
  if (reviewed) return reviewed;
  const chapter = conceptChapter(question.category);
  const rules = conceptRules[chapter] || [];
  const clean = value => String(value || '').toLowerCase().replace(/\s/g,'');
  const texts = [clean(question.question || question.title),clean(question.explanation || question.hint),
    clean(question.options?.[resolveCorrectIndex(question.correctIndex)]),clean(question.options?.join(' '))];
  const scores = rules.map(rule => {
    const score = texts.reduce((sum,text,i) => {
      const terms = rule.terms.filter(t => text.includes(t));
      if (!terms.length) return sum;
      return sum + [6,3,2,1][i] * (Math.min(4,Math.max(...terms.map(t=>t.length))) + Math.min(2,terms.length-1));
    },0);
    return {rule,score};
  }).sort((a,b)=>b.score-a.score);
  const [top, next] = scores;
  if (!top || top.score < 6 || top.score === next?.score) {
    return {chapter,key:'',label:'待覆核',source:'待覆核'};
  }
  return {chapter,key:top.rule.key,label:top.rule.label,source:'自動分類'};
}

const conceptCache = new WeakMap();
function questionConcept(q) {
  if (!conceptCache.has(q)) conceptCache.set(q,classifyQuestion(q));
  return conceptCache.get(q);
}

function conceptIndex(pool, history, book) {
  const chapters = new Map(), byId = new Map();
  for (const [chapter,[name]] of Object.entries(bioChapters)) {
    chapters.set(chapter,{name,chapter,pending:0,total:0,topics:conceptRules[chapter].map(rule=>({
      key:rule.key,label:rule.label,questions:[],attempts:0,correct:0,missed:0
    }))});
  }
  let pending = 0;
  for (const q of pool) {
    if (!isQuestionComplete(q)) continue;
    const {chapter,key} = questionConcept(q);
    const group = chapters.get(chapter);
    if (!group) { pending++; continue; }
    group.total++;
    const topic = group.topics.find(item=>item.key === key);
    if (!topic) { group.pending++; pending++; continue; }
    const id = getQuestionId(q);
    topic.questions.push(q);
    byId.set(id,topic);
    if (book[id]) topic.missed++;
  }
  for (const h of history || []) {
    const topic = byId.get(String(h.id));
    if (!topic) continue;
    topic.attempts++;
    if (h.correct) topic.correct++;
  }
  return {chapters,pending};
}

function conceptLevel(topic) {
  if (!topic.attempts && !topic.missed) return '未練習';
  if (topic.missed || topic.correct < topic.attempts * .6) return '待重溫';
  if (topic.attempts >= 5 && topic.correct >= .8 * topic.attempts) return '已掌握';
  return '學習中';
}
