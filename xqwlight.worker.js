/**
 * xqwlight.worker.js — Lv 5「象眼引擎」Worker 包裝層。
 *
 * 引擎本體為 XQWLight（象棋小巫師輕量版）——象眼（ElephantEye）作者
 * 黃晨（Morning Yellow, www.xqbase.com）的官方 JavaScript 實作，
 * 以 LGPL 授權發佈。引擎腳本（cchess.js / position.js / book.js /
 * search.js）依「模型與遊戲程式碼分離」原則，自上游倉庫的固定 commit
 * 以 CORS 方式載入（預設 xqbase/xqwlight @ 6221733），本遊戲倉庫不含
 * 第三方引擎程式碼；可用主執行緒傳入的自訂位址取代。
 *
 * 搜尋為同步阻塞執行，以深度與思考時間雙重封頂。
 */

'use strict';

(function () {
  var XQ_UPSTREAM_SHA = '6221733f1f79b3acb44cce6f83dc6100443cb2c9'; // xqbase/xqwlight @ master
  var DEFAULT_BASE = 'https://raw.githubusercontent.com/xqbase/xqwlight/' + XQ_UPSTREAM_SHA + '/JavaScript/';
  var FILES = ['cchess.js', 'position.js', 'book.js', 'search.js'];
  var loaded = false;
  var queued = [];

  function baseUrl() {
    try {
      var m = /[?&]base=([^&]+)/.exec(self.location.search || '');
      if (m) return decodeURIComponent(m[1]).replace(/\/?$/, '/');
    } catch (e) { /* ignore */ }
    return DEFAULT_BASE;
  }

  function importFromBase(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
      return r.text();
    }).then(function (code) {
      importScripts(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    });
  }

  function init() {
    var base = baseUrl();
    var chain = Promise.resolve();
    FILES.forEach(function (f) {
      chain = chain.then(function () { return importFromBase(base + f); });
    });
    return chain.then(function () {
      if (typeof Position !== 'function' || typeof Search !== 'function' || typeof move2Iccs !== 'function') {
        throw new Error('xqwlight scripts did not initialise');
      }
      loaded = true;
      self.postMessage({ type: 'READY' });
      var pending = queued; queued = [];
      for (var i = 0; i < pending.length; i++) dispatch(pending[i]);
    }).catch(function (err) {
      self.postMessage({ type: 'ERROR', message: (err && err.message) ? err.message : String(err) });
    });
  }

  // ICCS「h2e2」→ 棋盤座標（0-89，y=0 為黑方底線）
  function sqFromIccs(s) {
    var x = s.charCodeAt(0) - 97;
    var y = 57 - s.charCodeAt(1); // '9' = 57 → y = 57 - digit
    if (x < 0 || x > 8 || y < 0 || y > 9) return -1;
    return y * 9 + x;
  }

  function dispatch(data) {
    if (!data || !data.type) return;
    if (data.type === 'SEARCH') {
      try {
        var fen = String(data.fen || '').trim();
        if (!fen) throw new Error('no fen');
        var pos = new Position();
        pos.fromFen(fen);
        var moves = pos.generateMoves();
        if (!moves.length) {
          self.postMessage({ type: 'BESTMOVE', seq: data.seq, move: null });
          return;
        }
        var depthCap = Math.max(1, Math.min(12, data.maxDepth || 10));
        var millis = Math.max(100, Math.min(30000, data.movetimeMs || 2500));
        var searcher = new Search(pos, 15);
        var mv = searcher.searchMain(depthCap, millis);
        if (mv > 0 && pos.legalMove(mv)) {
          var iccs = move2Iccs(mv).replace('-', '').toLowerCase();
          self.postMessage({ type: 'BESTMOVE', seq: data.seq, move: iccs });
        } else {
          self.postMessage({ type: 'BESTMOVE', seq: data.seq, move: null });
        }
      } catch (err) {
        self.postMessage({ type: 'ERROR', message: (err && err.message) ? err.message : String(err) });
      }
      return;
    }
    if (data.type === 'PING') self.postMessage({ type: 'PONG' });
  }

  self.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'INIT') { init(); return; }
    if (!loaded) { queued.push(event.data); return; }
    dispatch(event.data);
  });
})();
