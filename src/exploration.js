// Field notes are accessible before collecting a stamp. There are no wallet
// writes here. Feeding, adoption and interaction rewards stay server-owned.
const fieldGuide = [
  ['貓','mochi','15.1','瞳孔與光線','光線強時，貓的瞳孔縮小，減少進入眼睛的光。'],
  ['狗','dog-cookie','18.2','喘氣與散熱','狗喘氣時，水分從濕潤的呼吸道表面蒸發，帶走熱量。'],
  ['倉鼠','hamster-honey','6.1','門齒與取食','倉鼠用門齒切開食物。門齒會持續生長，啃咬可磨短牙齒。'],
  ['兔','rabbit-berry','6.2','消化植物纖維','兔的盲腸內有微生物，能協助分解植物纖維。'],
  ['狐狸','fox-chestnut','19.1','食物網','狐狸捕食小型哺乳動物，也會吃果實。牠在不同食物鏈中可以佔不同營養級。'],
  ['水獺','otter-mochacream','17.2','游泳與肌肉','水獺利用肌肉帶動身體和尾巴，在水中推進及轉向。'],
  ['蛇','snake-amber','28.1','脊椎動物的分類','蛇沒有四肢，但有脊柱，屬於爬行類脊椎動物。'],
  ['浣熊','raccoon-pepper','15.3','觸覺感受器','浣熊利用前掌的觸覺感受器，分辨物體表面的形狀和質感。'],
  ['企鵝','penguin-snow','30.1','適應水中生活','企鵝的前肢呈鰭狀，有助在水中推進。牠有羽毛，屬於鳥類。']
];

function petStage(peak) {
  const stages = [[0,'幼年'],[20,'成長期'],[50,'成年'],[100,'最佳拍檔']];
  const level = stages.filter(([goal])=>peak>=goal).length;
  return {level,title:stages[level-1][1],next:stages[level]?.[0]};
}

const PET_ART_VERSION = '126';

function PetPortrait({art,size=64}) {
  return <span aria-hidden="true" className="cat-preview-sprite field-portrait"
    style={{width:size,height:size,backgroundImage:`url("src/cat-room-art/${art}.png?v=${PET_ART_VERSION}")`}}/>;
}

const HEADPIECE_STAGE_ANCHORS = {
  2: { width: 54, cx: 150, bottomY: 54 },
  3: { width: 88, cx: 158, bottomY: 56 },
  4: { width: 106, cx: 160, bottomY: 58 },
  5: { width: 106, cx: 162, bottomY: 60 }
};

const OTTER_HEADPIECE_ANCHORS = {
  2: { width: 44, cx: 142, bottomY: 46 },
  3: { width: 76, cx: 148, bottomY: 48 },
  4: { width: 92, cx: 150, bottomY: 50 },
  5: { width: 92, cx: 152, bottomY: 52 }
};

const HEADPIECE_BOTTOM_Y = {
  'platypus-pudding': 172,
  'capybara-onsen': 52,
  kinako: 44,
  'kangaroo-malt': 62,
  'squirrel-hazelnut': 66
};

function headpieceAnchor(art, stage, route) {
  if (art === 'otter-mochacream') return OTTER_HEADPIECE_ANCHORS[stage];
  const base = stage === 3 && route === 'leaf'
    ? { width: 96, cx: 158, bottomY: 66 }
    : HEADPIECE_STAGE_ANCHORS[stage];
  return Object.hasOwn(HEADPIECE_BOTTOM_Y, art)
    ? { ...base, bottomY: HEADPIECE_BOTTOM_Y[art] }
    : base;
}

function wingAnchor(art) {
  // Platypus crouches low (head ~y155), so lower and slightly compact its wings to match.
  return art === 'platypus-pudding'
    ? { left: -18, bottom: 14, width: 130 }
    : { left: -30, top: 24, width: 145 };
}

function EvolvedPet({art,level,route,activity}) {
  const stage = Math.min(5, Math.max(1, Number(level) || 1));
  const pct = v => `${(v / 256 * 100).toFixed(2)}%`;
  const wing = stage >= 3 ? wingAnchor(art) : null;
  const head = stage >= 2 ? headpieceAnchor(art, stage, route) : null;
  const wingStyle = wing && {
    left: pct(wing.left),
    width: pct(wing.width),
    ...(wing.bottom != null ? { bottom: pct(wing.bottom) } : { top: pct(wing.top) })
  };
  const headStyle = head && {
    left: pct(head.cx - head.width / 2),
    bottom: pct(256 - head.bottomY),
    width: pct(head.width)
  };
  const evoPath = part => `src/cat-room-art/evolution/${route}-stage${stage}-${part}.png?v=${PET_ART_VERSION}`;
  return <span className={'pet-form line-'+route} data-stage={stage} data-motion={activity} aria-hidden="true">
    <span className="pet-rig">
      {wing && <img className="pet-wings" src={evoPath('wing')} alt="" decoding="async" style={wingStyle}/>}
      <PetPortrait art={art}/>
      {head && <img className="pet-crown" src={evoPath('headpiece')} alt="" decoding="async" style={headStyle}/>}
    </span>
    {stage===5 && <span className="pet-sparkles"><i/><i/><i/><i/></span>}
  </span>;
}

