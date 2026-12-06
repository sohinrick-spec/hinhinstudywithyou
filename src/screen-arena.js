function arenaChapterNumber(value) {
  const match = value.match(/^(?:Ch\.\s*(\d+)(?!\d)|第\s*(\d+)\s*章)/i);
  return match ? Number(match[1] || match[2]) : null;
}

let __arenaAudioCtx = null;
function playArenaSound(kind) {
  try {
    if (localStorage.getItem('bio_sound_fx') === 'false') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!__arenaAudioCtx) __arenaAudioCtx = new AudioCtx();
    const ctx = __arenaAudioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;

    const tone = (freqStart, freqEnd, startOffset, duration, type = 'sine', gainVal = 0.09) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + startOffset + duration);
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'attack') {
      // Energetic laser sweep + punchy impact hit
      tone(420, 1080, 0, 0.14, 'triangle', 0.10);
      tone(190, 58, 0.13, 0.18, 'sawtooth', 0.11);
      tone(880, 1320, 0.15, 0.14, 'sine', 0.08);
    } else if (kind === 'damaged') {
      // Heavy incoming strike
      tone(300, 90, 0.06, 0.22, 'sawtooth', 0.09);
      tone(130, 50, 0.12, 0.22, 'square', 0.06);
    } else if (kind === 'victory') {
      tone(523.25, 523.25, 0, 0.11, 'triangle', 0.10);
      tone(659.25, 659.25, 0.10, 0.11, 'triangle', 0.10);
      tone(783.99, 783.99, 0.20, 0.12, 'triangle', 0.11);
      tone(1046.5, 1046.5, 0.31, 0.28, 'triangle', 0.12);
    } else if (kind === 'defeat') {
      tone(392, 349, 0, 0.18, 'sine', 0.08);
      tone(330, 247, 0.18, 0.28, 'sine', 0.08);
    } else if (kind === 'wrong') {
      tone(220, 175, 0, 0.14, 'sawtooth', 0.05);
    }
  } catch (_) {}
}

