const roomSlotKeys={window:'view',wall:'wall',rug:'floor',plant:'plant'};
const roomById=new Map(roomCatalog.map(item=>[item.id,item]));
function roomAccess(learning,pet) {
  return roomEntitlements(pet.roomOwned,pet.roomTeacher,
    learning.decorations?.length>=2 || learning.room?.plant?.value===2);
}

function roomOptions(learning,pet={},now=Date.now()) {
  const owned=roomAccess(learning,pet);
  const choices=learning.room||{};
  const layout=pet.roomLayout||{};
  const options={};
  for (const slot of Object.keys(roomSlots)) {
    const key=roomSlotKeys[slot];
    let id;
    if (key) {
      const value=choices[key]?.value;
      id=typeof value==='number'?roomLegacy[key][value]:value;
      if (value===undefined) id={window:'window-meadow',rug:'rug-plain',plant:'plant-fern'}[slot];
    } else {
      id=layout[slot];
      if (id===undefined && slot==='small') id='pet-bed';
      if (id===undefined && slot==='hanging' && choices.season?.value===1) id=roomCalendar(now).season;
    }
    options[slot]=owned.has(id) && roomFits(roomById.get(id),slot)?id:null;
  }
  return options;
}

function RoomArt({id,slot,trial}) {
  const [failed,setFailed]=useState(false);
  const item=roomById.get(id);
  if (!item) return null;
  const url='src/cat-room-art/room/'+id+'.webp';
  const attrs={className:'room-art','data-slot':slot,'data-trial':trial,'data-id':id};
  if (failed) return <span {...attrs} role="img" aria-label={item.name}>◇</span>;
  if (slot==='wallpaper') return <span {...attrs} role="img" aria-label={item.name} style={{backgroundImage:'url('+url+')'}}>
    <img hidden src={url} alt={item.name} onError={()=>setFailed(true)}/>
  </span>;
  return <img {...attrs} src={url} alt={item.name} loading={slot?'eager':'lazy'} decoding="async" onError={()=>setFailed(true)}/>;
}

function HabitatScene({pet,level,room,route,trial}) {
  return <div className="habitat-scene">
    {Object.entries(room).map(([slot,id])=>id && <RoomArt key={slot+id} id={id} slot={slot} trial={trial===slot}/>)}
    <EvolvedPet art={pet.art} route={route} level={level} activity={pet.activity}/>
    {trial && <b className="room-trial">試擺中</b>}
  </div>;
}

function roomResults(calendar,owned,slot,query,filter,order) {
  const term=query.toLowerCase().trim();
  return roomCatalog.filter(item=>{
    const has=owned.has(item.id);
    return (!slot || roomFits(item,slot)) && (has || roomAvailable(item.id,calendar)) &&
      (item.name.toLowerCase().includes(term)||item.id.includes(term)) &&
      (filter==='all'||(filter==='owned' && has)||(filter==='new' && !has)||
       (filter==='sale' && calendar.deals.includes(item.id)));
  }).sort((a,b)=>order==='name'?a.name.localeCompare(b.name,'zh-HK'):
    (roomPrice(a,calendar)-roomPrice(b,calendar))*(order==='high'?-1:1));
}