function EvolutionSheet({pet,form,options,decorate,learning,close}) {
  const [preview,setPreview]=useState(form.equipped);
  const step=form.steps[preview-1], auto=!learning.room?.[pet.art]?.value;
  return <StudySheet title={pet.name+' · '+form.line+'系'} close={close}>
    <div className="evo-sheet">
      <HabitatScene pet={pet} level={preview} route={form.route} room={options}/>
      <div className="evo-head"><b>{step.name}</b><small>{!step.unlocked?'預覽':preview===form.equipped?'使用中':'已解鎖'}</small></div>
      <div className="evo-list">{form.steps.map((s,i)=>
        <button type="button" key={s.name} aria-pressed={preview===i+1} onClick={()=>setPreview(i+1)}>
          <b>{i+1}　{s.name}</b>
          <small>{s.goal} {s.value}/{s.target}{s.bond?' 或親密度 '+s.bond:''}</small>
          <span>{s.unlocked?'✓':'○'}</span>
        </button>)}</div>
      <p>依次解鎖 · 最高親密度 {pet.peak}/100。學習進度共用，外觀逐隻揀。</p>
      <div className="habitat-buttons">
        <button type="button" disabled={!step.unlocked} onClick={()=>decorate(pet.art,preview)}>{step.unlocked?'使用呢個外觀':'尚未解鎖'}</button>
        <button type="button" disabled={auto} onClick={()=>{decorate(pet.art,0);setPreview(form.level)}}>{auto?'✓ 自動進化':'自動進化'}</button>
      </div>
      <small role="status">{learning.storageError?'未能儲存':learning.pending?'等待同步':auto?'自動使用最高階外觀':'已儲存外觀'}</small>
    </div>
  </StudySheet>;
}

const roomChoices = [
  ['view','窗景',['草原','海岸','星夜']],
  ['wall','牆飾',['留白','葉脈畫','月相圖','擺鐘']],
  ['floor','地墊',['素色','條紋','格紋']],
  ['season','四季窗飾',['不擺放','跟隨季節']],
  ['plant','盆栽',['不擺放','蕨類','開花植物']]
];
function PetHabitat({guest=false,form,pet, learning, decorate, openGuide}) {
  const [editing,setEditing] = useState(false);
  const [showForm,setShowForm]=useState(false);
  const options = roomOptions(learning,pet);

  return <section className="habitat" aria-label="寵物成長與佈置">
    <div className="room-overview"><HabitatScene room={options} pet={pet} level={form.equipped} route={form.route}/></div>
    <button className="evo-open" type="button" onClick={()=>setShowForm(true)}>
      <span><b>{form.line}系 · {form.title}</b><small>已解鎖 {form.level} / 5</small></span>
      <b>進化外觀 ›</b>
    </button>
    {showForm && <EvolutionSheet pet={pet} form={form} options={options} decorate={decorate} learning={learning} close={()=>setShowForm(false)}/>}
    <div className="habitat-buttons">
      <button type="button" aria-expanded={editing} onClick={()=>setEditing(!editing)}>{editing?'收起房間':'房間佈置'}</button>
      <button type="button" onClick={openGuide}>生物圖鑑</button>
    </div>
    {editing && <RoomShop {...{guest,pet,form,options,learning,decorate}} close={()=>setEditing(false)}/>}
  </section>;
}

function GuestHabitat({learning,decorate,openGuide}) {
  const roomLayout=Object.fromEntries(['left','right','small','hanging','wallpaper'].map(k=>[k,learning.room?.[k]?.value]));
  const pet={...starterCatalog[0],peak:0,roomOwned:roomStarter,roomLayout};
  return <PetHabitat guest form={companionForm(pet.art,0,{})} {...{pet,learning,decorate,openGuide}}/>;
}

