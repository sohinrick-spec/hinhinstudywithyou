function arenaChapterNumber(value) {
  const match = value.match(/^(?:Ch\.\s*(\d+)(?!\d)|第\s*(\d+)\s*章)/i);
  return match ? Number(match[1] || match[2]) : null;
}

function PetArena({ onBack, signedIn }) {
  const [access, setAccess] = React.useState(null);
  const [topics, setTopics] = React.useState(null);
  const [arenaScope, setArenaScope] = React.useState(null);
  const [extraTopics, setExtraTopics] = React.useState([]);
  const topicIds = topics?.map(topic => topic.id) ?? [];
  const chapters = [...new Set(topicIds.map(arenaChapterNumber).filter(number => number !== null))].sort((a, b) => a - b);
  const electives = topicIds.filter(id => /^E\d+$/.test(id));
  const otherTopics = topics?.filter(topic => arenaChapterNumber(topic.id) === null && !/^E\d+$/.test(topic.id)) ?? [];
  const selectedTopics = [
    ...(arenaScope?.enableCore ? topicIds.filter(id => arenaScope.selectedChapters.includes(arenaChapterNumber(id))) : []),
    ...(arenaScope?.enableElective ? arenaScope.selectedElectives : []),
    ...extraTopics
  ];
  const [topicsError, setTopicsError] = React.useState(false);
  const [topicsRetry, setTopicsRetry] = React.useState(0);
  const [pet, setPet] = React.useState('');
  const [code, setCode] = React.useState('');
  const [session, setSession] = React.useState('');
  const [state, setState] = React.useState(null);
  const [connected, setConnected] = React.useState(false);
  const [clock, setClock] = React.useState(null);
  const [now, setNow] = React.useState(Date.now());
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  const [rewardStatus, setRewardStatus] = React.useState(null);
  const [rewardRetry, setRewardRetry] = React.useState(0);
  const [feedback, setFeedback] = React.useState(null);
  const [loadedPets, setLoadedPets] = React.useState('');
  const busy = React.useRef(false);
  const zoom = React.useRef(null);
  const [zoomImage, setZoomImage] = React.useState('');
  const petLabel = item => item.name || petRoomCatalog.find(entry => entry.art === item.id)?.name || item.id;
  const spriteUrl = id => `src/cat-room-art/${id}.png`;

  React.useEffect(() => {
    if (!signedIn) return;
    let active = true;
    postCheckedMainApi_({ action: 'pet_room', command: 'arena_ticket' }).then(data => {
      if (!active) return;
      const url = new URL(data.arenaUrl);
      const local = ['localhost', '127.0.0.1'].includes(url.hostname);
      if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('對戰伺服器需要 HTTPS。');
      setAccess({ ...data, arenaUrl: url.href.replace(/\/$/, '') });
      setPet(data.pets[0]?.id || '');
    }).catch(err => { if (active) setError(err.message || '無法載入寵物。'); });
    return () => { active = false; };
  }, [signedIn]);

  React.useEffect(() => {
    if (!access) return;
    const controller = new AbortController();
    setTopicsError(false);
    fetch(access.arenaUrl + '/topics', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.topics)) throw new Error();
      if (!controller.signal.aborted) {
        setTopics(data.topics);
        const ids = data.topics.map(topic => topic.id);
        const selectedChapters = [...new Set(ids.map(arenaChapterNumber).filter(number => number !== null))];
        const selectedElectives = ids.filter(id => /^E\d+$/.test(id));
        setArenaScope({ enableCore: !!selectedChapters.length, selectedChapters,
          enableElective: !!selectedElectives.length, selectedElectives });
        setExtraTopics(ids.filter(id => arenaChapterNumber(id) === null && !/^E\d+$/.test(id)));
      }
    }).catch(() => { if (!controller.signal.aborted) setTopicsError(true); });
    return () => controller.abort();
  }, [access, topicsRetry]);

  React.useEffect(() => {
    if (!session || !access) return;
    const stream = new EventSource(`${access.arenaUrl}/live?session=${encodeURIComponent(session)}`);
    stream.onmessage = event => {
      setState(JSON.parse(event.data));
      setConnected(true);
    };
    stream.onerror = () => setConnected(false);
    const controller = new AbortController();
    let active = true;
    const syncClock = async () => {
      const samples = await Promise.allSettled(Array.from({ length: 3 }, async () => {
        const sent = Date.now();
        const response = await fetch(access.arenaUrl + '/time', { signal: controller.signal });
        const { now: serverTime } = await response.json();
        const received = Date.now();
        return { rtt: received - sent, offset: serverTime - (sent + received) / 2 };
      }));
      const best = samples.filter(sample => sample.status === 'fulfilled')
        .map(sample => sample.value).sort((a, b) => a.rtt - b.rtt)[0];
      if (active && best) setClock(best);
    };
    void syncClock();
    const clockTimer = setInterval(syncClock, 15_000);
    const timer = setInterval(() => setNow(Date.now()), 50);
    return () => {
      active = false;
      controller.abort();
      stream.close();
      clearInterval(timer);
      clearInterval(clockTimer);
    };
  }, [access, session]);

  const sprites = state?.players.map(player => player.pet.id).join(',') || '';
  React.useEffect(() => {
    if (!sprites) return;
    let active = true;
    const images = sprites.split(',').map(id => {
      const image = new Image();
      image.src = spriteUrl(id);
      return image.decode();
    });
    Promise.allSettled(images).then(() => { if (active) setLoadedPets(sprites); });
    return () => { active = false; };
  }, [sprites]);

  async function send(type, details = {}) {
    if (busy.current || !access) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const response = await fetch(access.arenaUrl + '/action', {
        method: 'POST',
        body: JSON.stringify({ type, token: session, ...details }),
        signal: AbortSignal.timeout(6500)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '未能連接對戰伺服器。');
      if (data.token) {
        setClock(null);
        setSession(data.token);
        setState(data.state);
        setConnected(false);
      }
      if (type === 'answer') setFeedback(data);
    } catch (err) {
      setError(err.message || '未能連接對戰伺服器。');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const phase = state?.phase;
  const round = state?.round;
  const reward = state?.reward;
  React.useEffect(() => {
    if (!session || !access || phase === 'finished' || phase === 'cancelled') return;
    const controller = new AbortController();
    const ping = () => fetch(access.arenaUrl + '/action', {
      method: 'POST', signal: controller.signal,
      body: JSON.stringify({ type: 'presence', token: session })
    }).catch(() => {});
    const timer = setInterval(ping, 15_000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [session, access, phase === 'finished' || phase === 'cancelled']);

  React.useEffect(() => {
    if (!reward) return;
    let active = true;
    setRewardStatus('saving');
    postCheckedMainApi_({ action: 'pet_room', command: 'arena_reward', reward }).then(response => {
      if (active) setRewardStatus(response.rewardPoints);
    }).catch(() => { if (active) setRewardStatus('error'); });
    return () => { active = false; };
  }, [reward, rewardRetry]);

  const roundImages = JSON.stringify([state?.question?.image, ...(state?.question?.optionImages ?? [])].filter(Boolean));
  const clockReady = clock !== null;
  React.useEffect(() => {
    if (phase !== 'loading' || !connected || !clockReady || !session || !access) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        await Promise.all(JSON.parse(roundImages).map(url => {
          const image = new Image();
          image.src = url;
          return image.decode();
        }));
        for (let attempt = 0; attempt < 3 && !controller.signal.aborted; attempt++) {
          const response = await fetch(access.arenaUrl + '/action', {
            method: 'POST', signal: controller.signal,
            body: JSON.stringify({ type: 'images-ready', token: session, round })
          }).catch(() => null);
          if (response?.ok || response?.status === 409) break;
        }
      } catch {
        // The server skips unplayable rounds for both students after the loading window.
      }
    };
    void load();
    return () => controller.abort();
  }, [phase, round, roundImages, connected, clockReady, session, access]);

  React.useEffect(() => {
    zoom.current?.close();
    setZoomImage('');
  }, [round, phase === 'finished']);

  const openImage = url => {
    setZoomImage(url);
    zoom.current?.showModal();
  };
  const leave = () => {
    if (session && phase !== 'finished' && phase !== 'cancelled') {
      void send('leave');
    } else {
      onBack();
    }
  };
  const serverTime = now + (clock?.offset ?? 0);
  const roundOpen = state?.phase === 'round' && clock && serverTime >= state.opens && serverTime < state.closes;
  const showQuestion = state?.question && ((phase === 'round' && clock && serverTime >= state.opens) ||
    (phase === 'reveal' && state.result));
  const me = state?.players[state.you];
  const hit = state?.result?.winner;
  const hasHit = phase === 'reveal' && Number.isInteger(hit);
  const visibleTopicCount = new Set(selectedTopics.map(id => arenaChapterNumber(id) ?? id)).size;
  const lobbyTopics = new Map();
  for (const label of state?.scope ?? []) {
    const key = arenaChapterNumber(label) ?? label;
    if (!lobbyTopics.has(key) || /^Ch\./i.test(label)) lobbyTopics.set(key, label);
  }
  const selectedCount = topics?.filter(topic => selectedTopics.includes(topic.id))
    .reduce((total, topic) => total + topic.count, 0) ?? 0;
  const enoughQuestions = selectedCount >= 10;
  const won = state && state.winner === state.you;
  const resultHeading = state?.winner === null ? '平手！' : won ? '你勝利了！' : '你輸了！';
  let status = '';
  if (state?.phase === 'cancelled') status = '房間已關閉';
  else if (state && !connected) status = '正在重新連線…';
  else if (state?.phase === 'lobby') status = state.players.length < 2 ? '等待對手加入' : '雙方準備後開始';
  else if (phase === 'loading') status = '等待雙方載入題目圖片…';
  else if (phase === 'skipped') status = '圖片載入逾時，跳過本題';
  else if (state?.phase === 'reveal') status = !hasHit ? '本題無人得分' : hit === state.you ? '答對！對手 −1 HP' : '對手先答對！你 −1 HP';
  else if (state?.phase === 'round') {
    if (!clock) status = '正在同步倒數…';
    else if (serverTime < state.opens) status = `準備 · ${Math.ceil((state.opens - serverTime) / 1000)}`;
    else if (serverTime >= state.closes) status = '時間到！';
    else if (pending) status = '正在提交…';
    else if (feedback?.round === state.round && !feedback.correct) status = '答錯了，等待對手作答';
    else if (me.attempted || feedback?.round === state.round) status = '答案已鎖定，等待結果';
    else status = '搶答開始！';
  }

  return (
    <main className="pet-arena">
      <header className="pet-arena-header">
        <button type="button" onClick={leave} disabled={pending}>
          {state && phase !== 'finished' && phase !== 'cancelled' ? '放棄對戰' : '← 返回'}
        </button>
        <h1>問答對戰</h1>
        {state && <span>房間 {state.code}</span>}
      </header>
      {!state ? (
        <div className="pet-arena-lobby">
          <h2>選擇出戰寵物</h2>
          {!access && !error && <p role="status">{signedIn ? '正在載入你的寵物…' : '請返回首頁並登入學校 Google 帳戶。'}</p>}
          <div className="pet-arena-pick">
            {access?.pets.map(item => (
              <button key={item.id} type="button" aria-pressed={pet === item.id} disabled={pending}
                onClick={() => setPet(item.id)}>
                <span className="pet-arena-sprite" style={{ backgroundImage: `url(${spriteUrl(item.id)})` }} />
                {petLabel(item)}
              </button>
            ))}
          </div>
          {access && <fieldset className="pet-arena-scope" disabled={pending}>
            <legend>題目範圍</legend>
            {topicsError ? <button type="button" onClick={() => setTopicsRetry(retry => retry + 1)}>題目範圍載入失敗，重試</button>
              : !topics || !arenaScope ? <p role="status">正在載入題目範圍…</p>
              : <>
                <div className="pet-arena-scope-actions">
                  <p>已選 {visibleTopicCount} 個課題 · 共 {selectedCount} 題</p>
                  <button type="button" onClick={() => {
                    setArenaScope({ enableCore: !!chapters.length, selectedChapters: chapters,
                      enableElective: !!electives.length, selectedElectives: electives });
                    setExtraTopics(otherTopics.map(topic => topic.id));
                  }}>全選課題</button>
                  <button type="button" onClick={() => {
                    setArenaScope(scope => ({ ...scope, selectedChapters: [], selectedElectives: [] }));
                    setExtraTopics([]);
                  }}>清空課題</button>
                </div>
                <div className="pet-arena-scope-selector dark">
                  <QuestionScopeSelector settings={arenaScope} setSettings={setArenaScope}
                    chapters={chapters} electives={electives} />
                </div>
                {!!otherTopics.length && <div className="pet-arena-topics" aria-label="其他課題">
                  {otherTopics.map(topic => <label key={topic.id}>
                    <input type="checkbox" checked={extraTopics.includes(topic.id)}
                      onChange={event => {
                        const { checked } = event.target;
                        setExtraTopics(ids => checked ? [...ids, topic.id] : ids.filter(id => id !== topic.id));
                      }} />
                    <span>{topic.label}（{topic.count} 題）</span>
                  </label>)}
                </div>}
              </>}
          </fieldset>}
          {!enoughQuestions && <p role="status">請選擇合共至少 10 題的課題。</p>}
          <button type="button" disabled={!pet || !topics || !enoughQuestions || pending}
            onClick={() => send('create', { ticket: access.ticket, pet, topics: selectedTopics.length === topicIds.length ? [] : selectedTopics })}>建立房間</button>
          <form onSubmit={event => { event.preventDefault(); void send('join', { ticket: access.ticket, pet, code }); }}>
            <label htmlFor="arena-code">房間代碼</label>
            <input id="arena-code" inputMode="numeric" autoComplete="off" maxLength={6} value={code}
              onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
            <button disabled={!pet || code.length !== 6 || pending}>加入房間</button>
          </form>
        </div>
      ) : phase === 'finished' ? (
        <section className="pet-arena-result" aria-label="對戰結果">
          <h2 role="status">{resultHeading}</h2>
          <p>{state.finishReason === 'inactive'
            ? state.forfeited == null ? '雙方超過 1 分鐘沒有回應' : state.forfeited === state.you ? '你超過 1 分鐘沒有回應' : '對手超過 1 分鐘沒有回應'
            : state.finishReason === 'give-up' ? state.forfeited === state.you ? '你已放棄對戰' : '對手已放棄對戰'
            : `共 ${state.totalQuestions || 10} 題`}</p>
          <ul>{state.players.map((player, index) => (
            <li key={index}>{petLabel(player.pet)}{index === state.you ? '（你）' : ''} · {player.hp} / 20 HP</li>
          ))}</ul>
          {reward && <div aria-live="polite">
            {rewardStatus === 'saving' || rewardStatus === null ? '正在儲存親密度獎勵…'
              : rewardStatus === 'error' ? <button type="button" onClick={() => setRewardRetry(attempt => attempt + 1)}>重試領取親密度</button>
              : rewardStatus === 0 ? '出戰寵物的親密度或對戰獎勵已達上限' : `${petLabel(me.pet)} 親密度 +${rewardStatus}`}
          </div>}
          <button type="button" onClick={onBack}>返回首頁</button>
        </section>
      ) : (
        <>
          {phase === 'lobby' && <p className="pet-arena-room-scope">
            題目範圍：{lobbyTopics.size ? [...lobbyTopics.values()].join('、') : '全部課題'}
          </p>}
          <div className="pet-arena-stage" key={`${state.round}:${hasHit}`}>
            {[0, 1].map(index => {
              const fighter = state.players[index];
              const action = hasHit ? hit === index ? ' is-attacking' : ' is-hit' : '';
              return <div className={`pet-arena-fighter fighter-${index}${action}`} key={index}>
                <div className="pet-arena-fighter-hud">
                  <strong>{fighter ? petLabel(fighter.pet) : '等待對手'}{index === state.you ? ' · 你' : ''}</strong>
                  <span>{fighter ? `${fighter.hp} / 20 HP` : '—'}</span>
                  {fighter && <meter aria-label={`${petLabel(fighter.pet)} HP`} min={0} max={20} value={fighter.hp} />}
                </div>
                {fighter && <span className="pet-arena-combatant">
                  <span className="pet-arena-sprite" style={{ backgroundImage: `url(${spriteUrl(fighter.pet.id)})`,
                    '--face': (index === 0) === !!petRoomCatalog.find(item => item.art === fighter.pet.id)?.rightFacing ? 1 : -1 }} />
                  {hasHit && hit !== index && <span className="pet-arena-impact" aria-hidden="true">−1</span>}
                </span>}
              </div>;
            })}
          </div>
          <div className="pet-arena-round">
            <strong role="status">{status}</strong>
            {round > 0 && <span>第 {round} / {state.totalQuestions || 10} 題</span>}
            {clock && connected && <small title="往返連線時間">{clock.rtt} ms</small>}
            {state.phase === 'lobby' && <button type="button"
              disabled={!connected || !clock || state.players.length !== 2 || loadedPets !== sprites || pending || me.ready}
              onClick={() => send('ready')}>{me.ready ? '已準備' : '準備'}</button>}
            {state.phase === 'round' && clock && serverTime >= state.opens && (
              <span className="pet-arena-clock" aria-label="剩餘秒數">{Math.max(0, Math.ceil((state.closes - serverTime) / 1000))} 秒</span>
            )}
          </div>
          {showQuestion && <section className="pet-arena-question" aria-label={`第 ${state.round} 題`}>
            {state.question.text && <h2>{formatText(state.question.text)}</h2>}
            {state.question.image && <button type="button" className="pet-arena-question-image"
              onClick={() => openImage(state.question.image)}>
              <img alt="題目圖片" src={state.question.image} />
              <span>＋ 放大圖片</span>
            </button>}
            <div className="pet-arena-answers">
              {state.question.options.map((option, index) => (
                <button type="button" key={index} className={state.result?.correct === index ? 'is-correct' : ''}
                  disabled={!roundOpen || !connected || pending || me.attempted || feedback?.round === state.round}
                  onClick={() => send('answer', { round: state.round, choice: index })}>
                  <span>{String.fromCharCode(65 + index)}</span>
                  <span className="pet-arena-option-content">
                    {formatText(option)}
                    {state.question.optionImages?.[index] &&
                      <img src={state.question.optionImages[index]} alt={`選項 ${String.fromCharCode(65 + index)} 圖片`} />}
                  </span>
                  {state.result?.correct === index && <span aria-label="正確答案">✓</span>}
                </button>
              ))}
            </div>
          </section>}
        </>
      )}
      <dialog ref={zoom} className="pet-arena-image-dialog" aria-label="題目圖片">
        <form method="dialog"><button>關閉圖片 ×</button></form>
        {zoomImage && <img src={zoomImage} alt="放大的題目圖片" />}
      </dialog>
      {error && <p className="pet-arena-error" role="alert">{error}</p>}
    </main>
  );
}
