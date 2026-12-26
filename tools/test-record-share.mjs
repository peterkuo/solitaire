// Gate 5: Seed Deal, Daily Challenge, URL Hash Sync & Tamper-Proof Record Replay Verification
// (Single-player Klondike substitute for multiplayer P2P/Mental Poker gate, per approved spec exception.)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../solitaire-core.js');
const AI = require('../solitaire-ai.js');

// 1. Fixed seed deal reproducibility across calls & draw modes
for (const drawCount of [1, 3]) {
  const r = { drawCount, dealMode: 'winning', scoring: 'standard', redeals: -1 };
  const a = Core.createGame({ seed: 1008, rules: r });
  const b = Core.createGame({ seed: 1008, rules: r });
  assert.deepEqual(a.stock, b.stock);
  assert.deepEqual(a.tableau, b.tableau);
  assert.equal(Core.verifyConservation(a), true);
}

// 2. Daily challenge determinism by date string
const dA = Core.createGame({ dailyKey: '20261225', rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
const dB = Core.createGame({ dailyKey: '20261225', rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
const dC = Core.createGame({ dailyKey: '20261226', rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
assert.equal(dA.seed, dB.seed);
assert.deepEqual(dA.stock, dB.stock);
assert.notEqual(dA.dailyKey, dC.dailyKey);

// 3. Share hash encoding/decoding full-chain rule sync & invalid fallback
for (const rules of [
  { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 },
  { drawCount: 3, dealMode: 'random', scoring: 'vegas', redeals: 2 },
  { drawCount: 1, dealMode: 'random', scoring: 'moves', redeals: 0 }
]) {
  const g = Core.createGame({ seed: 12345, rules });
  const hash = Core.buildShareHash(g);
  const parsed = Core.parseShareHash(hash);
  assert.ok(parsed);
  assert.equal(parsed.seed, 12345);
  assert.deepEqual(parsed.rules, rules);
}
const dailyHash = Core.buildShareHash(dA);
const parsedDaily = Core.parseShareHash(dailyHash);
assert.equal(parsedDaily.dailyKey, '20261225');
const pzHash = Core.buildShareHash(Core.createGame({ puzzleId: 'pz5-foundation-pullback' }));
assert.equal(Core.parseShareHash(pzHash).puzzleId, 'pz5-foundation-pullback');

// Challenge benchmark hash roundtrip (bm / bt)
const benchHash = Core.buildShareHash(dA, { bestMoves: 92, bestTime: 108 });
assert.match(benchHash, /&bm=92&bt=108$/);
const parsedBench = Core.parseShareHash(benchHash);
assert.deepEqual(parsedBench.benchmark, { moves: 92, time: 108 });

// Winning seed pool expansion & Draw-3 Auto Complete check
assert.ok(Core.WINNING_SEEDS_D1.length >= 300, 'D1 winning seed pool should be >= 300');
assert.ok(Core.WINNING_SEEDS_D3.length >= 200, 'D3 winning seed pool should be >= 200');
{
  // Construct a Draw-3 all-face-up state with 3 cards in stock that can auto-complete
  const d3State = {
    stock: [Core.makeCard(2, 12), Core.makeCard(1, 12), Core.makeCard(0, 12)],
    waste: [],
    foundations: [
      Array.from({ length: 12 }, (_, f) => Core.makeCard(0, f)),
      Array.from({ length: 12 }, (_, f) => Core.makeCard(1, f)),
      Array.from({ length: 12 }, (_, f) => Core.makeCard(2, f)),
      Array.from({ length: 12 }, (_, f) => Core.makeCard(3, f))
    ],
    tableau: [[{ id: Core.makeCard(3, 12), up: true }], [], [], [], [], [], []],
    rules: { drawCount: 3, dealMode: 'winning', scoring: 'standard', redeals: -1 },
    dealNumber: 1, seed: 1, dailyKey: null, puzzleId: null,
    moves: 10, score: 100, redealsUsed: 0, won: false, seenStockIds: [], lastMove: null
  };
  assert.equal(Core.verifyConservation(d3State), true);
  assert.equal(Core.canAutoComplete(d3State), true, 'Draw-3 all-face-up trivial stock must allow Auto Complete');
  let cur = d3State;
  for (let i = 0; i < 20 && !cur.won; i++) {
    const mv = Core.getNextAutoCompleteMove(cur);
    assert.ok(mv, 'Draw-3 auto complete must return a valid move');
    cur = Core.applyMove(cur, mv);
  }
  assert.equal(cur.won, true, 'Draw-3 auto complete must finish to 52/52');
}

// Malicious / invalid URL hash must safely return null or fallback rules
assert.equal(Core.parseShareHash('#deal=<script>alert(1)</script>'), null);
assert.equal(Core.parseShareHash('#puzzle=nonexistent'), null);
assert.equal(Core.parseShareHash('#daily=invalid'), null);
const safeRules = Core.decodeRules('d9.x.z.99');
assert.deepEqual(safeRules, Core.DEFAULT_RULES);

// 4. Record export / import full replay roundtrip (seed + daily + puzzle)
{
  let st = Core.createGame({ seed: 1008, rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
  const init = Core.cloneState(st);
  const moves = [];
  for (let i = 0; i < 30; i++) {
    const mv = AI.chooseMove(st, 5);
    if (!mv) break;
    st = Core.applyMove(st, mv);
    moves.push(st.lastMove);
  }
  const exported = Core.exportRecord(init, moves, { elapsedSec: 47, score: st.score });
  assert.match(exported, /^SOLITAIRE-RECORD v1\n/);
  const imported = Core.importRecord(exported);
  const restored = imported.states[imported.states.length - 1];
  assert.deepEqual(restored.foundations, st.foundations);
  assert.deepEqual(restored.tableau, st.tableau);
  assert.equal(restored.moves, st.moves);
  assert.equal(imported.elapsedSec, 47);

  // Tamper tests: modified score, modified move, missing checksum, bad header
  assert.throws(() => Core.importRecord(exported.replace('elapsed=47', 'elapsed=1')));
  assert.throws(() => Core.importRecord(exported.replace(/checksum=[0-9a-f]+/, 'checksum=deadbeef')));
  assert.throws(() => Core.importRecord(exported.replace('SOLITAIRE-RECORD v1', 'FAKE v1')));
  // Construct validly signed record with illegal move token -> must still throw!
  const badBody = exported.split('\n').slice(0, -1).join('\n').replace(/moves=.*/, 'moves=wt0 tt0.99.1');
  const badSigned = badBody + '\nchecksum=' + Core.fnv1a(badBody);
  assert.throws(() => Core.importRecord(badSigned));
}

console.log('PASS record-share: seed reproducibility, daily challenge, hash rule sync, export/import & tamper detection OK');