function KnowledgeMap({pool, history, book, learned, start, onBack, initialGuide}) {
  const [guide,setGuide] = useState(initialGuide);
  const [chosen,setChosen] = useState('2');
  const [query,setQuery] = useState('');
  const [weakOnly,setWeakOnly] = useState(false);
  const {chapters,pending} = useMemo(()=>conceptIndex(pool,history,book),[pool,history,book]);
  const topics = useMemo(()=>[...chapters.values()].flatMap(group=>group.topics),[chapters]);
  const byKey = key=>topics.find(t=>t.key===key);
  const unlocked = key=>learned?.includes(key) || byKey(key)?.correct>0;
  const cards = fieldGuide.filter(([, ,key])=>unlocked(key)).length;
  const run = topic => {
    const qs = deduplicateQuestions(topic.questions);
    start(selectPracticeQuestions(qs,Math.min(5,qs.length),book));
  };
  const filter = query.trim().toLowerCase().replace(/\s/g, '');
  const visible = group => group.topics.filter(topic=>topic.questions.length &&
    (!weakOnly || conceptLevel(topic)==='待重溫') &&
    (!filter || [topic.label,group.name, 'ch.'+group.chapter,...conceptRules[group.chapter].find(r=>r.key===topic.key).terms]
      .some(s=>s.toLowerCase().includes(filter))));
  const matches = [...chapters.values()].filter(group=>visible(group).length);
  const active = matches.find(group=>group.chapter===chosen) || matches[0];
  return <section className="explore" aria-label="生物探索">
    <header className="calendar-header">
      <button type="button" onClick={onBack} aria-label="返回主頁"><StudyIcon name="back"/></button>
      <h1>{guide?'生物圖鑑':'知識地圖'}</h1>
      <button type="button" onClick={()=>setGuide(!guide)}>{guide?'知識地圖':'生物圖鑑'}</button>
    </header>
    {guide ? <>
      <h2>觀察手冊　{cards} / {fieldGuide.length}</h2>
      <p>完成練習並答啱相關概念一題，即可收集動物印章。</p>
      <div className="guide-grid">{fieldGuide.map(([name,art,key,title,text])=>{
        const topic=byKey(key);
        return <article key={art}>
          <div className="field-title"><PetPortrait art={art}/><div><h3>{name}</h3>
            <small>{unlocked(key)?'✓ 已收集':'○ 待收集'}</small></div></div>
          <b>{title}</b><p>{text}</p>
          <button type="button" disabled={!topic?.questions.length} onClick={()=>run(topic)}>
            {topic?.questions.length ? '練習 · '+topic.label : '暫無相關題目'}
          </button>
        </article>;
      })}</div>
    </> : <>
      <div className="map-tools">
        <input aria-label="搜尋生物概念" type="search" value={query} placeholder="搜尋章節、概念或關鍵字" onChange={e=>setQuery(e.target.value)}/>
        <button type="button" aria-pressed={weakOnly} onClick={()=>setWeakOnly(!weakOnly)}>{weakOnly?'✓ ':''}只看待重溫</button>
      </div>
      {active ? <div className="map-columns">
        <select className="map-jump" aria-label="跳至章節" value={active.chapter} onChange={e=>setChosen(e.target.value)}>
          {bioUnits.map(([unit,keys])=><optgroup key={unit} label={unit}>
            {keys.split(' ').map(key=>chapters.get(key)).filter(group=>matches.includes(group)).map(group=>
              <option key={group.chapter} value={group.chapter}>{group.chapter}　{group.name}</option>)}
          </optgroup>)}
        </select>
        <nav aria-label="選擇章節">
          {bioUnits.map(([unit,keys])=>{
            const groups = keys.split(' ').map(key=>chapters.get(key)).filter(g=>matches.includes(g));
            if (!groups.length) return null;
            return <div key={unit}><h3>{unit}</h3><div className="map-branches">
              {groups.map(group=><button type="button" key={group.chapter} title={group.name}
                aria-pressed={group===active} onClick={()=>setChosen(group.chapter)}>
                {group.chapter.startsWith('E')?group.chapter:'Ch.'+group.chapter}
              </button>)}
            </div></div>;
          })}
        </nav>
        <section className="map-topics" aria-label="概念練習">
          <h2>{active.chapter.startsWith('E')?active.chapter:'Ch.'+active.chapter}　{active.name}</h2>
          <p>選擇概念練習，每次最多 5 題。</p>
          <div className="map-tree">
            {visible(active).map(topic=><button type="button" key={topic.key} onClick={()=>run(topic)}>
              <span><b>{topic.label}</b><small>{topic.questions.length} 題 · {topic.attempts ? '答啱 '+topic.correct+'/'+topic.attempts : '未有紀錄'}
              {topic.missed ? ' · 錯題 '+topic.missed : ''}</small></span>
              <span>{conceptLevel(topic)}　→</span>
            </button>)}
          </div>
          <p>按最近 150 次作答計算。該概念至少作答 5 次、正確率達 80% 且無待處理錯題，顯示「已掌握」。</p>
        </section>
      </div> : <p role="status">{pool.length?'暫無符合條件嘅概念。':'正在準備題庫…'}</p>}
      <p className="map-caption">每題按主要考點歸入一個概念，練習紀錄只計一次。{pending > 0 && `另有 ${pending} 題暫時只供章節練習。`}</p>
    </>}
  </section>;
}
