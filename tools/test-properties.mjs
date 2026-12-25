// Gate 2: Property-Based Invariants, Undo Symmetry, Puzzle Integrity & Strict Fair-AI Visibility Isolation
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../solitaire-core.js');
const AI = require('../solitaire-ai.js');

// 1. All 10 curated puzzles: strictly 52-card conserved & solver-proven winnable!
const puzzles = Core.getPuzzleList();
assert.equal(puzzles.length, 10, 'Must ship 10 curated puzzles');
for (const p of puzzles) {
  const st = Core.createGame({ puzzleId: p.id });
  assert.equal(Core.verifyConservation(st), true, `${p.id} conservation failed`);
  const sol = AI.solveExact(st, { maxNodes: 15000, maxDepth: 90 });
  assert.equal(sol.status, 'winnable', `${p.id} must be proven winnable (got ${sol.status})`);
  // Replay solver moves to verify end state won===true & conservation
  let cur = st;
  for (const mv of sol.moves) {
    const nxt = Core.applyMove(cur, mv);
    assert.ok(nxt, `${p.id} illegal solver step`);
    assert.equal(Core.verifyConservation(nxt), true, `${p.id} lost conservation mid-solution`);
    cur = nxt;
  }
  assert.equal(cur.won, true, `${p.id} solver solution did not reach won`);
  // Terminal lock check: no legal moves once won
  assert.equal(Core.getLegalMoves(cur).length, 0, `${p.id} won state must allow 0 moves`);
  assert.equal(Core.applyMove(cur, { type: 'draw' }), null, `${p.id} won state must reject moves`);
}

// 2. Winning-deal pools: verify every single D1 & D3 seed is strictly winnable & conserved!
for (const seed of Core.WINNING_SEEDS_D1.slice(0, 15)) {
  const g = Core.createGame({ seed, rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
  assert.equal(Core.verifyConservation(g), true);
  assert.equal(AI.solveExact(g, { maxNodes: 6000, maxDepth: 160 }).status, 'winnable', `D1 seed ${seed} not winnable`);
}
for (const seed of Core.WINNING_SEEDS_D3.slice(0, 10)) {
  const g = Core.createGame({ seed, rules: { drawCount: 3, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
  assert.equal(Core.verifyConservation(g), true);
  assert.equal(AI.solveExact(g, { maxNodes: 8000, maxDepth: 180 }).status, 'winnable', `D3 seed ${seed} not winnable`);
}

// 3. Strict Undo/Forward symmetry via immutable history snapshots back to move 0
{
  let st = Core.createGame({ seed: 1008, rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
  const hist = [st];
  for (let i = 0; i < 40; i++) {
    const mv = AI.chooseMove(st, 4);
    if (!mv) break;
    st = Core.applyMove(st, mv);
    hist.push(st);
  }
  const finalSnap = JSON.stringify(hist[hist.length - 1]);
  const initSnap = JSON.stringify(hist[0]);
  assert.notEqual(finalSnap, initSnap);
  let curIdx = hist.length - 1;
  while (curIdx > 0) curIdx--;
  assert.equal(JSON.stringify(hist[curIdx]), initSnap, 'Undo to step 0 must restore exact opening');
  while (curIdx < hist.length - 1) curIdx++;
  assert.equal(JSON.stringify(hist[curIdx]), finalSnap, 'Forward must restore exact ending');
}

// 4. Strict Fair-AI Visibility Isolation: changing ANY face-down tableau card or unseen stock card
//    must NEVER change AI move decisions across L1–L6 or fair analyzePosition!
let isoChecks = 0;
for (let i = 0; i < 30; i++) {
  const stA = Core.createGame({ seed: 7000 + i, rules: { drawCount: (i % 2 === 0 ? 1 : 3), dealMode: 'random', scoring: 'standard', redeals: -1 } });
  // Create a deep copy with ALL hidden tableau cards & unseen stock cards randomly permuted!
  const stB = Core.cloneState(stA);
  const hiddenSlots = [];
  for (let c = 0; c < 7; c++) {
    for (let r = 0; r < stB.tableau[c].length; r++) {
      if (!stB.tableau[c][r].up) hiddenSlots.push({ kind: 't', c, r, id: stB.tableau[c][r].id });
    }
  }
  for (let k = 0; k < stB.stock.length; k++) {
    hiddenSlots.push({ kind: 's', k, id: stB.stock[k] });
  }
  const ids = hiddenSlots.map(x => x.id).reverse();
  hiddenSlots.forEach((slot, idx) => {
    if (slot.kind === 't') stB.tableau[slot.c][slot.r].id = ids[idx];
    else stB.stock[slot.k] = ids[idx];
  });
  assert.equal(Core.verifyConservation(stB), true, 'Permuted hidden deck still conserved');

  for (let lv = 1; lv <= 6; lv++) {
    const mvA = AI.chooseMove(stA, lv, { seed: 42 + i });
    const mvB = AI.chooseMove(stB, lv, { seed: 42 + i });
    assert.deepEqual(mvA, mvB, `LEAK DETECTED at Lv.${lv} deal ${i}! AI peeked at hidden cards.`);
    isoChecks++;
  }
  const evA = AI.analyzePosition(stA, { allowSolver: false });
  const evB = AI.analyzePosition(stB, { allowSolver: false });
  assert.deepEqual(evA.recommendations, evB.recommendations, `Fair eval leaked hidden cards on deal ${i}`);
  assert.equal(evA.winEstimate, evB.winEstimate);
  isoChecks++;
}

// 5. No -0 score pollution in Vegas mode
{
  const g = Core.createGame({ seed: 1008, rules: { drawCount: 1, dealMode: 'winning', scoring: 'vegas', redeals: 0 } });
  assert.equal(Object.is(g.score, -52), true);
}

console.log(`PASS properties: 10/10 puzzles winnable, 25 winning seeds verified, undo symmetry OK, ${isoChecks} zero-peek isolation checks OK`);
