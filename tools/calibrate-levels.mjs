// Gate 3: L1–L6 Fair Hint Engine Monotonic Calibration Gate
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../solitaire-core.js');
const AI = require('../solitaire-ai.js');

const argDeals = process.argv.indexOf('--deals');
const countD1 = argDeals !== -1 && process.argv[argDeals + 1]
  ? Math.min(Core.WINNING_SEEDS_D1.length, Number(process.argv[argDeals + 1]))
  : Core.WINNING_SEEDS_D1.length;
const seedsD1 = Core.WINNING_SEEDS_D1.slice(0, countD1);
const seedsD3 = Core.WINNING_SEEDS_D3.slice(0, Math.min(Core.WINNING_SEEDS_D3.length, 40));

function bench(seeds, drawCount) {
  const rows = [];
  for (let lv = 1; lv <= 6; lv++) {
    let wins = 0, totalF = 0, illegal = 0;
    const times = [];
    for (const seed of seeds) {
      const st = Core.createGame({ seed, rules: { drawCount, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
      const res = AI.playAutoGame(st, lv, { maxSteps: 260 });
      if (res.won) wins++;
      totalF += res.foundations;
      illegal += res.illegal;
      for (const t of res.times) times.push(t);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)] || 0;
    const row = {
      lv,
      wins,
      total: seeds.length,
      winRate: wins / seeds.length,
      avgF: totalF / seeds.length,
      illegal,
      p95
    };
    rows.push(row);
    const limitMs = lv <= 5 ? 400 : 1000;
    assert.equal(illegal, 0, `D${drawCount} L${lv} had ${illegal} illegal moves`);
    assert.ok(p95 <= limitMs, `D${drawCount} L${lv} P95=${p95.toFixed(2)}ms exceeded ${limitMs}ms`);
  }
  return rows;
}

const d1 = bench(seedsD1, 1);
const d3 = bench(seedsD3, 3);

console.log(`=== Draw 1 Winning Deals (n=${seedsD1.length}) ===`);
for (const r of d1) {
  console.log(`  L${r.lv}: wins=${r.wins}/${r.total} (${(r.winRate * 100).toFixed(1)}%) avgF=${r.avgF.toFixed(2)} illegal=${r.illegal} p95=${r.p95.toFixed(2)}ms`);
}
console.log(`=== Draw 3 Winning Deals (n=${seedsD3.length}) ===`);
for (const r of d3) {
  console.log(`  L${r.lv}: wins=${r.wins}/${r.total} (${(r.winRate * 100).toFixed(1)}%) avgF=${r.avgF.toFixed(2)} illegal=${r.illegal} p95=${r.p95.toFixed(2)}ms`);
}

// Strict monotonic non-decreasing win rate and clear ladder gain from L1->L6 on Draw 1
for (let i = 1; i < d1.length; i++) {
  assert.ok(d1[i].wins >= d1[i - 1].wins, `D1 non-monotonic wins: L${i + 1}(${d1[i].wins}) < L${i}(${d1[i - 1].wins})`);
}
assert.ok(d1[5].winRate - d1[0].winRate >= 0.30, `D1 L6 must beat L1 by >=30pp (got ${((d1[5].winRate - d1[0].winRate) * 100).toFixed(1)}pp)`);
assert.ok(d1[5].avgF > d1[0].avgF + 10, 'D1 L6 avg foundation cards must vastly exceed L1');
assert.ok(d3[5].wins >= d3[0].wins + 5, 'D3 L6 must clearly beat L1');

console.log('PASS calibrate-levels: monotonic D1 curve, zero illegal moves, all P95 within budget');
