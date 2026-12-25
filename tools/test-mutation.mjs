// Gate 4: Isolated Targeted Mutation Testing (12 P0/P1 mutants, must achieve 100% KILLED)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const coreOrig = readFileSync('solitaire-core.js', 'utf8');
const aiOrig = readFileSync('solitaire-ai.js', 'utf8');

const MUTANTS = [
  { name: 'M01: allow same-color tableau stack', file: 'core', find: 'return isRed(cardId) !== isRed(top.id) && faceOf(cardId) === faceOf(top.id) - 1;', rep: 'return faceOf(cardId) === faceOf(top.id) - 1;' },
  { name: 'M02: allow non-King on empty column', file: 'core', find: 'if (targetCol.length === 0) return faceOf(cardId) === 12; // King only', rep: 'if (targetCol.length === 0) return true; // mutated' },
  { name: 'M03: off-by-one rank in tableau stack', file: 'core', find: '&& faceOf(cardId) === faceOf(top.id) - 1;', rep: '&& faceOf(cardId) === faceOf(top.id);' },
  { name: 'M04: ignore suit mismatch on foundation', file: 'core', find: 'if (suitOf(cardId) !== suitIdx) return false;', rep: 'if (false) return false;' },
  { name: 'M05: skip face-up requirement on foundation', file: 'core', find: 'return faceOf(cardId) === foundationPile.length;', rep: 'return faceOf(cardId) <= foundationPile.length;' },
  { name: 'M06: break waste recycle reversal order', file: 'core', find: 'next.stock = next.waste.slice().reverse();', rep: 'next.stock = next.waste.slice();' },
  { name: 'M07: skip redeal limit enforcement', file: 'core', find: 'return lim < 0 || state.redealsUsed < lim;', rep: 'return true;' },
  { name: 'M08: skip auto-flip exposed tableau card', file: 'core', find: 'if (fromCol.length > 0 && !fromCol[fromCol.length - 1].up) {', rep: 'if (false) {' },
  { name: 'M09: corrupt standard score floor (allow < 0)', file: 'core', find: 'function clampStandardScore(v) {\n    return v <= 0 ? 0 : v;\n  }', rep: 'function clampStandardScore(v) {\n    return v;\n  }' },
  { name: 'M10: skip checksum validation on record import', file: 'core', find: "if (!kv.checksum || fnv1a(bodyLines.join('\\n')) !== kv.checksum.toLowerCase()) {", rep: 'if (false) {' },
  { name: 'M11: break victory detection (51 instead of 52)', file: 'core', find: 'return foundationCount(state) === 52;', rep: 'return foundationCount(state) === 51;' },
  { name: 'M12: leak hidden cards in fair getVisibleState', file: 'core', find: 'tableau: state.tableau.map(col => col.map(c => ({ id: c.up ? c.id : -1, up: c.up }))),', rep: 'tableau: state.tableau.map(col => col.map(c => ({ id: c.id, up: c.up }))),' }
];

const work = mkdtempSync(join(tmpdir(), 'solitaire-mut-'));
let killed = 0;

