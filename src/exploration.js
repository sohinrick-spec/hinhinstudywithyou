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

function PetPortrait({art,size=64}) {
  return <span aria-hidden="true" className="cat-preview-sprite field-portrait"
    style={{width:size,height:size,backgroundImage:'url("src/cat-room-art/'+art+'.png")'}}/>;
}

const roomChoices = [
  ['view','窗景',['草原','海岸','星夜']],
  ['wall','牆飾',['留白','葉脈畫','月相圖']],
  ['floor','地墊',['素色','條紋','格紋']],
  ['plant','盆栽',['不擺放','蕨類','開花植物']]
];
function HabitatScene({pet,level,room}) {
  const {view,wall,floor,plant} = room;
  return <div className="habitat-scene">
    <svg viewBox="0 0 320 148" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M0 112H320M0 118H320M16 148l20-30m252 0 20 30"/>
      <rect x="24" y="13" width="92" height="68" fill="var(--ui-bg)"/>
      {view === 2 ? <path d="M43 24a13 13 0 1 0 16 16A16 16 0 0 1 43 24Zm38 1h8m-4-4v8m7 23h8m-4-4v8M25 75l22-15 18 9 22-10 28 16"/> :
        <><circle cx="91" cy="30" r="9" fill="var(--ui-surface-soft)"/>
        {view === 1 ? <path d="M24 52h92M33 60q9-6 18 0t18 0m16 11q9-6 18 0M49 49V27L32 46h17"/>
          : <path d="M24 64l26-27 30 34m-16-15 16-11 36 25M25 73q28-13 57 0"/>}</>}
      <path d="M70 13v68M24 48h92M18 82h104v4H18z"/>
      {wall > 0 && <g><path d="M222 27l26-16 26 16"/><rect x="222" y="27" width="52" height="42"/>
        {wall === 1 ? <path d="M235 60l25-25q1 24-21 21-4-19 21-21m-13 13v-9m4 5h7"/>
          : <><circle cx="248" cy="48" r="9" fill="currentColor"/><path d="M234 43a6 6 0 0 0 0 10m28-10a6 6 0 0 1 0 10"/></>}</g>}
      <ellipse cx="160" cy="128" rx="85" ry="13" fill="var(--ui-surface-soft)"/>
      {floor > 0 && <path d="M86 123h148M76 128h168M86 133h148"/>}
      {floor === 2 && [100,120,140,160,180,200,220].map(x=><path key={x} d={'M'+x+' 119v18'}/>)}
      {plant > 0 && <g><path fill="var(--ui-bg)" d="M260 100h32l-4 24h-24z"/><path d="M276 100V77m0 13q-17 0-18-12 13 0 18 12m0 6q15-18 18-12-3 10-18 12"/>
        {plant === 2 ? <path d="M276 76q-14-2-4-8 4-11 8 0 10 6-4 8Z"/> : <path d="M276 80q-12-6 0-15 12 9 0 15Z"/>}</g>}
    </svg>
    <PetPortrait art={pet.art} size={54+level*12}/>
  </div>;
}

function roomOptions(learning) {
  return Object.fromEntries(roomChoices.map(([key])=>[key,learning.room?.[key]?.value || 0]));
}

function PetHabitat({pet, learning, decorate, openGuide}) {
  const [editing,setEditing] = useState(false);
  const stage = petStage(pet.peak);
  const options = roomOptions(learning);
  const plants = Math.min(2, learning.decorations?.length || 0);
  const next = stage.next;
  return <section className="habitat" aria-label="寵物成長與佈置">
    <div className="room-overview"><HabitatScene room={options} pet={pet} level={stage.level}/></div>
    <div className="habitat-caption"><b>{pet.name} · {stage.title}</b>
      <small>{next ? '最高親密度再升 '+(next-pet.peak)+' 點成長' : '成長完成'}</small></div>
    <div className="growth-track" aria-label={'成長階段 '+stage.level+' / 4'}>
      {[0,20,50,100].map(goal=><span key={goal} data-earned={pet.peak>=goal}>{pet.peak>=goal?'✓ ':''}{goal}</span>)}
    </div>
    <div className="habitat-buttons">
      <button type="button" aria-expanded={editing} onClick={()=>setEditing(!editing)}>{editing?'收起房間':'房間佈置'}</button>
      <button type="button" onClick={openGuide}>生物圖鑑</button>
    </div>
    {editing && <StudySheet title={pet.name+'嘅房間'} close={()=>setEditing(false)}>
      <HabitatScene room={options} pet={pet} level={stage.level}/>
      <div className="room-settings">
        {roomChoices.map(([key,label,choices])=><label key={key}>{label}
          <select value={options[key]} onChange={event=>decorate(key,Number(event.target.value))}>
            {choices.map((item,i)=>{
              const locked = key === 'plant' && i > plants;
              return <option key={item} value={i} disabled={locked}>{item}{locked?' · 未解鎖':''}</option>;
            })}
          </select>
        </label>)}
      </div>
      <p>同一輪同章至少 3 題全對，解鎖盆栽。完成兩個章節可選兩款。</p>
      <small role="status">{learning.storageError?'裝置無法儲存':learning.pending?'等待同步':'佈置已儲存'}</small>
    </StudySheet>}
  </section>;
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
