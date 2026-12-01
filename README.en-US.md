# Xiangqi (Chinese Chess)

A browser Xiangqi (Chinese chess) game with Traditional Chinese as the default interface language. Playable on computers, tablets and phones, with three modes: play against the computer, two players on the same device, and face-to-face play. The strongest AI level runs Pikafish, and an analysis panel reports accuracy, candidate moves (MultiPV) and a win–draw–loss curve powered by Pikafish (WebAssembly edition).

[繁體中文](./README.md) · [English (US)](./README.en-US.md)

## About

Everything runs locally in your browser. The Pikafish engine and its NNUE weights (the model) are loaded with CORS from pinned upstream commits (kept apart from the game code per the "model in its own repo" principle; see [models/README.md](./models/README.md) for sources, SHA-256 checksums and how to switch to a custom model repository); they are downloaded once on first use and cached. No remote AI inference service is used.

- **Repository:** https://github.com/s230127-lab/Xiangqi-online
- **Model assets:** loaded from pinned upstream commits — see [models/README.md](./models/README.md)
- **Main game page:** [index.html](./index.html)

File layout:

- [index.html](./index.html): page structure and styles.
- [xiangqi-i18n.js](./xiangqi-i18n.js): Traditional Chinese / English interface strings.
- [xiangqi-engine.js](./xiangqi-engine.js): Xiangqi rules engine (move generation, check detection, evaluation and alpha-beta search).
- [engine-bridge.js](./engine-bridge.js): main-thread bridge to the engine workers (FEN / ICCS conversion, move requests, analysis requests, download progress).
- [pikafish.worker.js](./pikafish.worker.js): Pikafish (WebAssembly) engine worker wrapper (Lv 6 and AI analysis).
- [xqwlight.worker.js](./xqwlight.worker.js): XQWLight (ElephantEye Light) engine worker wrapper (Lv 5).
- [coi-serviceworker.js](./coi-serviceworker.js): injects COOP/COEP headers on GitHub Pages so SharedArrayBuffer works for Pikafish's multi-threaded WASM.
- [xiangqi-app.js](./xiangqi-app.js): game flow, interface and board rendering.

