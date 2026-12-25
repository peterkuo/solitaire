/*
 * Klondike Solitaire L1–L6 Fair AI, Multi-Step Lookahead & Evaluation Engine.
 * Fair mode strictly masks face-down tableau cards and unseen stock cards via Core.getVisibleState.
 * Optional full-state solver analysis is only invoked when explicitly requested in the Eval panel.
 * Zero external dependencies. MIT License (c) 2026 TaiOne.
 */
(function (root) {
  'use strict';

  const Core = typeof require === 'function' ? require('./solitaire-core.js') : root.SolitaireCore;

  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hiddenBelow(col, idx) {
    let n = 0;
    for (let i = 0; i < idx; i++) if (!col[i].up) n++;
    return n;
  }

  function hasPlayableKing(state) {
    if (state.waste.length > 0 && Core.faceOf(state.waste[state.waste.length - 1]) === 12) return true;
    for (let c = 0; c < 7; c++) {
      const col = state.tableau[c];
      for (let i = 1; i < col.length; i++) {
        if (col[i].up && col[i].id >= 0 && Core.faceOf(col[i].id) === 12 && !col[i - 1].up) return true;
      }
    }
    return false;
  }

  function isRedundantMove(state, move) {
    if (move.type === 't2t') {
      const fromCol = state.tableau[move.from];
      const toCol = state.tableau[move.to];
      if (move.idx === 0 && toCol.length === 0) return true;
      // Moving a partial stack off a face-up parent onto another face-up parent is redundant
      // unless uncovering that parent lets it go straight to foundation.
      if (move.idx > 0 && fromCol[move.idx - 1].up) {
        const parentId = fromCol[move.idx - 1].id;
        if (parentId < 0) return true;
        const ps = Core.suitOf(parentId);
        if (!Core.canPlaceOnFoundation(parentId, state.foundations[ps], ps)) return true;
      }
      // Don't move a face-up King onto an empty column if it doesn't expose anything
      if (move.idx === 0 && Core.faceOf(fromCol[0].id) === 12 && toCol.length === 0) return true;
    }
    if (move.type === 'f2t') {
      const card = state.foundations[move.suit][state.foundations[move.suit].length - 1];
      if (Core.isSafeToFoundation(state, card)) return true;
    }
    return false;
  }

  function isKingBlocking(state, cardId) {
    if (Core.faceOf(cardId) !== 12) return false;
    // Prefer moving a King that matches the color needed for the highest trapped Queen
    const isRedK = Core.isRed(cardId);
    for (let c = 0; c < 7; c++) {
      const col = state.tableau[c];
      for (let i = 0; i < col.length; i++) {
        if (col[i].up && col[i].id >= 0 && Core.faceOf(col[i].id) === 11 && Core.isRed(col[i].id) !== isRedK) {
          if (i > 0 && !col[i - 1].up) return true;
        }
      }
    }
    return false;
  }

  function countEmptyCols(state) {
    let n = 0;
    for (let c = 0; c < 7; c++) if (state.tableau[c].length === 0) n++;
    return n;
  }

  function cardHelpsHiddenOrFoundation(state, cardId) {
    if (cardId < 0) return false;
    const f = Core.faceOf(cardId);
    const s = Core.suitOf(cardId);
    if (f === state.foundations[s].length) return true;
    const red = Core.isRed(cardId);
    // Does this card immediately allow moving a face-up card that sits directly above a hidden card?
    for (let c = 0; c < 7; c++) {
      const col = state.tableau[c];
      for (let i = 1; i < col.length; i++) {
        if (col[i].up && col[i].id >= 0 && !col[i - 1].up) {
          if (Core.isRed(col[i].id) !== red && Core.faceOf(col[i].id) === f - 1) return true;
        }
      }
    }
    return false;
  }

  function scoreMove(state, move, level, visited) {
    if (isRedundantMove(state, move)) return -999;
    const t = move.type;
    let s = 0;

    if (t === 't2f' || t === 'w2f') {
      const isTab = t === 't2f';
      const col = isTab ? state.tableau[move.from] : null;
      const cardId = isTab ? col[col.length - 1].id : state.waste[state.waste.length - 1];
      const safe = Core.isSafeToFoundation(state, cardId);
      const flips = isTab && col.length > 1 && !col[col.length - 2].up;
      const clears = isTab && col.length === 1;
      const hidden = isTab ? hiddenBelow(col, col.length - 1) : 0;
      const face = Core.faceOf(cardId);

      if (face <= 1) {
        s = 380 + (flips ? 90 + hidden * 8 : 0);
      } else if (safe) {
        s = 300 + (flips ? 80 + hidden * 10 : 0) + (clears ? 25 : 0);
      } else {
        // Unsafe foundation move: hold back slightly when card can serve as a bridge on L5+.
        if (level <= 3) s = 185 + (flips ? 60 : 0);
        else if (level === 4) s = flips ? (160 + hidden * 12) : clears ? 130 : (cardHelpsHiddenOrFoundation(state, cardId) ? 55 : 108);
        else s = flips ? (195 + hidden * 14) : clears ? 145 : (cardHelpsHiddenOrFoundation(state, cardId) ? 48 : 112);
      }
    } else if (t === 't2t') {
      const fromCol = state.tableau[move.from];
      const toCol = state.tableau[move.to];
      const cardId = fromCol[move.idx].id;
      const flips = move.idx > 0 && !fromCol[move.idx - 1].up;
      const clears = move.idx === 0;
      const hidden = hiddenBelow(fromCol, move.idx);
      const exposingFoundation = move.idx > 0 && fromCol[move.idx - 1].up &&
        fromCol[move.idx - 1].id >= 0 &&
        Core.faceOf(fromCol[move.idx - 1].id) === state.foundations[Core.suitOf(fromCol[move.idx - 1].id)].length;

      if (flips) {
        s = 220 + (level >= 4 ? hidden * 20 : hidden * 5);
        if (level >= 4 && toCol.length === 0 && Core.faceOf(cardId) === 12) s += 20;
      } else if (clears) {
        if (hasPlayableKing(state)) s = 175 + (level >= 4 ? 25 : 0);
        else s = level >= 4 ? 70 : 120;
      } else if (exposingFoundation) {
        s = 165;
      } else {
        s = 25;
      }
      // Bonus on L4+ when moving to a deeper matching foundation-ready chain
      if (level >= 4 && toCol.length > 0 && toCol[toCol.length - 1].up) {
        const destId = toCol[toCol.length - 1].id;
        if (destId >= 0 && Core.faceOf(destId) === Core.faceOf(cardId) + 1) s += 6;
      }
    } else if (t === 'w2t') {
      const cardId = state.waste[state.waste.length - 1];
      const toCol = state.tableau[move.to];
      const isK = Core.faceOf(cardId) === 12;
      const helps = cardHelpsHiddenOrFoundation(state, cardId);
      if (toCol.length === 0 && isK) {
        s = (level >= 4 && isKingBlocking(state, cardId)) ? 148 : 112;
      } else {
        s = helps ? (level >= 4 ? 132 : 90) : (level >= 4 ? 78 : 85);
        if (level >= 4 && Core.faceOf(cardId) <= state.foundations[Core.suitOf(cardId)].length + 1) {
          s += 18;
        }
      }
    } else if (t === 'f2t') {
      s = -140; // Handled exclusively by pullback-unlock check on L6
    } else if (t === 'draw') {
      if (state.stock.length > 0) {
        s = 40;
      } else {
        const lim = state.rules.redeals;
        s = (lim < 0 || state.redealsUsed < lim) ? 28 : -999;
      }
    }

    if (visited) {
      const next = applyFairMove(state, move);
      if (next && !next.revealsUnknown && visited.has(Core.stateKey(next))) {
        s -= 650;
      }
    }
    return s;
  }

  // Fair-mode move application: never inspects face-down (-1) card IDs.
  function applyFairMove(visState, move) {
    if (move.type === 'draw') {
      if (visState.stock.length > 0) {
        const n = Math.min(visState.rules.drawCount, visState.stock.length);
        const slice = visState.stock.slice(visState.stock.length - n);
        if (slice.some(id => id < 0)) {
          const next = Core.cloneState(visState);
          next.moves += 1;
          next.revealsUnknown = true;
          return next;
        }
        const next = Core.applyMove(visState, move);
        if (next) next.revealsUnknown = false;
        return next;
      }
      const next = Core.applyMove(visState, move);
      if (next) next.revealsUnknown = false;
      return next;
    }

    const fromCol = (move.type === 't2f' || move.type === 't2t') ? visState.tableau[move.from] : null;
    const exposeIdx = move.type === 't2f' ? fromCol.length - 2 : (move.type === 't2t' ? move.idx - 1 : -1);
    if (fromCol && exposeIdx >= 0 && !fromCol[exposeIdx].up) {
      const next = Core.cloneState(visState);
      if (move.type === 't2f') {
        const entry = next.tableau[move.from].pop();
        next.foundations[Core.suitOf(entry.id)].push(entry.id);
      } else {
        const slice = next.tableau[move.from].splice(move.idx);
        for (const item of slice) next.tableau[move.to].push(item);
      }
      next.moves += 1;
      next.won = Core.isWon(next);
      next.revealsUnknown = true;
      next.lastMove = { ...move, flipped: true };
      return next;
    }

    const next = Core.applyMove(visState, move);
    if (next) next.revealsUnknown = false;
    return next;
  }

  // L5/L6 tactical check: Can a non-draw sequence (up to maxDepth) reveal a hidden card,
  // win the game, or free a column for a King? Used strictly over visible/known state!
  function findUnlockSequence(visState, maxDepth, allowPullback, visited) {
    const startHidden = Core.faceDownCount(visState);
    const startF = Core.foundationCount(visState);
    const startEmpty = countEmptyCols(visState);
    const startVisited = new Set([Core.stateKey(visState)]);
    const queue = [{ state: visState, path: [], depth: 0, pulledBack: false }];
    let expanded = 0;
    const maxNodes = allowPullback ? 220 : 120;
    let best = null;

    while (queue.length > 0 && expanded < maxNodes) {
      const node = queue.shift();
      expanded++;
      if (node.depth >= maxDepth) continue;
      const legal = Core.getLegalMoves(node.state, { noFoundationBack: !allowPullback });
      for (const mv of legal) {
        if (mv.type === 'draw') continue; // pure tactical chain on visible cards
        if (mv.type === 'f2t' && (node.pulledBack || node.depth > 0)) continue;
        if (isRedundantMove(node.state, mv)) continue;
        const ns = applyFairMove(node.state, mv);
        if (!ns) continue;
        const nk = Core.stateKey(ns);
        if (startVisited.has(nk) || (node.depth === 0 && visited && visited.has(nk))) continue;
        const path = node.path.concat([mv]);
        if (ns.won) return { move: path[0], gain: 10000 - path.length, reason: 'win', depth: path.length };
        const revealed = ns.revealsUnknown ? 1 : 0;
        const fGain = Core.foundationCount(ns) - startF;
        const empGain = countEmptyCols(ns) - startEmpty;
        if (revealed > 0 || (fGain > 0 && !node.pulledBack) || (empGain > 0 && hasPlayableKing(ns))) {
          let gain = revealed * 240 + fGain * 140 + (empGain > 0 && hasPlayableKing(ns) ? 160 : 0) - path.length * 14;
          if (node.pulledBack) gain -= 60;
          if (revealed > 0 && (mv.type === 't2f' || mv.type === 't2t')) {
            gain += hiddenBelow(node.state.tableau[mv.from], mv.type === 't2f' ? node.state.tableau[mv.from].length - 1 : mv.idx) * 20;
          }
          if (!best || gain > best.gain) {
            best = {
              move: path[0],
              gain,
              reason: path[0].type === 'f2t' ? 'pullback_bridge' : (revealed > 0 ? 'reveal_hidden' : 'position'),
              depth: path.length
            };
          }
          if (ns.revealsUnknown) continue;
        }
        startVisited.add(nk);
        if (!ns.revealsUnknown && node.depth + 1 < maxDepth && startHidden >= 0) {
          queue.push({ state: ns, path, depth: node.depth + 1, pulledBack: node.pulledBack || mv.type === 'f2t' });
        }
      }
    }
    return best;
  }

  // Known-stock cycle planner (L5/L6): once stock cards have been seen (fair memory!),
  // prioritize moves or draws that advance toward a known playable card in the stock.
  function hasUsefulKnownCardInStock(visState) {
    if (visState.stock.length === 0) return false;
    const step = visState.rules.drawCount;
    for (let idx = visState.stock.length - step; idx >= 0; idx -= step) {
      const cid = visState.stock[Math.max(0, idx)];
      if (cid >= 0) {
        const s = Core.suitOf(cid);
        if (Core.canPlaceOnFoundation(cid, visState.foundations[s], s)) return true;
        for (let c = 0; c < 7; c++) {
          if (Core.canPlaceOnTableau(cid, visState.tableau[c])) return true;
        }
      }
    }
    return false;
  }

  function classifyReason(state, move, next, isCycle) {
    if (isCycle) return 'cycle';
    if (next && next.won) return 'win';
    if (move.type === 't2f' || move.type === 'w2f') {
      const card = move.type === 't2f'
        ? state.tableau[move.from][state.tableau[move.from].length - 1].id
        : state.waste[state.waste.length - 1];
      if (next && next.revealsUnknown) return 'flip_and_score';
      return Core.isSafeToFoundation(state, card) ? 'safe_foundation' : 'foundation';
    }
    if (next && next.revealsUnknown && move.type !== 'draw') return 'reveal_hidden';
    if (move.type === 't2t' && move.idx === 0) return 'clear_column';
    if (move.type === 'w2t') return 'play_waste';
    if (move.type === 'f2t') return 'pullback_bridge';
    if (move.type === 'draw') return state.stock.length === 0 ? 'recycle' : 'draw';
    return 'position';
  }

  function rankMoves(visState, level, visited, seed) {
    const lv = Math.max(1, Math.min(6, Math.trunc(Number(level) || 6)));
    const legal = Core.getLegalMoves(visState, { noFoundationBack: lv < 6 });
    if (legal.length === 0) return [];
    const rng = makeRng(seed || (visState.moves * 131 + (visState.seed || 1)));

    // L1: Beginner — misses many foundation & flip moves, explores randomly among non-redundant legal moves
    if (lv === 1) {
      const scored = legal.map(m => {
        const isDraw = m.type === 'draw';
        const isF = m.type === 't2f' || m.type === 'w2f';
        const base = isRedundantMove(visState, m) ? -500 : (isF ? 32 : isDraw ? 28 : 24);
        return { move: m, score: base + rng() * 110, reason: 'position' };
      });
      scored.sort((a, b) => b.score - a.score);
      return scored;
    }

    // L2: Novice — greedy foundation & tableau plays, high noise, no cycle memory
    if (lv === 2) {
      const scored = legal.map(m => ({
        move: m,
        score: scoreMove(visState, m, 2, null) + (rng() - 0.5) * 190,
        reason: classifyReason(visState, m, applyFairMove(visState, m), false)
      }));
      scored.sort((a, b) => b.score - a.score);
      return scored;
    }

    // L3: Intermediate — clean heuristics with moderate noise and cycle avoidance
    if (lv === 3) {
      const scored = legal.map(m => {
        const ns = applyFairMove(visState, m);
        const cyc = ns && !ns.revealsUnknown && visited && visited.has(Core.stateKey(ns));
        return {
          move: m,
          score: scoreMove(visState, m, 3, visited) + (rng() - 0.5) * 95,
          reason: classifyReason(visState, m, ns, cyc)
        };
      });
      scored.sort((a, b) => b.score - a.score);
      return scored;
    }

    // L4: Advanced — deterministic heuristic with hidden depth & King-empty awareness
    const scored = legal.map(m => {
      const ns = applyFairMove(visState, m);
      const cyc = ns && !ns.revealsUnknown && visited && visited.has(Core.stateKey(ns));
      let sc = scoreMove(visState, m, lv, visited);
      if (lv === 4 && (m.type === 't2t' || m.type === 'w2t')) {
        sc += (rng() - 0.5) * 32;
      }
      if (lv >= 5 && m.type === 'draw' && hasUsefulKnownCardInStock(visState)) {
        sc += 6;
      }
      return { move: m, score: sc, reason: classifyReason(visState, m, ns, cyc) };
    });

    // L5: Expert — adds fair multi-step unlock sequence search (depth 4) when no safe ace/2/reveal
    // L6: Master — strictly inherits L5 + bounded fair exact DFS when all cards are visible (zero peeking)
    if (lv >= 5) {
      const topScoreNow = scored.reduce((mx, x) => Math.max(mx, x.score), -9999);
      const hasImmediateRevealOrSafe = topScoreNow >= 250;
      if (!hasImmediateRevealOrSafe) {
        const tactical = findUnlockSequence(visState, 4, false, visited);
        if (tactical && (tactical.reason === 'win' || tactical.gain >= 200)) {
          const hit = scored.find(x =>
            x.move.type === tactical.move.type &&
            x.move.from === tactical.move.from &&
            x.move.to === tactical.move.to &&
            x.move.idx === tactical.move.idx &&
            x.move.suit === tactical.move.suit
          );
          if (hit && hit.score > -200) {
            hit.score = Math.max(hit.score, tactical.reason === 'win' ? 1000 : 215);
            hit.reason = tactical.reason;
          }
        }
      }
    }

    // L6 extra (strictly fair!): only runs exact solver when ZERO face-down cards and ALL stock cards seen.
    // Guarantees the chosen move avoids previously visited states so it never triggers a cycle break.
    if (lv === 6 && scored.length > 0) {
      const allFaceUp = Core.faceDownCount(visState) === 0;
      const allStockKnown = visState.stock.every(id => id >= 0);
      if (allFaceUp && allStockKnown) {
        const sol = solveExact(visState, { maxNodes: 4000, maxDepth: 80 });
        if (sol.status === 'winnable' && sol.moves.length > 0) {
          const mv = sol.moves[0];
          const ns = applyFairMove(visState, mv);
          const repeats = visited && ns && mv.type !== 'draw' && visited.has(Core.stateKey(ns));
          if (!repeats) {
            const hit = scored.find(x =>
              x.move.type === mv.type && x.move.from === mv.from && x.move.to === mv.to &&
              x.move.idx === mv.idx && x.move.suit === mv.suit
            );
            if (hit) { hit.score = 9999; hit.reason = 'win'; }
          }
        }
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored;
  }

  function chooseMove(state, level, opts) {
    const o = opts || {};
    const vis = Core.getVisibleState(state);
    const ranked = rankMoves(vis, level, o.visited || null, o.seed);
    return ranked.length ? ranked[0].move : null;
  }

  // Exact bounded DFS solver (used in optional "Solver Analysis" mode OR offline winning-deal verification).
  function solveExact(fullState, opts) {
    const o = opts || {};
    const maxNodes = o.maxNodes || 12000;
    const maxDepth = o.maxDepth || 180;
    if (fullState.won) return { status: 'won', moves: [], nodes: 0 };

    const seen = new Set();
    let nodes = 0;

    function dfs(state, depth, path) {
      if (state.won) return path;
      if (depth >= maxDepth || nodes >= maxNodes) return null;
      nodes++;
      const k = Core.stateKey(state);
      if (seen.has(k)) return null;
      seen.add(k);

      for (let c = 0; c < 7; c++) {
        const col = state.tableau[c];
        if (!col.length) continue;
        const card = col[col.length - 1].id;
        const s = Core.suitOf(card);
        if (Core.canPlaceOnFoundation(card, state.foundations[s], s) && Core.isSafeToFoundation(state, card)) {
          const mv = { type: 't2f', from: c, suit: s };
          const ns = Core.applyMove(state, mv);
          if (ns) return dfs(ns, depth + 1, path.concat([mv]));
        }
      }
      if (state.waste.length) {
        const card = state.waste[state.waste.length - 1];
        const s = Core.suitOf(card);
        if (Core.canPlaceOnFoundation(card, state.foundations[s], s) && Core.isSafeToFoundation(state, card)) {
          const mv = { type: 'w2f', suit: s };
          const ns = Core.applyMove(state, mv);
          if (ns) return dfs(ns, depth + 1, path.concat([mv]));
        }
      }

      const raw = Core.getLegalMoves(state, { noFoundationBack: false });
      const ordered = raw
        .filter(m => !isRedundantMove(state, m))
        .map(m => ({ m, s: scoreMove(state, m, 6, seen) }))
        .sort((a, b) => b.s - a.s);

      for (const { m } of ordered) {
        const ns = Core.applyMove(state, m);
        if (!ns) continue;
        const nk = Core.stateKey(ns);
        if (seen.has(nk)) continue;
        const found = dfs(ns, depth + 1, path.concat([m]));
        if (found) return found;
        if (nodes >= maxNodes) return null;
      }
      return null;
    }

    const sol = dfs(fullState, 0, []);
    if (sol) return { status: 'winnable', moves: sol, nodes };
    if (nodes < maxNodes) return { status: 'deadlock', moves: [], nodes };
    return { status: 'unknown', moves: [], nodes };
  }

  function analyzePosition(state, opts) {
    const o = opts || {};
    const visited = o.visited || null;
    const vis = Core.getVisibleState(state);
    const ranked = rankMoves(vis, 6, visited, state.seed);
    const recommendations = ranked.slice(0, 3).map(item => ({
      move: item.move,
      label: Core.formatMove(item.move, state),
      score: Math.round(item.score),
      reason: item.reason
    }));

    const fCount = Core.foundationCount(vis);
    const downCount = Core.faceDownCount(vis);
    const hasProgress = ranked.some(r => r.score > 20 && r.move.type !== 'draw');

    let status = 'playing';
    let winEstimate = Math.max(5, Math.min(98, Math.round(20 + fCount * 1.5 - downCount * 1.45)));
    let solverMoves = null;
    let solverStatus = 'fair';

    if (state.won) {
      status = 'won';
      winEstimate = 100;
    } else if (Core.canAutoComplete(state)) {
      status = 'won_soon';
      winEstimate = 100;
    } else if (ranked.length === 0) {
      status = 'deadlock';
      winEstimate = 0;
    } else if (!hasProgress && state.rules.redeals === 0 && state.stock.length === 0) {
      status = 'likely_stuck';
      winEstimate = 5;
    }

    if (o.allowSolver && !state.won) {
      const exact = solveExact(state, { maxNodes: o.maxNodes || 4500, maxDepth: 120 });
      solverStatus = exact.status;
      if (exact.status === 'winnable') {
        status = 'winnable';
        winEstimate = 100;
        solverMoves = exact.moves.slice(0, 3);
      } else if (exact.status === 'deadlock') {
        status = 'deadlock';
        winEstimate = 0;
      }
    }

    return {
      status,
      solverStatus,
      winEstimate,
      foundationCount: fCount,
      faceDownCount: downCount,
      deadlockWarning: status === 'deadlock' || status === 'likely_stuck',
      recommendations,
      solverMoves,
      fairMode: !o.allowSolver
    };
  }

  function playAutoGame(initialState, level, opts) {
    const o = opts || {};
    const maxSteps = o.maxSteps || 260;
    let state = Core.cloneState(initialState);
    const visited = new Set([Core.stateKey(state)]);
    const times = [];
    let illegal = 0;
    let drawStreak = 0;

    for (let step = 0; step < maxSteps; step++) {
      if (state.won) break;
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const mv = chooseMove(state, level, { visited, seed: (state.seed || 1) * 31 + step * 7 + level * 13 });
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      times.push(t1 - t0);
      if (!mv) break;
      if (!Core.isLegalMove(state, mv)) {
        illegal++;
        break;
      }
      const next = Core.applyMove(state, mv);
      if (!next) {
        illegal++;
        break;
      }
      const nk = Core.stateKey(next);
      if (mv.type === 'draw') {
        drawStreak++;
        if (drawStreak > 32) break;
      } else {
        drawStreak = 0;
      }
      if (visited.has(nk) && mv.type !== 'draw') break;
      visited.add(nk);
      state = next;
    }

    return {
      won: state.won,
      foundations: Core.foundationCount(state),
      faceDownLeft: Core.faceDownCount(state),
      moves: state.moves,
      score: state.score,
      illegal,
      times
    };
  }

  const api = {
    chooseMove,
    rankMoves,
    analyzePosition,
    solveExact,
    playAutoGame,
    isRedundantMove
  };

  root.SolitaireAI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