function PetArena({ onBack, signedIn }) {
  const [access, setAccess] = React.useState(null);
  const [topics, setTopics] = React.useState(null);
  const [arenaScope, setArenaScope] = React.useState(null);
  const [extraTopics, setExtraTopics] = React.useState([]);
  const [scopeExpanded, setScopeExpanded] = React.useState(false);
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
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [soundEnabled, setSoundEnabled] = React.useState(() => {
    try { return localStorage.getItem('bio_sound_fx') !== 'false'; } catch (_) { return true; }
  });
  const busy = React.useRef(false);
  const zoom = React.useRef(null);
  const lastFxKey = React.useRef('');
  const [zoomImage, setZoomImage] = React.useState('');
  const petLabel = item => item.name || petRoomCatalog.find(entry => entry.art === item.id)?.name || item.id;
  const spriteUrl = id => `src/cat-room-art/${id}.png`;

  const toggleSound = () => {
    setSoundEnabled(prev => {
      const next = !prev;
      try { localStorage.setItem('bio_sound_fx', next ? 'true' : 'false'); } catch (_) {}
      return next;
    });
  };

  const copyRoomCode = (roomCode) => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }).catch(() => {});
  };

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
      if (type === 'answer') {
        setFeedback(data);
        if (soundEnabled && !data.correct) playArenaSound('wrong');
      }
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
  const hit = state?.result?.winner;
  const hasHit = phase === 'reveal' && Number.isInteger(hit);

  // Trigger battle sound FX once per round impact / finish
  React.useEffect(() => {
    if (!soundEnabled || !state) return;
    if (hasHit) {
      const key = `hit:${state.code}:${state.round}:${hit}`;
      if (lastFxKey.current !== key) {
        lastFxKey.current = key;
        playArenaSound(hit === state.you ? 'attack' : 'damaged');
      }
    } else if (phase === 'finished') {
      const key = `fin:${state.code}:${state.winner}`;
      if (lastFxKey.current !== key) {
        lastFxKey.current = key;
        if (state.winner === state.you) playArenaSound('victory');
        else if (state.winner !== null) playArenaSound('defeat');
      }
    }
  }, [soundEnabled, state, hasHit, hit, phase]);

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
  const playAgain = () => {
    setSession('');
    setState(null);
    setFeedback(null);
    setRewardStatus(null);
    setCode('');
    setError('');
  };

  const serverTime = now + (clock?.offset ?? 0);
  const roundOpen = state?.phase === 'round' && clock && serverTime >= state.opens && serverTime < state.closes;
  const isCountdown = state?.phase === 'round' && clock && serverTime < state.opens;
  const countdownSec = isCountdown ? Math.max(1, Math.ceil((state.opens - serverTime) / 1000)) : 0;
  const remainMs = state?.phase === 'round' && clock && serverTime >= state.opens
    ? Math.max(0, state.closes - serverTime)
    : 0;
  const totalRoundMs = state?.opens && state?.closes ? Math.max(1, state.closes - state.opens) : 15_000;
  const remainPct = Math.min(100, Math.max(0, (remainMs / totalRoundMs) * 100));
  const remainSec = Math.ceil(remainMs / 1000);

  const showQuestion = state?.question && ((phase === 'round' && clock && serverTime >= state.opens) ||
    (phase === 'reveal' && state.result));
  const me = state?.players[state.you];

  // Keyboard shortcuts (A-D / 1-4) for fast battle answering
  React.useEffect(() => {
    if (!roundOpen || !connected || pending || !me || me.attempted || feedback?.round === state?.round) return;
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const optsLen = state?.question?.options?.length || 0;
      const letterIdx = ['a', 'b', 'c', 'd', 'e', 'f'].indexOf(e.key.toLowerCase());
      const numIdx = ['1', '2', '3', '4', '5', '6'].indexOf(e.key);
      const idx = letterIdx >= 0 ? letterIdx : numIdx;
      if (idx >= 0 && idx < optsLen) {
        e.preventDefault();
        void send('answer', { round: state.round, choice: idx });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [roundOpen, connected, pending, me?.attempted, feedback?.round, state?.round, state?.question?.options?.length]);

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
  const resultHeading = state?.winner === null ? '勢均力敵 · 平手！' : won ? '勝利！' : '惜敗！';
  let status = '';
  if (state?.phase === 'cancelled') status = '房間已關閉';
  else if (state && !connected) status = '正在重新連線…';
  else if (state?.phase === 'lobby') status = state.players.length < 2 ? '等待對手加入房間…' : '雙方按下「準備就緒」後開戰！';
  else if (phase === 'loading') status = '正在同步題目圖片…';
  else if (phase === 'skipped') status = '圖片載入逾時，自動跳過本題';
  else if (state?.phase === 'reveal') status = !hasHit ? '本題無人得分' : hit === state.you ? '💥 命中！對手 −1 HP' : '⚡ 對手搶先命中！你 −1 HP';
  else if (state?.phase === 'round') {
    if (!clock) status = '正在同步倒數…';
    else if (serverTime < state.opens) status = `準備搶答 · ${countdownSec}`;
    else if (serverTime >= state.closes) status = '時間到！';
    else if (pending) status = '正在提交答案…';
    else if (feedback?.round === state.round && !feedback.correct) status = '答錯了，等待對手作答…';
    else if (me.attempted || feedback?.round === state.round) status = '答案已鎖定，等待結果…';
    else status = '⚡ 搶答開始！越快答對即刻發動攻擊！';
  }

  const hpTier = (hp) => hp <= 5 ? 'hp-low' : hp <= 10 ? 'hp-mid' : 'hp-high';

  return (
    <main className="pet-arena">
      <header className="pet-arena-header">
        <button type="button" className="pet-arena-btn-ghost" onClick={leave} disabled={pending}>
          <i className={`fas ${state && phase !== 'finished' && phase !== 'cancelled' ? 'fa-flag' : 'fa-arrow-left'}`}></i>
          <span>{state && phase !== 'finished' && phase !== 'cancelled' ? '放棄對戰' : '返回'}</span>
        </button>

        <div className="pet-arena-title-group">
          <span className="pet-arena-emblem" aria-hidden="true">⚔️</span>
          <h1>問答對戰</h1>
          {state && (
            <span className={`pet-arena-conn-dot ${connected ? 'is-online' : 'is-offline'}`} title={connected ? '連線正常' : '重新連線中'} />
          )}
        </div>

        <div className="pet-arena-header-actions">
          {state && (
            <button
              type="button"
              className="pet-arena-room-pill"
              onClick={() => copyRoomCode(state.code)}
              title="點擊複製房間代碼"
            >
              <span className="opacity-70">房號</span>
              <strong>{state.code}</strong>
              <i className={`fas ${copiedCode ? 'fa-check text-emerald-300' : 'fa-copy opacity-75'}`}></i>
            </button>
          )}
          <button
            type="button"
            className="pet-arena-icon-btn"
            onClick={toggleSound}
            title={soundEnabled ? '關閉對戰音效' : '開啟對戰音效'}
            aria-label={soundEnabled ? '關閉對戰音效' : '開啟對戰音效'}
          >
            <i className={`fas ${soundEnabled ? 'fa-volume-high' : 'fa-volume-xmark'}`}></i>
          </button>
        </div>
      </header>

      {!state ? (
        <div className="pet-arena-lobby">
          <div className="pet-arena-section">
            <div className="pet-arena-section-head">
              <h2><span aria-hidden="true">🐾</span> 選擇出戰寵物</h2>
              {access?.pets && <span className="pet-arena-badge">已擁有 {access.pets.length} 隻</span>}
            </div>
            {!access && !error && (
              <p className="pet-arena-muted" role="status">
                {signedIn ? '正在載入你的出戰寵物…' : '請返回首頁並登入學校 Google 帳戶以進入對戰。'}
              </p>
            )}
            <div className="pet-arena-pick">
              {access?.pets.map(item => {
                const isSelected = pet === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`pet-arena-pet-card ${isSelected ? 'is-selected' : ''}`}
                    aria-pressed={isSelected}
                    disabled={pending}
                    onClick={() => setPet(item.id)}
                  >
                    {isSelected && <span className="pet-arena-pet-check" aria-hidden="true">✓</span>}
                    <span className="pet-arena-pet-pedestal">
                      <span className="pet-arena-sprite" style={{ backgroundImage: `url(${spriteUrl(item.id)})` }} />
                    </span>
                    <span className="pet-arena-pet-name">{petLabel(item)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {access && (
            <div className="pet-arena-action-grid">
              <div className="pet-arena-action-card is-primary">
                <div className="pet-arena-action-card-title">
                  <span>🏟️ 建立新房間</span>
                  <span className={`pet-arena-badge ${enoughQuestions ? 'is-ok' : 'is-warn'}`}>
                    {topics ? `已選 ${visibleTopicCount} 課 · ${selectedCount} 題` : '載入題庫…'}
                  </span>
                </div>
                <p className="pet-arena-action-desc">
                  開房取得 6 位房號邀請同學加入，10 題即時搶答決勝負！
                </p>
                {!enoughQuestions && topics && (
                  <p className="pet-arena-warn-text" role="status">⚠️ 請選擇合共至少 10 題的課題。</p>
                )}
                <button
                  type="button"
                  className="pet-arena-btn-primary"
                  disabled={!pet || !topics || !enoughQuestions || pending}
                  onClick={() => send('create', { ticket: access.ticket, pet, topics: selectedTopics.length === topicIds.length ? [] : selectedTopics })}
                >
                  <i className="fas fa-swords"></i>
                  <span>建立對戰房間</span>
                </button>
              </div>

              <form
                className="pet-arena-action-card"
                onSubmit={event => { event.preventDefault(); void send('join', { ticket: access.ticket, pet, code }); }}
              >
                <div className="pet-arena-action-card-title">
                  <span>🔑 加入好友房間</span>
                  <span className="pet-arena-badge">6 位代碼</span>
                </div>
                <p className="pet-arena-action-desc">輸入房主提供的 6 位數字房間代碼即可即時配對。</p>
                <div className="pet-arena-join-row">
                  <input
                    id="arena-code"
                    aria-label="房間代碼"
                    placeholder="000000"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    value={code}
                    onChange={event => setCode(event.target.value.replace(/\D/g, ''))}
                  />
                  <button
                    className="pet-arena-btn-join"
                    disabled={!pet || code.length !== 6 || pending}
                  >
                    加入對戰
                  </button>
                </div>
              </form>
            </div>
          )}

          {access && (
            <fieldset className="pet-arena-scope" disabled={pending}>
              <div className="pet-arena-scope-header">
                <legend>📚 自訂出題範圍</legend>
                <button
                  type="button"
                  className="pet-arena-btn-mini"
                  onClick={() => setScopeExpanded(v => !v)}
                >
                  {scopeExpanded ? '收起課題設定 ▲' : `展開設定（已選 ${visibleTopicCount} 課）▼`}
                </button>
              </div>
              {scopeExpanded && (
                topicsError ? (
                  <button type="button" onClick={() => setTopicsRetry(retry => retry + 1)}>題目範圍載入失敗，重試</button>
                ) : !topics || !arenaScope ? (
                  <p className="pet-arena-muted" role="status">正在載入題目範圍…</p>
                ) : (
                  <>
                    <div className="pet-arena-scope-actions">
                      <p>已選 <strong>{visibleTopicCount}</strong> 個課題 · 共 <strong>{selectedCount}</strong> 題</p>
                      <button type="button" className="pet-arena-btn-mini" onClick={() => {
                        setArenaScope({ enableCore: !!chapters.length, selectedChapters: chapters,
                          enableElective: !!electives.length, selectedElectives: electives });
                        setExtraTopics(otherTopics.map(topic => topic.id));
                      }}>全選課題</button>
                      <button type="button" className="pet-arena-btn-mini" onClick={() => {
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
                  </>
                )
              )}
            </fieldset>
          )}
        </div>
      ) : phase === 'finished' ? (
        <section className={`pet-arena-result ${state.winner === null ? 'is-draw' : won ? 'is-win' : 'is-loss'}`} aria-label="對戰結果">
          <div className="pet-arena-result-trophy" aria-hidden="true">
            {state.winner === null ? '🤝' : won ? '🏆' : '⚔️'}
          </div>
          <h2 role="status">{resultHeading}</h2>
          <p className="pet-arena-result-reason">{state.finishReason === 'inactive'
            ? state.forfeited == null ? '雙方超過 1 分鐘沒有回應' : state.forfeited === state.you ? '你超過 1 分鐘沒有回應' : '對手超過 1 分鐘沒有回應'
            : state.finishReason === 'give-up' ? state.forfeited === state.you ? '你已放棄對戰' : '對手已放棄對戰'
            : `完成 ${state.totalQuestions || 10} 題搶答對戰`}</p>

          <div className="pet-arena-result-fighters">
            {state.players.map((player, index) => {
              const isWinnerCard = state.winner === index;
              return (
                <div key={index} className={`pet-arena-result-card ${isWinnerCard ? 'is-winner' : ''}`}>
                  {isWinnerCard && <span className="pet-arena-crown">👑 勝出</span>}
                  <span className="pet-arena-sprite" style={{ backgroundImage: `url(${spriteUrl(player.pet.id)})` }} />
                  <strong>{petLabel(player.pet)}{index === state.you ? '（你）' : ''}</strong>
                  <div className="pet-arena-hp-track">
                    <div className={`pet-arena-hp-fill ${hpTier(player.hp)}`} style={{ width: `${(player.hp / 20) * 100}%` }} />
                  </div>
                  <span className="pet-arena-hp-num">{player.hp} / 20 HP</span>
                </div>
              );
            })}
          </div>

          {reward && <div className="pet-arena-reward-box" aria-live="polite">
            {rewardStatus === 'saving' || rewardStatus === null ? '✨ 正在儲存親密度獎勵…'
              : rewardStatus === 'error' ? <button type="button" onClick={() => setRewardRetry(attempt => attempt + 1)}>重試領取親密度</button>
              : rewardStatus === 0 ? '出戰寵物的親密度或對戰獎勵已達上限' : `💖 ${petLabel(me.pet)} 親密度 +${rewardStatus}`}
          </div>}

          <div className="pet-arena-result-actions">
            <button type="button" className="pet-arena-btn-primary" onClick={playAgain}>再戰一場</button>
            <button type="button" className="pet-arena-btn-ghost" onClick={onBack}>返回首頁</button>
          </div>
        </section>
      ) : (
        <>
          {phase === 'lobby' && (
            <div className="pet-arena-room-banner">
              <div className="pet-arena-room-code-big">
                <span>邀請對手輸入房號</span>
                <button type="button" onClick={() => copyRoomCode(state.code)}>
                  <strong>{state.code}</strong>
                  <small>{copiedCode ? '✓ 已複製' : '點擊複製'}</small>
                </button>
              </div>
              <p className="pet-arena-room-scope">
                出題範圍：{lobbyTopics.size ? [...lobbyTopics.values()].join('、') : '全部課題'}
              </p>
            </div>
          )}

          {/* 🏟️ 動態對戰舞台 + 攻擊衝擊特效 */}
          <div className={`pet-arena-stage ${hasHit ? `has-impact impact-from-${hit}` : ''}`} key={`${state.round}:${hasHit}`}>
            {/* 中央 VS / 衝擊徽章 */}
            <div className={`pet-arena-vs ${hasHit ? 'is-impact' : ''}`} aria-hidden="true">
              {hasHit ? '💥' : isCountdown ? countdownSec : 'VS'}
            </div>

            {/* 飛越舞台的能量攻擊彈 / 光束 */}
            {hasHit && (
              <div className={`pet-arena-projectile from-${hit}`} aria-hidden="true">
                <span className="pet-arena-projectile-core" />
                <span className="pet-arena-projectile-tail" />
              </div>
            )}

            {[0, 1].map(index => {
              const fighter = state.players[index];
              const isAttacker = hasHit && hit === index;
              const isDefender = hasHit && hit !== index;
              const action = isAttacker ? ' is-attacking' : isDefender ? ' is-hit' : '';
              const hp = fighter?.hp ?? 0;
              const hpPct = Math.max(0, Math.min(100, (hp / 20) * 100));

              return (
                <div className={`pet-arena-fighter fighter-${index}${action}`} key={index}>
                  <div className={`pet-arena-fighter-hud ${index === state.you ? 'is-self' : ''}`}>
                    <div className="pet-arena-hud-top">
                      <strong>
                        {fighter ? petLabel(fighter.pet) : '等待對手加入…'}
                      </strong>
                      <span className={`pet-arena-side-tag ${index === state.you ? 'is-you' : ''}`}>
                        {index === state.you ? 'YOU' : 'RIVAL'}
                      </span>
                    </div>
                    {fighter && (
                      <>
                        <div className="pet-arena-hp-track" role="progressbar" aria-label={`${petLabel(fighter.pet)} HP`} aria-valuenow={hp} aria-valuemin={0} aria-valuemax={20}>
                          <div className={`pet-arena-hp-fill ${hpTier(hp)}`} style={{ width: `${hpPct}%` }} />
                        </div>
                        <div className="pet-arena-hud-foot">
                          <span className="pet-arena-hp-num">{hp} / 20 HP</span>
                          {phase === 'lobby' && (
                            <span className={`pet-arena-ready-pill ${fighter.ready ? 'is-ready' : ''}`}>
                              {fighter.ready ? '✓ 已準備' : '準備中'}
                            </span>
                          )}
                          {phase === 'round' && fighter.attempted && (
                            <span className="pet-arena-ready-pill is-locked">已作答</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {fighter ? (
                    <span className="pet-arena-combatant">
                      {isAttacker && <span className="pet-arena-charge-aura" aria-hidden="true" />}
                      <span
                        className="pet-arena-sprite"
                        style={{
                          backgroundImage: `url(${spriteUrl(fighter.pet.id)})`,
                          '--face': (index === 0) === !!petRoomCatalog.find(item => item.art === fighter.pet.id)?.rightFacing ? 1 : -1
                        }}
                      />
                      {isDefender && (
                        <>
                          <span className="pet-arena-slash" aria-hidden="true" />
                          <span className="pet-arena-shockwave" aria-hidden="true" />
                          <span className="pet-arena-impact" aria-hidden="true">💥 −1 HP</span>
                        </>
                      )}
                    </span>
                  ) : (
                    <span className="pet-arena-waiting-slot" aria-hidden="true">?</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* ⏱️ 回合狀態列 + 實時倒數進度條 */}
          <div className="pet-arena-round-wrap">
            <div className="pet-arena-round">
              <strong role="status" className={hasHit ? (hit === state.you ? 'text-emerald-300' : 'text-rose-300') : ''}>
                {status}
              </strong>
              <div className="pet-arena-round-meta">
                {round > 0 && <span className="pet-arena-round-pill">第 {round} / {state.totalQuestions || 10} 題</span>}
                {clock && connected && <small title="往返連線延遲">{clock.rtt} ms</small>}
                {state.phase === 'lobby' && (
                  <button
                    type="button"
                    className={`pet-arena-btn-ready ${me.ready ? 'is-done' : ''}`}
                    disabled={!connected || !clock || state.players.length !== 2 || loadedPets !== sprites || pending || me.ready}
                    onClick={() => send('ready')}
                  >
                    {me.ready ? '✓ 已準備就緒' : '⚔️ 準備就緒'}
                  </button>
                )}
                {state.phase === 'round' && clock && serverTime >= state.opens && (
                  <span className={`pet-arena-clock ${remainSec <= 4 ? 'is-urgent' : ''}`} aria-label="剩餘秒數">
                    <i className="fas fa-stopwatch"></i> {remainSec}s
                  </span>
                )}
              </div>
            </div>
            {state.phase === 'round' && clock && serverTime >= state.opens && (
              <div className="pet-arena-timer-bar" aria-hidden="true">
                <div
                  className={`pet-arena-timer-fill ${remainSec <= 4 ? 'is-urgent' : remainSec <= 8 ? 'is-warn' : ''}`}
                  style={{ width: `${remainPct}%` }}
                />
              </div>
            )}
          </div>

          {showQuestion && (
            <section className="pet-arena-question" aria-label={`第 ${state.round} 題`}>
              {state.question.text && <h2>{formatText(state.question.text)}</h2>}
              {state.question.image && (
                <button type="button" className="pet-arena-question-image" onClick={() => openImage(state.question.image)}>
                  <img alt="題目圖片" src={state.question.image} />
                  <span><i className="fas fa-magnifying-glass-plus mr-1"></i>放大圖片</span>
                </button>
              )}
              <div className="pet-arena-answers">
                {state.question.options.map((option, index) => {
                  const isCorrectOpt = state.result?.correct === index;
                  return (
                    <button
                      type="button"
                      key={index}
                      className={isCorrectOpt ? 'is-correct' : ''}
                      disabled={!roundOpen || !connected || pending || me.attempted || feedback?.round === state.round}
                      onClick={() => send('answer', { round: state.round, choice: index })}
                    >
                      <kbd className="pet-arena-keycap">{String.fromCharCode(65 + index)}</kbd>
                      <span className="pet-arena-option-content">
                        {formatText(option)}
                        {state.question.optionImages?.[index] &&
                          <img src={state.question.optionImages[index]} alt={`選項 ${String.fromCharCode(65 + index)} 圖片`} />}
                      </span>
                      {isCorrectOpt && <span className="pet-arena-check-mark" aria-label="正確答案">✓</span>}
                    </button>
                  );
                })}
              </div>
              <p className="pet-arena-kbd-hint">💡 鍵盤按 A–D 或 1–4 即可極速搶答</p>
            </section>
          )}
        </>
      )}

      <dialog ref={zoom} className="pet-arena-image-dialog" aria-label="題目圖片">
        <form method="dialog"><button>關閉圖片 ×</button></form>
        {zoomImage && <img src={zoomImage} alt="放大的題目圖片" />}
      </dialog>
      {error && <p className="pet-arena-error" role="alert"><i className="fas fa-circle-exclamation mr-1.5"></i>{error}</p>}
    </main>
  );
}
