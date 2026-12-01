# Xiangqi (Chinese Chess)

A browser Xiangqi (Chinese chess) game with Traditional Chinese as the default interface language. Playable on computers, tablets and phones, with three modes: play against the computer, two players on the same device, and face-to-face play.

[繁體中文](./README.md) · [English (US)](./README.en-US.md)

## About

The game runs entirely in your browser — every computer level and the analysis feature run locally, with no model downloads, no engine downloads and no remote AI inference service.

- **Repository:** https://github.com/s230127-lab/Xiangqi-online
- **Main game page:** [index.html](./index.html)

File layout:

- [index.html](./index.html): page structure and styles.
- [xiangqi-i18n.js](./xiangqi-i18n.js): Traditional Chinese / English interface strings.
- [xiangqi-engine.js](./xiangqi-engine.js): Xiangqi rules engine (move generation, check detection, evaluation and alpha-beta search).
- [xiangqi-app.js](./xiangqi-app.js): game flow, interface and board rendering.

The interface and features follow the design of the Go project [weiqi_online](https://github.com/s230127-lab/weiqi_online) in the same account; this project intentionally has no leaderboard and no Google sign-in.

## Features

- **Three game modes:** Play vs computer, Two players, Face-to-face.
- **Four computer levels:** Lv 1 plays randomly; Lv 2 uses shallow search with basic tactics; Lv 3 and Lv 4 use an alpha-beta search engine.
- **Colour choice:** choose Red or Black against the computer; Red always moves first.
- **Game controls:** Undo, Resign, New game and an auto-restart option.
- **Timer:** shows the elapsed game time and can be paused and resumed.
- **Face-to-face layout:** on a shared tablet or laptop, Black's information faces up and Red's faces down; resignation requires two presses to prevent accidents.
- **First-play guide:** explains modes, moving pieces, check and how games end; can be reopened at any time.
- **Game result screen:** shows why the game ended and a captured-value chart.
- **AI analysis:** position analysis, candidate moves, principal variations and a full-game move review.

## Game modes

| Mode | Description |
| --- | --- |
| Play vs computer | Choose Lv 1–Lv 4 and your colour (Red or Black). |
| Two players | Two players take turns on the same board. |
| Face-to-face | Place the device between the players; Black sits at the top and Red at the bottom, and each side's information faces its player. |

## Computer levels

| Level | Name | Playing style |
| --- | --- | --- |
| Lv 1 | Beginner | Picks a random legal move. |
| Lv 2 | Easy | Shallow search with basic tactics (captures, avoiding losses). |
| Lv 3 | Intermediate | Alpha-beta search (about 3 ply) with some randomness. |
| Lv 4 | Advanced | Deeper iterative alpha-beta search; thinks longer. |

All levels run entirely in your browser; thinking time depends on device performance.

## Rules implemented

- Standard Xiangqi rules: palace, river, horse leg, elephant eye, cannon screen, soldier river crossing, and the flying-general rule (the two generals may never face each other on an open file).
- Checks must be answered; checkmate or having no legal moves loses the game.
- A position repeated three times (with the same side to move) is a draw.
- Moves are written in ICCS coordinates (for example `b2-e2`) in the analysis candidate list and the full-game review.

## AI analysis (built-in engine)

"Analyze current position" runs the built-in alpha-beta search engine and shows candidate moves, the estimated Red win rate, the estimated material lead and principal variations, with the recommended moves drawn on the board.

- **Search depth:** choose 2, 3, 4 or 5 ply. Deeper searches take more time.
- **Full-game review:** replays every position in the game, compares each played move with the engine's first choice, and shows an estimated Red win-rate chart plus a per-move classification (Good / Inaccuracy / Mistake / Blunder).
- **Timer behaviour:** the timer pauses during position analysis and resumes afterwards; it keeps running during the full-game review.

Win rates and material leads are engine estimates at limited search depth, not guarantees.

## Getting started

Open `index.html` to play (or use GitHub Pages). Recent versions of Chrome, Edge, Firefox or Safari are recommended. Apart from the Chart.js library loaded from a CDN, the game needs no network connection.

## Technical notes

- The page consists of [index.html](./index.html) plus three JavaScript modules (interface strings, rules engine, game flow), loaded as plain script tags with no build step.
- The board is drawn with Canvas, with a responsive layout, light/dark appearance and touch support.
- Interface languages: Traditional Chinese / English; the choice is stored in the browser's localStorage.
- [Chart.js](https://www.chartjs.org/) (CDN) draws the captured-value chart and the win-rate trend chart.
- Move generation and rule checks are verified with [perft](https://www.chessprogramming.org/Chinese_Chess_Perft_Results) (start position, depths 1–4: 44 / 1,920 / 79,666 / 3,290,240).