function RoomShop({pet,form,learning,decorate,options,guest,close}) {
  const [slot,choose]=useState(''),[query,search]=useState(''),[filter,filterBy]=useState('all');
  const [order,sort]=useState('low'),[page,turn]=useState(0),[trial,preview]=useState(null);
  const [confirming,confirm]=useState(false),[busy,setBusy]=useState(false),[message,notify]=useState('');
  const [calendar,setCalendar]=useState(()=>roomCalendar(Date.now()));
  const pending=useRef(false);
  useEffect(()=>{
    const timer=setInterval(()=>{
      const next=roomCalendar(Date.now());
      if (next.month!==calendar.month || next.deals.join()!==calendar.deals.join()) {
        setCalendar(next);
        reset();
        notify('上架清單同特價已更新。');
      }
    },30000);
    return ()=>clearInterval(timer);
  },[calendar]);
  const owned=roomAccess(learning,pet);
  const items=roomResults(calendar,owned,slot,query,filter,order);
  const size=12, pages=Math.max(1,Math.ceil(items.length/size)), current=Math.min(page,pages-1);
  const price=trial?roomPrice(trial.item,calendar):0;
  const coins=pet.coins||0;
  function reset() {turn(0);preview(null);confirm(false);notify('');}
  function select(item,target) {
    preview({item,slot:target});
    confirm(false);
    notify('');
  }
  async function place(target,item,buy=false) {
    if (pending.current) return;
    if (guest && buy) {notify('請登入學校 Google 帳戶先可以購買。');return;}
    pending.current=true;
    setBusy(true);
    const id=item?.id??null;
    const key=roomSlotKeys[target];
    let status='';
    try {
      if (!guest && (buy || !key)) {
        const response=await pet.changeRoom({itemId:id,slot:target,buy,quote:price,followSeason:learning.room?.season?.value===1});
        if (!response) throw Error();
        status=response.message;
        if (!response.applied) {
          notify(response.message||'請稍後重試。');
          setCalendar(roomCalendar(Date.now()));
          return;
        }
      }
      if (key) {
        const index=roomLegacy[key].indexOf(id);
        decorate(key,index<0?id:index);
      } else if (guest) decorate(target,id);
      preview(null);
      notify(status||(guest?'佈置已存喺呢部裝置。':'佈置已儲存。'));
    } catch {notify('未能確認佈置，請重試。');}
    finally {pending.current=false;setBusy(false);confirm(false);}
  }
  return <StudySheet title={pet.name+'嘅小家 · 佈置'} close={()=>{if (!pending.current) close();}}>
    <div className="room-shop">
      <div className="room-live">
        <HabitatScene pet={pet} route={form.route} level={form.equipped}
          room={trial?{...options,[trial.slot]:trial.item.id}:options} trial={trial?.slot}/>
        <div className="room-bar">
          <b>{guest?'訪客 · 只供試擺':coins+' 金幣'}</b>
          <button disabled={busy} onClick={()=>{reset();choose('');search('');filterBy('sale');}}>本週 3 件八折</button>
        </div>
        {trial && <div className="room-buy">
          <b>{trial.item.name} · {roomSlots[trial.slot]}</b>
          {trial.item.slot==='left/right' && !slot && !confirming && <button disabled={busy} onClick={()=>select(trial.item,trial.slot==='left'?'right':'left')}>換邊</button>}
          {!guest && coins<price && <p>仲差 {price-coins} 金幣。可做每日計劃、挑戰世界 BOSS 或闖關賺金幣。</p>}
          {confirming && <p>用 {price} 金幣購買？餘額 {coins} → {coins-price}，購買後不設退款。</p>}
          <button disabled={busy} onClick={()=>{preview(null);confirm(false);notify('');}}>取消</button>
          <button className="room-pay" disabled={busy||(!guest && coins<price)}
            onClick={()=>guest||confirming?place(trial.slot,trial.item,true):confirm(true)}>
            {confirming?'確認購買':'購買 · '+price}</button>
        </div>}
        <small role="status">{busy?'儲存中…':learning.storageError?'裝置未能儲存佈置。':message}</small>
      </div>
      <fieldset disabled={busy||confirming}>
        <div className="room-tabs">
          {Object.entries({'':'全部',...roomSlots}).map(([key,name])=><button key={key} aria-pressed={key===slot}
            onClick={()=>{reset();choose(key);}}>{name}</button>)}
        </div>
        <div className="room-search">
          <input type="search" aria-label="搜尋裝飾" placeholder="中文名 / ID" value={query} onChange={e=>{reset();search(e.target.value);}}/>
          <select aria-label="篩選" value={filter} onChange={e=>{reset();filterBy(e.target.value);}}>
            <option value="all">全部</option><option value="owned">已擁有</option><option value="new">未擁有</option><option value="sale">特價</option>
          </select>
          <select aria-label="排序" value={order} onChange={e=>{reset();sort(e.target.value);}}>
            <option value="low">價格 ↑</option><option value="high">價格 ↓</option><option value="name">名稱</option>
          </select>
        </div>
        {slot && <button className="room-clear" onClick={()=>place(slot,null)}>留白／移除{roomSlots[slot]}</button>}
        {slot==='plant' && <p>同一輪同章至少 3 題全對，完成兩章可免費解鎖開花盆栽。</p>}
        {!items.length && <p>搵唔到符合條件嘅裝飾。</p>}
        <div className="room-grid">
          {items.slice(current*size,(current+1)*size).map(item=>{
            const has=owned.has(item.id), sale=calendar.deals.includes(item.id);
            const target=slot||item.slot.split('/')[0];
            const active=slot?options[slot]===item.id:Object.values(options).includes(item.id);
            return <button key={item.id} data-selected={trial?.item.id===item.id} onClick={()=>has?place(target,item):select(item,target)}>
              <RoomArt id={item.id}/><b>{item.name}</b>
              <small>{active?'使用中':has?'已擁有':(sale?'八折 · ':'')+roomPrice(item,calendar)+' 金幣'}</small>
            </button>;
          })}
        </div>
        <div className="room-pages"><button disabled={!current} onClick={()=>turn(current-1)}>上一頁</button>
          <span>{current+1} / {pages} · {items.length} 件</span>
          <button disabled={current+1>=pages} onClick={()=>turn(current+1)}>下一頁</button></div>
      </fieldset>
    </div>
  </StudySheet>;
}
