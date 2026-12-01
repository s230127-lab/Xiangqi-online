# models/ — 引擎資產與 NNUE 權重模型

本遊戲的第三方引擎資產（皮卡魚 Pikafish 的 WebAssembly 引擎與 NNUE 權重、
象眼輕量版 XQWLight 的 JavaScript 引擎）體積大且為第三方構建產物，
按照「模型與遊戲程式碼分離」的原則，存放於本帳號下的獨立倉庫：

- **皮卡魚引擎 + NNUE 權重模型：** [s230127-lab/chess](https://github.com/s230127-lab/chess)
  （fork 自 justa-cai/chess；檔案：`js/worker/pikafish-engine.js`、`js/worker/pikafish-engine.wasm`、`nnue/pikafish-9e20a9a44415.nnue`）
- **象眼輕量版 XQWLight：** [s230127-lab/xqwlight](https://github.com/s230127-lab/xqwlight)
  （fork 自 xqbase/xqwlight；檔案：`JavaScript/cchess.js`、`position.js`、`book.js`、`search.js`）

遊戲端以 `raw.githubusercontent.com` 的 CORS 位址載入上述倉庫內容；
NNUE 權重（約 51.6 MB）首次使用時下載並存入 Cache Storage，之後不需重複下載。

## 完整性

皮卡魚引擎檔案的 SHA-256（與 justa-cai/chess @ `2f3bdab` 一致）：

```
2e663e85256fe6cbf83edee973e9e1c678b8e458b95c588c2c54451726d60c41  pikafish-engine.js
56159745c701f2a10c30cd1e585d04c03e90809dbf4d486eeeab94806e7aa120  pikafish-engine.wasm
3cd15292bf8c979884262f57fc723959fc0dea43b4d8d544f88db5ceb2479e24  pikafish-9e20a9a44415.nnue
```

## 授權

- 皮卡魚引擎程式（Pikafish）：GPL-3.0-or-later，參見
  [official-pikafish/Pikafish](https://github.com/official-pikafish/Pikafish)。
- NNUE 權重：依皮卡魚官方網路授權條款提供（僅限合法用途，商業使用需另行授權），
  官方發佈處 [official-pikafish/Pikafish-Net](https://github.com/official-pikafish/Pikafish-Net)。
- XQWLight（象眼輕量版）：GPL-2.0-or-later，作者黃晨（Morning Yellow,
  www.xqbase.com），參見上游倉庫 LICENSE。

本目錄僅作為上述授權程式與資料的來源說明，實際檔案由獨立倉庫託管。
