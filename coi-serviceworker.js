/**
 * coi-serviceworker.js — 在 GitHub Pages（無法自訂 HTTP 標頭）上啟用
 * Cross-Origin Isolation，讓 SharedArrayBuffer 可用，皮卡魚（Pikafish）
 * 的 WebAssembly 多執行緒引擎才能運作。
 *
 * 做法：Service Worker 於「導航請求」與「Worker 腳本請求」的回應補上
 *   Cross-Origin-Opener-Policy: same-origin
 *   Cross-Origin-Embedder-Policy: require-corp
 *   Cross-Origin-Resource-Policy: same-origin
 * 其餘請求一律放行，不干擾 WebAssembly 串流編譯與引擎資源載入。
 * 首次載入後，待 Service Worker 接管頁面（controllerchange）時
 * 自動重整一次。
 *
 * 實作改寫自 coi-serviceworker（MIT License, © Michał Zajądowski /
 * DOM Cloud 版本之慣例做法），依本專案需求調整。
 */

'use strict';

/* eslint no-restricted-globals: 0 */

const COOP = 'Cross-Origin-Opener-Policy';
const COEP = 'Cross-Origin-Embedder-Policy';
const COEP_VALUE = 'require-corp';
const COOP_VALUE = 'same-origin';

if (typeof window === 'undefined') {
  // Service Worker 本體
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

  self.addEventListener('message', (event) => {
    if (!event.data) return;
    if (event.data.type === 'deregister') {
      self.registration.unregister().then(() => self.clients.matchAll()).then((clients) => {
        clients.forEach((client) => {
          if (client.url && 'navigate' in client) client.navigate(client.url);
        });
      });
    }
  });

  self.addEventListener('fetch', (event) => {
    // 需要補上 COOP/COEP 的請求：
    //  - 導航請求（HTML 文件）→ 取得 Cross-Origin Isolation 狀態；
    //  - Worker 腳本請求 → COEP require-corp 頁面下的經典 Worker 腳本
    //    回應必須帶有 COEP／CORP 標頭，否則會被瀏覽器拒載
    //    （no-message 的 error 事件）。
    // 其餘請求（wasm、NNUE 等引擎資源，皆為 CORS 模式）一律放行，
    // 不干擾 WebAssembly 串流編譯與 Cache Storage 邏輯。
    const r = event.request;
    const needsHeaders = r.mode === 'navigate' || r.destination === 'worker' || r.destination === 'sharedworker';
    if (!needsHeaders) return;

    event.respondWith((async () => {
      const res = await fetch(r);
      if (res.status === 0) return res;

      const headers = new Headers(res.headers);
      headers.set(COEP, COEP_VALUE);
      headers.set(COOP, COOP_VALUE);
      headers.set('Cross-Origin-Resource-Policy', 'same-origin');
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    })());
  });
} else {
  // 頁面端：註冊自身，並在尚未隔離時等待接管後重整一次
  (function registerCOI() {
    // 注意：必須檢查 navigator.serviceWorker（window.serviceWorker 不存在）
    if (!window.isSecureContext || !navigator.serviceWorker) return;

    if (window.crossOriginIsolated) {
      // 已隔離：確保 SW 已註冊（維持隔離狀態），清除暫存標記
      try { window.sessionStorage.removeItem('coiReloadedBy'); window.sessionStorage.removeItem('coiFailed'); } catch (e) {}
      navigator.serviceWorker.register('coi-serviceworker.js').catch(() => {});
      return;
    }
    // 已被 SW 控制卻仍未隔離（不應發生）：不再嘗試，避免循環重整
    if (navigator.serviceWorker.controller) return;
    try {
      if (window.sessionStorage.getItem('coiFailed') === '1') return;
    } catch (e) {}

    let reloaded = false;
    const doReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', doReload);
    navigator.serviceWorker.register('coi-serviceworker.js').then((reg) => {
      // SW 已啟用但尚未接管本頁（例如上次重整前才啟用）：稍候主動重整一次
      if (reg.active && !navigator.serviceWorker.controller) setTimeout(doReload, 400);
    }).catch(() => {
      // 註冊失敗（環境不支援等）：記錄失敗標記，避免無限重整循環
      try { window.sessionStorage.setItem('coiFailed', '1'); } catch (e) {}
    });
    // 保底：4 秒內未接管也重整一次（reloaded 防止重複）
    setTimeout(doReload, 4000);
  })();
}
