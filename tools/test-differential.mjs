// Gate 1: Independent Reference Model Differential Verification
// Re-implements Klondike rules independently without importing production helpers.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Core = createRequire(import.meta.url)('../solitaire-core.js');

const refSuit = id => Math.floor(id / 13);
const refRank = id => id % 13;
const refRed = id => refSuit(id) === 1 || refSuit(id) === 2;

function refClone(st) {
  return {
    stock: st.stock.slice(),
    waste: st.waste.slice(),
    foundations: st.foundations.map(f => f.slice()),
    tableau: st.tableau.map(c => c.map(x => ({ id: x.id, up: x.up }))),
    rules: { ...st.rules },
    score: st.score,
    moves: st.moves,
    redealsUsed: st.redealsUsed,
    won: st.won
  };
}

function refCanTableau(card, col) {
  if (col.length === 0) return refRank(card) === 12;
  const top = col[col.length - 1];
  return top.up && refRed(card) !== refRed(top.id) && refRank(card) + 1 === refRank(top.id);
}

function refCanFoundation(card, fPile, suit) {
  return refSuit(card) === suit && refRank(card) === fPile.length;
}

function refIsLegal(st, m) {
  if (st.won) return false;
  if (m.type === 'draw') {
    if (st.stock.length > 0) return true;
    return st.waste.length > 0 && (st.rules.redeals < 0 || st.redealsUsed < st.rules.redeals);
  }
  if (m.type === 'w2f') {
    if (!st.waste.length) return false;
    const c = st.waste[st.waste.length - 1];
    const s = m.suit == null ? refSuit(c) : m.suit;
    return refCanFoundation(c, st.foundations[s], s);
  }
  if (m.type === 'w2t') {
    if (!st.waste.length) return false;
    return refCanTableau(st.waste[st.waste.length - 1], st.tableau[m.to]);
  }
  if (m.type === 't2f') {
    const col = st.tableau[m.from];
    if (!col.length || !col[col.length - 1].up) return false;
    const c = col[col.length - 1].id;
    const s = m.suit == null ? refSuit(c) : m.suit;
    return refCanFoundation(c, st.foundations[s], s);
  }
  if (m.type === 't2t') {
    if (m.from === m.to) return false;
    const col = st.tableau[m.from];
    if (m.idx < 0 || m.idx >= col.length || !col[m.idx].up) return false;
    for (let i = m.idx; i < col.length - 1; i++) {
      if (!col[i + 1].up || refRed(col[i].id) === refRed(col[i + 1].id) || refRank(col[i].id) !== refRank(col[i + 1].id) + 1) return false;
    }
    return refCanTableau(col[m.idx].id, st.tableau[m.to]);
  }
  if (m.type === 'f2t') {
    const f = st.foundations[m.suit];
    if (!f.length) return false;
    return refCanTableau(f[f.length - 1], st.tableau[m.to]);
  }
  return false;
}

function refApply(st, m) {
  const n = refClone(st);
  let delta = 0;
  if (m.type === 'draw') {
    if (n.stock.length > 0) {
      const k = Math.min(n.rules.drawCount, n.stock.length);
      for (let i = 0; i < k; i++) n.waste.push(n.stock.pop());
    } else {
      n.stock = n.waste.slice().reverse();
      n.waste = [];
      n.redealsUsed++;
      if (n.rules.scoring === 'standard') {
        if (n.rules.drawCount === 1) delta = -100;
        else if (n.redealsUsed >= 4) delta = -20;
      }
    }
  } else if (m.type === 'w2f') {
    const c = n.waste.pop();
    n.foundations[refSuit(c)].push(c);
    delta = n.rules.scoring === 'standard' ? 10 : n.rules.scoring === 'vegas' ? 5 : 0;
  } else if (m.type === 'w2t') {
    n.tableau[m.to].push({ id: n.waste.pop(), up: true });
    delta = n.rules.scoring === 'standard' ? 5 : 0;
  } else if (m.type === 't2f') {
    const col = n.tableau[m.from];
    const c = col.pop().id;
    n.foundations[refSuit(c)].push(c);
    delta = n.rules.scoring === 'standard' ? 10 : n.rules.scoring === 'vegas' ? 5 : 0;
    if (col.length && !col[col.length - 1].up) {
      col[col.length - 1].up = true;
      if (n.rules.scoring === 'standard') delta += 5;
    }
  } else if (m.type === 't2t') {
    const from = n.tableau[m.from];
    n.tableau[m.to].push(...from.splice(m.idx));
    if (from.length && !from[from.length - 1].up) {
      from[from.length - 1].up = true;
      if (n.rules.scoring === 'standard') delta += 5;
    }
  } else if (m.type === 'f2t') {
    n.tableau[m.to].push({ id: n.foundations[m.suit].pop(), up: true });
    delta = n.rules.scoring === 'standard' ? -15 : n.rules.scoring === 'vegas' ? -5 : 0;
  }
  n.moves++;
  if (n.rules.scoring === 'standard') n.score = Math.max(0, n.score + delta);
  else if (n.rules.scoring === 'vegas') n.score += delta;
  else n.score = n.moves;
  n.won = n.foundations.reduce((s, f) => s + f.length, 0) === 52;
  return n;
}

