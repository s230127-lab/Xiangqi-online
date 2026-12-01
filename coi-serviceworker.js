/**
 * coi-serviceworker.js — 在 GitHub Pages（無法自訂 HTTP 標頭）上啟用
 * Cross-Origin Isolation，讓 SharedArrayBuffer 可用，皮卡魚（Pikafish）
 * 的 WebAssembly 多執行緒引擎才能運作。
 *
 * 做法：Service Worker 攔截所有請求，於回應補上
 *   Cross-Origin-Opener-Policy: same-origin
 *   Cross-Origin-Embedder-Policy: require-corp
 * 首次載入後會自動重整一次頁面。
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
    // only-if-cached 的請求（mode 非 same-origin）不可回應，否則會丟錯誤
    if (event.request.cache === 'only-if-cached' && event.request.mode !== 'same-origin') return;

    event.respondWith((async () => {
      const r = await fetch(event.request);
      if (r.status === 0) return r;

      const headers = new Headers(r.headers);
      headers.set(COEP, COEP_VALUE);
      headers.set(COOP, COOP_VALUE);
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers });
    })());
  });
} else {
  // 頁面端：註冊自身，並在尚未隔離時重整一次
  (function registerCOI() {
    if (!window.isSecureContext || !window.serviceWorker) return;
    if (!window.crossOriginIsolated && window.sessionStorage.getItem('coiReloadedBy') !== 'coi-serviceworker') {
      window.sessionStorage.setItem('coiReloadedBy', 'coi-serviceworker');
      navigator.serviceWorker.register('coi-serviceworker.js').then(() => {
        window.location.reload();
      }).catch(() => {
        window.sessionStorage.removeItem('coiReloadedBy');
      });
    } else if (window.crossOriginIsolated) {
      // 已隔離：清掉標記，之後的重新載入不再多繞一圈
      window.sessionStorage.removeItem('coiReloadedBy');
      navigator.serviceWorker.register('coi-serviceworker.js').catch(() => {});
    }
  })();
}
