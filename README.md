# 象棋 Xiangqi

以繁體中文為預設介面的瀏覽器象棋（中國象棋）遊戲。可在電腦、平板及手機上遊玩，支援人機對弈、同機雙人對弈，以及面對面對弈；AI 對手最高可達皮卡魚（Pikafish）神經網路引擎等級，並提供精準度、候選著法（MultiPV）與勝負率曲線分析。

[繁體中文](./README.md) · [English (US)](./README.en-US.md)

## 專案簡介

本專案是一個以瀏覽器網頁為核心的象棋遊戲。所有對弈與分析均在瀏覽器內本機運算，不使用任何遠端 AI 推論服務；皮卡魚引擎及其 NNUE 權重模型自上游倉庫的固定 commit 以 CORS 載入（pinned SHA，詳見 [models/README.md](./models/README.md)），首次使用時下載並快取。

- **GitHub 儲存庫：** https://github.com/s230127-lab/Xiangqi-online
- **模型資產來源：** pinned SHA 固定來源（詳見 [models/README.md](./models/README.md)，含 SHA-256 校驗值與切換自訂模型倉庫的方法）
- **主要遊戲程式：** [index.html](./index.html)

檔案結構：

- [index.html](./index.html)：頁面結構與樣式。
- [xiangqi-i18n.js](./xiangqi-i18n.js)：繁體中文／英文介面文字。
- [xiangqi-engine.js](./xiangqi-engine.js)：象棋規則引擎（走子生成、將軍偵測、評估與 Alpha-Beta 搜索）。
- [engine-bridge.js](./engine-bridge.js)：主執行緒與引擎 Worker 的橋接（FEN／ICCS 轉換、走子請求、分析請求、下載進度）。
- [pikafish.worker.js](./pikafish.worker.js)：皮卡魚（Pikafish WebAssembly）引擎 Worker 包裝層（Lv 6 與 AI 分析）。
- [xqwlight.worker.js](./xqwlight.worker.js)：象眼輕量版（XQWLight）引擎 Worker 包裝層（Lv 5）。
- [coi-serviceworker.js](./coi-serviceworker.js)：在 GitHub Pages 上補上 COOP／COEP 標頭，啟用 SharedArrayBuffer 供皮卡魚多執行緒 WASM 使用。
- [xiangqi-app.js](./xiangqi-app.js)：遊戲流程、介面與棋盤繪製。