The interface and features follow the design of the Go project [weiqi_online](https://github.com/s230127-lab/weiqi_online) in the same account; this project intentionally has no leaderboard and no Google sign-in.

## Features

- **Three game modes:** Play vs computer, Two players, Face-to-face.
- **Six computer levels:** Lv 1 plays randomly; Lv 2 uses shallow search with basic tactics; Lv 3 and Lv 4 use an alpha-beta search engine; Lv 5 runs ElephantEye (XQWLight); Lv 6 runs Pikafish (WebAssembly).
- **Colour choice:** choose Red or Black against the computer; Red always moves first.
- **Game controls:** Undo, Resign, New game and an auto-restart option.
- **Timer:** shows the elapsed game time and can be paused and resumed.
- **Face-to-face layout:** on a shared tablet or laptop, Black's information faces up and Red's faces down; resignation requires two presses to prevent accidents.
- **First-play guide:** explains modes, moving pieces, check and how games end; can be reopened at any time.
- **Game result screen:** shows why the game ended and a captured-value chart.
- **AI analysis (Pikafish WebAssembly):** accuracy, candidate moves (MultiPV), a win–draw–loss curve and a full-game move review.

## Game modes

| Mode | Description |
| --- | --- |
| Play vs computer | Choose Lv 1–Lv 6 and your colour (Red or Black). |
| Two players | Two players take turns on the same board. |
| Face-to-face | Place the device between the players; Black sits at the top, Red at the bottom, and each side's information and controls face its player. |

## Computer levels

| Level | Name | How it plays |
| --- | --- | --- |
| Lv 1 | Beginner | Picks a random legal move. |
| Lv 2 | Easy | Shallow search with basic tactics (captures, avoiding losses). |
| Lv 3 | Intermediate | Alpha-beta search (about 3 ply) with some randomness. |
| Lv 4 | Advanced | Deeper iterative-deepening alpha-beta search with longer thinking time. |
| Lv 5 | ElephantEye engine | Plays with XQWLight, the official JavaScript light version of the ElephantEye engine family, including its opening book. |
| Lv 6 | Pikafish engine | Plays with Pikafish, the strongest open-source Xiangqi engine, compiled to WebAssembly with its NNUE network. |

Lv 1–Lv 4 run on the page's main thread; Lv 5 and Lv 6 run in Web Workers. The first time you use Lv 6 (or Pikafish analysis), about 52 MB of NNUE weights are downloaded into Cache Storage and reused afterwards.

## Rules implemented

- Standard Xiangqi rules: palace, river, horse leg, elephant eye, cannon screen, soldier crossing, and the facing-generals restriction.
- Check must be answered; checkmate or no legal moves loses the game.
- Threefold repetition (same side to move) is a draw.
- Moves are exchanged with engines as ICCS coordinates (e.g. `b2e2`); the interface shows Chinese file notation (e.g. 炮二平五).

## AI analysis (Pikafish, WebAssembly edition)

The analysis panel uses Pikafish compiled to WebAssembly and running locally in your browser:

- **Candidate moves (MultiPV):** MultiPV=3 lists the three strongest lines with Chinese-notation principal variations, depth, node counts and win/draw/loss estimates (when the engine reports WDL).
- **Accuracy:** after the full-game review, each move's accuracy follows the standard Lichess formula based on the win-rate drop around that move, summarised per player.
- **Win–draw–loss curve:** the full-game review plots Red's expected result (draws counted as half) with shaded red/black-dominant regions; each row compares the best move with the played move, the loss in percentage points and a verdict (Good / Inaccuracy / Mistake / Blunder).
- **Evaluation bar:** a live bar for Red's expected result plus the engine score (cp or mate distance).
- **Analysis strength:** four levels mapping to Pikafish think-time; a built-in light engine is available without any download.
- **Timer behaviour:** the game clock pauses during position analysis and resumes afterwards.

Pikafish requires SharedArrayBuffer: [coi-serviceworker.js](./coi-serviceworker.js) injects COOP/COEP headers on GitHub Pages to enable cross-origin isolation (the first load reloads the page once). If the browser cannot support it, analysis and Lv 6 fall back to the built-in engine with a notice.

Win rates and accuracy are engine estimates, not guarantees.

## Getting started

Open `index.html` (or use GitHub Pages). Recent Chrome, Edge, Firefox or Safari are recommended. The interface and Lv 1–Lv 4 need no network beyond Chart.js (CDN); Lv 5 / Lv 6 and Pikafish analysis fetch engine assets from the asset repository on first use.

## Technical notes

- The page consists of [index.html](./index.html) plus plain JavaScript modules (interface strings, rules engine, engine bridge, engine workers, game flow) loaded as classic scripts; no build step is required.
- The board is drawn on canvas with responsive layout, dark mode and touch support.
- Interface languages: Traditional Chinese / English, persisted in localStorage.
- [Chart.js](https://www.chartjs.org/) (CDN, loaded with CORS) draws the end-of-game capture chart; the win–draw–loss curve is drawn with plain canvas.
- Move generation and rule checks pass [perft](https://www.chessprogramming.org/Chinese_Chess_Perft_Results) (start position, depths 1–4: 44 / 1,920 / 79,666 / 3,290,240).
- Pikafish assets (glue, wasm, NNUE weights) and the XQWLight scripts are loaded with CORS from pinned upstream commits; see [models/README.md](./models/README.md) for SHA-256 checksums and how to switch to a custom model repository.

## Licences

- Original code of this project is provided in this repository.
- Pikafish is GPL-3.0-or-later; the NNUE weights follow the official Pikafish network licence (legal use only; commercial use requires permission) — see [models/README.md](./models/README.md).
- XQWLight (ElephantEye Light) is GPL-2.0-or-later by Morning Yellow (www.xqbase.com).
- coi-serviceworker is adapted from the MIT-licensed open-source project of the same name.
