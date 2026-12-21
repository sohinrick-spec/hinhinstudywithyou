import {BossEntry,WorldBoss} from './world-boss.jsx';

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
      tone(420, 1080, 0, 0.14, 'triangle', 0.10);
      tone(190, 58, 0.13, 0.18, 'sawtooth', 0.11);
      tone(880, 1320, 0.15, 0.14, 'sine', 0.08);
    } else if (kind === 'combo-charge') {
      tone(587.33, 880, 0, 0.14, 'triangle', 0.10);
      tone(880, 1174.66, 0.11, 0.22, 'sine', 0.11);
    } else if (kind === 'combo-attack') {
      tone(520, 1560, 0, 0.18, 'sawtooth', 0.12);
      tone(220, 48, 0.12, 0.26, 'sawtooth', 0.13);
      tone(1046.5, 1760, 0.16, 0.20, 'triangle', 0.10);
    } else if (kind === 'damaged') {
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

function PetArena({ startRaid, titles, questions, onProgress, learning, onBack, signedIn, userName = '', initialCoins = null, onWalletChange }) {
  const [access, setAccess] = React.useState(null);
  const [raid,setRaid]=React.useState(startRaid);
  const [ticketRefresh,setTicketRefresh]=React.useState(0);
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
  const form=companionForm(pet,access?.peaks?.[pet] || 0,learning.merits,learning.room?.[pet]?.value);
  const [code, setCode] = React.useState('');
  const [lobbyMode, setLobbyMode] = React.useState('1v1');
  const [createWagerInput, setCreateWagerInput] = React.useState('5');
  const [createIsPublic, setCreateIsPublic] = React.useState(false);
  const [hostWagerInput, setHostWagerInput] = React.useState('5');
  const [publicRooms, setPublicRooms] = React.useState([]);
  const [session, setSession] = React.useState('');
  const [state, setState] = React.useState(null);
  const [connected, setConnected] = React.useState(false);
  const [clock, setClock] = React.useState(null);
  const [now, setNow] = React.useState(Date.now());
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  const [rewardStatus, setRewardStatus] = React.useState(null);
  const [rewardRetry, setRewardRetry] = React.useState(0);
  const [settleState, setSettleState] = React.useState({ status: null, coins: null, delta: null, matchId: '' });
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
  const playerDisplayName = raw => shortenName(raw || '') || raw || '玩家';
  const spriteUrl = id => `src/cat-room-art/${id}.png?v=126`;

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
    setError('');
    postCheckedMainApi_({ action: 'pet_room', command: 'arena_ticket' }).then(data => {
      if (!active) return;
      const url = new URL(data.arenaUrl);
      const local = ['localhost', '127.0.0.1'].includes(url.hostname);
      if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('對戰伺服器需要 HTTPS。');
      setAccess({ ...data, arenaUrl: url.href.replace(/\/$/, '') });
      setPet(prev=>data.pets.some(p=>p.id===prev)?prev:data.pets[0]?.id || '');
    }).catch(err => { if (active) setError(err.message || '無法載入寵物。'); });
    return () => { active = false; };
  }, [signedIn,ticketRefresh]);

  React.useEffect(() => {
    if (!access || raid || topics) return;
    const controller = new AbortController();
    setTopicsError(false);
    fetch(access.arenaUrl + '/topics', {
      signal: AbortSignal.any ? AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) : controller.signal
    }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.topics)) throw new Error();
      if (!controller.signal.aborted) {
        setTopics(data.topics);
        setTopicsError(false);
        const ids = data.topics.map(topic => topic.id);
        const selectedChapters = [...new Set(ids.map(arenaChapterNumber).filter(number => number !== null))];
        const selectedElectives = ids.filter(id => /^E\d+$/.test(id));
        setArenaScope({ enableCore: !!selectedChapters.length, selectedChapters,
          enableElective: !!selectedElectives.length, selectedElectives });
        setExtraTopics(ids.filter(id => arenaChapterNumber(id) === null && !/^E\d+$/.test(id)));
      }
    }).catch(() => { if (!controller.signal.aborted) setTopicsError(true); });
    return () => controller.abort();
  }, [access, topicsRetry,raid,topics]);

  // Auto-retry /topics every 4s while Render free tier wakes up
  React.useEffect(() => {
    if (!access || topics || raid) return;
    const timer = setInterval(() => setTopicsRetry(n => n + 1), 4_000);
    return () => clearInterval(timer);
  }, [access, Boolean(topics),raid]);

  // Poll open matchmaking rooms while on entry view
  React.useEffect(() => {
    if (!access || state || raid) return;
    let active = true;
    const loadRooms = () => {
      fetch(access.arenaUrl + '/rooms').then(r => r.ok ? r.json() : null).then(data => {
        if (active && Array.isArray(data?.rooms)) setPublicRooms(data.rooms);
      }).catch(() => {});
    };
    loadRooms();
    const timer = setInterval(loadRooms, 4_000);
    return () => { active = false; clearInterval(timer); };
  }, [access, Boolean(state),raid]);

  React.useEffect(() => {
    if (state?.wager != null) {
      setHostWagerInput(String(state.wager));
    }
  }, [state?.wager]);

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

  const phase = state?.phase;
  const logStarted=React.useRef(Date.now());
  const arenaQuestion=questions?.get(String(state?.question?.id));
  React.useEffect(()=>{if(phase==='finished')void flushAnswers()},[phase]);
  useAnswerSession([],raid?'world_boss':state?.matchId);
  const round = state?.round;
  const reward = state?.reward;
  const settlement = state?.settlement;
  const hit = state?.result?.winner;
  const hasHit = phase === 'reveal' && Number.isInteger(hit);
  const me = state?.players?.[state.you];

  const walletCoins = me?.coins ?? settleState.coins ?? access?.coins ?? (Number.isFinite(initialCoins) ? initialCoins : null);
  const displaySelfName = playerDisplayName(access?.playerName || userName);

  async function send(type, details = {}) {
    if (busy.current || !access) return;
    const answerStarted=logStarted.current;
    const clickedAt=Date.now();
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const response = await fetch(access.arenaUrl + '/action', {
        method: 'POST',
        body: JSON.stringify({
          type,
          token: session,
          clientName: displaySelfName,
          clientCoins: walletCoins,
          ...details
        }),
        signal: AbortSignal.timeout(15000)
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 && type !== 'answer' && data?.error === '這題目前無法提交答案。') {
          throw new Error('對戰伺服器正在更新版本，請稍候約 1 分鐘後重新整理再試。');
        }
        throw new Error(data.error || '未能連接對戰伺服器。');
      }
      if (data.token) {
        setClock(null);
        setSession(data.token);
        setState(data.state);
        setConnected(false);
        setFeedback(null);
        setRewardStatus(null);
        setSettleState({ status: null, coins: null, delta: null, matchId: '' });
      }
      if (type === 'answer') {
        const choice=state.question.originalIndices?.[details.choice] ?? details.choice;
        recordAnswer({question:arenaQuestion,mode:'pvp',sessionId:state.matchId,selectedIndex:choice,
          correctIndex:resolveCorrectIndex(arenaQuestion?.correctIndex),started:answerStarted,answeredAt:clickedAt});
        setFeedback({...data,choice});
        if (soundEnabled && !data.correct) playArenaSound('wrong');
      }
    } catch (err) {
      setError(err.message || '未能連接對戰伺服器。');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  // Reset settlement & feedback when starting a new round/match in same room
  React.useEffect(() => {
    if (phase === 'lobby' || phase === 'loading') {
      setRewardStatus(null);
      setSettleState({ status: null, coins: null, delta: null, matchId: '' });
      if (phase === 'lobby') setFeedback(null);
    }
  }, [phase, state?.matchId]);

  // Trigger battle sound FX once per round impact / finish
  React.useEffect(() => {
    if (!soundEnabled || !state) return;
    if (hasHit) {
      const key = `hit:${state.matchId || state.code}:${state.round}:${hit}`;
      if (lastFxKey.current !== key) {
        lastFxKey.current = key;
        const myTeam = me?.team;
        const attackerTeam = state.players[hit]?.team;
        const friendlyHit = hit === state.you || (myTeam && attackerTeam === myTeam);
        if (friendlyHit) {
          playArenaSound(state.result?.comboBoost ? 'combo-attack' : 'attack');
          if (hit === state.you && state.result?.streak === 3) {
            setTimeout(() => playArenaSound('combo-charge'), 180);
          }
        } else {
          playArenaSound('damaged');
        }
      }
    } else if (phase === 'finished') {
      const key = `fin:${state.matchId || state.code}:${state.winningTeam}`;
      if (lastFxKey.current !== key) {
        lastFxKey.current = key;
        const myWon = state.winningTeam
          ? (me?.team ? state.winningTeam === me.team : state.winner === state.you)
          : false;
        if (myWon) playArenaSound('victory');
        else if (state.winningTeam !== null && state.winner !== null) playArenaSound('defeat');
      }
    }
  }, [soundEnabled, state, hasHit, hit, phase, me?.team]);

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

  // Settle wager coins first, then apply 1v1 winner pet bond reward sequentially so both never collide on GAS ScriptLock.
  React.useEffect(() => {
    if (phase !== 'finished') return;
    let active = true;
    const matchId = state?.matchId || '';
    const claimBondReward = () => {
      if (!reward) return;
      setRewardStatus('saving');
      postCheckedMainApi_({ action: 'pet_room', command: 'arena_reward', reward }).then(response => {
        if (active) setRewardStatus(response.rewardPoints);
      }).catch(() => { if (active) setRewardStatus('error'); });
    };
    if (settlement) {
      setSettleState(prev => ({ ...prev, status: 'saving', matchId }));
      postCheckedMainApi_({ action: 'pet_room', command: 'arena_settle', settlement }).then(res => {
        if (!active) return;
        setSettleState({ status: 'done', coins: res.coins, delta: res.delta, matchId });
        setAccess(prev => prev ? { ...prev, coins: res.coins, ticket: res.ticket || prev.ticket } : prev);
        claimBondReward();
        onWalletChange?.({ fresh: true });
      }).catch(() => {
        if (active) setSettleState(prev => ({ ...prev, status: 'error', matchId }));
      });
    } else if (reward) {
      claimBondReward();
    }
    return () => { active = false; };
  }, [phase, settlement, reward, state?.matchId, rewardRetry]);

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
        // The server skips unplayable rounds after the loading window.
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

  const leave = async () => {
    if (session && phase === 'lobby') {
      await send('leave');
      setSession('');
      setState(null);
      setFeedback(null);
      setRewardStatus(null);
      setSettleState({ status: null, coins: null, delta: null, matchId: '' });
    } else if (session && phase === 'finished') {
      if (access) {
        fetch(access.arenaUrl + '/action', {
          method: 'POST',
          body: JSON.stringify({ type: 'leave', token: session })
        }).catch(() => {});
      }
      setSession('');
      setState(null);
      onBack();
    } else if (session && phase !== 'cancelled') {
      void send('leave');
    } else {
      onBack();
    }
  };

  const handleRematch = () => {
    void send('rematch', access?.ticket ? { ticket: access.ticket } : {});
  };

  const handleBackToLobby = () => {
    void send('back-to-lobby', access?.ticket ? { ticket: access.ticket } : {});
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

  React.useEffect(()=>{if(showQuestion)logStarted.current=Date.now()},[Boolean(showQuestion),state?.round]);

  // Keyboard shortcuts (A-D / 1-4) for fast battle answering
  React.useEffect(() => {
    if (!roundOpen || !connected || pending || !me || me.attempted || me.forfeited || feedback?.round === state?.round) return;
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
  }, [roundOpen, connected, pending, me?.attempted, me?.forfeited, feedback?.round, state?.round, state?.question?.options?.length]);

  const parsedCreateWager = createWagerInput.trim() === '' ? 5 : Number(createWagerInput);
  const createWagerValid = Number.isInteger(parsedCreateWager) && parsedCreateWager >= 0 && parsedCreateWager <= 10000;
  const canAffordCreateWager = walletCoins === null || (createWagerValid && (parsedCreateWager === 0 ? walletCoins >= 0 : walletCoins > parsedCreateWager));
  const canAffordMatchmake = walletCoins === null || walletCoins > 5;

  const parsedHostWager = hostWagerInput.trim() === '' ? null : Number(hostWagerInput);
  const hostWagerValid = parsedHostWager !== null && Number.isInteger(parsedHostWager) && parsedHostWager >= 0 && parsedHostWager <= 10000;

  const visibleTopicCount = new Set(selectedTopics.map(id => arenaChapterNumber(id) ?? id)).size;
  const lobbyTopics = new Map();
  for (const label of state?.scope ?? []) {
    const key = arenaChapterNumber(label) ?? label;
    if (!lobbyTopics.has(key) || /^Ch\./i.test(label)) lobbyTopics.set(key, label);
  }
  const selectedCount = topics?.filter(topic => selectedTopics.includes(topic.id))
    .reduce((total, topic) => total + topic.count, 0) ?? 0;
  const enoughQuestions = selectedCount >= 10;

  const isTeamMode = state?.mode === '2v2' || state?.mode === '3v3';
  const teamSize = state?.teamSize || 1;
  const maxPlayers = state?.maxPlayers || 2;
  const redPlayers = (state?.players || []).map((p, idx) => ({ ...p, idx })).filter(p => p.team === 'red');
  const bluePlayers = (state?.players || []).map((p, idx) => ({ ...p, idx })).filter(p => p.team === 'blue');
  const myTeam = me?.team || (isTeamMode ? 'blue' : 'red');
  const myWon = state ? (state.winningTeam ? state.winningTeam === myTeam : state.winner === state.you) : false;
  const isDraw = state ? state.winningTeam === null && state.winner === null : false;
  const resultHeading = isDraw
    ? '勢均力敵 · 平手！'
    : isTeamMode
      ? `${state?.winningTeam === 'blue' ? '🔵 藍隊' : '🔴 紅隊'}${myWon ? '勝出！' : '獲勝！'}`
      : myWon ? '勝利！' : '惜敗！';

  const attacker = hasHit ? state.players[hit] : null;
  const attackerName = attacker ? playerDisplayName(attacker.name) : '';
  const myCoinsEligible = me?.coinsEligible !== undefined
    ? me.coinsEligible
    : ((state?.wager ?? 5) === 0 ? true : walletCoins === null ? true : walletCoins > (state?.wager ?? 5));
  const allConfirmed = Boolean(state?.players?.every(p => p.wagerConfirmed && p.coinsEligible));
  const teamsBalanced = isTeamMode
    ? (redPlayers.length === teamSize && bluePlayers.length === teamSize && state?.players?.length === maxPlayers)
    : (state?.players?.length === 2);

  let status = '';
  if (state?.phase === 'cancelled') status = '房間已關閉';
  else if (state && !connected) status = '正在重新連線…';
  else if (state?.phase === 'lobby') {
    if ((state.players?.length || 0) < maxPlayers) {
      status = isTeamMode
        ? `等待玩家加入（${state.players.length}/${maxPlayers} 人 · 藍隊 ${bluePlayers.length}/${teamSize} / 紅隊 ${redPlayers.length}/${teamSize}）`
        : `等待對手加入房間（${state.players.length}/2 人）…`;
    } else if (!teamsBalanced) {
      status = `請調整藍紅分隊人數為 ${teamSize} vs ${teamSize}`;
    } else if (state.players.some(p => !p.coinsEligible)) {
      status = `有玩家持有金幣未大於 ${state.wager} 金幣，無法開戰`;
    } else if (!allConfirmed) {
      status = '等待玩家確認對局金額並按下「準備就緒」…';
    } else {
      status = '全員按下「準備就緒」後開戰！';
    }
  }
  else if (phase === 'loading') status = '正在同步題目圖片…';
  else if (phase === 'skipped') status = '圖片載入逾時，自動跳過本題';
  else if (state?.phase === 'reveal') {
    if (!hasHit) status = '本題無人得分';
    else {
      const dmg = state.result?.damage || 1;
      const boostTxt = state.result?.comboBoost ? ' 🔥連對暴擊 攻擊力+1！' : '';
      const friendly = attacker?.team === myTeam;
      status = friendly
        ? `💥 ${attackerName} 命中！${isTeamMode ? '敵隊' : '對手'} −${dmg} HP${boostTxt}`
        : `⚡ ${attackerName} 搶先命中！${isTeamMode ? '我方' : '你'} −${dmg} HP${boostTxt}`;
    }
  } else if (state?.phase === 'round') {
    if (!clock) status = '正在同步倒數…';
    else if (serverTime < state.opens) status = `準備搶答 · ${countdownSec}`;
    else if (serverTime >= state.closes) status = '時間到！';
    else if (pending) status = '正在提交答案…';
    else if (me?.forfeited) status = '你已離開本局';
    else if (feedback?.round === state.round && !feedback.correct) status = '答錯了，等待其他玩家作答…';
    else if (me?.attempted || feedback?.round === state.round) status = '答案已鎖定，等待結果…';
    else status = (me?.streak || 0) >= 3
      ? `🔥 你已連對 ${me.streak} 題！本題答對攻擊力 +1（−2 HP）！`
      : '⚡ 搶答開始！越快答對即刻發動攻擊！';
  }

  const hpTier = (hp) => hp <= 5 ? 'hp-low' : hp <= 10 ? 'hp-mid' : 'hp-high';
  const rematchCount = (state?.players || []).filter(p => p.rematchReady).length;
  const selfEligibleForRematch = state
    ? (state.wager === 0 ? (walletCoins === null || walletCoins >= 0) : (walletCoins === null || walletCoins > state.wager))
    : false;
  const leaveRaid=()=>{
    onWalletChange?.({fresh:true});
    if (startRaid) return onBack();
    setRaid(false);
    setTicketRefresh(n=>n+1);
  };
  const canRematch = Boolean(state && teamsBalanced && selfEligibleForRematch);

  return (
    <main className="pet-arena">
      <header className="pet-arena-header">
        <button type="button" className="pet-arena-btn-ghost" onClick={raid?leaveRaid:leave} disabled={pending}>
          <span aria-hidden="true">←</span>
          <span>{state && phase !== 'finished' && phase !== 'cancelled' && phase !== 'lobby' ? '放棄對戰' : state ? '離開房間' : '返回'}</span>
        </button>

        <div className="pet-arena-title-group">
          <span className="arena-insignia" aria-hidden="true">✦</span>
          <h1>{raid?'世界 BOSS':'問答對戰'}</h1>
          {state && (
            <span className={`pet-arena-conn-dot ${connected ? 'is-online' : 'is-offline'}`} title={connected ? '連線正常' : '重新連線中'} />
          )}
        </div>

        <div className="pet-arena-header-actions">
          {signedIn && (
            <span className="pet-arena-wallet-pill" title={`目前玩家：${displaySelfName}`}>
              <span><PlayerAvatar name={access?.playerName || userName}/> {displaySelfName}</span>
              <strong>{walletCoins ?? '—'} 金幣</strong>
            </span>
          )}
          {state && phase!=='lobby' && (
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
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M3 9h4l5-4v14l-5-4H3Z"/>
              <path d={soundEnabled?'M15 8q4 4 0 8M18 5q7 7 0 14':'M16 9l6 6m0-6-6 6'}/>
            </svg>
          </button>
        </div>
      </header>

      {raid ? <WorldBoss Report={QuestionReport} Feedback={OptionFeedback} logAnswer={recordAnswer} flush={flushAnswers} collection={learning.merits} ready={!!access} accessError={error} titles={titles} questions={questions} onProgress={onProgress} post={postCheckedMainApi_} pet={pet && <span className="raid-facing" data-flip={!petRoomCatalog.find(item=>item.art===pet)?.rightFacing}>
          <EvolvedPet art={pet} level={form.equipped} route={form.route}/>
        </span>} display={playerDisplayName}
        format={formatText} openImage={openImage} zoom={zoom} play={kind=>soundEnabled && playArenaSound(kind)}
        onReward={()=>{onWalletChange?.({fresh:true});setTicketRefresh(n=>n+1)}}/> : !state ? (
        <div className="pet-arena-lobby">
          {access && <BossEntry disabled={pending} onOpen={()=>setRaid(true)}/>}
          <div className="pet-arena-section">
            <div className="pet-arena-section-head">
              <h2>出戰寵物</h2>
              {access?.pets && <span className="pet-arena-badge">已擁有 {access.pets.length} 隻</span>}
            </div>
            {!access && !error && (
              <p className="pet-arena-muted" role="status">
                {signedIn ? '正在載入你的出戰寵物與金幣…' : '請返回首頁並登入學校 Google 帳戶以進入對戰。'}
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

          {access && !topics && (
            <div className="pet-arena-server-wake" role="status">
              <span>
                {topicsError
                  ? '⏳ 正在喚醒對戰伺服器並連線題庫，請稍候幾秒…'
                  : '⏳ 正在連接對戰伺服器並載入題庫…'}
              </span>
              <button
                type="button"
                className="pet-arena-btn-mini"
                onClick={() => setTopicsRetry(n => n + 1)}
              >
                立即重試
              </button>
            </div>
          )}

          {access && (
            <div className="arena-controls">
              <div className="pet-arena-mode-bar" role="group" aria-label="對戰模式">
                <button aria-pressed={lobbyMode==='1v1'} disabled={pending} onClick={()=>setLobbyMode('1v1')}>單挑對戰</button>
                <button aria-pressed={lobbyMode!=='1v1'} disabled={pending} onClick={()=>setLobbyMode(m=>m==='1v1'?'2v2':m)}>多人對戰</button>
              </div>
              {lobbyMode!=='1v1' && <select aria-label="多人對戰人數" value={lobbyMode} disabled={pending}
                onChange={e=>setLobbyMode(e.target.value)}>
                <option value="2v2">2 對 2 · 4 人</option><option value="3v3">3 對 3 · 6 人</option>
              </select>}
              <button type="button" className="pet-arena-btn-matchmake" disabled={!pet || !topics || !enoughQuestions || !canAffordMatchmake || pending}
                onClick={()=>send('matchmake',{ticket:access.ticket,pet,mode:lobbyMode,
                  topics:selectedTopics.length!==topicIds.length?selectedTopics:[]})}>
                快速配對 <small>· 5 金幣</small>
              </button>
            </div>
          )}
          {access && (
            <div className="pet-arena-action-grid">
              <div className="pet-arena-action-card is-matchmake">
                {!canAffordMatchmake && (
                  <p className="pet-arena-warn-text" role="status">
                    ⚠️ 需持有大於 5 金幣才可參與快速配對（目前 {walletCoins} 金幣）。
                  </p>
                )}
                {publicRooms.length > 0 && (
                  <div className="pet-arena-public-rooms">
                    <div className="pet-arena-public-title">公開房間（{publicRooms.length}）</div>
                    <div className="pet-arena-public-list">
                      {publicRooms.map(room => {
                        const affordable = walletCoins === null || (room.wager === 0 ? walletCoins >= 0 : walletCoins > room.wager);
                        return (
                          <div key={room.code} className="pet-arena-public-row">
                            <div className="pet-arena-public-info">
                              <strong>[{room.mode.toUpperCase()}] <PlayerAvatar name={room.hostName}/> {playerDisplayName(room.hostName)}</strong>
                              <small>🪙 {room.wager} 金幣 · {room.playerCount}/{room.maxPlayers} 人</small>
                            </div>
                            <button
                              type="button"
                              className="pet-arena-btn-mini"
                              disabled={!pet || !affordable || pending}
                              onClick={() => send('join', { ticket: access.ticket, pet, code: room.code })}
                            >
                              {affordable ? '加入' : '金幣不足'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 🏟️ 建立自訂房間 */}
              <div className="pet-arena-action-card is-primary">
                <div className="pet-arena-action-card-title">
                  <span>自訂房間</span>
                  <span className={`pet-arena-badge ${enoughQuestions ? 'is-ok' : 'is-warn'}`}>
                    {topics ? `已選 ${visibleTopicCount} 課 · ${selectedCount} 題` : '載入題庫…'}
                  </span>
                </div>
                <div className="pet-arena-wager-picker">
                  <span className="pet-arena-wager-label">對局金額</span>
                  <div className="pet-arena-wager-presets">
                    {[0, 5, 10, 20, 50].map(val => (
                      <button
                        key={val}
                        type="button"
                        disabled={pending}
                        className={`pet-arena-btn-mini ${createWagerValid && parsedCreateWager === val ? 'is-selected' : ''}`}
                        onClick={() => setCreateWagerInput(String(val))}
                      >
                        {val}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      aria-label="自訂對局金額"
                      className="pet-arena-wager-input"
                      value={createWagerInput}
                      onChange={e => setCreateWagerInput(e.target.value.replace(/[^\d]/g, ''))}
                    />
                  </div>
                  <p className="pet-arena-wager-hint">
                    {createWagerValid && parsedCreateWager === 0
                      ? '友誼賽模式：0 金幣（勝負不增減金幣）'
                      : `勝方每人 +${createWagerValid ? parsedCreateWager : 5} 金幣 / 負方每人 −${createWagerValid ? parsedCreateWager : 5} 金幣（須持有 > ${createWagerValid ? parsedCreateWager : 5} 金幣）`}
                  </p>
                </div>

                <label className="pet-arena-public-toggle">
                  <input
                    type="checkbox"
                    checked={createIsPublic}
                    onChange={e => setCreateIsPublic(e.target.checked)}
                  />
                  <span>公開房間，接受快速配對</span>
                </label>

                {!enoughQuestions && topics && (
                  <p className="pet-arena-warn-text" role="status">⚠️ 請選擇合共至少 10 題的課題。</p>
                )}
                {!canAffordCreateWager && (
                  <p className="pet-arena-warn-text" role="status">
                    ⚠️ 你的金幣（{walletCoins}）必須大於所設對局金額（{parsedCreateWager}）！
                  </p>
                )}

                <button
                  type="button"
                  className="pet-arena-btn-primary"
                  disabled={!pet || !topics || !enoughQuestions || !createWagerValid || !canAffordCreateWager || pending}
                  onClick={() => send('create', {
                    ticket: access.ticket,
                    pet,
                    mode: lobbyMode,
                    wager: parsedCreateWager,
                    isPublic: createIsPublic,
                    topics: selectedTopics.length === topicIds.length ? [] : selectedTopics
                  })}
                >
                  <i className="fas fa-swords"></i>
                  <span>建立房間 · {lobbyMode}</span>
                </button>
              </div>

              {/* 加入房間 */}
              <form
                className="pet-arena-action-card"
                onSubmit={event => { event.preventDefault(); void send('join', { ticket: access.ticket, pet, code }); }}
              >
                <div className="pet-arena-action-card-title">
                  <span>加入房間</span>
                  <span className="pet-arena-badge">6 位代碼</span>
                </div>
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
                <legend>出題範圍</legend>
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
                    <div className="pet-arena-scope-selector">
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
        <section className={`pet-arena-result ${isDraw ? 'is-draw' : myWon ? 'is-win' : 'is-loss'}`} aria-label="對戰結果">
          <div className="pet-arena-result-trophy" aria-hidden="true">
            {isDraw ? '🤝' : myWon ? '🏆' : '⚔️'}
          </div>
          <h2 role="status">{resultHeading}</h2>
          <p className="pet-arena-result-reason">{state.finishReason === 'inactive'
            ? state.forfeited == null ? '玩家超過 1 分鐘沒有回應' : state.forfeited === state.you ? '你超過 1 分鐘沒有回應' : <><PlayerAvatar name={state.players[state.forfeited]?.name}/> {playerDisplayName(state.players[state.forfeited]?.name)} 超過 1 分鐘沒有回應</>
            : state.finishReason === 'give-up' ? state.forfeited === state.you ? '你已放棄對戰' : <><PlayerAvatar name={state.players[state.forfeited]?.name}/> {playerDisplayName(state.players[state.forfeited]?.name)} 已放棄對戰</>
            : `完成 ${state.totalQuestions || 10} 題搶答對戰 · 對局金額 ${state.wager} 金幣`}</p>

          {!isTeamMode ? (
            <div className="pet-arena-result-fighters">
              {state.players.map((player, index) => {
                const isWinnerCard = state.winner === index;
                return (
                  <div key={index} className={`pet-arena-result-card ${isWinnerCard ? 'is-winner' : ''}`}>
                    {isWinnerCard && <span className="pet-arena-crown">👑 勝出</span>}
                    <span className="pet-arena-sprite" style={{ backgroundImage: `url(${spriteUrl(player.pet.id)})` }} />
                    <strong><PlayerAvatar name={player.name}/> {playerDisplayName(player.name)}{index === state.you ? '（你）' : ''}</strong>
                    <small className="pet-arena-pet-subname">🐾 {petLabel(player.pet)}</small>
                    <div className="pet-arena-hp-track">
                      <div className={`pet-arena-hp-fill ${hpTier(player.hp)}`} style={{ width: `${(player.hp / 20) * 100}%` }} />
                    </div>
                    <span className="pet-arena-hp-num">{player.hp} / 20 HP</span>
                    <span className={`pet-arena-delta-pill ${(player.lastDelta || 0) > 0 ? 'is-plus' : (player.lastDelta || 0) < 0 ? 'is-minus' : ''}`}>
                      {player.lastDelta > 0 ? `+${player.lastDelta} 🪙` : player.lastDelta < 0 ? `${player.lastDelta} 🪙` : '±0 🪙'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="pet-arena-result-teams">
              {[
                { key: 'blue', label: '🔵 藍隊', members: bluePlayers, hp: state.teamHp?.blue ?? 0 },
                { key: 'red', label: '🔴 紅隊', members: redPlayers, hp: state.teamHp?.red ?? 0 }
              ].map(team => {
                const isWinTeam = state.winningTeam === team.key;
                return (
                  <div key={team.key} className={`pet-arena-result-team team-${team.key} ${isWinTeam ? 'is-winner' : ''}`}>
                    {isWinTeam && <span className="pet-arena-crown">👑 勝出</span>}
                    <div className="pet-arena-result-team-head">
                      <strong>{team.label}</strong>
                      <span className="pet-arena-hp-num">{team.hp} / 20 HP</span>
                    </div>
                    <div className="pet-arena-hp-track">
                      <div className={`pet-arena-hp-fill ${hpTier(team.hp)}`} style={{ width: `${(team.hp / 20) * 100}%` }} />
                    </div>
                    <div className="pet-arena-result-members">
                      {team.members.map(player => (
                        <div key={player.idx} className={`pet-arena-result-member ${player.idx === state.you ? 'is-self' : ''}`}>
                          <span className="pet-arena-sprite" style={{ backgroundImage: `url(${spriteUrl(player.pet.id)})` }} />
                          <div className="pet-arena-result-member-meta">
                            <strong><PlayerAvatar name={player.name}/> {playerDisplayName(player.name)}{player.idx === state.you ? '（你）' : ''}</strong>
                            <small>🐾 {petLabel(player.pet)}</small>
                          </div>
                          <span className={`pet-arena-delta-pill ${(player.lastDelta || 0) > 0 ? 'is-plus' : (player.lastDelta || 0) < 0 ? 'is-minus' : ''}`}>
                            {player.lastDelta > 0 ? `+${player.lastDelta} 🪙` : player.lastDelta < 0 ? `${player.lastDelta} 🪙` : '±0 🪙'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 金幣結算狀態 */}
          {state.settlement && (
            <div className={`pet-arena-reward-box ${settleState.status === 'error' ? 'is-error' : ''}`} aria-live="polite">
              {state.wager === 0
                ? '🪙 本局為 0 金幣友誼賽（不增減金幣）'
                : settleState.status === 'saving' || settleState.status === null ? '🪙 正在結算本局對戰金幣…'
                : settleState.status === 'error' ? (
                  <button type="button" onClick={() => setRewardRetry(attempt => attempt + 1)}>
                    金幣結算失敗，點擊重試
                  </button>
                )
                : `🪙 金幣結算完成：${settleState.delta > 0 ? `+${settleState.delta}` : settleState.delta} 金幣（目前餘額 ${settleState.coins} 金幣）`}
            </div>
          )}

          {/* 1v1 勝方寵物親密度獎勵顯示 */}
          {reward && <div className="pet-arena-reward-box" aria-live="polite">
            {rewardStatus === 'saving' || rewardStatus === null ? '✨ 正在儲存親密度獎勵…'
              : rewardStatus === 'error' ? <button type="button" onClick={() => setRewardRetry(attempt => attempt + 1)}>重試領取親密度</button>
              : rewardStatus === 0 ? '出戰寵物的親密度或對戰獎勵已達上限' : `💖 ${petLabel(me.pet)} 親密度 +${rewardStatus}`}
          </div>}

          <div className="pet-arena-result-actions">
            <button
              type="button"
              className="pet-arena-btn-primary"
              disabled={pending || !canRematch || Boolean(me?.rematchReady)}
              onClick={handleRematch}
            >
              <i className="fas fa-rotate-right"></i>
              <span>
                {me?.rematchReady
                  ? `已準備再戰（${rematchCount}/${state.players.length}）`
                  : `再來一局${rematchCount > 0 ? `（${rematchCount}/${state.players.length}）` : ''}`}
              </span>
            </button>
            <button type="button" className="pet-arena-btn-ghost" disabled={pending} onClick={handleBackToLobby}>
              調整房間設定
            </button>
            <button type="button" className="pet-arena-btn-ghost" disabled={pending} onClick={leave}>
              返回首頁
            </button>
          </div>
          {!canRematch && (
            <p className="pet-arena-warn-text">
              {!selfEligibleForRematch
                ? `⚠️ 你的金幣（${walletCoins}）不足以大於本局金額（${state.wager}），無法直接再戰，請調整金額或返回首頁。`
                : '⚠️ 房間人數不足或有人已離開，可按「調整房間設定」重新組隊。'}
            </p>
          )}
        </section>
      ) : (
        <>
          {phase === 'lobby' && (
            <div className="pet-arena-lobby-controls">
              <div className="pet-arena-room-banner">
                <div className="pet-arena-room-code-big">
                  <span>邀請同學輸入房號</span>
                  <button type="button" onClick={() => copyRoomCode(state.code)}>
                    <strong>{state.code}</strong>
                    <small>{copiedCode ? '✓ 已複製' : '點擊複製'}</small>
                  </button>
                  <span className="pet-arena-badge is-ok">{state.mode?.toUpperCase() || '1V1'}</span>
                  {state.isPublic && <span className="pet-arena-badge">🌐 公開配對</span>}
                </div>
                <p className="pet-arena-room-scope">
                  出題範圍：{lobbyTopics.size ? [...lobbyTopics.values()].join('、') : '全部課題'}
                </p>
              </div>

              {/* 🪙 對局金額 & 房主模式設定 */}
              <div className="pet-arena-wager-bar">
                <div className="pet-arena-wager-summary">
                  <strong>本局 {state.wager} 金幣</strong>
                  <span>
                    {state.wager === 0
                      ? '友誼賽模式：勝負均不增減金幣'
                      : `勝方獲得 +${state.wager} 金幣 · 負方失去 −${state.wager} 金幣（所有玩家須持有 > ${state.wager} 金幣）`}
                  </span>
                </div>

                {state.isHost ? (
                  <details className="arena-host-settings">
                    <summary>調整人數及金額</summary>
                    <div className="pet-arena-host-controls">
                    <div className="pet-arena-host-group">
                      <span>人數：</span>
                      {['1v1', '2v2', '3v3'].map(m => (
                        <button
                          key={m}
                          type="button"
                          disabled={pending}
                          className={`pet-arena-btn-mini ${state.mode === m ? 'is-selected' : ''}`}
                          onClick={() => send('set-mode', { mode: m })}
                        >
                          {m.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <div className="pet-arena-host-group">
                      <span>金額：</span>
                      {[0, 5, 10, 20, 50].map(val => (
                        <button
                          key={val}
                          type="button"
                          disabled={pending}
                          className={`pet-arena-btn-mini ${state.wager === val ? 'is-selected' : ''}`}
                          onClick={() => { setHostWagerInput(String(val)); void send('set-wager', { wager: val }); }}
                        >
                          {val}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        aria-label="修改對局金額"
                        className="pet-arena-wager-input"
                        value={hostWagerInput}
                        onChange={e => setHostWagerInput(e.target.value.replace(/[^\d]/g, ''))}
                      />
                      <button
                        type="button"
                        className="pet-arena-btn-mini"
                        disabled={pending || !hostWagerValid}
                        onClick={() => send('set-wager', { wager: parsedHostWager })}
                      >
                        套用金額
                      </button>
                    </div>
                    </div>
                  </details>
                ) : (
                  <div className="pet-arena-guest-confirm">
                    {!me?.wagerConfirmed ? (
                      <button
                        type="button"
                        className="pet-arena-btn-confirm-wager"
                        disabled={pending || !myCoinsEligible}
                        onClick={() => send('confirm-wager', { wager: state.wager })}
                      >
                        🪙 確認對局金額（{state.wager} 金幣）
                      </button>
                    ) : (
                      <span className="pet-arena-ready-pill is-ready">✓ 已確認金額（{state.wager} 金幣）</span>
                    )}
                    {!myCoinsEligible && (
                      <span className="pet-arena-warn-text">⚠️ 你持有 {walletCoins} 金幣，須大於 {state.wager} 金幣才可參與！</span>
                    )}
                  </div>
                )}
              </div>

              {/* 🔵 藍隊 vs 🔴 紅隊 分隊名單與選隊面板（僅 2v2 / 3v3 顯示） */}
              {isTeamMode && (
                <div className="pet-arena-team-lobby-grid">
                  {[
                    { key: 'blue', label: '藍隊', members: bluePlayers, btnText: myTeam === 'blue' ? '✓ 已在藍隊' : '加入藍隊' },
                    { key: 'red', label: '紅隊', members: redPlayers, btnText: myTeam === 'red' ? '✓ 已在紅隊' : '加入紅隊' }
                  ].map(team => {
                    const emptyCount = Math.max(0, teamSize - team.members.length);
                    return (
                      <div key={team.key} className={`pet-arena-team-lobby-card is-${team.key}`}>
                        <div className="pet-arena-team-lobby-head">
                          <strong>{team.label}（{team.members.length}/{teamSize} 人）</strong>
                          <button
                            type="button"
                            disabled={pending || myTeam === team.key}
                            className={`pet-arena-team-btn is-${team.key} ${myTeam === team.key ? 'is-active' : ''}`}
                            onClick={() => send('select-team', { team: team.key })}
                          >
                            {team.btnText}
                          </button>
                        </div>
                        <div className="pet-arena-team-member-list">
                          {team.members.map(member => (
                            <div key={member.idx} className={`pet-arena-team-member-row ${member.idx === state.you ? 'is-you' : ''}`}>
                              <span className="pet-arena-member-identity">
                                <PlayerAvatar name={member.name}/> {playerDisplayName(member.name)}
                                {member.isHost && <span className="pet-arena-host-tag">房主</span>}
                                {member.idx === state.you && <span className="pet-arena-you-tag">你</span>}
                              </span>
                              <span className="pet-arena-member-pet"><span className="pet-arena-sprite" style={{backgroundImage:'url('+spriteUrl(member.pet.id)+')'}}/>{petLabel(member.pet)}</span>
                              <span className={`pet-arena-ready-pill ${member.ready ? 'is-ready' : !member.wagerConfirmed ? 'is-warn' : ''}`}>
                                {!member.coinsEligible ? '金幣不足' : !member.wagerConfirmed ? '待確認金額' : member.ready ? '✓ 已準備' : '準備中'}
                              </span>
                            </div>
                          ))}
                          {Array.from({ length: emptyCount }).map((_, idx) => (
                            <div key={`slot-${idx}`} className="pet-arena-team-member-row is-empty">
                              <span>等待玩家加入{team.key === 'blue' ? '藍隊' : '紅隊'}…</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 🏟️ 動態對戰舞台：1v1 不顯示紅藍隊；2v2 / 3v3 顯示藍隊 vs 紅隊 */}
          {!isTeamMode ? (
            <div className={`pet-arena-stage ${hasHit ? `has-impact impact-from-${hit}` : ''} ${hasHit && state.result?.comboBoost ? 'is-combo-impact' : ''}`} key={`${state.round}:${hasHit}`}>
              {hasHit && state.result?.comboBoost && (
                <div className="pet-arena-combo-banner" role="status">
                  🔥 <PlayerAvatar name={attacker?.name}/> {attackerName} 連續答對 {state.result.streak} 題！連擊特效發動 · 攻擊力 +1（−{state.result.damage} HP）
                </div>
              )}

              <div className={`pet-arena-vs ${hasHit ? 'is-impact' : ''} ${hasHit && state.result?.comboBoost ? 'is-combo' : ''}`} aria-hidden="true">
                {hasHit ? (state.result?.comboBoost ? '🔥💥' : '💥') : isCountdown ? countdownSec : 'VS'}
              </div>

              {hasHit && (
                <div className={`pet-arena-projectile ${hit === 1 ? 'from-1' : 'from-0'} ${state.result?.comboBoost ? 'is-combo-blast' : ''}`} aria-hidden="true">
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
                const streak = fighter?.streak || 0;

                return (
                  <div className={`pet-arena-fighter fighter-${index}${action}`} key={index}>
                    <div className={`pet-arena-fighter-hud ${index === state.you ? 'is-self' : ''}`}>
                      <div className="pet-arena-hud-top">
                        <div className="pet-arena-hud-names">
                          <strong>
                            {fighter ? <><PlayerAvatar name={fighter.name}/> {playerDisplayName(fighter.name)}</> : '等待對手加入…'}
                          </strong>
                          {fighter && <small className="pet-arena-pet-subname">🐾 {petLabel(fighter.pet)}</small>}
                        </div>
                        <span className={`pet-arena-side-tag ${index === state.you ? 'is-you' : ''}`}>
                          {index === state.you ? '我方' : '對手'}
                        </span>
                      </div>
                      {fighter && (
                        <>
                          <div className="pet-arena-hp-track" role="progressbar" aria-label={`${playerDisplayName(fighter.name)} HP`} aria-valuenow={hp} aria-valuemin={0} aria-valuemax={20}>
                            <div className={`pet-arena-hp-fill ${hpTier(hp)}`} style={{ width: `${hpPct}%` }} />
                          </div>
                          <div className="pet-arena-hud-foot">
                            <span className="pet-arena-hp-num">{hp} / 20 HP</span>
                            {streak >= 4 && (
                              <span className="pet-arena-streak-pill is-overdrive">🔥⚡ {streak}連對 · 攻擊+1</span>
                            )}
                            {streak === 3 && (
                              <span className="pet-arena-streak-pill is-charged">🔥 3連對 · 下題攻擊+1</span>
                            )}
                            {streak === 2 && (
                              <span className="pet-arena-streak-pill">✨ 2連對</span>
                            )}
                            {phase === 'lobby' && (
                              !fighter.coinsEligible
                                ? <span className="pet-arena-ready-pill is-warn">⚠️ 金幣不足</span>
                                : !fighter.wagerConfirmed
                                  ? <span className="pet-arena-ready-pill is-warn">🪙 待確認金額</span>
                                  : <span className={`pet-arena-ready-pill ${fighter.ready ? 'is-ready' : ''}`}>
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
                        {streak >= 3 && (
                          <span className={`pet-arena-combo-aura ${streak >= 4 ? 'is-overdrive' : 'is-charged'}`} aria-hidden="true" />
                        )}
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
                            <span className={`pet-arena-impact ${state.result?.comboBoost ? 'is-combo-dmg' : ''}`} aria-hidden="true">
                              {state.result?.comboBoost ? `🔥💥 −${state.result.damage} HP` : `💥 −${state.result?.damage || 1} HP`}
                            </span>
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
          ) : (
            phase !== 'lobby' && <div className={`pet-arena-stage ${hasHit ? `has-impact impact-from-${state.result?.winningTeam || 'blue'}` : ''} ${hasHit && state.result?.comboBoost ? 'is-combo-impact' : ''}`} key={`${state.round}:${hasHit}`}>
              {hasHit && state.result?.comboBoost && (
                <div className="pet-arena-combo-banner" role="status">
                  🔥 <PlayerAvatar name={attacker?.name}/> {attackerName} 連續答對 {state.result.streak} 題！連擊特效發動 · 攻擊力 +1（−{state.result.damage} HP）
                </div>
              )}

              <div className={`pet-arena-vs ${hasHit ? 'is-impact' : ''} ${hasHit && state.result?.comboBoost ? 'is-combo' : ''}`} aria-hidden="true">
                {hasHit ? (state.result?.comboBoost ? '🔥💥' : '💥') : isCountdown ? countdownSec : 'VS'}
              </div>

              {hasHit && (
                <div className={`pet-arena-projectile ${state.result?.winningTeam === 'red' ? 'from-1' : 'from-0'} ${state.result?.comboBoost ? 'is-combo-blast' : ''}`} aria-hidden="true">
                  <span className="pet-arena-projectile-core" />
                  <span className="pet-arena-projectile-tail" />
                </div>
              )}

              {[
                { key: 'blue', label: '🔵 藍隊', members: bluePlayers },
                { key: 'red', label: '🔴 紅隊', members: redPlayers }
              ].map((team) => {
                const hp = state.teamHp?.[team.key] ?? 20;
                const hpPct = Math.max(0, Math.min(100, (hp / 20) * 100));
                const isAttackingTeam = hasHit && state.result?.winningTeam === team.key;
                const isTargetTeam = hasHit && state.result?.targetTeam === team.key;
                const isMyTeam = myTeam === team.key;

                return (
                  <div className={`pet-arena-team-col team-${team.key} ${isAttackingTeam ? 'is-attacking-team' : ''} ${isTargetTeam ? 'is-hit-team' : ''}`} key={team.key}>
                    <div className={`pet-arena-fighter-hud team-${team.key} ${isMyTeam ? 'is-self' : ''}`}>
                      <div className="pet-arena-hud-top">
                        <strong>{team.label}</strong>
                        <span className={`pet-arena-side-tag ${isMyTeam ? 'is-you' : ''}`}>
                          {isMyTeam ? '我方' : '敵方'}
                        </span>
                      </div>
                      <div className="pet-arena-hp-track" role="progressbar" aria-label={`${team.label} HP`} aria-valuenow={hp} aria-valuemin={0} aria-valuemax={20}>
                        <div className={`pet-arena-hp-fill ${hpTier(hp)}`} style={{ width: `${hpPct}%` }} />
                      </div>
                      <div className="pet-arena-hud-foot">
                        <span className="pet-arena-hp-num">{hp} / 20 HP</span>
                        <span className="pet-arena-team-count">{team.members.length} / {teamSize} 人</span>
                      </div>
                      {isTargetTeam && (
                        <span className={`pet-arena-impact ${state.result?.comboBoost ? 'is-combo-dmg' : ''}`} aria-hidden="true">
                          {state.result?.comboBoost ? `🔥💥 −${state.result.damage} HP` : `💥 −${state.result?.damage || 1} HP`}
                        </span>
                      )}
                    </div>

                    <div className={`pet-arena-team-roster count-${Math.max(1, team.members.length)}`}>
                      {team.members.map(fighter => {
                        const isAttacker = hasHit && hit === fighter.idx;
                        const isDefender = isTargetTeam;
                        const action = isAttacker ? ' is-attacking' : isDefender ? ' is-hit' : '';
                        const streak = fighter.streak || 0;
                        return (
                          <div key={fighter.idx} className={`pet-arena-roster-card ${fighter.idx === state.you ? 'is-you' : ''}${action}`}>
                            <div className="pet-arena-roster-names">
                              <span className="pet-arena-player-name" title={fighter.name}>
                                <PlayerAvatar name={fighter.name}/> {playerDisplayName(fighter.name)}
                                {fighter.isHost && <span className="pet-arena-host-tag">房主</span>}
                                {fighter.idx === state.you && <span className="pet-arena-you-tag">你</span>}
                              </span>
                              <span className="pet-arena-pet-subname">🐾 {petLabel(fighter.pet)}</span>
                            </div>

                            <span className="pet-arena-combatant">
                              {streak >= 3 && (
                                <span className={`pet-arena-combo-aura ${streak >= 4 ? 'is-overdrive' : 'is-charged'}`} aria-hidden="true" />
                              )}
                              {isAttacker && <span className="pet-arena-charge-aura" aria-hidden="true" />}
                              <span
                                className="pet-arena-sprite"
                                style={{
                                  backgroundImage: `url(${spriteUrl(fighter.pet.id)})`,
                                  '--face': (team.key === 'blue') === !!petRoomCatalog.find(item => item.art === fighter.pet.id)?.rightFacing ? 1 : -1
                                }}
                              />
                              {isDefender && (
                                <>
                                  <span className="pet-arena-slash" aria-hidden="true" />
                                  <span className="pet-arena-shockwave" aria-hidden="true" />
                                </>
                              )}
                            </span>

                            <div className="pet-arena-roster-badges">
                              {streak >= 4 && (
                                <span className="pet-arena-streak-pill is-overdrive">🔥⚡ {streak}連對 · 攻擊+1</span>
                              )}
                              {streak === 3 && (
                                <span className="pet-arena-streak-pill is-charged">🔥 3連對 · 下題攻擊+1</span>
                              )}
                              {streak === 2 && (
                                <span className="pet-arena-streak-pill">✨ 2連對</span>
                              )}
                              {phase === 'round' && fighter.attempted && (
                                <span className="pet-arena-ready-pill is-locked">已作答</span>
                              )}
                              {fighter.forfeited && (
                                <span className="pet-arena-ready-pill is-warn">已離場</span>
                              )}
                            </div>
                          </div>
                        );
                      })}

                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ⏱️ 回合狀態列 + 實時倒數進度條 */}
          <div className="pet-arena-round-wrap">
            <div className="pet-arena-round">
              <strong role="status" className={hasHit ? (attacker?.team === myTeam ? 'text-emerald-300' : 'text-rose-300') : ''}>
                {status}
              </strong>
              <div className="pet-arena-round-meta">
                {round > 0 && <span className="pet-arena-round-pill">第 {round} / {state.totalQuestions || 10} 題</span>}
                {clock && connected && <small title="往返連線延遲">{clock.rtt} ms</small>}
                {state.phase === 'lobby' && (
                  <button
                    type="button"
                    className={`pet-arena-btn-ready ${me?.ready ? 'is-done' : ''}`}
                    disabled={
                      !connected ||
                      !clock ||
                      !teamsBalanced ||
                      loadedPets !== sprites ||
                      pending ||
                      !me ||
                      me.ready ||
                      !me.wagerConfirmed ||
                      !myCoinsEligible ||
                      state.players.some(p => !p.coinsEligible || !p.wagerConfirmed)
                    }
                    onClick={() => send('ready')}
                  >
                    {me?.ready ? '✓ 已準備就緒' : '⚔️ 準備就緒'}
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
              {feedback?.round===state.round && feedback.correct===false && <OptionFeedback question={arenaQuestion} index={feedback.choice}/>}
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
                      disabled={!roundOpen || !connected || pending || me?.attempted || me?.forfeited || feedback?.round === state.round}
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
              <p className="pet-arena-kbd-hint">💡 鍵盤按 A–D 或 1–4 即可極速搶答 · 連續答對 3 題後，第 4 題起攻擊力 +1！</p>
              <QuestionReport key={state.round} question={arenaQuestion} mode="pvp" selectedIndex={feedback?.round===state.round?feedback.choice:null}/>
            </section>
          )}
        </>
      )}

      <dialog ref={zoom} className="pet-arena-image-dialog" aria-label="題目圖片">
        <form method="dialog"><button>關閉圖片 ×</button></form>
        {zoomImage && <img src={zoomImage} alt="放大的題目圖片" referrerPolicy="no-referrer" />}
      </dialog>
      {error && <p className="pet-arena-error" role="alert">{error}
        {!access && signedIn && <button onClick={()=>setTicketRefresh(n=>n+1)}>重試</button>}
      </p>}
    </main>
  );
}
