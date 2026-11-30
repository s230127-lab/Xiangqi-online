(() => {
'use strict';
  const { RED, BLK, codeOf, colorOf, typeOf, opp, START, genPieceMoves, kingPos, attacked, kingAttacked, legalMoves, legalMovesForPiece, posKey, VSCORE, MATE, search, qsearch, evalBoard, searchRoot } = window.XQ_ENGINE;
  const I18N = window.XQ_I18N;
  const FILES = 'abcdefghi';
  let language = 'zh';
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  // Central translation lookup used by every screen, button, rules list and status message.
  function say(key) {
    const dict = I18N[language] || I18N.zh;
    const value = dict && dict[key];
    return value == null ? String(key) : value;
  }
  function fmtText(key, values) {
    return Object.entries(values || {}).reduce((out, [k,v]) => out.replaceAll('{' + k + '}', String(v)), say(key));
  }

  const GUIDE_STORAGE_KEY = 'xiangqi-first-play-guide-v1';
  let guideStep = 0;
  let guideCloseTimer = 0;
  function hasCompletedGuide() {
    try { return localStorage.getItem(GUIDE_STORAGE_KEY) === 'done'; } catch (e) { return false; }
  }
  function renderGuide() {
    const steps = (I18N[language] || I18N.zh).guideSteps || [];
    if (!steps.length || !$('playGuide')) return;
    guideStep = Math.max(0, Math.min(guideStep, steps.length - 1));
    $('guideProgress').textContent = fmtText('guideProgress', {current:guideStep + 1,total:steps.length});
    $('guideTitle').textContent = steps[guideStep].title;
    $('guideText').textContent = steps[guideStep].text;
    const guideDialog = $('playGuide').querySelector('.guide-dialog');
    if (guideDialog) {
      guideDialog.classList.remove('guide-step-change');
      void guideDialog.offsetWidth;
      guideDialog.classList.add('guide-step-change');
    }
    $('guidePrev').textContent = say('guidePrevious');
    $('guidePrev').disabled = guideStep === 0;
    $('guideNext').textContent = guideStep === steps.length - 1 ? say('guideFinish') : say('guideNext');
    $('guideSkip').textContent = say('guideSkip');
    $('guideClose').setAttribute('aria-label', say('guideClose'));
  }
  function openGuide() {
    clearTimeout(guideCloseTimer);
    const guide = $('playGuide');
    guide.classList.remove('guide-closing');
    guide.hidden = false;
    guide.setAttribute('aria-hidden','false');
    guideStep = 0;
    renderGuide();
    $('guideNext').focus();
  }
  function closeGuide() {
    const guide = $('playGuide');
    if (guide.hidden || guide.classList.contains('guide-closing')) return;
    clearTimeout(guideCloseTimer);
    guide.classList.add('guide-closing');
    guide.setAttribute('aria-hidden','true');
    try { localStorage.setItem(GUIDE_STORAGE_KEY, 'done'); } catch (e) {}
    if ($('guideBtn')) $('guideBtn').focus();
    guideCloseTimer = setTimeout(() => {
      guide.hidden = true;
      guide.classList.remove('guide-closing');
      guideCloseTimer = 0;
    }, reduceMotion() ? 0 : 230);
  }

  function applyLanguage(next, refresh = true) {
    language = next === 'en' ? 'en' : 'zh';
    try { localStorage.setItem('xiangqi-language', language); } catch (e) {}
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-Hant';
    ['langSelect','gameLang'].forEach(id => { if ($(id)) $(id).value = language; });
    const labels = {
      launchBtn:'launch',rulesStart:'play',rulesBack:'back',guideBtn:'guideButton',
      homeBtn:'home',timerToggle:'timerStop',
      rulesTitle:'rulesTitle',rulesIntro:'rulesIntro',
      menu:'menu',new:'newGame',undo:'undo',resign:'resign',
      endHomeBtn:'endHome',endNewGameBtn:'endNewGame',autoRestartLabel:'autoRestart',
      analyzePositionBtn:'analyzePosition',analyzeFullGameBtn:'analyzeFullGame',
      stopFullGameBtn:'stopAnalysis',clearAnalysisBtn:'clearAnalysis',
      aiAnalysisTitle:'aiAnalysisTitle',aiAnalysisHint:'aiAnalysisHint',aiAnalysisDisclaimer:'analysisDisclaimer',
      analysisChartLabel:'analysisGameTitle',analysisTreeHint:'analysisTreeHint'
    };
    for (const [id,key] of Object.entries(labels)) if ($(id)) $(id).textContent = say(key);
    updateTimerButton();
    if ($('analysisDepthLabel')) $('analysisDepthLabel').textContent = say('analysisDepthLabel');
    if ($('analysisDepth')) {
      const depthLabels = ['analysisDepth2','analysisDepth3','analysisDepth4','analysisDepth5'];
      depthLabels.forEach((key,i) => { if ($('analysisDepth').options[i]) $('analysisDepth').options[i].text = say(key); });
    }
    $('welcomeTitle').textContent = say('homeTitle');
    $('welcomeSubtitle').textContent = say('welcomeSubtitle');
    if ($('gameTimerLabel')) $('gameTimerLabel').textContent = say('timerLabel');
    const modeOpts = $('mode').options;
    [say('modeBot'),say('modeTwo'),say('modeFace')].forEach((v,i)=>modeOpts[i].text=v);
    const levelOpts = $('level').options;
    ['level1','level2','level3','level4'].forEach((k,i)=>levelOpts[i].text=say(k));
    $('color').options[0].text = say('youRed');
    $('color').options[1].text = say('youBlack');
    $('sR').querySelector('b').textContent = say('red');
    $('sB').querySelector('b').textContent = say('black');
    $('faceTop').querySelector('.fp-name').textContent = say('black');
    $('faceBottom').querySelector('.fp-name').textContent = say('red');
    const detailsEl = document.querySelector('details');
    const detailsSummary = document.querySelector('details summary');
    if (detailsSummary) detailsSummary.textContent = say('detailTitle');
    if (detailsEl) detailsEl.querySelectorAll('p').forEach((p,i)=>p.textContent=I18N[language].details[i] || '');
    const list = $('rulesList'); list.replaceChildren();
    I18N[language].rules.forEach(item => { const li=document.createElement('li'); li.textContent=item; list.appendChild(li); });
    if ($('rulesReadButton')) $('rulesReadButton').textContent = say('rulesReadText');
    if ($('rulesStart')) $('rulesStart').textContent = say('rulesStart');
    if ($('playGuide') && !$('playGuide').hidden) renderGuide();
    if (typeof renderAIAnalysis === 'function') renderAIAnalysis();
    if (lastResultBuilder) {
      resultHTML = lastResultBuilder();
      const r = $('result');
      r.innerHTML = resultHTML;
      r.classList.toggle('show', !!resultHTML);
    }
    if (refresh && board) update();
    // Re-render a visible end screen so its title, summary and chart follow the new language.
    if (refresh && document.body.classList.contains('show-game-end') && lastEndData) showGameEnd(lastEndData);
  }

  /* ================= game state ================= */
  let board, turn, caps, capsV, prevBoard, lastMove, phase, history;
  let seenList = [], seenCounts = new Map(), moveLog = [];
  let mode = 'bot', level = 3, human = RED, busy = false, token = 0, resultHTML = '';
  let lastEndData = null, lastResultBuilder = null;
  let endScoreChart = null;
  let selected = null, legalTargets = [];
  let gameStartedAt = 0, gameEndedAt = null;
  let gameElapsedBeforeTick = 0, gameTickStartedAt = null;
  let manualTimerPaused = false, analysisTimerPaused = false;
  let deferredBotMove = null;

  function elapsedGameMs() {
    if (!gameStartedAt) return 0;
    return Math.max(0, gameElapsedBeforeTick +
      (gameTickStartedAt == null ? 0 : performance.now() - gameTickStartedAt));
  }
  function pauseClockTick() {
    if (gameTickStartedAt == null) return;
    gameElapsedBeforeTick += Math.max(0, performance.now() - gameTickStartedAt);
    gameTickStartedAt = null;
  }
  function resumeClockTick() {
    if (!gameStartedAt || gameEndedAt != null || manualTimerPaused || analysisTimerPaused) return;
    if (gameTickStartedAt == null) gameTickStartedAt = performance.now();
  }
  function pauseTimerForAnalysis() {
    analysisTimerPaused = true;
    pauseClockTick();
    updateGameTimer();
  }
  function resumeTimerAfterAnalysis() {
    analysisTimerPaused = false;
    resumeClockTick();
    updateGameTimer();
  }
  function stopGameTimer() {
    if (gameEndedAt == null) {
      pauseClockTick();
      gameEndedAt = performance.now();
    }
    updateGameTimer();
  }
  function toggleGameTimer() {
    if (gameEndedAt != null || analysisTimerPaused || (busy && phase === 'play' && false)) return;
    manualTimerPaused = !manualTimerPaused;
    if (manualTimerPaused) pauseClockTick(); else resumeClockTick();
    update();
    if (!manualTimerPaused) {
      if (deferredBotMove && deferredBotMove.tok === token) {
        const pending = deferredBotMove;
        deferredBotMove = null;
        finishBot(pending.tok, pending.move);
      } else if (mode === 'bot' && phase === 'play' && turn === botColor() && !busy) {
        maybeBot();
      }
    }
  }
  function updateTimerButton() {
    const button = $('timerToggle');
    if (!button) return;
    button.textContent = analysisTimerPaused ? say('timerAnalysis')
      : manualTimerPaused ? say('timerResume') : say('timerStop');
    button.disabled = gameEndedAt != null || analysisTimerPaused;
    button.setAttribute('aria-pressed', String(manualTimerPaused || analysisTimerPaused));
    button.title = button.textContent;
  }
  function formatDuration(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
    return h ? [h, String(m).padStart(2,'0'), String(sec).padStart(2,'0')].join(':')
      : String(m).padStart(2,'0') + ':' + String(sec).padStart(2,'0');
  }
  function updateGameTimer() {
    const el = $('gameTimer');
    if (el) el.textContent = formatDuration(elapsedGameMs());
    updateTimerButton();
  }
  setInterval(updateGameTimer, 500);
  /* ================= game flow ================= */
  function readSettings() {
    mode = $('mode').value;
    level = +$('level').value;
    human = +$('color').value;
    $('level').style.display = $('color').style.display = mode === 'bot' ? '' : 'none';
    document.body.classList.toggle('face-on', mode === 'face');
    $('menu').style.display = mode === 'face' ? '' : 'none';
  }

  function addSeen(key) {
    seenList.push(key);
    seenCounts.set(key, (seenCounts.get(key) || 0) + 1);
  }
  function rollSeen(len) {
    while (seenList.length > len) {
      const k = seenList.pop();
      const n = (seenCounts.get(k) || 1) - 1;
      if (n <= 0) seenCounts.delete(k); else seenCounts.set(k, n);
    }
  }
  function repetitionDraw() {
    return (seenCounts.get(posKey(board) + ':' + turn) || 0) >= 3;
  }

  function init() {
    if (manualTimerPaused && gameStartedAt && gameEndedAt == null) return;
    document.body.classList.remove('show-game-end');
    destroyEndChart();
    $('endRestartNote').textContent = '';
    clearRestart();
    stopFx();
    clearStoneAnimations();
    clearAIAnalysis();
    token++;
    busy = false;
    readSettings();
    gameStartedAt = performance.now();
    gameEndedAt = null;
    gameElapsedBeforeTick = 0;
    gameTickStartedAt = gameStartedAt;
    manualTimerPaused = false;
    analysisTimerPaused = false;
    deferredBotMove = null;
    updateGameTimer();
    board = START.slice();
    prevBoard = null;
    seenList = []; seenCounts = new Map(); moveLog = [];
    addSeen(posKey(board) + ':' + RED);
    turn = RED;
    caps = { 1: 0, 2: 0 };
    capsV = { 1: 0, 2: 0 };
    lastMove = null;
    phase = 'play';
    history = [];
    selected = null; legalTargets = [];
    $('result').classList.remove('show'); resultHTML = ''; lastResultBuilder = null; lastEndData = null;
    resize();
    update();
    maybeBot();
  }

  function snapshot() {
    history.push({
      board: board.slice(), prevBoard: prevBoard && prevBoard.slice(), turn,
      caps: { ...caps }, capsV: { ...capsV }, lastMove,
      seenLen: seenList.length, movesLen: moveLog.length
    });
  }

  function play(from, to) {
    if (manualTimerPaused || phase !== 'play') return;
    clearAIAnalysis();
    const mover = board[from], cap = board[to];
    if (!mover || colorOf(mover) !== turn) return;
    snapshot();
    prevBoard = board.slice();
    const previousBoard = prevBoard;
    board[to] = mover; board[from] = 0;
    if (cap) { caps[turn]++; capsV[turn] += VSCORE[cap % 10]; }
    lastMove = [from, to];
    moveLog.push({ c: turn, from, to });
    turn = opp(turn);
    addSeen(posKey(board) + ':' + turn);
    animateBoardDiff(previousBoard, board, { from, to }, cap ? [to] : []);
    if (repetitionDraw()) {
      endDraw();
      update();
      return;
    }
    if (!legalMoves(board, turn).length) {
      endByMate();
    }
    update();
    maybeBot();
  }

  function endByMate() {
    phase = 'done';
    const winner = opp(turn);
    const byMate = kingAttacked(board, turn);
    stopGameTimer();
    const builder = () => {
      if (byMate) return '<b>' + (winner === RED ? say('resultMateRed') : say('resultMateBlack')) + '</b>';
      return '<b>' + (winner === RED ? say('resultStuckRed') : say('resultStuckBlack')) + '</b>';
    };
    lastResultBuilder = builder;
    showResult(builder);
    celebrate(winner, byMate ? say('mateReasonCheck') : say('mateReasonStuck'));
    showGameEnd({ type: 'mate', winner, byMate, capR: capsV[RED], capB: capsV[BLK], moves: moveLog.length });
    scheduleRestart();
  }

  function endDraw() {
    phase = 'done';
    stopGameTimer();
    const builder = () => '<b>' + say('resultDraw') + '</b>' + say('drawRep');
    lastResultBuilder = builder;
    showResult(builder);
    celebrate(0, '');
    showGameEnd({ type: 'draw' });
    scheduleRestart();
  }

  function undo() {
    if (manualTimerPaused || busy || aiAnalysisBusy || !history.length) return;
    clearAIAnalysis();
    clearRestart();
    stopFx();
    const previousBoard = board.slice();
    do {
      const h = history.pop();
      board = h.board; prevBoard = h.prevBoard; turn = h.turn;
      caps = h.caps; capsV = h.capsV; lastMove = h.lastMove;
      rollSeen(h.seenLen);
      moveLog.length = h.movesLen;
    } while (mode === 'bot' && turn !== human && history.length);
    phase = 'play';
    selected = null; legalTargets = [];
    $('result').classList.remove('show'); resultHTML = ''; lastResultBuilder = null; lastEndData = null;
    animateBoardDiff(previousBoard, board, null, []);
    update();
    maybeBot();
  }

  function resign(loser) {
    if (manualTimerPaused || phase === 'done') return;
    clearAIAnalysis();
    token++; busy = false;
    phase = 'done';
    stopGameTimer();
    const w = opp(loser);
    const builder = () => w === RED ? say('redResigned') : say('blackResigned');
    lastResultBuilder = builder;
    showResult(builder);
    celebrate(w, say('resigned'));
    showGameEnd({ type: 'resign', winner: w, loser });
    scheduleRestart();
    update();
  }

  /* ================= bot ================= */
  function pickBotMove(res, lvl) {
    const list = res.scored && res.scored.length ? res.scored : [{ mv: res.best, v: res.score }];
    if (lvl === 2) {
      let bs = -1e18, bm = list[0].mv;
      for (const s of list.slice(0, 10)) {
        const v = s.v + (Math.random() * 100 - 50);
        if (v > bs) { bs = v; bm = s.mv; }
      }
      return bm;
    }
    if (lvl === 3) {
      let bs = -1e18, bm = list[0].mv;
      for (const s of list.slice(0, 8)) {
        const v = s.v + (Math.random() * 44 - 22);
        if (v > bs) { bs = v; bm = s.mv; }
      }
      return bm;
    }
    return res.best;
  }

  function maybeBot() {
    if (manualTimerPaused || mode !== 'bot' || phase !== 'play' || turn !== botColor() || busy) return;
    busy = true;
    update();
    const tok = token;
    setTimeout(() => {
      if (tok !== token) return;
      if (manualTimerPaused) { busy = false; update(); return; }
      botTurn(tok);
    }, 250);
  }

  function finishBot(tok, mv) {
    if (tok !== token) return;
    busy = false;
    if (manualTimerPaused) {
      deferredBotMove = { tok, move: mv };
      update();
      return;
    }
    if (mv) play(mv.from, mv.to);
  }

  async function botTurn(tok) {
    if (manualTimerPaused) { busy = false; update(); return; }
    const c = botColor();
    const lv = level;
    if (lv === 1) {
      const ms = legalMoves(board, c);
      if (!ms.length) return finishBot(tok, null);
      return finishBot(tok, ms[(Math.random() * ms.length) | 0]);
    }
    const cfg = lv === 2 ? { maxDepth: 2, budgetMs: 600 }
      : lv === 3 ? { maxDepth: 3, budgetMs: 900 }
      : { maxDepth: 5, budgetMs: 2600 };
    try {
      const res = await searchRoot(board, c, { ...cfg, cancelled: () => tok !== token || manualTimerPaused });
      if (tok !== token) return;
      if (!res) return finishBot(tok, null);
      finishBot(tok, pickBotMove(res, lv));
    } catch (e) {
      console.warn('Bot search failed, playing a random legal move', e);
      if (tok !== token) return;
      const ms = legalMoves(board, c);
      finishBot(tok, ms.length ? ms[(Math.random() * ms.length) | 0] : null);
    }
  }

  const botColor = () => opp(human);

  /* ================= auto restart ================= */
  let restartTimer = 0, restartLeft = null;
  function clearRestart() {
    clearInterval(restartTimer);
    restartTimer = 0; restartLeft = null;
  }
  function scheduleRestart() {
    clearRestart();
    if (!$('autoRestart').checked) {
      $('endRestartNote').textContent = '';
      return;
    }
    const end = performance.now() + 9000;
    if (document.body.classList.contains('show-game-end'))
      $('endRestartNote').textContent = fmtText('endAutoRestart', { n: 9 });
    restartTimer = setInterval(() => {
      const left = Math.ceil((end - performance.now()) / 1000);
      if (left <= 0) { clearRestart(); init(); return; }
      if (document.body.classList.contains('show-game-end'))
        $('endRestartNote').textContent = fmtText('endAutoRestart', { n: left });
      const v = left <= 5 ? left : null;
      if (v !== restartLeft) { restartLeft = v; update(); }
    }, 250);
  }
  const restartNote = () => (restartLeft != null ? fmtText('waitRestart', { n: restartLeft }) : '');

  /* ================= win animation ================= */
  let fxTimer = 0, fxRaf = 0, fxId = 0;
  const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function stopFx() {
    fxId++;
    clearTimeout(fxTimer);
    if (window.cancelAnimationFrame) window.cancelAnimationFrame(fxRaf);
    $('fx').classList.remove('show');
    const c = $('fxc');
    if (c.width) c.getContext('2d').clearRect(0, 0, c.width, c.height);
  }

  function celebrate(winner, sub) {
    stopFx();
    const botWin = mode === 'bot' && winner === botColor();
    const title = winner === 0 ? say('resultDraw')
      : mode === 'bot' ? (winner === human ? say('youWin') : say('compWin'))
      : (winner === RED ? say('redWin') : say('blackWin'));
    $('bT1').textContent = $('bT2').textContent = title;
    $('bS1').textContent = $('bS2').textContent = sub || '';
    $('fx').classList.add('show');
    const myId = fxId;
    const click = () => stopFx();
    document.querySelectorAll && document.querySelectorAll('#fx .banner').forEach(b => (b.onclick = click));
    if (winner === 0 || reduceMotion()) { fxTimer = setTimeout(stopFx, 4500); return; }

    const w = window.innerWidth || 800, h = window.innerHeight || 600;
    const dpr = window.devicePixelRatio || 1;
    const c = $('fxc');
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pal = ['#e6b84a', '#d94f4f', '#4fa38a', '#4a78c9', '#f2efe6', '#b06ad8'];
    const parts = [];
    const t0 = performance.now();
    const DUR = 6800;
    let launches = 0, nextLaunch = 250, finale = false;
    const raf = window.requestAnimationFrame || (f => setTimeout(() => f(performance.now()), 16));

    function addConfetti(n) {
      for (let i = 0; i < n; i++) parts.push({
        k: 'c', x: Math.random() * w, y: -20 - Math.random() * 60,
        vx: (Math.random() - .5) * 1.6, vy: 2 + Math.random() * 3,
        r: Math.random() * 6.28, vr: (Math.random() - .5) * .3,
        s: 6 + Math.random() * 7, col: pal[(Math.random() * pal.length) | 0]
      });
    }
    function addPiece() {
      const r = 10 + Math.random() * 10;
      parts.push({ k: 's', x: r + Math.random() * (w - 2 * r), y: -r, vx: (Math.random() - .5) * 1.2, vy: 1 + Math.random() * 2, r, col: winner });
    }
    function launch(col, sx) {
      const x = sx !== undefined ? sx : w * (0.12 + 0.76 * Math.random());
      const ty = h * (0.12 + 0.3 * Math.random());
      parts.push({ k: 'r', x, y: h + 6, vx: (Math.random() - .5) * .8, vy: -Math.sqrt(2 * .12 * (h - ty)), col: col || pal[(Math.random() * pal.length) | 0], tr: [] });
    }
    function spark(x, y, a, sp, col, decay, grav) {
      parts.push({ k: 'f', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: decay || .014, grav: grav === undefined ? .05 : grav, col, tr: [] });
    }
    function explode(x, y, col) {
      const type = (Math.random() * 4) | 0;
      const col2 = pal[(Math.random() * pal.length) | 0];
      if (type === 0) {
        for (let i = 0; i < 70; i++) spark(x, y, Math.random() * 6.283, 1.2 + Math.random() * 3.6, col);
      } else if (type === 1) {
        const n = 44, r0 = Math.random() * 6.283;
        for (let i = 0; i < n; i++) spark(x, y, r0 + i / n * 6.283, 3.4, col, .016);
      } else if (type === 2) {
        for (let i = 0; i < 36; i++) spark(x, y, i / 36 * 6.283, 2.2, col, .016);
        for (let i = 0; i < 36; i++) spark(x, y, i / 36 * 6.283 + .09, 4.2, col2, .016);
      } else {
        for (let i = 0; i < 60; i++) spark(x, y, Math.random() * 6.283, 1 + Math.random() * 3.2, '#f0c24a', .0075, .075);
      }
    }

    function frame(now) {
      if (myId !== fxId) return;
      const el = now - t0;
      g.clearRect(0, 0, w, h);
      if (botWin) {
        if (el < 2800 && Math.random() < .55) addPiece();
        if (launches < 3 && el > nextLaunch) { launch(pal[(Math.random() * 2) | 0 ? 0 : 4]); launches++; nextLaunch = el + 800; }
      } else {
        if (el < 2800) addConfetti(2);
        if (launches < 9 && el > nextLaunch) { launch(); launches++; nextLaunch = el + 380 + Math.random() * 160; }
        if (!finale && el > 3900) { finale = true; [.2, .5, .8].forEach((f, i) => launch(pal[i * 2], w * f)); }
      }
      const fade = Math.min(1, (DUR - el) / 800);
      g.globalAlpha = Math.max(0, fade);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        if (p.k === 'c') {
          p.x += p.vx + Math.sin(p.y / 28) * .8; p.y += p.vy; p.r += p.vr;
          if (p.y > h + 30) { parts.splice(i, 1); continue; }
          g.save(); g.translate(p.x, p.y); g.rotate(p.r);
          g.fillStyle = p.col; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
        } else if (p.k === 's') {
          p.vy += .09; p.x += p.vx; p.y += p.vy;
          if (p.y > h - p.r) { p.y = h - p.r; p.vy *= -.45; if (Math.abs(p.vy) < 1) p.vy = 0; p.vx *= .8; }
          const gr = g.createRadialGradient(p.x - p.r * .3, p.y - p.r * .35, p.r * .1, p.x, p.y, p.r);
          gr.addColorStop(0, '#f4dcbb'); gr.addColorStop(1, '#d9a967');
          g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fillStyle = gr; g.fill();
          g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.stroke();
          g.fillStyle = p.col === RED ? '#b33127' : '#23262b';
          g.font = 'bold ' + Math.round(p.r * 1.15) + 'px "Noto Serif TC", serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(p.col === RED ? '帥' : '將', p.x, p.y + p.r * 0.06);
        } else if (p.k === 'r') {
          p.tr.push(p.x, p.y); if (p.tr.length > 14) p.tr.splice(0, 2);
          p.x += p.vx; p.y += p.vy; p.vy += .12;
          g.save(); g.globalCompositeOperation = 'lighter'; g.lineWidth = 2; g.lineCap = 'round';
          for (let t = 2; t < p.tr.length; t += 2) {
            g.globalAlpha = Math.max(0, fade) * (t / p.tr.length) * .8;
            g.strokeStyle = p.col; g.beginPath(); g.moveTo(p.tr[t - 2], p.tr[t - 1]); g.lineTo(p.tr[t], p.tr[t + 1]); g.stroke();
          }
          g.restore();
          g.globalAlpha = Math.max(0, fade);
          if (p.vy >= -.6) { explode(p.x, p.y, p.col); parts.splice(i, 1); continue; }
        } else {
          p.tr.push(p.x, p.y); if (p.tr.length > 8) p.tr.splice(0, 2);
          p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= .985; p.vy *= .995; p.life -= p.decay;
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          const tw = .65 + .35 * Math.random();
          g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
          g.strokeStyle = p.col; g.lineWidth = 1.6;
          for (let t = 2; t < p.tr.length; t += 2) {
            g.globalAlpha = Math.max(0, fade) * p.life * (t / p.tr.length) * .5;
            g.beginPath(); g.moveTo(p.tr[t - 2], p.tr[t - 1]); g.lineTo(p.tr[t], p.tr[t + 1]); g.stroke();
          }
          g.globalAlpha = Math.max(0, fade) * p.life * .22 * tw;
          g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, 5, 0, 7); g.fill();
          g.globalAlpha = Math.max(0, fade) * p.life * tw;
          g.beginPath(); g.arc(p.x, p.y, 2, 0, 7); g.fill();
          g.restore();
          g.globalAlpha = Math.max(0, fade);
        }
      }
      g.globalAlpha = 1;
      if (el < DUR) fxRaf = raf(frame); else stopFx();
    }
    fxRaf = raf(frame);
  }

  /* ================= AI analysis (built-in engine) ================= */
  let aiAnalysisResult = null, aiAnalysisBusy = false, aiAnalysisSequence = 0;
  let aiAnalysisMarks = [], aiAnalysisSelected = -1;
  let fullGameBusy = false, fullGameSequence = 0, fullGameResults = [], selectedFullGameIndex = -1;

  const winrateFromEval = ev => 1 / (1 + Math.pow(10, -ev / 400));
  const moveLabel = mv => FILES[mv.from % 9] + (9 - ((mv.from / 9) | 0)) + '-' + FILES[mv.to % 9] + (9 - ((mv.to / 9) | 0));
  const pvLabel = pv => (pv || []).map(k => moveLabel({ from: (k / 90) | 0, to: k % 90 })).join(' ');
  const keyToMv = k => ({ from: (k / 90) | 0, to: k % 90 });

  function analysisPositionKey() {
    return posKey(board) + ':' + turn + ':' + moveLog.length;
  }

  function renderAIAnalysis() {
    const liveButton = $('analyzePositionBtn');
    const fullButton = $('analyzeFullGameBtn');
    const stopButton = $('stopFullGameBtn');
    const clearButton = $('clearAnalysisBtn');
    if (!liveButton || !fullButton || !stopButton || !clearButton) return;
    liveButton.disabled = aiAnalysisBusy || fullGameBusy || busy || phase !== 'play';
    fullButton.disabled = aiAnalysisBusy || fullGameBusy || busy || !moveLog.length;
    stopButton.hidden = !fullGameBusy;
    clearButton.disabled = fullGameBusy || (!aiAnalysisBusy && !aiAnalysisResult && !aiAnalysisMarks.length && !fullGameResults.length);
    clearButton.textContent = aiAnalysisBusy ? say('stopAnalysis') : say('clearAnalysis');
    $('analysisDepth').disabled = aiAnalysisBusy || fullGameBusy;
    ['mode','level','color','new'].forEach(id => { if ($(id)) $(id).disabled = aiAnalysisBusy || fullGameBusy; });
    liveButton.textContent = aiAnalysisBusy ? say('analysisLoading') : say('analyzePosition');
    const summary = $('aiAnalysisSummary');
    const list = $('aiAnalysisMoves');
    list.replaceChildren();

    if (aiAnalysisBusy) {
      summary.textContent = say('analysisLoading');
    } else if (!aiAnalysisResult) {
      summary.textContent = say('analysisEmpty');
    } else if (aiAnalysisResult.error) {
      summary.textContent = say('analysisFailed') + aiAnalysisResult.error;
    } else {
      const result = aiAnalysisResult;
      summary.textContent = say('analysisRedWinRate') + '：' + (result.redWinRate * 100).toFixed(1) + '%' +
        '　·　' + say('analysisMaterialLead') + '：' + (result.evalRed >= 0 ? '+' : '') + (result.evalRed / 100).toFixed(2);
      result.moves.slice(0, 8).forEach((move, index) => {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.analysisIndex = String(index);
        button.setAttribute('aria-pressed', String(aiAnalysisSelected === index));
        const head = document.createElement('span');
        head.className = 'analysis-move-head';
        const label = document.createElement('strong');
        label.textContent = moveLabel(move);
        const detail = document.createElement('span');
        detail.textContent = say('analysisRedWinRate') + ' ' + (move.redWinRate * 100).toFixed(1) + '%';
        head.append(label, detail);
        const pv = document.createElement('span');
        pv.className = 'analysis-pv';
        pv.textContent = say('analysisPVLabel') + '：' + pvLabel(move.pv);
        button.append(head, pv);
        li.appendChild(button);
        list.appendChild(li);
      });
      $('aiAnalysisProgress').textContent = result.nodes + ' ' + say('analysisNodes') +
        ' · ' + fmtText('analysisFullProgress', { current: 1, total: 1, depth: result.depth, nodes: result.nodes });
    }

    $('analysisChartWrap').hidden = !fullGameResults.length;
    renderGameAnalysisList();
    drawAnalysisChart();
  }

  function clearAIAnalysis() {
    if (analysisTimerPaused) resumeTimerAfterAnalysis();
    aiAnalysisSequence++;
    fullGameSequence++;
    aiAnalysisResult = null;
    aiAnalysisBusy = false;
    fullGameBusy = false;
    fullGameResults = [];
    selectedFullGameIndex = -1;
    aiAnalysisMarks = [];
    aiAnalysisSelected = -1;
    $('aiAnalysisProgress').textContent = '';
    renderAIAnalysis();
    draw();
  }

  async function analyzeCurrentPosition() {
    if (aiAnalysisBusy || fullGameBusy || busy || phase !== 'play') return;
    const seq = ++aiAnalysisSequence;
    const key = analysisPositionKey();
    aiAnalysisBusy = true;
    pauseTimerForAnalysis();
    aiAnalysisResult = null;
    aiAnalysisMarks = [];
    aiAnalysisSelected = -1;
    renderAIAnalysis();
    update();
    try {
      const depth = Number($('analysisDepth').value) || 3;
      const res = await searchRoot(board, turn, {
        maxDepth: depth, budgetMs: 500 + depth * 600,
        cancelled: () => seq !== aiAnalysisSequence || key !== analysisPositionKey(),
        onProgress: p => {
          if (seq !== aiAnalysisSequence) return;
          $('aiAnalysisProgress').textContent = say('analysisProgress') + '：' +
            fmtText('analysisFullProgress', { current: 1, total: 1, depth: p.depth, nodes: p.nodes });
        }
      });
      if (seq !== aiAnalysisSequence || key !== analysisPositionKey()) return;
      if (!res) {
        aiAnalysisResult = { key, error: say('analysisNoMoves'), moves: [], evalRed: 0, redWinRate: .5, nodes: 0, depth };
      } else {
        const moves = res.scored.slice(0, 8).map(s => {
          const evalRed = turn === RED ? s.v : -s.v;
          return { from: s.mv.from, to: s.mv.to, pv: s.pv || [s.mv.from * 90 + s.mv.to], evalRed, redWinRate: winrateFromEval(evalRed) };
        });
        aiAnalysisResult = { key, moves, evalRed: res.evalRed, redWinRate: winrateFromEval(res.evalRed), nodes: res.nodes, depth };
        aiAnalysisMarks = res.scored.slice(0, 5).map(s => ({ from: s.mv.from, to: s.mv.to }));
        aiAnalysisSelected = 0;
      }
    } catch (error) {
      if (seq === aiAnalysisSequence) aiAnalysisResult = {
        key, error: error && error.message ? error.message : String(error), moves: [], evalRed: 0, redWinRate: .5, nodes: 0, depth: 0
      };
    } finally {
      if (seq === aiAnalysisSequence) {
        aiAnalysisBusy = false;
        resumeTimerAfterAnalysis();
        renderAIAnalysis();
        update();
        draw();
      }
    }
  }

  function buildFullGamePositions() {
    const positions = [];
    let bd = START.slice(), c = RED;
    for (let i = 0; i < moveLog.length; i++) {
      const move = moveLog[i];
      positions.push({ board: bd.slice(), turn: c, playedMove: move, moveIndex: i });
      if (move.c !== c) throw new Error(language === 'en' ? 'The move list has inconsistent colours.' : '棋譜中的棋色順序不一致。');
      bd = bd.slice();
      bd[move.to] = bd[move.from];
      bd[move.from] = 0;
      c = opp(c);
    }
    if (posKey(bd) !== posKey(board)) {
      throw new Error(language === 'en' ? 'Replaying the game does not match the current board. Start a new game and try again.' : '棋譜重播後與目前棋盤不一致，請重新開始對局後再試。');
    }
    return positions;
  }

  function classifyMoveLoss(loss) {
    if (loss < 2) return 'analysisGood';
    if (loss < 5) return 'analysisInaccuracy';
    if (loss < 10) return 'analysisMistake';
    return 'analysisBlunder';
  }

  async function analyzeFullGame() {
    if (aiAnalysisBusy || fullGameBusy || busy || !moveLog.length) return;
    let positions;
    try { positions = buildFullGamePositions(); }
    catch (error) {
      $('aiAnalysisProgress').textContent = error.message || String(error);
      return;
    }
    if (!positions.length) {
      $('aiAnalysisProgress').textContent = say('analysisNoMoves');
      return;
    }
    const seq = ++fullGameSequence;
    fullGameBusy = true;
    fullGameResults = [];
    selectedFullGameIndex = -1;
    aiAnalysisResult = null;
    aiAnalysisMarks = [];
    renderAIAnalysis();
    update();
    const depth = Number($('analysisDepth').value) || 3;
    let completed = 0;
    try {
      for (let i = 0; i < positions.length; i++) {
        if (seq !== fullGameSequence) break;
        const position = positions[i];
        const res = await searchRoot(position.board, position.turn, {
          maxDepth: depth, budgetMs: 300 + depth * 350,
          cancelled: () => seq !== fullGameSequence,
          onProgress: p => {
            if (seq !== fullGameSequence) return;
            $('aiAnalysisProgress').textContent = fmtText('analysisFullProgress', {
              current: i + 1, total: positions.length, depth: p.depth, nodes: p.nodes
            });
          }
        });
        if (seq !== fullGameSequence) break;
        const best = res && res.scored && res.scored[0] ? res.scored[0] : null;
        const played = res && res.scored
          ? res.scored.find(s => s.mv.from === position.playedMove.from && s.mv.to === position.playedMove.to)
          : null;
        let loss = 0;
        if (best && played) {
          const wrBest = position.turn === RED ? winrateFromEval(best.v) : 1 - winrateFromEval(best.v);
          const wrPlayed = position.turn === RED ? winrateFromEval(played.v) : 1 - winrateFromEval(played.v);
          loss = Math.max(0, (wrBest - wrPlayed) * 100);
        }
        fullGameResults.push({
          moveNumber: i + 1, color: position.turn, playedMove: position.playedMove,
          bestMove: best ? best.mv : null, loss,
          categoryKey: classifyMoveLoss(loss),
          wrRed: res ? winrateFromEval(res.evalRed) : .5
        });
        completed++;
        selectedFullGameIndex = i;
        renderAIAnalysis();
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (seq === fullGameSequence) {
        $('aiAnalysisProgress').textContent = completed === positions.length
          ? fmtText('analysisFullDone', { count: completed })
          : fmtText('analysisFullStopped', { count: completed });
      }
    } catch (error) {
      if (seq === fullGameSequence) {
        $('aiAnalysisProgress').textContent = say('analysisFailed') + (error && error.message ? error.message : String(error));
      }
    } finally {
      if (seq === fullGameSequence) {
        fullGameBusy = false;
        renderAIAnalysis();
        update();
      }
    }
  }

  function stopFullGameAnalysis() {
    if (!fullGameBusy) return;
    const completed = fullGameResults.length;
    fullGameSequence++;
    fullGameBusy = false;
    $('aiAnalysisProgress').textContent = fmtText('analysisFullStopped', { count: completed });
    renderAIAnalysis();
    update();
  }

  function renderGameAnalysisList() {
    const list = $('gameAnalysisMoves');
    list.replaceChildren();
    fullGameResults.forEach((item, index) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.gameAnalysisIndex = String(index);
      button.setAttribute('aria-pressed', String(selectedFullGameIndex === index));
      const player = item.color === RED ? say('red') : say('black');
      const played = moveLabel(item.playedMove);
      const best = item.bestMove == null ? '—' : moveLabel(item.bestMove);
      button.textContent = fmtText('analysisMove', { n: item.moveNumber }) + ' · ' + player + ' ' + played +
        ' → ' + best + ' · ' + item.loss.toFixed(1) + 'pp · ' + say(item.categoryKey);
      li.appendChild(button);
      list.appendChild(li);
    });
  }

  function drawAnalysisChart() {
    const canvas = $('analysisChart');
    if (!canvas || !fullGameResults.length) return;
    const cssWidth = canvas.clientWidth || 600;
    const ratio = window.devicePixelRatio || 1;
    const height = 150;
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(height * ratio);
    const g = canvas.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, cssWidth, height);
    const left = 34, right = 12, top = 10, bottom = 22;
    const plotW = cssWidth - left - right, plotH = height - top - bottom;
    g.font = '11px sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    [0, 25, 50, 75, 100].forEach(v => {
      const y = top + (100 - v) / 100 * plotH;
      g.strokeStyle = 'rgba(120,120,120,.22)';
      g.beginPath(); g.moveTo(left, y); g.lineTo(cssWidth - right, y); g.stroke();
      g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted') || '#777';
      g.fillText(v + '%', left - 6, y);
    });
    const xAt = i => left + (fullGameResults.length <= 1 ? plotW / 2 : i / (fullGameResults.length - 1) * plotW);
    const yAt = v => top + (100 - v) / 100 * plotH;
    g.strokeStyle = '#b3261e'; g.lineWidth = 2; g.beginPath();
    fullGameResults.forEach((item, i) => {
      const x = xAt(i), y = yAt(item.wrRed * 100);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.stroke();
    fullGameResults.forEach((item, i) => {
      const x = xAt(i), y = yAt(item.wrRed * 100);
      g.beginPath(); g.arc(x, y, selectedFullGameIndex === i ? 4 : 2.5, 0, Math.PI * 2);
      g.fillStyle = selectedFullGameIndex === i ? '#2f5d50' : '#b3261e'; g.fill();
    });
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted') || '#777';
    g.fillText('1', left, height - 4);
    g.fillText(String(fullGameResults.length), cssWidth - right, height - 4);
  }

  /* ================= end screen ================= */
  function destroyEndChart() {
    if (endScoreChart) {
      endScoreChart.destroy();
      endScoreChart = null;
    }
  }

  function showGameEnd(data) {
    lastEndData = data;
    destroyEndChart();
    document.body.classList.add('show-game-end');
    $('gameEndSummary').replaceChildren();
    $('endChartUnavailable').hidden = true;
    $('endChartNote').textContent = '';
    $('endScoreChartWrap').hidden = data.type !== 'mate';

    $('gameEndTitle').textContent = data.type === 'draw'
      ? say('resultDraw')
      : (data.winner === RED ? say('redWin') : say('blackWin'));
    $('gameEndSubtitle').textContent = data.type === 'mate' ? say('endMateSubtitle')
      : data.type === 'draw' ? say('endDrawSubtitle') : say('endResignSubtitle');

    const line = document.createElement('p');
    if (data.type === 'mate') {
      line.textContent = fmtText('endMateDetails', { r: data.capR, b: data.capB, n: data.moves });
      $('gameEndSummary').appendChild(line);
      const margin = document.createElement('p');
      margin.className = 'end-margin';
      margin.textContent = fmtText('endMargin', {
        side: data.winner === RED ? say('red') : say('black'),
        reason: data.byMate ? say('mateReasonCheck') : say('mateReasonStuck')
      });
      $('gameEndSummary').appendChild(margin);
      $('endChartNote').textContent = say('endChartNote');

      if (typeof window.Chart === 'function') {
        endScoreChart = new window.Chart($('endScoreChart').getContext('2d'), {
          type: 'bar',
          data: {
            labels: [say('red'), say('black')],
            datasets: [{
              label: say('endCapturedLabel'),
              data: [data.capR, data.capB],
              backgroundColor: ['#c23a2b', '#33363a'],
              borderColor: ['#8f251d', '#17181b'],
              borderWidth: 1,
              borderRadius: 7
            }]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              title: { display: true, text: say('endChartLabel') },
              tooltip: { callbacks: { label: context => context.parsed.y + ' ' + say('endCapturedLabel') } }
            },
            scales: {
              x: { grid: { display: false } },
              y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: say('endCapturedLabel') } }
            }
          }
        });
      } else {
        $('endChartUnavailable').hidden = false;
        $('endChartUnavailable').textContent = say('endChartUnavailable');
      }
    } else if (data.type === 'resign') {
      line.textContent = fmtText('endResignDetails', {
        winner: data.winner === RED ? say('red') : say('black'),
        loser: data.loser === RED ? say('red') : say('black')
      });
      $('gameEndSummary').appendChild(line);
    } else {
      line.textContent = say('endDrawDetails');
      $('gameEndSummary').appendChild(line);
    }
    $('endHomeBtn').textContent = say('endHome');
    $('endNewGameBtn').textContent = say('endNewGame');
    $('endRestartNote').textContent = '';
  }

  function showResult(html) {
    if (typeof html === 'function') { lastResultBuilder = html; html = html(); }
    const r = $('result');
    r.innerHTML = html;
    r.classList.add('show');
    resultHTML = html;
  }

  let flashTimer;
  function flash(t) {
    const translations = { mustRespond: say('mustRespond'), cannotMove: say('cannotMove') };
    $('msg').textContent = translations[t] || t;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(update, 1400);
  }

  function role(c) {
    if (mode !== 'bot') return '';
    return (c === human ? say('roleYou') : say('roleLv') + level) + ' · ';
  }

  function update() {
    updateGameTimer();
    $('capR').textContent = role(RED) + say('captured') + caps[RED];
    $('capB').textContent = role(BLK) + say('captured') + caps[BLK];
    $('sR').classList.toggle('active', phase === 'play' && turn === RED);
    $('sB').classList.toggle('active', phase === 'play' && turn === BLK);
    const battleLocked = manualTimerPaused || aiAnalysisBusy;
    $('undo').disabled = battleLocked || busy || !history.length;
    $('resign').disabled = battleLocked || phase !== 'play';
    ['mode', 'level', 'color', 'autoRestart', 'new'].forEach(id => {
      if ($(id)) $(id).disabled = manualTimerPaused;
    });
    updateTimerButton();
    const inChk = phase === 'play' && kingAttacked(board, turn);
    if (phase === 'play') {
      $('msg').textContent = busy ? say('botThinking')
        : (turn === RED ? say('redTurn') : say('blackTurn')) + (inChk ? say('checkNote') : '');
    } else {
      $('msg').textContent = say('gameOver') + restartNote();
    }
    updateFace();
    draw();
    renderAIAnalysis();
  }

  /* ================= face-to-face panels ================= */
  const faceTpl = '<div class="fp-info"><i class="dot"></i><div><b class="fp-name"></b><span class="fp-cap"></span></div></div>' +
    '<div class="fp-msg"></div><div class="fp-btns"><button data-act="undo">悔棋</button>' +
    '<button data-act="resign">認輸</button></div>' +
    '<div class="fp-result"></div>';
  ['faceTop', 'faceBottom'].forEach(id => {
    const el = $(id);
    el.innerHTML = faceTpl;
    el.addEventListener('click', e => {
      const btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn || btn.disabled) return;
      const c = +el.dataset.c, act = btn.dataset.act;
      if (act === 'undo') undo();
      else if (act === 'resign') {
        if (btn.dataset.arm) { delete btn.dataset.arm; btn.textContent = say('resign'); resign(c); }
        else {
          btn.dataset.arm = '1'; btn.textContent = say('confirmResign');
          setTimeout(() => { if (btn.dataset.arm) { delete btn.dataset.arm; btn.textContent = say('resign'); } }, 3000);
        }
      }
    });
  });

  function updateFace() {
    if (mode !== 'face') return;
    [['faceTop', BLK], ['faceBottom', RED]].forEach(([id, c]) => {
      const el = $(id);
      el.classList.toggle('active', phase === 'play' && turn === c);
      el.querySelector('.dot').className = 'dot ' + (c === RED ? 'r' : 'b');
      el.querySelector('.fp-name').textContent = c === RED ? say('red') : say('black');
      el.querySelector('.fp-cap').textContent = say('captured') + caps[c];
      let m;
      if (phase === 'play') m = turn === c ? say('yourTurn') : say('waiting');
      else m = say('gameOver') + restartNote();
      el.querySelector('.fp-msg').textContent = m;
      const q = a => el.querySelector('[data-act="' + a + '"]');
      q('undo').textContent = say('undo'); q('resign').textContent = say('resign');
      const paused = manualTimerPaused || aiAnalysisBusy;
      q('undo').disabled = paused || busy || !history.length;
      q('resign').disabled = paused || phase === 'done';
      const r = el.querySelector('.fp-result');
      r.classList.toggle('show', !!resultHTML);
      r.innerHTML = resultHTML;
    });
  }

  /* ================= drawing ================= */
  let S, Hh, padX, padY, cell;
  let stoneAnimations = [];
  let stoneAnimationFrame = 0;

  const CHAR_ZH = { 11: '帥', 12: '仕', 13: '相', 14: '俥', 15: '傌', 16: '炮', 17: '兵', 21: '將', 22: '士', 23: '象', 24: '車', 25: '馬', 26: '砲', 27: '卒' };
  const px = x => padX + x * cell;
  const py = y => padY + y * cell;

  function clearStoneAnimations() {
    if (stoneAnimationFrame) cancelAnimationFrame(stoneAnimationFrame);
    stoneAnimationFrame = 0;
    stoneAnimations = [];
  }

  function animateBoardDiff(before, after, move, capturedList, duration = 260) {
    if (!before || !after) return;
    if (reduceMotion()) { clearStoneAnimations(); return; }
    const now = performance.now();
    const changes = [];
    const changedPositions = new Set();
    if (move) {
      changedPositions.add(move.to);
      changes.push({ kind: 'slide', p: move.to, from: move.from, code: after[move.to], started: now, duration });
    }
    for (const p of capturedList) {
      changedPositions.add(p);
      changes.push({ kind: 'remove', p, code: before[p], started: now, duration: 210 });
    }
    if (!changes.length) return;
    stoneAnimations = changes;
    if (stoneAnimationFrame) cancelAnimationFrame(stoneAnimationFrame);
    draw();
    stoneAnimationFrame = requestAnimationFrame(renderStoneAnimations);
  }

  function renderStoneAnimations() {
    const now = performance.now();
    stoneAnimations = stoneAnimations.filter(a => now - a.started < a.duration);
    draw();
    if (stoneAnimations.length) {
      stoneAnimationFrame = requestAnimationFrame(renderStoneAnimations);
    } else {
      stoneAnimationFrame = 0;
    }
  }

  function resize() {
    const w = $('wrap').clientWidth || 360;
    const dpr = window.devicePixelRatio || 1;
    S = w;
    cell = w / 9;
    padX = cell * 0.62;
    padY = cell * 0.62;
    Hh = cell * 9 + padY * 2;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(Hh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function drawDisc(x, y, code, alpha = 1, scale = 1) {
    const r = cell * 0.452 * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x + r * 0.07, y + r * 0.11, r, 0, 7);
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#f6e3c3');
    g.addColorStop(1, '#d9a967');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,20,.55)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.stroke();
    ctx.fillStyle = colorOf(code) === RED ? '#b33127' : '#23262b';
    ctx.font = 'bold ' + Math.max(8, cell * 0.5 * scale) + 'px "Noto Serif TC", "Songti TC", "PMingLiU", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CHAR_ZH[code] || '', x, y + cell * 0.02 * scale);
    ctx.restore();
  }

  function drawMarks(x0, y0) {
    // Small corner brackets around a point (classic xiangqi board position marks).
    const g = cell * 0.14, l = cell * 0.16;
    ctx.beginPath();
    const tick = (sx, sy) => {
      ctx.moveTo(x0 + sx * g, y0 + sy * g - sy * l); // vertical part
      ctx.lineTo(x0 + sx * g, y0 + sy * g);
      ctx.lineTo(x0 + sx * g - sx * l, y0 + sy * g); // horizontal part
    };
    tick(1, 1); tick(-1, 1); tick(1, -1); tick(-1, -1);
    ctx.stroke();
  }

  function draw() {
    if (!S) return;
    ctx.clearRect(0, 0, S, Hh);
    const wood = ctx.createLinearGradient(0, 0, S, Hh);
    wood.addColorStop(0, '#dcae62');
    wood.addColorStop(1, '#c99a50');
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, S, Hh);
    ctx.strokeStyle = 'rgba(120,80,20,.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 28; i++) {
      const y = (i + 0.5) * Hh / 28;
      ctx.beginPath();
      ctx.moveTo(0, y + Math.sin(i) * 3);
      ctx.bezierCurveTo(S * .3, y + 4, S * .6, y - 4, S, y + Math.cos(i) * 3);
      ctx.stroke();
    }
    // Outer double border.
    const g = cell * 0.16;
    ctx.strokeStyle = '#3a2a10';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(padX - g + .5, padY - g + .5, cell * 8 + g * 2, cell * 9 + g * 2);
    // Grid.
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 0; y < 10; y++) {
      ctx.moveTo(px(0) + .5, py(y) + .5); ctx.lineTo(px(8) + .5, py(y) + .5);
    }
    for (let x = 0; x < 9; x++) {
      if (x === 0 || x === 8) {
        ctx.moveTo(px(x) + .5, py(0) + .5); ctx.lineTo(px(x) + .5, py(9) + .5);
      } else {
        ctx.moveTo(px(x) + .5, py(0) + .5); ctx.lineTo(px(x) + .5, py(4) + .5);
        ctx.moveTo(px(x) + .5, py(5) + .5); ctx.lineTo(px(x) + .5, py(9) + .5);
      }
    }
    // Palace diagonals.
    ctx.moveTo(px(3) + .5, py(0) + .5); ctx.lineTo(px(5) + .5, py(2) + .5);
    ctx.moveTo(px(5) + .5, py(0) + .5); ctx.lineTo(px(3) + .5, py(2) + .5);
    ctx.moveTo(px(3) + .5, py(7) + .5); ctx.lineTo(px(5) + .5, py(9) + .5);
    ctx.moveTo(px(5) + .5, py(7) + .5); ctx.lineTo(px(3) + .5, py(9) + .5);
    ctx.stroke();
    // Position marks for cannon and soldier starting points.
    ctx.lineWidth = 1.2;
    for (const [mx, my] of [[1,2],[7,2],[1,7],[7,7],[0,3],[2,3],[4,3],[6,3],[8,3],[0,6],[2,6],[4,6],[6,6],[8,6]]) {
      drawMarks(px(mx), py(my));
    }
    // River text.
    ctx.fillStyle = 'rgba(58,42,16,.72)';
    ctx.font = Math.max(10, cell * 0.5) + 'px "Noto Serif TC", "Songti TC", "PMingLiU", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const midY = (py(4) + py(5)) / 2;
    ctx.fillText('楚 河', px(2), midY);
    ctx.fillText('漢 界', px(6), midY);

    const now = performance.now();
    const animating = new Set(stoneAnimations.map(a => a.p));
    for (let p = 0; p < 90; p++) {
      const v = board[p];
      if (!v || animating.has(p)) continue;
      drawDisc(px(p % 9), py((p / 9) | 0), v);
    }
    for (const a of stoneAnimations) {
      const progress = Math.max(0, Math.min(1, (now - a.started) / a.duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      if (a.kind === 'slide') {
        const fx = px(a.from % 9), fy = py((a.from / 9) | 0);
        const tx = px(a.p % 9), ty = py((a.p / 9) | 0);
        drawDisc(fx + (tx - fx) * eased, fy + (ty - fy) * eased, a.code, 1, 1 + 0.06 * Math.sin(eased * Math.PI));
      } else {
        drawDisc(px(a.p % 9), py((a.p / 9) | 0), a.code, 1 - eased, 1 - 0.15 * eased);
      }
    }
    // Selected piece + legal destinations.
    if (selected != null) {
      ctx.beginPath();
      ctx.arc(px(selected % 9), py((selected / 9) | 0), cell * 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#2f5d50';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      for (const t of legalTargets) {
        const v = board[t];
        if (!v) {
          ctx.beginPath();
          ctx.arc(px(t % 9), py((t / 9) | 0), cell * 0.13, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(47,93,80,.6)';
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(px(t % 9), py((t / 9) | 0), cell * 0.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(179,38,30,.85)';
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }
      }
    }
    // Last move marker.
    if (lastMove && phase === 'play') {
      const [lf, lt] = lastMove;
      ctx.beginPath();
      ctx.arc(px(lf % 9), py((lf / 9) | 0), cell * 0.1, 0, 7);
      ctx.fillStyle = '#b3261e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px(lt % 9), py((lt / 9) | 0), cell * 0.19, 0, 7);
      ctx.strokeStyle = '#b3261e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Check indicator.
    if (phase === 'play' && kingAttacked(board, turn)) {
      const kp = kingPos(board, turn);
      if (kp >= 0) {
        ctx.beginPath();
        ctx.arc(px(kp % 9), py((kp / 9) | 0), cell * 0.52, 0, Math.PI * 2);
        ctx.strokeStyle = '#d04030';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px(kp % 9), py((kp / 9) | 0), cell * 0.58, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(208,64,48,.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    // AI analysis candidate marks.
    if (aiAnalysisMarks.length) {
      aiAnalysisMarks.forEach((mark, rank) => {
        const mx = px(mark.to % 9), my = py((mark.to / 9) | 0);
        ctx.beginPath();
        ctx.moveTo(px(mark.from % 9), py((mark.from / 9) | 0));
        ctx.lineTo(mx, my);
        ctx.strokeStyle = rank === aiAnalysisSelected ? 'rgba(179,38,30,.85)' : 'rgba(47,93,80,.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mx, my, cell * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = rank === aiAnalysisSelected ? 'rgba(179,38,30,.92)' : 'rgba(47,93,80,.82)';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold ' + Math.max(9, cell * 0.26) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(rank + 1), mx, my);
      });
    }
    // Hover highlight.
    if (hover && canHuman() && phase === 'play') {
      const hi = hover[1] * 9 + hover[0];
      const v = board[hi];
      if (v && colorOf(v) === turn) {
        ctx.beginPath();
        ctx.arc(px(hover[0]), py(hover[1]), cell * 0.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(47,93,80,.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (selected != null && legalTargets.includes(hi)) {
        ctx.beginPath();
        ctx.arc(px(hover[0]), py(hover[1]), cell * 0.34, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(47,93,80,.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function canHuman() {
    if (manualTimerPaused || busy || aiAnalysisBusy) return false;
    if (phase !== 'play') return false;
    return mode !== 'bot' || turn === human;
  }

  let hover = null;
  function pointFromEvent(e) {
    const rect = cv.getBoundingClientRect();
    const sx = S / rect.width;
    const sy = Hh / rect.height;
    const pxr = (e.clientX - rect.left) * sx;
    const pyr = (e.clientY - rect.top) * sy;
    const x = Math.round((pxr - padX) / cell);
    const y = Math.round((pyr - padY) / cell);
    if (x < 0 || y < 0 || x > 8 || y > 9) return null;
    return [x, y];
  }
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const p = pointFromEvent(e);
    if (!hover || !p || hover[0] !== p[0] || hover[1] !== p[1]) { hover = p; draw(); }
  });
  cv.addEventListener('pointerleave', () => { hover = null; draw(); });
  cv.addEventListener('click', e => {
    if (!canHuman() || phase !== 'play') return;
    const p = pointFromEvent(e);
    if (!p) return;
    const i = p[1] * 9 + p[0];
    const v = board[i];
    if (selected != null && legalTargets.includes(i)) {
      const from = selected;
      selected = null; legalTargets = [];
      play(from, i);
      return;
    }
    if (v && colorOf(v) === turn) {
      selected = i;
      legalTargets = legalMovesForPiece(board, i).map(m => m.to);
      draw();
      return;
    }
    if (selected != null) flash('cannotMove');
  });

  /* ================= screen flow & events ================= */
  $('launchBtn').onclick = () => {
    $('rulesReadButton').setAttribute('aria-pressed', 'false');
    $('rulesReadButton').classList.remove('primary');
    $('rulesStart').disabled = true;
    document.body.classList.add('show-rules');
  };
  $('rulesBack').onclick = () => { document.body.classList.remove('show-rules'); };
  $('rulesReadButton').onclick = () => {
    const accepted = $('rulesReadButton').getAttribute('aria-pressed') !== 'true';
    $('rulesReadButton').setAttribute('aria-pressed', String(accepted));
    $('rulesReadButton').classList.toggle('primary', accepted);
    $('rulesStart').disabled = !accepted;
  };
  $('rulesStart').onclick = () => {
    if ($('rulesReadButton').getAttribute('aria-pressed') !== 'true') return;
    const firstPlay = !hasCompletedGuide();
    document.body.classList.remove('pre-game', 'show-rules');
    init();
    if (firstPlay) openGuide();
  };
  $('langSelect').onchange = e => applyLanguage(e.target.value);
  $('gameLang').onchange = e => applyLanguage(e.target.value);
  $('homeBtn').onclick = returnHome;
  $('endHomeBtn').onclick = returnHome;
  $('endNewGameBtn').onclick = init;
  $('timerToggle').onclick = toggleGameTimer;
  $('guideBtn').onclick = openGuide;
  $('guideClose').onclick = closeGuide;
  $('guideSkip').onclick = closeGuide;
  $('guidePrev').onclick = () => { guideStep = Math.max(0, guideStep - 1); renderGuide(); };
  $('guideNext').onclick = () => {
    const steps = (I18N[language] || I18N.zh).guideSteps || [];
    if (guideStep >= steps.length - 1) closeGuide();
    else { guideStep++; renderGuide(); }
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('playGuide').hidden) closeGuide();
      return;
    }
    if (e.key === 'Tab' && !$('playGuide').hidden) {
      const focusable = Array.from($('playGuide').querySelectorAll('button:not(:disabled)'));
      if (!focusable.length) return;
      if (e.shiftKey && document.activeElement === focusable[0]) {
        e.preventDefault(); focusable[focusable.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        e.preventDefault(); focusable[0].focus();
      }
    }
  });
  $('new').onclick = init;
  $('analyzePositionBtn').onclick = analyzeCurrentPosition;
  $('analyzeFullGameBtn').onclick = analyzeFullGame;
  $('stopFullGameBtn').onclick = stopFullGameAnalysis;
  $('clearAnalysisBtn').onclick = clearAIAnalysis;
  $('analysisDepth').onchange = () => { clearAIAnalysis(); };
  $('aiAnalysisMoves').addEventListener('click', e => {
    const button = e.target.closest ? e.target.closest('button[data-analysis-index]') : null;
    if (!button || !aiAnalysisResult || aiAnalysisResult.error) return;
    const index = Number(button.dataset.analysisIndex);
    if (!Number.isInteger(index) || !aiAnalysisResult.moves[index]) return;
    aiAnalysisSelected = index;
    draw();
    renderAIAnalysis();
  });
  $('gameAnalysisMoves').addEventListener('click', e => {
    const button = e.target.closest ? e.target.closest('button[data-game-analysis-index]') : null;
    if (!button) return;
    const index = Number(button.dataset.gameAnalysisIndex);
    if (!Number.isInteger(index) || !fullGameResults[index]) return;
    selectedFullGameIndex = index;
    renderAIAnalysis();
  });
  $('analysisChart').addEventListener('click', e => {
    if (!fullGameResults.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    selectedFullGameIndex = Math.max(0, Math.min(fullGameResults.length - 1,
      Math.round(x * (fullGameResults.length - 1))));
    renderAIAnalysis();
  });
  $('autoRestart').onchange = () => {
    if (!$('autoRestart').checked) { clearRestart(); update(); }
    else if (phase === 'done') scheduleRestart();
  };
  $('menu').onclick = () => document.body.classList.toggle('show-opts');
  ['mode', 'level', 'color'].forEach(id => ($(id).onchange = init));
  $('undo').onclick = undo;
  $('resign').onclick = () => resign(mode === 'bot' ? human : turn);

  function returnHome() {
    clearRestart();
    stopFx();
    clearStoneAnimations();
    clearAIAnalysis();
    lastResultBuilder = null; lastEndData = null;
    token++;
    busy = false;
    stopGameTimer();
    destroyEndChart();
    $('endRestartNote').textContent = '';
    document.body.classList.remove('show-game-end', 'show-rules', 'face-on', 'show-opts');
    document.body.classList.add('pre-game');
  }

  // Test hook used by automated checks; not used by the game itself.
  if (typeof window !== 'undefined') window.__XQ_TEST = {
    START, legalMoves, legalMovesForPiece, genPieceMoves, attacked, kingAttacked, kingPos,
    search, qsearch, evalBoard, posKey, codeOf, colorOf, typeOf, opp,
    moveLabel, winrateFromEval, MATE,
    state: () => ({ board: board.slice(), turn, moveLog: moveLog.slice(), phase, caps, capsV, lastMove, selected, legalTargets })
  };

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) {
    let lastW = 0;
    new ResizeObserver(() => {
      const w = $('wrap').clientWidth;
      if (w && w !== lastW) { lastW = w; resize(); }
    }).observe($('wrap'));
  }
  try { language = localStorage.getItem('xiangqi-language') === 'en' ? 'en' : 'zh'; } catch (e) { language = 'zh'; }
  applyLanguage(language, false);
  init();
})();
