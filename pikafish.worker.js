/**
 * pikafish.worker.js — 皮卡魚（Pikafish）WebAssembly 引擎 Worker 包裝層。
 *
 * 架構說明：
 *  - 皮卡魚引擎本體（pikafish-engine.js / pikafish-engine.wasm / NNUE 權重）
 *    依「模型與遊戲程式碼分離」原則，自固定來源（pinned commit SHA）以 CORS 載入：
 *    預設為 justa-cai/chess @ 2f3bdab（NNUE 權重與引擎構建產物的上游倉庫），
 *    亦可用主執行緒傳入的自訂位址（例如自己的模型倉庫）取代。
 *  - 引擎為 Emscripten pthread 构建，需要 SharedArrayBuffer（頁面透過
 *    coi-serviceworker.js 取得 Cross-Origin Isolation）。
 *  - 與引擎的通訊介面（由构建时的 pre-js 橋接層提供）：
 *      Module.postMessage(cmd)          送出 UCI 指令
 *      Module.addMessageListener(fn)    接收引擎 stdout 每一行
 *  - NNUE 權重（約 52 MB）以 Cache Storage 快取，只下載一次，
 *    並回報下載進度。
 *  - `go` 為同步阻塞執行（無 asyncify），無法中途停止，
 *    因此所有搜尋都以 movetime 封頂。
 *
 * @license GPL-3.0（對應 Pikafish 的授權條款）
 */

'use strict';

