/**
 * engine-bridge.js — 主執行緒與引擎 Worker 之間的橋接層。
 *
 * 職責：
 *  - 棋盤表示 ↔ FEN / ICCS 坐標轉換（皮卡魚使用 UCI/XICC 協定）。
 *  - Lv 5 象眼（XQWLight）與 Lv 6 皮卡魚（Pikafish WASM）的走子請求。
 *  - AI 分析（皮卡魚 MultiPV）的搜尋請求與即時 info 轉發。
 *  - 皮卡魚資源（wasm + 約 52MB NNUE 權重）的下載進度回報；
 *    權重由 Cache Storage 快取，整個工作階段只下載一次。
 *
 * 引擎資產依「模型與遊戲程式碼分離」原則，自上游倉庫的固定 commit
 * （pinned SHA）載入；設定 localStorage['xq-model-base'] 可改指向
 * 自訂的模型倉庫（目錄內含 pikafish-engine.js / .wasm /
 * pikafish-9e20a9a44415.nnue 及 xqwlight 四個腳本，供本地測試或自架模型庫）。
 */
window.XQ_BRIDGE = (() => {
'use strict';

  const PF_UPSTREAM_SHA = '2f3bdbacb08b51b591e8249d818d1eb2ae03d59b'; // justa-cai/chess @ master
  const PF_UPSTREAM_BASE = 'https://raw.githubusercontent.com/justa-cai/chess/' + PF_UPSTREAM_SHA;
  const XQ_UPSTREAM_SHA = '6221733f1f79b3acb44cce6f83dc6100443cb2c9'; // xqbase/xqwlight @ master
  const XQ_UPSTREAM_BASE = 'https://raw.githubusercontent.com/xqbase/xqwlight/' + XQ_UPSTREAM_SHA + '/JavaScript/';
  const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';
  const FILES = 'abcdefghi';

  // ---- 棋盤座標 ↔ ICCS / FEN ----
  function sqToIccs(sq) {
    const x = sq % 9, y = (sq / 9) | 0;
    return FILES[x] + String(9 - y);
  }
  function iccsToSq(s) {
    const x = FILES.indexOf(s[0]);
    const y = 9 - Number(s[1]);
    if (x < 0 || y < 0 || y > 9) return -1;
    return y * 9 + x;
  }
  function moveIccs(m) { return sqToIccs(m.from) + sqToIccs(m.to); }
  function iccsToMove(iccs) {
    if (!iccs || iccs.length < 4) return null;
    const from = iccsToSq(iccs.slice(0, 2));
    const to = iccsToSq(iccs.slice(2, 4));
    if (from < 0 || to < 0) return null;
    return { from, to };
  }
  // 引擎代碼：color*10+type（type 1..7 = 帥仕相俥傌炮兵）
  const TYPE_TO_FEN = { 1: 'K', 2: 'A', 3: 'B', 4: 'R', 5: 'N', 6: 'C', 7: 'P' };
  function boardToFen(board, turn) {
    let fen = '';
    for (let y = 0; y < 10; y++) {
      let empty = 0;
      for (let x = 0; x < 9; x++) {
        const v = board[y * 9 + x];
        if (!v) { empty++; continue; }
        if (empty) { fen += empty; empty = 0; }
        const ch = TYPE_TO_FEN[v % 10];
        fen += ((v / 10) | 0) === 1 ? ch : ch.toLowerCase();
      }
      if (empty) fen += empty;
      if (y < 9) fen += '/';
    }
    return fen + ' ' + (turn === 1 ? 'w' : 'b') + ' - - 0 1';
  }
  // 皮卡魚的 position 指令：起始 FEN + 全部著法（避免重複局面誤判）
  function positionFromLog(moveLog) {
    return { startFen: START_FEN, moves: moveLog.map(moveIccs) };
  }

  // ---- 狀態 ----
  const sabOK = typeof SharedArrayBuffer !== 'undefined';
  let pfWorker = null, pfReadyPromise = null, pfFailReason = null;
  let pfSeq = 0;
  const pfPending = new Map();   // seq → { resolve, onInfo }
  const pfProgressCbs = new Set();
  let pfLastStartedSeq = 0;

  let xqWorker = null, xqReadyPromise = null;
  let xqSeq = 0;
  const xqPending = new Map();

  function assetUrls() {
    try {
      const override = localStorage.getItem('xq-model-base');
      if (override) {
        const base = override.replace(/\/?$/, '/');
        return {
          glueUrl: base + 'pikafish-engine.js',
          wasmBase: base,
          nnueUrl: base + 'pikafish-9e20a9a44415.nnue',
          xqBase: base
        };
      }
    } catch (e) { /* ignore */ }
    return {
      glueUrl: PF_UPSTREAM_BASE + '/js/worker/pikafish-engine.js',
      wasmBase: PF_UPSTREAM_BASE + '/js/worker/',
      nnueUrl: PF_UPSTREAM_BASE + '/nnue/pikafish-9e20a9a44415.nnue',
      xqBase: XQ_UPSTREAM_BASE
    };
  }
  function withParams(url, keys) {
    const u = assetUrls();
    const qs = keys.map(k => k + '=' + encodeURIComponent(u[k])).join('&');
    return url + '?' + qs;
  }

  // ---- 皮卡魚 ----
  function pikafishState() {
    if (!sabOK) return 'sab';
    if (pfReadyPromise) return 'pending';
    if (pfFailReason) return 'failed';
    return 'idle';
  }

  function ensurePikafish(onProgress) {
    if (!sabOK) return Promise.reject(new Error('SharedArrayBuffer unavailable'));
    if (onProgress) pfProgressCbs.add(onProgress);
    if (pfReadyPromise) return pfReadyPromise;
    pfReadyPromise = new Promise((resolve, reject) => {
      let worker;
      try {
        worker = new Worker(withParams('pikafish.worker.js', ['glueUrl', 'wasmBase', 'nnueUrl']));
      } catch (err) {
        pfFailReason = err && err.message ? err.message : String(err);
        return reject(new Error(pfFailReason));
      }
      worker.onerror = (event) => {
        const detail = event && (event.message || (event.error && event.error.stack) || '')
          + ((event && event.filename) ? ' @' + event.filename + ':' + event.lineno + ':' + event.colno : '');
        const msg = detail || 'worker error';
        console.warn('[pikafish worker error]', detail, event);
        if (pfPending.size) pfPending.forEach(p => p.resolve(null));
        reject(new Error(msg));
      };
      worker.onmessage = (event) => {
        const data = event.data || {};
        switch (data.type) {
          case 'READY':
            resolve({ wdlSupported: !!data.wdlSupported });
            break;
          case 'LOAD_STAGE':
          case 'LOAD_PROGRESS':
            pfProgressCbs.forEach(cb => { try { cb(data); } catch (e) { /* ignore */ } });
            break;
          case 'INFO': {
            const p = pfPending.get(data.seq);
            if (p) {
              p.lastLines = data.lines || [];
              if (p.onInfo && data.seq >= pfLastStartedSeq) p.onInfo(p.lastLines);
            }
            break;
          }
          case 'BESTMOVE': {
            const p = pfPending.get(data.seq);
            if (p) { pfPending.delete(data.seq); p.resolve({ move: data.move || null, lines: p.lastLines || [] }); }
            break;
          }
          case 'ERROR':
            if (pfPending.size) pfPending.forEach(p => p.resolve(null));
            break;
          case 'LOG':
            if (window.XQ_DEBUG) console.log('[pikafish]', data.line);
            break;
          default: break;
        }
      };
      pfWorker = worker;
      const u = assetUrls();
      worker.postMessage({ type: 'INIT', glueUrl: u.glueUrl, wasmBase: u.wasmBase, nnueUrl: u.nnueUrl });
    });
    pfReadyPromise.catch(err => { pfFailReason = err && err.message ? err.message : String(err); });
    return pfReadyPromise;
  }

  /**
   * 皮卡魚搜尋。回傳 Promise<{move, lines}>
   * opts: { moveLog, movetimeMs, multipv, onInfo }
   */
  function pikafishSearch(opts) {
    if (!pfWorker) return Promise.reject(new Error('pikafish not initialised'));
    const seq = ++pfSeq;
    pfLastStartedSeq = seq;
    const pos = positionFromLog(opts.moveLog || []);
    return new Promise(resolve => {
      pfPending.set(seq, { resolve, onInfo: opts.onInfo || null });
      pfWorker.postMessage({
        type: 'ANALYZE', seq,
        startFen: pos.startFen, moves: pos.moves,
        movetimeMs: opts.movetimeMs || 800,
        multipv: opts.multipv || 1
      });
    });
  }
  function pikafishStop() {
    if (pfWorker) pfWorker.postMessage({ type: 'STOP' });
    pfPending.forEach(p => p.resolve(null));
  }

  // ---- 象眼（XQWLight）----
  function ensureXQWLight() {
    if (xqReadyPromise) return xqReadyPromise;
    xqReadyPromise = new Promise((resolve, reject) => {
      let worker;
      try {
        worker = new Worker(withParams('xqwlight.worker.js', ['xqBase']));
      } catch (err) {
        return reject(new Error(err && err.message ? err.message : String(err)));
      }
      worker.onerror = (event) => {
        reject(new Error((event && event.message) || 'xqwlight worker error'));
      };
      worker.onmessage = (event) => {
        const data = event.data || {};
        switch (data.type) {
          case 'READY': resolve(true); break;
          case 'BESTMOVE': {
            const p = xqPending.get(data.seq);
            if (p) { xqPending.delete(data.seq); p.resolve(data.move || null); }
            break;
          }
          case 'ERROR':
            if (xqPending.size) xqPending.forEach(p => p.resolve(null));
            if (!xqReadyPromise) reject(new Error(data.message || 'xqwlight error'));
            break;
          default: break;
        }
      };
      xqWorker = worker;
      worker.postMessage({ type: 'INIT' });
    });
    xqReadyPromise.catch(() => { xqReadyPromise = null; });
    return xqReadyPromise;
  }
  function xqwlightSearch(fen, movetimeMs, maxDepth) {
    if (!xqWorker) return Promise.reject(new Error('xqwlight not initialised'));
    const seq = ++xqSeq;
    return new Promise(resolve => {
      xqPending.set(seq, { resolve });
      xqWorker.postMessage({ type: 'SEARCH', seq, fen, movetimeMs, maxDepth });
    });
  }

  // ---- 對外：電腦走子 ----
  /**
   * level 5 → 象眼（XQWLight）；level 6 → 皮卡魚（Pikafish WASM）。
   * onProgress 用於回報皮卡魚首次載入進度。
   * 回傳 {from, to} 或 null（無著可走）。
   */
  async function getBotMove(level, board, turn, moveLog, onProgress) {
    if (level === 5) {
      await ensureXQWLight();
      const fen = boardToFen(board, turn);
      const iccs = await xqwlightSearch(fen, 2500, 10);
      return iccsToMove(iccs || '');
    }
    if (level === 6) {
      await ensurePikafish(onProgress);
      const res = await pikafishSearch({ moveLog, movetimeMs: 1500, multipv: 1 });
      return res && res.move ? iccsToMove(res.move) : null;
    }
    return null;
  }

  function cancelAll() {
    pikafishStop();
    xqPending.forEach(p => p.resolve(null));
  }

  // 對外介面
  return {
    START_FEN, FILES,
    sqToIccs, iccsToSq, moveIccs, iccsToMove, boardToFen, positionFromLog,
    pikafishState, ensurePikafish, pikafishSearch, pikafishStop,
    ensureXQWLight, getBotMove, cancelAll,
    get pikafishReady() { return !!pfWorker && pfReadyPromise && !pfFailReason; }
  };
})();