try {
  // Minimal fast killer harness combining differential + properties + record-share
  const harness = `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    const Core = createRequire(import.meta.url)('./solitaire-core.js');
    const AI = createRequire(import.meta.url)('./solitaire-ai.js');

    // M01/M02/M03: tableau placement legality
    assert.equal(Core.canPlaceOnTableau(Core.makeCard(2, 5), [{ id: Core.makeCard(1, 6), up: true }]), false);
    assert.equal(Core.canPlaceOnTableau(Core.makeCard(2, 11), []), false);
    assert.equal(Core.canPlaceOnTableau(Core.makeCard(2, 6), [{ id: Core.makeCard(0, 6), up: true }]), false);

    // M04/M05: foundation legality
    assert.equal(Core.canPlaceOnFoundation(Core.makeCard(1, 0), [], 0), false);
    assert.equal(Core.canPlaceOnFoundation(Core.makeCard(0, 0), [Core.makeCard(0, 0)], 0), false);

    // M06: recycle reverses waste order
    const g0 = Core.createGame({ seed: 1008, rules: { drawCount: 1, dealMode: 'winning', scoring: 'standard', redeals: -1 } });
    const origStockBottom = g0.stock[0];
    let g1 = g0;
    for (let i = 0; i < 24; i++) g1 = Core.applyMove(g1, { type: 'draw' });
    g1 = Core.applyMove(g1, { type: 'draw' });
    assert.equal(g1.stock[0], origStockBottom);

    // M07: redeal limit 0 prevents recycle
    let gNo = Core.createGame({ seed: 1008, rules: { drawCount: 1, dealMode: 'winning', scoring: 'vegas', redeals: 0 } });
    for (let i = 0; i < 24; i++) gNo = Core.applyMove(gNo, { type: 'draw' });
    assert.equal(Core.isLegalMove(gNo, { type: 'draw' }), false);

    // M08: moving top face-up flips exposed hidden card
    const pz1 = Core.createGame({ puzzleId: 'pz3-buried-ace' });
    const nextPz = Core.applyMove(pz1, { type: 't2t', from: 0, idx: 2, to: 3 });
    // Actually move HK onto empty? Let's test directly on standard game move or pz
    const gFlip = Core.createGame({ puzzleId: 'pz1-k-unlock' });
    const afterFlip = Core.applyMove(gFlip, { type: 't2f', from: 4, suit: 3 });
    assert.ok(afterFlip);
    const pz2 = Core.createGame({ puzzleId: 'pz8-double-flip' });
    const afterM = Core.applyMove(pz2, { type: 't2t', from: 1, idx: 1, to: 6 });
    assert.equal(afterM.tableau[1][0].up, true);

    // M09: standard score floors at 0 on recycle penalty
    assert.equal(g1.score, 0);

    // M10: record checksum rejects tampering
    const rec = Core.exportRecord(g0, [{ type: 'draw' }], { elapsedSec: 1, score: 0 });
    assert.throws(() => Core.importRecord(rec.replace('elapsed=1', 'elapsed=9')));

    // M11: 51 cards is NOT won, 52 cards IS won
    let cur = Core.createGame({ puzzleId: 'pz10-grand-finale' });
    let lastStep = null;
    for (let i = 0; i < 12; i++) {
      assert.equal(cur.won, false, 'Must not win before 52 foundation cards (step ' + i + ')');
      const mv = Core.getNextAutoCompleteMove(cur);
      assert.ok(mv);
      cur = Core.applyMove(cur, mv);
      lastStep = mv;
    }
    assert.equal(Core.foundationCount(cur), 52);
    assert.equal(cur.won, true);

    // M12: visible state masks face-down tableau cards
    const vis = Core.getVisibleState(g0);
    assert.equal(vis.tableau[1][0].id, -1);
  `;
  writeFileSync(join(work, 'kill.mjs'), harness);

  // Sanity: unmodified baseline must pass!
  writeFileSync(join(work, 'solitaire-core.js'), coreOrig);
  writeFileSync(join(work, 'solitaire-ai.js'), aiOrig);
  execFileSync(process.execPath, [join(work, 'kill.mjs')], { stdio: 'pipe' });

  for (const m of MUTANTS) {
    const src = m.file === 'core' ? coreOrig : aiOrig;
    const normSrc = src.replaceAll('\r\n', '\n');
    assert.ok(normSrc.includes(m.find), `Target snippet missing for ${m.name}`);
    const mutated = normSrc.replace(m.find, m.rep);
    writeFileSync(join(work, 'solitaire-core.js'), m.file === 'core' ? mutated : coreOrig);
    writeFileSync(join(work, 'solitaire-ai.js'), m.file === 'ai' ? mutated : aiOrig);
    let died = false;
    try {
      execFileSync(process.execPath, [join(work, 'kill.mjs')], { stdio: 'pipe' });
    } catch {
      died = true;
    }
    assert.equal(died, true, `SURVIVOR: ${m.name}`);
    killed++;
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(`PASS mutation: ${killed}/${MUTANTS.length} KILLED (100%)`);