(function () {
  // 預設資源位址：上游倉庫的固定 commit（不可變），必要時以自訂參數覆寫
  var PF_UPSTREAM_SHA = '2f3bdbacb08b51b591e8249d818d1eb2ae03d59b'; // justa-cai/chess @ master
  var DEFAULT_GLUE_URL = 'https://raw.githubusercontent.com/justa-cai/chess/' + PF_UPSTREAM_SHA + '/js/worker/pikafish-engine.js';
  var DEFAULT_WASM_BASE = 'https://raw.githubusercontent.com/justa-cai/chess/' + PF_UPSTREAM_SHA + '/js/worker/';
  var DEFAULT_NNUE_URL = 'https://raw.githubusercontent.com/justa-cai/chess/' + PF_UPSTREAM_SHA + '/nnue/pikafish-9e20a9a44415.nnue';

  function paramsFromLocation() {
    function q(name) {
      var m = new RegExp('[?&]' + name + '=([^&]+)').exec(self.location.search || '');
      return m ? decodeURIComponent(m[1]) : null;
    }
    return { glueUrl: q('glue'), wasmBase: q('wasm'), nnueUrl: q('nnue') };
  }

  // ---------------------------------------------------------------------------
  // pthread 執行緒池分支：引擎的每個 pthread 子 Worker 會以本檔案為入口再次執行。
  // 此時只需載入 Emscripten 運行本體，不得觸碰權重與橋接邏輯。
  // ---------------------------------------------------------------------------
  if (self.name === 'em-pthread') {
    fetch(paramsFromLocation().glueUrl || DEFAULT_GLUE_URL).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (code) {
      importScripts(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    }).catch(function (err) {
      console.error('[Pikafish pthread] glue load failed:', err);
    });
    return;
  }

  // ---------------------------------------------------------------------------
  // 設定：引擎資源位址（可由主執行緒 INIT 覆寫，方便本地測試或指向自訂模型倉庫）
  // ---------------------------------------------------------------------------
  var params = paramsFromLocation();
  var glueUrl = params.glueUrl || DEFAULT_GLUE_URL;
  var wasmBase = (params.wasmBase || DEFAULT_WASM_BASE).replace(/\/?$/, '/');
  var nnueUrl = params.nnueUrl || DEFAULT_NNUE_URL;
  var NNUE_CACHE_NAME = 'pikafish-nnue-v1';

  var booted = false;
  var initStarted = false;
  var wdlSupported = false;
  var queued = [];
  var nnueBytesPromise = null;
  var realFetch = self.fetch.bind(self);
  var activeSeq = null;
  var candidates = new Map();   // multipv 序號 → 最新 info

  // ---------------------------------------------------------------------------
  // UCI info 行解析
  // ---------------------------------------------------------------------------
  function parseInfoLine(line) {
    if (line.indexOf('info ') !== 0) return null;
    var tokens = line.split(/\s+/);
    var out = { raw: line, multipv: 1, depth: 0, scoreCp: null, scoreMate: null, wdl: null, pv: [], nodes: 0, nps: 0, time: 0 };
    for (var i = 1; i < tokens.length; i++) {
      switch (tokens[i]) {
        case 'multipv': out.multipv = parseInt(tokens[++i], 10) || 1; break;
        case 'depth': out.depth = parseInt(tokens[++i], 10) || 0; break;
        case 'nodes': out.nodes = parseInt(tokens[++i], 10) || 0; break;
        case 'nps': out.nps = parseInt(tokens[++i], 10) || 0; break;
        case 'time': out.time = parseInt(tokens[++i], 10) || 0; break;
        case 'score':
          if (tokens[i + 1] === 'cp') { out.scoreCp = parseInt(tokens[i + 2], 10); i += 2; }
          else if (tokens[i + 1] === 'mate') { out.scoreMate = parseInt(tokens[i + 2], 10); i += 2; }
          break;
        case 'wdl':
          out.wdl = [parseInt(tokens[i + 1], 10) || 0, parseInt(tokens[i + 2], 10) || 0, parseInt(tokens[i + 3], 10) || 0];
          i += 3;
          break;
        case 'pv':
          out.pv = tokens.slice(i + 1);
          i = tokens.length;
          break;
        default: break;
      }
    }
    if (out.pv.length && out.scoreCp === null && out.scoreMate === null) return null;
    return out;
  }

  function collectCandidate(info) {
    if (!info) return;
    var index = info.multipv || 1;
    var prev = candidates.get(index);
    if (!prev || info.depth >= prev.depth) candidates.set(index, info);
  }

  function emitInfo() {
    if (activeSeq == null) return;
    var list = [];
    candidates.forEach(function (v) { list.push(v); });
    list.sort(function (a, b) { return a.multipv - b.multipv; });
    self.postMessage({ type: 'INFO', seq: activeSeq, lines: list });
  }

  function handleRawLine(raw) {
    var line = String(raw || '').trim();
    if (!line) return;

    if (line.indexOf('info ') === 0) {
      var info = parseInfoLine(line);
      if (info) { collectCandidate(info); emitInfo(); }
      return;
    }
    if (line.indexOf('option name ') === 0 && line.indexOf('UCI_ShowWDL') >= 0) {
      wdlSupported = true;
      return;
    }
    if (line.indexOf('readyok') === 0) {
      booted = true;
      if (wdlSupported) sendUci('setoption name UCI_ShowWDL value true');
      releaseNnueBytes();
      self.postMessage({ type: 'READY', wdlSupported: wdlSupported });
      var pending = queued; queued = [];
      for (var i = 0; i < pending.length; i++) dispatch(pending[i]);
      return;
    }
    if (line.indexOf('bestmove') === 0) {
      var move = line.split(/\s+/)[1] || null;
      if (move === '(none)') move = null;
      var seq = activeSeq;
      activeSeq = null;
      self.postMessage({ type: 'BESTMOVE', seq: seq, move: move });
      return;
    }
    // 引擎的其它輸出（id、NNUE 載入訊息、錯誤）一律轉發，方便除錯
    self.postMessage({ type: 'LOG', line: line });
  }

  // ---------------------------------------------------------------------------
  // NNUE 權重：Cache Storage 快取 + 進度回報 + 單次下載保證
  // ---------------------------------------------------------------------------
  function nnueResponse(bytes) {
    return new Response(bytes, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.byteLength) }
    });
  }
  function readCached(url) {
    if (typeof caches === 'undefined') return Promise.resolve(null);
    return caches.open(NNUE_CACHE_NAME).then(function (c) { return c.match(url); })
      .then(function (hit) { return hit ? hit.arrayBuffer() : null; })
      .catch(function () { return null; });
  }
  function store(url, bytes) {
    if (typeof caches === 'undefined') return;
    caches.open(NNUE_CACHE_NAME).then(function (c) { return c.put(url, nnueResponse(bytes)); })
      .catch(function (err) { console.warn('[Pikafish] NNUE 快取寫入失敗：', err); });
  }
  function download(url) {
    return realFetch(url, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var total = parseInt(r.headers.get('Content-Length'), 10) || 0;
      if (!r.body || typeof r.body.getReader !== 'function') return r.arrayBuffer();
      var reader = r.body.getReader();
      var chunks = [], loaded = 0;
      function pump() {
        return reader.read().then(function (chunk) {
          if (chunk.done) return null;
          chunks.push(chunk.value);
          loaded += chunk.value.length;
          self.postMessage({ type: 'LOAD_PROGRESS', loaded: loaded, total: total });
          return pump();
        });
      }
      return pump().then(function () {
        var bytes = new Uint8Array(loaded);
        var offset = 0;
        for (var i = 0; i < chunks.length; i++) { bytes.set(chunks[i], offset); offset += chunks[i].length; }
        return bytes.buffer;
      });
    });
  }
  function loadNnueBytes(url) {
    if (nnueBytesPromise) return nnueBytesPromise;
    self.postMessage({ type: 'LOAD_STAGE', stage: 'weights' });
    nnueBytesPromise = readCached(url).then(function (cached) {
      if (cached) {
        self.postMessage({ type: 'LOAD_PROGRESS', loaded: cached.byteLength, total: cached.byteLength, cached: true });
        return cached;
      }
      return download(url).then(function (bytes) { store(url, bytes); return bytes; });
    });
    return nnueBytesPromise;
  }
  function releaseNnueBytes() { nnueBytesPromise = null; }

  // 攔截引擎內部對 .nnue 的 fetch：一律由上面已載入的字節供應
  self.fetch = function (input, init) {
    var url = (typeof input === 'string') ? input : ((input && input.url) || '');
    if (/\.nnue(\?|$)/.test(url)) return loadNnueBytes(url).then(nnueResponse);
    return realFetch(input, init);
  };

  // ---------------------------------------------------------------------------
  // 引擎啟動與 UCI 握手
  // ---------------------------------------------------------------------------
  function sendUci(cmd) {
    try { Module.postMessage(cmd); }
    catch (err) { self.postMessage({ type: 'ERROR', message: 'UCI 送出失敗：' + err }); }
  }

  function rewriteHandshake(command) {
    var text = String(command);
    // 執行緒數：保留 2-3 執行緒給介面，兼顧手機
    var m = /^setoption name Threads value (\d+)$/.exec(text);
    if (m) {
      var hw = (self.navigator && self.navigator.hardwareConcurrency) || 2;
      var threads = hw > 4 ? 3 : Math.max(1, hw - 1);
      return 'setoption name Threads value ' + threads;
    }
    if (text === 'setoption name Hash value 256') {
      var gb = (self.navigator && self.navigator.deviceMemory) || 0;
      var isMobile = /iPad|iPhone|iPod|Android/i.test((self.navigator && self.navigator.userAgent) || '');
      var hashMb = isMobile || (gb > 0 && gb <= 4) ? 64 : 128;
      return 'setoption name Hash value ' + hashMb;
    }
    return text;
  }

  function bootEngine() {
    self.postMessage({ type: 'LOAD_STAGE', stage: 'engine' });
    return fetch(glueUrl).then(function (r) {
      if (!r.ok) throw new Error('pikafish-engine.js HTTP ' + r.status);
      return r.text();
    }).then(function (code) {
      // 膠水層的 pre-js 會把 Module.locateFile 覆寫成 `prefix+pathName`
      // （prefix 為本 Worker 所在目錄），導致 wasm 找錯位置。
      // 在評估前把該回傳值改指向引擎資源目錄。
      var patched = code.replace('return prefix+pathName}',
        'return (typeof globalScope.PF_BASE === "string" ? globalScope.PF_BASE : prefix) + pathName}');
      self.PF_BASE = wasmBase;
      importScripts(URL.createObjectURL(new Blob([patched], { type: 'text/javascript' })));
      var realPost = Module.postMessage.bind(Module);
      Module.postMessage = function (cmd) { return realPost(rewriteHandshake(cmd)); };
      Module.addMessageListener(handleRawLine);
      self.postMessage({ type: 'LOAD_STAGE', stage: 'handshake' });
      sendUci('uci');
    });
  }

  // ---------------------------------------------------------------------------
  // 主執行緒訊息
  // ---------------------------------------------------------------------------
  function dispatch(data) {
    if (!data || !data.type) return;
    switch (data.type) {
      case 'INIT':
        if (initStarted) break;
        initStarted = true;
        if (data.glueUrl) glueUrl = String(data.glueUrl);
        if (data.wasmBase) wasmBase = String(data.wasmBase).replace(/\/?$/, '/');
        if (data.nnueUrl) nnueUrl = String(data.nnueUrl);
        loadNnueBytes(nnueUrl)
          .then(function () { return bootEngine(); })
          .catch(function (err) {
            self.postMessage({ type: 'ERROR', message: (err && err.message) ? err.message : String(err) });
          });
        break;
      case 'ANALYZE': {
        candidates.clear();
        activeSeq = data.seq;
        var multipv = Math.max(1, Math.min(5, data.multipv || 1));
        sendUci('setoption name MultiPV value ' + multipv);
        var pos = data.startFen ? ('position fen ' + data.startFen) : 'position startpos';
        if (data.moves && data.moves.length) pos += ' moves ' + data.moves.join(' ');
        sendUci(pos);
        sendUci('go movetime ' + Math.max(80, Math.min(60000, data.movetimeMs || 800)));
        break;
      }
      case 'STOP':
        activeSeq = null;
        sendUci('stop');
        break;
      case 'UCI':
        sendUci(String(data.cmd || ''));
        break;
      default: break;
    }
  }

  self.addEventListener('message', function (event) {
    var data = event.data || {};
    // INIT 必須立即處理（它是啟動入口）；其餘訊息在引擎就緒前先入隊
    if (data.type === 'INIT') { dispatch(data); return; }
    if (!booted) { queued.push(data); return; }
    dispatch(data);
  });
})();
