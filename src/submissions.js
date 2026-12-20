function useSubmissions(userName, isGuest, isOnline, toast, refetchLeaderboard, currentRunScore, setCurrentRunSubmittedAt, setDailyReward) {
  const scoreQueue = useMemo(() => {
    const key = userName && !isGuest && userName !== "訪客 (未登入)"
      ? 'bio_pending_scores:' + userName
      : null;
    let pending = [];
    if (key) {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(saved)) pending = saved;
      } catch (error) {
        console.warn('Could not load pending scores', error);
      }
    }
    return { key, pending, sending: false };
  }, [userName, isGuest]);
  const activeScoreQueue = useRef(scoreQueue);
  const [scoreQueueState, setScoreQueueState] = useState(null);
  const pendingSubmitCount = scoreQueueState?.queue === scoreQueue
    ? scoreQueueState.count
    : scoreQueue.pending.length;

  useEffect(() => {
    activeScoreQueue.current = scoreQueue;
  }, [scoreQueue]);

  const saveScoreQueue = useCallback(() => {
    if (activeScoreQueue.current === scoreQueue) {
      setScoreQueueState({ queue: scoreQueue, count: scoreQueue.pending.length });
    }
    try {
      localStorage.setItem(scoreQueue.key, JSON.stringify(scoreQueue.pending));
      return true;
    } catch (error) {
      console.warn('Could not save pending scores', error);
      return false;
    }
  }, [scoreQueue]);

  const uploadPendingScores = useCallback(async () => {
    if (!scoreQueue.key || !isOnline || scoreQueue.sending || !scoreQueue.pending.length) return;
    scoreQueue.sending = true;
    let uploaded = false;
    try {
      while (scoreQueue.pending.length && activeScoreQueue.current === scoreQueue) {
        if (!accountCredential_(userName)) break;
        const payload = scoreQueue.pending[0];
        try {
          if (payload.assignmentId != null) {
            const response = await api.submitAssignment(payload);
            const bonus = response.rewardCoins > 0
              ? `（+${response.rewardCoins} 金幣${response.rewardXP ? `、+${response.rewardXP} XP` : ''}）`
              : '';
            toast(response.duplicate ? '老師已收到這份功課' : `功課已提交${bonus}`, 'success', 3500);
          } else {
            if (!payload.submissionId) {
              payload.submissionId = crypto.randomUUID();
              saveScoreQueue();
            }
            const response = await api.submitGame(payload);
            if (payload.dailyPlan && activeScoreQueue.current === scoreQueue && currentRunScore.current === payload) {
              setDailyReward({run:payload.submissionId, status:response.dailyReward || 'unavailable'});
            }
          }
          uploaded = true;
          if (currentRunScore.current === payload) setCurrentRunSubmittedAt(Date.now());
        } catch (error) {
          if (!error.serverRejected || (payload.assignmentId != null && !/未指派|不存在|已停止|資料無效|缺少/.test(error.message))) break;
          if (payload.dailyPlan && activeScoreQueue.current === scoreQueue && currentRunScore.current === payload) {
            setDailyReward({run:payload.submissionId, status:'rejected'});
          }
          toast(`成績未獲接受：${error.message}`, "error", 5000);
        }
        scoreQueue.pending.shift();
        saveScoreQueue();
      }
    } catch (error) {
      console.warn('Could not upload pending scores', error);
    } finally {
      scoreQueue.sending = false;
      if (uploaded && activeScoreQueue.current === scoreQueue) {
        refetchLeaderboard({fresh:true});
      }
    }
  }, [scoreQueue, isOnline, userName, toast, refetchLeaderboard, saveScoreQueue, setDailyReward]);

  useEffect(() => {
    if (!isOnline || !scoreQueue.key) return;
    uploadPendingScores();
    const retry = setInterval(uploadPendingScores, 15000);
    window.addEventListener('google-authenticated', uploadPendingScores);
    return () => {
      clearInterval(retry);
      window.removeEventListener('google-authenticated', uploadPendingScores);
    };
  }, [isOnline, scoreQueue, uploadPendingScores]);


  const queueAssignment = useCallback(payload => {
    if (!scoreQueue.key || scoreQueue.pending.some(p => p.assignmentId === payload.assignmentId)) return;
    scoreQueue.pending.push(payload);
    if (!saveScoreQueue()) toast('功課未能暫存，請保持頁面開啟。','warning',5000);
    else toast('功課待同步，連線後自動重試。','info',3000);
    uploadPendingScores();
  }, [scoreQueue, saveScoreQueue, uploadPendingScores, toast]);
  return {scoreQueue, pendingSubmitCount, saveScoreQueue, uploadPendingScores, queueAssignment};
}