const RULE_SETS = [
  { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
  { drawCount: 3, dealMode: 'random', scoring: 'standard', redeals: -1 },
  { drawCount: 1, dealMode: 'random', scoring: 'vegas', redeals: 0 },
  { drawCount: 3, dealMode: 'random', scoring: 'vegas', redeals: 2 },
  { drawCount: 1, dealMode: 'random', scoring: 'moves', redeals: -1 }
];

let checks = 0;
const rng = Core.mulberry32(20261225);

for (let i = 0; i < 200; i++) {
  const rules = RULE_SETS[i % RULE_SETS.length];
  let prod = Core.createGame({ seed: 5000 + i * 17, rules });
  let ref = refClone(prod);

  for (let step = 0; step < 80; step++) {
    // Check card conservation independently at every step
    const all = [
      ...prod.stock, ...prod.waste,
      ...prod.foundations.flat(),
      ...prod.tableau.flat().map(x => x.id)
    ];
    assert.equal(all.length, 52, `deal ${i} step ${step} len`);
    assert.equal(new Set(all).size, 52, `deal ${i} step ${step} unique`);

    // Spot-check random invalid & valid moves match reference legality
    const legal = Core.getLegalMoves(prod);
    for (const mv of legal) {
      assert.equal(refIsLegal(ref, mv), true, `legal mismatch ${JSON.stringify(mv)}`);
      checks++;
    }
    const probes = [
      { type: 'draw' },
      { type: 'w2f', suit: Math.floor(rng() * 4) },
      { type: 'w2t', to: Math.floor(rng() * 7) },
      { type: 't2f', from: Math.floor(rng() * 7), suit: Math.floor(rng() * 4) },
      { type: 't2t', from: Math.floor(rng() * 7), idx: Math.floor(rng() * 8), to: Math.floor(rng() * 7) },
      { type: 'f2t', suit: Math.floor(rng() * 4), to: Math.floor(rng() * 7) }
    ];
    for (const pm of probes) {
      assert.equal(Core.isLegalMove(prod, pm), refIsLegal(ref, pm), `probe mismatch ${JSON.stringify(pm)}`);
      checks++;
    }

    if (!legal.length || prod.won) break;
    const chosen = legal[Math.floor(rng() * legal.length)];
    prod = Core.applyMove(prod, chosen);
    ref = refApply(ref, chosen);
    assert.deepEqual(prod.stock, ref.stock);
    assert.deepEqual(prod.waste, ref.waste);
    assert.deepEqual(prod.foundations, ref.foundations);
    assert.deepEqual(prod.tableau, ref.tableau);
    assert.equal(prod.score, ref.score, `score mismatch ${rules.scoring}`);
    assert.equal(prod.moves, ref.moves);
    assert.equal(prod.redealsUsed, ref.redealsUsed);
    assert.equal(prod.won, ref.won);
    checks++;
  }
}

console.log(`PASS differential: 200 deals × 5 rule sets, ${checks} checks, 0 mismatches`);
