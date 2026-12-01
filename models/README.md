# models/ — 引擎資產與 NNUE 權重模型的來源說明

本遊戲的第三方引擎資產（皮卡魚 Pikafish 的 WebAssembly 引擎與 NNUE 權重、
象眼輕量版 XQWLight 的 JavaScript 引擎）按照「模型與遊戲程式碼分離」的原則，
**不在本遊戲倉庫內存放**，而是由 GitHub Actions 之外的瀏覽器載入邏輯，
自上游倉庫的固定 commit（pinned commit SHA，內容不可變）以 CORS 方式載入。

## 資產來源

| 資產 | 位址（pinned SHA） | 授權 |
| --- | --- | --- |
| 皮卡魚膠水層 `pikafish-engine.js` | [justa-cai/chess @ `2f3bdab`](https://raw.githubusercontent.com/justa-cai/chess/2f3bdbacb08b51b591e8249d818d1eb2ae03d59b/js/worker/pikafish-engine.js) | GPL-3.0-or-later |
| 皮卡魚本體 `pikafish-engine.wasm`（約 696 KB） | [同上](https://raw.githubusercontent.com/justa-cai/chess/2f3bdbacb08b51b591e8249d818d1eb2ae03d59b/js/worker/pikafish-engine.wasm) | GPL-3.0-or-later |
| NNUE 權重模型 `pikafish-9e20a9a44415.nnue`（約 51.6 MB） | [同上](https://raw.githubusercontent.com/justa-cai/chess/2f3bdbacb08b51b591e8249d818d1eb2ae03d59b/nnue/pikafish-9e20a9a44415.nnue) | 皮卡魚官方網路授權（僅限合法用途，商業使用需另行授權） |
| 象眼輕量版 `cchess.js` / `position.js` / `book.js` / `search.js` | [xqbase/xqwlight @ `6221733`](https://github.com/xqbase/xqwlight) `JavaScript/` 目錄 | GPL-2.0-or-later（黃晨，www.xqbase.com） |

## 完整性（SHA-256）

```
2e663e85256fe6cbf83edee973e9e1c678b8e458b95c588c2c54451726d60c41  pikafish-engine.js
56159745c701f2a10c30cd1e585d04c03e90809dbf4d486eeeab94806e7aa120  pikafish-engine.wasm
3cd15292bf8c979884262f57fc723959fc0dea43b4d8d544f88db5ceb2479e24  pikafish-9e20a9a44415.nnue
a60f8457d218caa2ae03590f22770a44aa32415a29a94bc22019a627be1060a7  xqwlight/cchess.js
4075706c7a37e2c9dc7cfa767ea8e182388ccb118ab396aedf5f9d0a7c409276  xqwlight/position.js
877e8c7d5a8d4a647963c6c677211b011b43f00f55e1f5fd503fee1e9d8f78ac  xqwlight/book.js
86f24a539fb29adf8fd35519f988db2f85d5afe28a565f5433a5df864e577d27  xqwlight/search.js
```

## 改用自己的模型倉庫

若要將資產改為託管在自己的倉庫（例如 `s230127-lab/pikafish-model`）：

1. 建立倉庫，放入 `pikafish-engine.js`、`pikafish-engine.wasm`、
   `pikafish-9e20a9a44415.nnue` 與 `cchess.js`、`position.js`、`book.js`、`search.js`。
2. 修改 [engine-bridge.js](../engine-bridge.js) 內的 `assetUrls()`，
   將 `glueUrl`、`wasmBase`、`nnueUrl`、`xqBase` 指向新倉庫的
   `raw.githubusercontent.com` 位址（也可在瀏覽器設定
   `localStorage['xq-model-base'] = '<倉庫目錄位址>'` 即時切換，無需改碼）。

遊戲端以 Cache Storage 快取 NNUE 權重，首次下載約 51.6 MB，之後不需重複下載。