本專案介面與功能設計參考同一帳號的圍棋專案 [weiqi_online](https://github.com/s230127-lab/weiqi_online)；本專案不含排行榜及 Google 登入功能。

## 遊戲功能

- **三種對弈模式：** 人機對弈、雙人對弈、面對面對弈。
- **六種電腦等級：** Lv 1 隨機走子；Lv 2 基本戰術；Lv 3、Lv 4 Alpha-Beta 搜索；Lv 5 象眼引擎（XQWLight）；Lv 6 皮卡魚（Pikafish WebAssembly）。
- **棋色選擇：** 人機模式可選擇執紅或執黑，紅方先行。
- **對局操作：** 悔棋、認輸、新遊戲及自動重新開始選項。
- **計時器：** 顯示對局用時，可手動停止及繼續。
- **面對面版面：** 共用一台平板或筆電時，黑方資訊朝向上方、紅方資訊朝向下方，認輸需要連按兩次以防誤觸。
- **新手導覽：** 提供玩法、行棋、將軍與勝負的說明，可在遊戲中重新開啟。
- **對局結果頁：** 顯示勝負原因與雙方吃子得分圖表。
- **AI 分析（皮卡魚 WebAssembly）：** 精準度、候選著法（MultiPV）、勝負率曲線與整盤逐手分析。

## 對弈模式

| 模式 | 說明 |
| --- | --- |
| 人機對弈 | 與電腦對弈。可選擇 Lv 1–Lv 6，以及自己執紅或執黑。 |
| 雙人對弈 | 兩位玩家輪流使用同一台裝置及同一個棋盤。 |
| 面對面對弈 | 將平板或筆電平放在兩位玩家中間；黑方坐上方、紅方坐下方，雙方資訊及操作按鈕會朝向各自一側。 |

## 電腦等級

| 等級 | 名稱 | 下棋方式 |
| --- | --- | --- |
| Lv 1 | 入門 | 隨機選擇合法棋步。 |
| Lv 2 | 初級 | 淺層搜索配合基本戰術（吃子、避免虧子）。 |
| Lv 3 | 中級 | Alpha-Beta 搜索（約 3 層）配合隨機選擇。 |
| Lv 4 | 高級 | 較深的迭代加深 Alpha-Beta 搜索，思考時間較長。 |
| Lv 5 | 象眼引擎 | 由象眼系列引擎 XQWLight（象眼官方 JavaScript 輕量版，含開局庫）走子。 |
| Lv 6 | 皮卡魚引擎 | 由皮卡魚（Pikafish）NNUE 引擎的 WebAssembly 版走子，目前最強的開源象棋引擎。 |

Lv 1–Lv 4 於頁面主執行緒運算；Lv 5、Lv 6 於 Web Worker 中運算。首次選用 Lv 6（或啟用皮卡魚分析）時，會下載約 52 MB 的 NNUE 權重並存入 Cache Storage，之後不需重複下載。

## 規則實現

- 標準象棋規則：九宮、河界、馬腿、象眼、炮架、兵卒過河、飛將（將帥不對面）。
- 被將軍時必須應將；將死或無子可動的一方輸掉該局。
- 同一局面（同一方行棋）重複出現三次判為和棋。
- 著法以 ICCS 座標（如 `b2e2`）與引擎溝通，並於介面顯示中文縱線著法（如「炮二平五」）。

## AI 分析（皮卡魚 WebAssembly 版）

分析面板預設使用皮卡魚（Pikafish）WebAssembly 引擎，於瀏覽器內本機運算：

- **候選著法（MultiPV）：** 以 MultiPV=3 同時列出引擎認為最強的三條路線，每條附中文著法的主要變化、深度、節點數，以及勝／和／負三元估計（引擎輸出 WDL 時）。
- **精準度：** 整盤逐手分析後，依 Lichess 標準公式，由每手前後的勝負率落差計算該手精準度，並彙整紅方與黑方的整體精準度。
- **勝負率曲線：** 整盤逐手分析繪出紅方期望勝負率（含和棋半分）走勢圖，紅優區與黑優區分別著色，可點擊檢視每手的最佳著法、實際著法、勝負率損失與評價（良好／輕微失誤／失誤／重大失誤）。
- **局面評估條：** 即時顯示目前局面的紅方期望勝負率與引擎評分（cp 或將殺步數）。
- **分析強度：** 快速／平衡／深入／最深入四檔，對應不同的皮卡魚思考時間；亦可切換為內建輕量引擎（無需下載權重）。
- **計時器行為：** 分析目前局面時，計時器會自動暫停，分析結束後恢復。

皮卡魚需要 SharedArrayBuffer：網站以 [coi-serviceworker.js](./coi-serviceworker.js) 在 GitHub Pages 上補上 COOP／COEP 標頭以啟用跨來源隔離（首次載入會自動重整一次）。若瀏覽器不支援，分析與 Lv 6 會自動退回內建引擎並提示。

勝負率、精準度皆為引擎估計值，不是保證結果。

## 開始遊戲

開啟 `index.html` 即可遊玩（或透過 GitHub Pages）。建議使用近期版本的 Chrome、Edge、Firefox 或 Safari。介面與 Lv 1–Lv 4 除 Chart.js（CDN）外不需網路；Lv 5／Lv 6 與皮卡魚分析首次使用時從引擎資源庫下載引擎資產。

## 技術說明

- 頁面由 [index.html](./index.html) 與 JavaScript 模組組成（介面文字、規則引擎、引擎橋接、引擎 Worker、遊戲流程），以普通 script 載入，不需建置工具。
- 棋盤以 Canvas 繪製，支援流動版面、深淺色外觀及觸控操作。
- 介面語言：繁體中文／English，設定會保存在瀏覽器的 localStorage。
- [Chart.js](https://www.chartjs.org/)（CDN，CORS 載入）用於終局吃子得分圖表；勝負率曲線以原生 Canvas 繪製。
- 棋步生成及規則檢查通過 [perft](https://www.chessprogramming.org/Chinese_Chess_Perft_Results) 驗證（起始局面深度 1–4：44 / 1,920 / 79,666 / 3,290,240）。
- 皮卡魚資產（引擎、wasm、NNUE 權重）與 XQWLight 腳本自上游倉庫的固定 commit（pinned SHA）以 CORS 載入，SHA-256 校驗值與切換自訂模型倉庫的方法見 [models/README.md](./models/README.md)。

## 授權

- 本專案自研程式碼隨附於本倉庫。
- 皮卡魚（Pikafish）為 GPL-3.0-or-later 授權；NNUE 權重依皮卡魚官方授權提供（僅限合法用途，商業使用需另行授權），詳見 [models/README.md](./models/README.md)。
- XQWLight（象眼輕量版）為 GPL-2.0-or-later 授權，作者黃晨（Morning Yellow, www.xqbase.com）。
- coi-serviceworker 實作改寫自同名的 MIT 授權開源專案。
