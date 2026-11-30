// Xiangqi rules engine: move generation, check detection, evaluation and
// alpha-beta search. Pure functions over a 90-square board array
// (index = y * 9 + x; y = 0 is Black's back rank). Exposed as window.XQ_ENGINE.
window.XQ_ENGINE = (() => {
'use strict';
  const RED = 1, BLK = 2;
  const K = 1, A = 2, E = 3, R = 4, H = 5, C = 6, P = 7;
  /* ================= xiangqi rules engine ================= */
  const START = (() => {
    const b = new Array(90).fill(0);
    const backRow = [R, H, E, A, K, A, E, H, R];
    backRow.forEach((t, i) => { b[i] = BLK * 10 + t; b[81 + i] = RED * 10 + t; });
    b[2 * 9 + 1] = BLK * 10 + C; b[2 * 9 + 7] = BLK * 10 + C;
    b[7 * 9 + 1] = RED * 10 + C; b[7 * 9 + 7] = RED * 10 + C;
    for (let i = 0; i < 9; i += 2) { b[3 * 9 + i] = BLK * 10 + P; b[6 * 9 + i] = RED * 10 + P; }
    return b;
  })();
  const codeOf = (c, t) => c * 10 + t;
  const colorOf = v => (v / 10) | 0;
  const typeOf = v => v % 10;
  const opp = c => (c === RED ? BLK : RED);
  const DIRS4 = [[1,0],[-1,0],[0,1],[0,-1]];
  const HORSE8 = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
  const DIAG4 = [[1,1],[1,-1],[-1,1],[-1,-1]];

  function inPalace(c, x, y) {
    if (x < 3 || x > 5) return false;
    return c === RED ? y >= 7 && y <= 9 : y >= 0 && y <= 2;
  }
  function sameSide(v, c) { return v && colorOf(v) === c; }

  // Pseudo-legal destination squares for the piece at p.
  function genPieceMoves(bd, p) {
    const v = bd[p];
    if (!v) return [];
    const t = v % 10, c = colorOf(v);
    const x = p % 9, y = (p / 9) | 0;
    const out = [];
    const push = (nx, ny) => {
      if (nx < 0 || nx > 8 || ny < 0 || ny > 9) return;
      const u = bd[ny * 9 + nx];
      if (u === 0 || colorOf(u) !== c) out.push(ny * 9 + nx);
    };
    if (t === K) {
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx, ny = y + dy;
        if (inPalace(c, nx, ny)) push(nx, ny);
      }
      // Flying general: capture the opposing general on the same open file.
      const step = c === RED ? -1 : 1;
      for (let cy = y + step; cy >= 0 && cy <= 9; cy += step) {
        const q = cy * 9 + x;
        if (bd[q]) { if (bd[q] === codeOf(opp(c), K)) out.push(q); break; }
      }
    } else if (t === A) {
      for (const [dx, dy] of DIAG4) {
        const nx = x + dx, ny = y + dy;
        if (inPalace(c, nx, ny)) push(nx, ny);
      }
    } else if (t === E) {
      for (const [dx, dy] of DIAG4) {
        const nx = x + dx * 2, ny = y + dy * 2;
        if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
        if (c === RED && ny < 5) continue;
        if (c === BLK && ny > 4) continue;
        if (bd[(y + dy) * 9 + (x + dx)]) continue; // elephant eye blocked
        push(nx, ny);
      }
    } else if (t === R) {
      for (const [dx, dy] of DIRS4) {
        let nx = x + dx, ny = y + dy;
        while (nx >= 0 && nx <= 8 && ny >= 0 && ny <= 9) {
          const u = bd[ny * 9 + nx];
          if (!u) { out.push(ny * 9 + nx); }
          else { if (colorOf(u) !== c) out.push(ny * 9 + nx); break; }
          nx += dx; ny += dy;
        }
      }
    } else if (t === H) {
      for (const [dx, dy] of HORSE8) {
        const lx = x + (Math.abs(dx) === 2 ? dx / 2 : 0);
        const ly = y + (Math.abs(dy) === 2 ? dy / 2 : 0);
        if (bd[ly * 9 + lx]) continue; // horse leg blocked
        push(x + dx, y + dy);
      }
    } else if (t === C) {
      for (const [dx, dy] of DIRS4) {
        let nx = x + dx, ny = y + dy, screen = false;
        while (nx >= 0 && nx <= 8 && ny >= 0 && ny <= 9) {
          const q = ny * 9 + nx, u = bd[q];
          if (!screen) {
            if (!u) out.push(q);
            else screen = true;
          } else if (u) {
            if (colorOf(u) !== c) out.push(q);
            break;
          }
          nx += dx; ny += dy;
        }
      }
    } else if (t === P) {
      const dy = c === RED ? -1 : 1;
      push(x, y + dy);
      const crossed = c === RED ? y <= 4 : y >= 5;
      if (crossed) { push(x - 1, y); push(x + 1, y); }
    }
    return out;
  }

  function kingPos(bd, c) {
    const kc = codeOf(c, K);
    for (let p = 0; p < 90; p++) if (bd[p] === kc) return p;
    return -1;
  }

  // Is the square (tx,ty) attacked by any piece of colour `by`?
  function attacked(bd, tx, ty, by) {
    // Chariots and the flying general.
    for (const [dx, dy] of DIRS4) {
      let nx = tx + dx, ny = ty + dy;
      while (nx >= 0 && nx <= 8 && ny >= 0 && ny <= 9) {
        const v = bd[ny * 9 + nx];
        if (v) {
          if (colorOf(v) === by) {
            const vt = v % 10;
            if (vt === R) return true;
            if (vt === K && dx === 0) return true;
          }
          break;
        }
        nx += dx; ny += dy;
      }
    }
    // Cannons: exactly one screen, then a cannon.
    for (const [dx, dy] of DIRS4) {
      let nx = tx + dx, ny = ty + dy, screen = false;
      while (nx >= 0 && nx <= 8 && ny >= 0 && ny <= 9) {
        const v = bd[ny * 9 + nx];
        if (v) {
          if (!screen) screen = true;
          else { if (colorOf(v) === by && v % 10 === C) return true; break; }
        }
        nx += dx; ny += dy;
      }
    }
    // Horses (with the leg adjacent to the horse).
    for (const [dx, dy] of HORSE8) {
      const hx = tx + dx, hy = ty + dy;
      if (hx < 0 || hx > 8 || hy < 0 || hy > 9) continue;
      const v = bd[hy * 9 + hx];
      if (v && colorOf(v) === by && v % 10 === H) {
        const lx = hx - (Math.abs(dx) === 2 ? Math.sign(dx) : 0);
        const ly = hy - (Math.abs(dy) === 2 ? Math.sign(dy) : 0);
        if (!bd[ly * 9 + lx]) return true;
      }
    }
    // Soldiers: one step forward (relative to the attacker), sideways after crossing.
    const fy = by === RED ? ty + 1 : ty - 1;
    if (fy >= 0 && fy <= 9) {
      const v = bd[fy * 9 + tx];
      if (v && colorOf(v) === by && v % 10 === P) return true;
    }
    for (const sx of [tx - 1, tx + 1]) {
      if (sx < 0 || sx > 8) continue;
      const v = bd[ty * 9 + sx];
      if (v && colorOf(v) === by && v % 10 === P) {
        const crossed = by === RED ? ty <= 4 : ty >= 5;
        if (crossed) return true;
      }
    }
    return false;
  }

  function kingAttacked(bd, c) {
    const kp = kingPos(bd, c);
    if (kp < 0) return true;
    return attacked(bd, kp % 9, (kp / 9) | 0, opp(c));
  }

  // Fully legal moves: pseudo moves filtered by "own general left in check".
  function legalMoves(bd, c) {
    const out = [];
    for (let p = 0; p < 90; p++) {
      const v = bd[p];
      if (!v || colorOf(v) !== c) continue;
      for (const to of genPieceMoves(bd, p)) {
        const cap = bd[to];
        bd[to] = v; bd[p] = 0;
        const ok = !kingAttacked(bd, c);
        bd[p] = v; bd[to] = cap;
        if (ok) out.push({ from: p, to });
      }
    }
    return out;
  }
  function legalMovesForPiece(bd, p) {
    const v = bd[p];
    if (!v) return [];
    const c = colorOf(v);
    const out = [];
    for (const to of genPieceMoves(bd, p)) {
      const cap = bd[to];
      bd[to] = v; bd[p] = 0;
      const ok = !kingAttacked(bd, c);
      bd[p] = v; bd[to] = cap;
      if (ok) out.push({ from: p, to });
    }
    return out;
  }

  const posKey = bd => bd.map(v => String.fromCharCode(48 + v)).join('');

  /* ================= evaluation ================= */
  const VAL = [0, 0, 200, 200, 900, 400, 450, 100]; // by type: A,E,R,H,C,P (K never captured)
  const VSCORE = [0, 0, 2, 2, 9, 4.5, 4.5, 1];      // "captured points" shown to the user
  const PAWN_B = [
    [ 0,  0,  0,  2,  4,  2,  0,  0,  0],
    [10, 14, 17, 21, 24, 21, 17, 14, 10],
    [10, 14, 16, 19, 19, 19, 16, 14, 10],
    [10, 13, 15, 17, 18, 17, 15, 13, 10],
    [ 7,  9, 11, 15, 16, 15, 11,  9,  7],
    [ 0,  0,  6,  0, 10,  0,  6,  0,  0],
    [ 0,  0,  4,  0,  8,  0,  4,  0,  0],
    [ 0,  0,  0,  0,  0,  0,  0,  0,  0],
    [ 0,  0,  0,  0,  0,  0,  0,  0,  0],
    [ 0,  0,  0,  0,  0,  0,  0,  0,  0]
  ];
  const HORSE_B = [
    [45,45,45,48,45,48,45,45,45],
    [45,48,52,51,52,51,52,48,45],
    [46,54,56,54,57,54,56,54,46],
    [54,57,56,59,61,59,56,57,54],
    [54,56,59,61,62,61,59,56,54],
    [52,52,55,57,59,57,55,52,52],
    [49,51,53,55,57,55,53,51,49],
    [49,49,53,53,55,53,53,49,49],
    [47,49,50,52,52,52,50,49,47],
    [47,48,48,49,51,49,48,48,47]
  ];
  const CANNON_B = [
    [ 3,  2,  0, -5, -6, -5,  0,  2,  3],
    [ 1,  1,  0, -2, -3, -2,  0,  1,  1],
    [ 0,  0,  0,  1,  1,  1,  0,  0,  0],
    [ 0,  0,  0,  1,  1,  1,  0,  0,  0],
    [-1,  0,  1,  2,  3,  2,  1,  0, -1],
    [ 0,  0,  1,  3,  3,  3,  1,  0,  0],
    [ 0,  0,  1,  3,  3,  3,  1,  0,  0],
    [ 0,  0,  0,  0,  3,  0,  0,  0,  0],
    [ 0,  0,  0,  0,  2,  0,  0,  0,  0],
    [ 0,  0,  0,  0,  5,  0,  0,  0,  0]
  ];
  const ROOK_B = [
    [ 5, 5, 4, 6, 5, 6, 4, 5, 5],
    [ 5, 7, 6, 8, 9, 8, 6, 7, 5],
    [ 4, 4, 4, 6, 6, 6, 4, 4, 4],
    [ 4, 6, 5, 7, 7, 7, 5, 6, 4],
    [ 4, 5, 4, 6, 6, 6, 4, 5, 4],
    [ 4, 5, 5, 7, 7, 7, 5, 5, 4],
    [ 2, 3, 3, 5, 5, 5, 3, 3, 2],
    [ 1, 3, 2, 5, 4, 5, 2, 3, 1],
    [ 3, 1, 3, 5, 3, 5, 3, 1, 3],
    [-1, 3, 2, 5, 4, 5, 2, 3, -1]
  ];
  const BASE = [0, 0, 200, 200, 900, 270, 440, 70];
  // Per-type flat tables (red perspective, row y=0 at top).
  const flatPst = tbl => tbl.flat();
  const PST_H = flatPst(HORSE_B);
  const PST_C = flatPst(CANNON_B);
  const PST_R = flatPst(ROOK_B);
  const PST_P = flatPst(PAWN_B);
  const pstBonus = (t, p) => {
    if (t === H) return PST_H[p];
    if (t === C) return PST_C[p];
    if (t === R) return PST_R[p];
    if (t === P) return PST_P[p];
    return 0;
  };

  // Static evaluation, from the point of view of side `c` (positive = good for c).
  function evalBoard(bd, c) {
    let s = 0;
    for (let p = 0; p < 90; p++) {
      const v = bd[p];
      if (!v) continue;
      const t = v % 10, cc = colorOf(v);
      if (t === K) continue;
      const val = BASE[t] + pstBonus(t, cc === RED ? p : 89 - p);
      s += cc === RED ? val : -val;
    }
    s = (c === RED ? s : -s) + 6; // small tempo bonus
    return s;
  }

  /* ================= alpha-beta search ================= */
  const MATE = 1000000;
  let nodeCount = 0, yieldMark = 0;
  const pvTable = [];

  function orderedMoves(bd, c) {
    const out = [];
    for (let p = 0; p < 90; p++) {
      const v = bd[p];
      if (!v || colorOf(v) !== c) continue;
      const at = v % 10;
      for (const to of genPieceMoves(bd, p)) {
        const cap = bd[to];
        const s = cap ? VAL[cap % 10] * 10 - VAL[at] / 10 : 0;
        out.push({ from: p, to, s });
      }
    }
    out.sort((a, b) => b.s - a.s);
    return out;
  }

  function qsearch(bd, alpha, beta, c, ply, qd) {
    nodeCount++;
    const inChk = kingAttacked(bd, c);
    const stand = evalBoard(bd, c);
    if (!inChk) {
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (qd <= 0) return stand;
    }
    pvTable[ply + 1] = [];
    const moves = orderedMoves(bd, c).filter(mv => inChk || bd[mv.to]);
    let legal = 0, bestV = inChk ? -Infinity : stand;
    for (const mv of moves) {
      const pc = bd[mv.from], cap = bd[mv.to];
      bd[mv.to] = pc; bd[mv.from] = 0;
      if (kingAttacked(bd, c)) { bd[mv.from] = pc; bd[mv.to] = cap; continue; }
      legal++;
      const v = -qsearch(bd, -beta, -alpha, opp(c), ply + 1, qd - 1);
      bd[mv.from] = pc; bd[mv.to] = cap;
      if (v > bestV) {
        bestV = v;
        if (v > alpha) {
          alpha = v;
          pvTable[ply] = [mv.from * 90 + mv.to].concat(pvTable[ply + 1] || []);
        }
      }
      if (alpha >= beta) break;
    }
    if (inChk && !legal) return -(MATE - ply);
    return bestV;
  }

  function search(bd, depth, alpha, beta, c, ply, ext) {
    nodeCount++;
    const inChk = kingAttacked(bd, c);
    if (inChk && ext > 0) { depth++; ext--; }
    if (depth <= 0) return qsearch(bd, alpha, beta, c, ply, 8);
    pvTable[ply + 1] = [];
    const moves = orderedMoves(bd, c);
    let legal = 0, bestV = -Infinity;
    for (const mv of moves) {
      const pc = bd[mv.from], cap = bd[mv.to];
      bd[mv.to] = pc; bd[mv.from] = 0;
      if (kingAttacked(bd, c)) { bd[mv.from] = pc; bd[mv.to] = cap; continue; }
      legal++;
      const v = -search(bd, depth - 1, -beta, -alpha, opp(c), ply + 1, ext);
      bd[mv.from] = pc; bd[mv.to] = cap;
      if (v > bestV) {
        bestV = v;
        if (v > alpha) {
          alpha = v;
          pvTable[ply] = [mv.from * 90 + mv.to].concat(pvTable[ply + 1] || []);
        }
      }
      if (alpha >= beta) break;
    }
    if (!legal) return -(MATE - ply);
    return bestV;
  }

  // Iterative-deepening root search with a time budget. Runs asynchronously so the
  // interface stays responsive; returns null when cancelled.
  async function searchRoot(bd, c, opts) {
    const o = opts || {};
    const maxDepth = o.maxDepth || 3;
    const budgetMs = o.budgetMs || 1000;
    const cancelled = o.cancelled || (() => false);
    const onProgress = o.onProgress || null;
    nodeCount = 0; yieldMark = 0;
    let rootMoves = legalMoves(bd, c);
    if (!rootMoves.length) return null;
    rootMoves.forEach(m => { const t = bd[m.to]; m.capT = t ? t % 10 : 0; });
    rootMoves.sort((a, b) => (b.capT ? VAL[b.capT] : 0) - (a.capT ? VAL[a.capT] : 0));
    let best = rootMoves[0], bestScore = 0, scored = null;
    const t0 = performance.now(), deadline = t0 + budgetMs;
    for (let d = 1; d <= maxDepth; d++) {
      let iterBest = null, iterScore = -Infinity, alpha = -Infinity;
      const iterScored = [];
      for (let i = 0; i < rootMoves.length; i++) {
        const mv = rootMoves[i];
        const pc = bd[mv.from], cap = bd[mv.to];
        bd[mv.to] = pc; bd[mv.from] = 0;
        pvTable[1] = [];
        const v = -search(bd, d - 1, -Infinity, -alpha, opp(c), 1, 4);
        bd[mv.from] = pc; bd[mv.to] = cap;
        if (cancelled()) return null;
        iterScored.push({ mv, v, pv: (v > alpha ? [mv.from * 90 + mv.to].concat(pvTable[1] || []) : [mv.from * 90 + mv.to]) });
        if (v > iterScore) { iterScore = v; iterBest = mv; }
        if (v > alpha) alpha = v;
        if (performance.now() > deadline && iterBest) break;
        if (nodeCount - yieldMark > 3000) {
          yieldMark = nodeCount;
          await new Promise(r => setTimeout(r, 0));
          if (cancelled()) return null;
        }
      }
      if (iterBest && iterScore > -Infinity) {
        best = iterBest; bestScore = iterScore;
        iterScored.sort((a, b) => b.v - a.v);
        scored = iterScored;
        rootMoves = iterScored.map(s => s.mv);
        if (bestScore > MATE / 2 || bestScore < -MATE / 2) break;
      }
      if (onProgress) onProgress({ depth: d, nodes: nodeCount });
      if (performance.now() > deadline) break;
    }
    if (!scored) scored = [{ mv: best, v: bestScore, pv: [best.from * 90 + best.to] }];
    return {
      best, score: bestScore,
      evalRed: c === RED ? bestScore : -bestScore,
      scored, nodes: nodeCount, ms: performance.now() - t0
    };
  }
  return { RED, BLK, K, A, E, R, H, C, P, codeOf, colorOf, typeOf, opp, START, genPieceMoves, kingPos, attacked, kingAttacked, legalMoves, legalMovesForPiece, posKey, VAL, VSCORE, evalBoard, MATE, search, qsearch, searchRoot };
})();
