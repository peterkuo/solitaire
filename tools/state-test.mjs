// 1,000-game headless state-machine & invariant stress test for Klondike Solitaire
// Uses shared-invariants.mjs from webapp-kit (0 external dependencies).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Invariants, runStressTest } from '../../webapp-kit/tools/shared-invariants.mjs';

const require = createRequire(import.meta.url);
const Core = require('../solitaire-core.js');
const AI = require('../solitaire-ai.js');

const PUZZLES = Core.getPuzzleList();
const RULE_VARIANTS = [
  { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 },
  { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
  { drawCount: 3, dealMode: 'winning', scoring: 'standard', redeals: -1 },
  { drawCount: 3, dealMode: 'random', scoring: 'vegas', redeals: 2 },
  { drawCount: 1, dealMode: 'random', scoring: 'vegas', redeals: 0 },
  { drawCount: 1, dealMode: 'random', scoring: 'moves', redeals: -1 }
];

// Deterministic pre-flight edge probes (KNOWN_BUGS #17 NaN/Infinity suit injection & importRecord bounds)
{
  const g = Core.applyMove(Core.createGame({ seed: 1008, rules: RULE_VARIANTS[0] }), { type: 'draw' });
  const badSuits = [NaN, Infinity, -Infinity, 1.5, '0', -1, 4];
  for (const badSuit of badSuits) {
    assert.equal(Core.isLegalMove(g, { type: 'w2f', suit: badSuit }), false, `w2f must reject suit=${String(badSuit)}`);
    assert.equal(Core.isLegalMove(g, { type: 't2f', from: 0, suit: badSuit }), false, `t2f must reject suit=${String(badSuit)}`);
    assert.equal(Core.isLegalMove(g, { type: 'f2t', suit: badSuit, to: 0 }), false, `f2t must reject suit=${String(badSuit)}`);
  }
  const badDeck = Core.cloneState(g);
  badDeck.stock[0] = NaN;
  assert.equal(Core.verifyConservation(badDeck), false, 'verifyConservation must reject NaN card id');
  const badRecBody = 'SOLITAIRE-RECORD v1\ndeal=seed:1008\nrules=d1.w.s.u\nelapsed=1e999\nscore=1e999\nmoves=';
  const badRec = `${badRecBody}\nchecksum=${Core.fnv1a(badRecBody)}`;
  const parsedBad = Core.importRecord(badRec);
  assert.equal(Number.isFinite(parsedBad.elapsedSec), true, 'importRecord elapsedSec must stay finite');
  assert.equal(Number.isFinite(parsedBad.score), true, 'importRecord score must stay finite');
}

function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isPureMoveObject(mv) {
  if (!mv || typeof mv !== 'object') return false;
  const out = { type: mv.type };
  if (mv.from !== undefined) out.from = mv.from;
  if (mv.to !== undefined) out.to = mv.to;
  if (mv.idx !== undefined) out.idx = mv.idx;
  if (mv.suit !== undefined) out.suit = mv.suit;
  return out;
}

const adapter = {
  createGame(seed) {
    let core;
    if (seed % 25 === 0) {
      const pz = PUZZLES[seed % PUZZLES.length];
      core = Core.createGame({ puzzleId: pz.id });
    } else {
      const rules = RULE_VARIANTS[seed % RULE_VARIANTS.length];
      core = Core.createGame({ seed: 1000 + seed, rules });
    }
    return {
      phase: core.won ? 'ended' : 'playing',
      seq: 0,
      controllerEpoch: 1,
      processedReqIds: [],
      deadlocked: false,
      drawStreak: 0,
      stagnantSteps: 0,
      stockCount: core.stock.length,
      core,
      moveTokens: []
    };
  },

  getTotalResources(env) {
    const s = env.core;
    return s.stock.length + s.waste.length + Core.foundationCount(s) +
      s.tableau.reduce((sum, col) => sum + col.length, 0);
  },

  isGameOver(env) {
    return env.phase === 'ended' || env.core.won || env.deadlocked;
  },

  getCurrentActor() {
    return 0;
  },

  generateRandomAction(env, _actorId, rngSeed) {
    const rng = makeRng(rngSeed);
    const legal = Core.getLegalMoves(env.core, { noFoundationBack: false });
    if (legal.length === 0 || env.drawStreak >= 36 || env.stagnantSteps >= 45 || env.core.moves >= 190) {
      return { type: '__deadlock' };
    }
    // Mix smart AI moves (75%) with random legal moves (25%) to traverse wide & deep state paths.
    if (rng() < 0.75) {
      const lv = (rngSeed % 6) + 1;
      const mv = AI.chooseMove(env.core, lv, { seed: rngSeed });
      if (mv && Core.isLegalMove(env.core, mv)) {
        return { move: isPureMoveObject(mv), expectedEpoch: env.controllerEpoch };
      }
    }
    const picked = legal[Math.floor(rng() * legal.length)];
    return { move: isPureMoveObject(picked), expectedEpoch: env.controllerEpoch };
  },

  applyAction(env, action) {
    // KNOWN_BUGS #15: check idempotency, stale seq, and controllerEpoch BEFORE terminal check
    if (action.reqId && env.processedReqIds.includes(action.reqId)) {
      return env;
    }
    if (typeof action.seq === 'number' && action.seq < env.seq) {
      return env;
    }
    if (typeof action.expectedEpoch === 'number' && action.expectedEpoch < env.controllerEpoch) {
      return env;
    }
    if (env.phase === 'ended' || env.core.won) {
      return env;
    }

    const nextReqIds = action.reqId
      ? env.processedReqIds.concat(action.reqId).slice(-64)
      : env.processedReqIds.slice();

    if (action.type === '__deadlock') {
      return {
        ...env,
        phase: 'ended',
        deadlocked: true,
        seq: env.seq + 1,
        processedReqIds: nextReqIds
      };
    }

    const nextCore = Core.applyMove(env.core, action.move);
    assert.ok(nextCore, `Core.applyMove returned null for legal move ${JSON.stringify(action.move)}`);
    const nextTokens = env.moveTokens.length < 220
      ? env.moveTokens.concat(Core.encodeMoveToken(action.move))
      : env.moveTokens;
    const isDraw = action.move.type === 'draw';
    const nextStreak = isDraw ? env.drawStreak + 1 : 0;
    const fIncreased = Core.foundationCount(nextCore) > Core.foundationCount(env.core);
    const flipped = Boolean(nextCore.lastMove && nextCore.lastMove.flipped);
    const nextStagnant = (fIncreased || flipped) ? 0 : env.stagnantSteps + 1;

    return {
      phase: nextCore.won ? 'ended' : 'playing',
      seq: env.seq + 1,
      controllerEpoch: env.controllerEpoch,
      processedReqIds: nextReqIds,
      deadlocked: false,
      drawStreak: nextStreak,
      stagnantSteps: nextStagnant,
      stockCount: nextCore.stock.length,
      core: nextCore,
      moveTokens: nextTokens
    };
  },

  simulateReconnectTakeover(env) {
    return {
      ...env,
      seq: env.seq + 1,
      controllerEpoch: env.controllerEpoch + 1
    };
  },

  sanitizeStateForPlayer(env) {
    const vis = Core.getVisibleState(env.core);
    // Strict side-channel check directly on real Core.getVisibleState output:
    assert.equal(vis.seed, 0, '[#8 資訊隔離洩漏] getVisibleState leaked non-zero seed');
    if (!vis.puzzleId) {
      assert.equal(vis.dealNumber, 0, '[#8 資訊隔離洩漏] getVisibleState leaked dealNumber (=seed)');
    }
    for (let c = 0; c < 7; c++) {
      for (const card of vis.tableau[c]) {
        if (!card.up) {
          assert.equal(card.id, -1, `[#8 資訊隔離洩漏] face-down tableau card leaked in col ${c}`);
        }
      }
    }
    const seenSet = new Set(env.core.seenStockIds || []);
    for (let i = 0; i < vis.stock.length; i++) {
      if (!seenSet.has(env.core.stock[i])) {
        assert.equal(vis.stock[i], -1, `[#8 資訊隔離洩漏] unseen stock card leaked at index ${i}`);
      }
    }
    // Present stock as stockCount + empty array for shared checkInfoIsolation (fair memory keeps seenStockIds separately).
    return {
      ...vis,
      stock: [],
      stockCount: vis.stock.length
    };
  },

  checkCustomInvariants(env) {
    const s = env.core;
    assert.equal(Core.verifyConservation(s), true, '52-card conservation invariant failed');
    assert.equal(env.stockCount, s.stock.length, 'stockCount must mirror core.stock.length');
    assert.equal(Number.isInteger(s.score) && !Object.is(s.score, -0), true, `Invalid score: ${s.score}`);
    if (s.rules.scoring === 'standard') {
      assert.ok(s.score >= 0, `Standard score dropped below 0: ${s.score}`);
    }
    assert.equal(Number.isInteger(s.moves) && s.moves >= 0, true, `Invalid moves: ${s.moves}`);
    assert.equal(Number.isInteger(s.redealsUsed) && s.redealsUsed >= 0, true, `Invalid redealsUsed: ${s.redealsUsed}`);
    if (s.rules.redeals >= 0) {
      assert.ok(s.redealsUsed <= s.rules.redeals, `redealsUsed ${s.redealsUsed} exceeded limit ${s.rules.redeals}`);
    }
    // Tableau ordering invariant: no face-down card may appear above a face-up card, and non-empty top must be face-up.
    for (let c = 0; c < 7; c++) {
      const col = s.tableau[c];
      if (col.length > 0) {
        assert.equal(col[col.length - 1].up, true, `Top card of col ${c} must be face-up`);
      }
      let sawUp = false;
      for (const entry of col) {
        if (entry.up) sawUp = true;
        else assert.equal(sawUp, false, `Face-down card buried under face-up card in col ${c}`);
      }
    }
    if (s.won) {
      assert.equal(Core.foundationCount(s), 52, 'Won game must have 52 cards on foundations');
      assert.equal(Core.getLegalMoves(s).length, 0, 'Won game must have 0 legal moves');
      assert.equal(Core.applyMove(s, { type: 'draw' }), null, 'Won game must reject draw');
    }
    // Verify record export/import roundtrip occasionally on non-truncated games
    if (s.moves === 12 && env.moveTokens.length === 12) {
      const initOpts = s.puzzleId
        ? { puzzleId: s.puzzleId, rules: s.rules }
        : (s.dailyKey ? { dailyKey: s.dailyKey, rules: s.rules } : { seed: s.seed, rules: s.rules });
      const initState = Core.createGame(initOpts);
      const moves = env.moveTokens.map(tok => Core.decodeMoveToken(tok));
      const exported = Core.exportRecord(initState, moves, { elapsedSec: 17, score: s.score });
      const imported = Core.importRecord(exported);
      const tail = imported.states[imported.states.length - 1];
      assert.equal(JSON.stringify(tail.tableau), JSON.stringify(s.tableau), 'Record replay tableau mismatch');
      assert.equal(JSON.stringify(tail.foundations), JSON.stringify(s.foundations), 'Record replay foundations mismatch');
    }
  },

  serialize(env) {
    return JSON.stringify(env);
  },

  deserialize(raw) {
    return JSON.parse(raw);
  },

  deriveUIState(env) {
    const s = env.core;
    const stockLen = env.stockCount ?? s.stock.length;
    const canAuto = !s.won && Core.canAutoComplete(s);
    const fCount = Core.foundationCount(s);
    const downCount = Core.faceDownCount(s);
    return {
      stockLen,
      canAuto,
      fCount,
      downCount,
      moves: s.moves,
      score: s.score,
      won: s.won
    };
  },

  cleanup() {
    if (typeof globalThis.gc === 'function') globalThis.gc();
  }
};

// Also verify stale controllerEpoch rejection explicitly before running 1000 games
{
  const g0 = adapter.createGame(1);
  const g1 = adapter.simulateReconnectTakeover(g0);
  const staleMove = { move: { type: 'draw' }, expectedEpoch: g0.controllerEpoch, reqId: 'stale_epoch_1' };
  const afterStale = adapter.applyAction(g1, staleMove);
  assert.equal(adapter.serialize(afterStale), adapter.serialize(g1), 'Stale controllerEpoch move must be rejected');
  // Verify terminal idempotency order (KNOWN_BUGS #15)
  const ended = { ...g1, phase: 'ended', deadlocked: true, seq: 5 };
  const reqId = 'final_req_1';
  assert.equal(adapter.serialize(adapter.applyAction(ended, { move: { type: 'draw' }, reqId })), adapter.serialize(ended));
  assert.equal(adapter.serialize(adapter.applyAction(ended, { move: { type: 'draw' }, seq: 2 })), adapter.serialize(ended));
}

runStressTest(adapter, {
  games: 1000,
  maxActionsPerGame: 220,
  baseSeed: 42,
  allowedStates: ['playing', 'ended'],
  allowNegativeChips: true,
  maxHeapGrowthMB: 50,
  label: 'solitaire'
});
