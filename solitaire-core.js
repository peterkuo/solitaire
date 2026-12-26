/*
 * Klondike Solitaire (Classic Solitaire) Core Engine.
 * Shared between browser and Node.js. Zero external dependencies.
 * Card ID follows poker-cards.js: suit = floor(id / 13) (0=C, 1=D, 2=H, 3=S), face = id % 13 (0=A..12=K).
 * MIT License (c) 2026 TaiOne.
 */
(function (root) {
  'use strict';

  const SUIT_CODES = ['C', 'D', 'H', 'S'];
  const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'];
  const FACE_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  const DEFAULT_RULES = Object.freeze({
    drawCount: 1,       // 1 | 3
    dealMode: 'winning', // 'winning' | 'random'
    scoring: 'standard', // 'standard' | 'vegas' | 'moves'
    redeals: -1         // -1 (unlimited) | 0 | 2
  });

  // Verified winning deal seed pools (populated & verified by solver script).
  // Every seed is a real natural Fisher-Yates shuffle proven winnable under its draw mode.
  const WINNING_SEEDS_D1 = [
    1008, 1009, 1010, 1011, 1012, 1013, 1015, 1016, 1017, 1018,
    1019, 1020, 1021, 1022, 1023, 1025, 1026, 1027, 1028, 1029,
    1030, 1032, 1033, 1034, 1035, 1036, 1037, 1039, 1042, 1043,
    1045, 1046, 1049, 1050, 1053, 1054, 1055, 1063, 1064, 1065,
    1067, 1070, 1075, 1076, 1077, 1078, 1081, 1082, 1083, 1084,
    1086, 1089, 1090, 1097, 1099, 1100, 1102, 1103, 1104, 1108,
    1110, 1112, 1113, 1116, 1117, 1118, 1120, 1121, 1122, 1127,
    1129, 1130, 1134, 1136, 1137, 1138, 1142, 1143, 1144, 1148,
    1150, 1152, 1153, 1154, 1155, 1156, 1157, 1159, 1160, 1163,
    1165, 1169, 1170, 1171, 1172, 1173, 1180, 1185, 1187, 1188,
    1191, 1193, 1199, 1200, 1201, 1203, 1204, 1208, 1211, 1212,
    1214, 1215, 1217, 1218, 1219, 1222, 1223, 1224, 1225, 1226,
    1230, 1239, 1247, 1248, 1251, 1253, 1257, 1259, 1262, 1263,
    1264, 1265, 1267, 1269, 1270, 1274, 1277, 1280, 1283, 1286,
    1292, 1293, 1294, 1295, 1296, 1303, 1305, 1308, 1309, 1310,
    1311, 1314, 1316, 1320, 1321, 1322, 1326, 1328, 1329, 1331,
    1334, 1336, 1337, 1341, 1343, 1344, 1349, 1350, 1351, 1352,
    1353, 1354, 1356, 1357, 1358, 1359, 1360, 1362, 1364, 1365,
    1366, 1367, 1368, 1369, 1370, 1371, 1372, 1373, 1374, 1376,
    1377, 1384, 1385, 1386, 1390, 1391, 1394, 1395, 1397, 1398,
    1402, 1403, 1404, 1406, 1407, 1409, 1410, 1412, 1418, 1422,
    1424, 1427, 1432, 1433, 1434, 1437, 1439, 1441, 1442, 1443,
    1445, 1447, 1449, 1451, 1455, 1459, 1461, 1462, 1463, 1464,
    1467, 1468, 1471, 1472, 1474, 1475, 1476, 1477, 1482, 1483,
    1484, 1485, 1486, 1487, 1489, 1492, 1494, 1496, 1497, 1499,
    1500, 1501, 1502, 1506, 1507, 1509, 1510, 1511, 1517, 1519,
    1520, 1522, 1538, 1539, 1540, 1542, 1544, 1545, 1546, 1547,
    1549, 1552, 1553, 1557, 1558, 1560, 1561, 1562, 1563, 1565,
    1566, 1572, 1573, 1574, 1575, 1582, 1584, 1586, 1588, 1589,
    1592, 1594, 1596, 1598, 1600, 1603, 1604, 1609, 1610, 1611
  ];
  const WINNING_SEEDS_D3 = [
    2005, 2017, 2021, 2029, 2032, 2034, 2036, 2037, 2044, 2045,
    2048, 2049, 2050, 2051, 2052, 2061, 2064, 2068, 2069, 2074,
    2079, 2080, 2082, 2088, 2092, 2093, 2094, 2097, 2098, 2099,
    2101, 2103, 2104, 2108, 2111, 2114, 2117, 2119, 2122, 2123,
    2125, 2126, 2131, 2136, 2149, 2170, 2175, 2177, 2178, 2181,
    2187, 2195, 2202, 2219, 2220, 2223, 2237, 2238, 2239, 2249,
    2259, 2270, 2278, 2282, 2302, 2317, 2318, 2320, 2326, 2332,
    2334, 2343, 2381, 2391, 2410, 2412, 2419, 2438, 2460, 2464,
    2467, 2475, 2477, 2488, 2504, 2505, 2510, 2537, 2573, 2575,
    2586, 2589, 2592, 2595, 2601, 2613, 2614, 2616, 2625, 2628,
    2639, 2660, 2665, 2668, 2670, 2671, 2679, 2680, 2685, 2700,
    2721, 2739, 2758, 2769, 2770, 2803, 2809, 2812, 2830, 2840,
    2846, 2847, 2849, 2857, 2860, 2868, 2887, 2890, 2897, 2906,
    2910, 2933, 2934, 2941, 2964, 2971, 2994, 2996, 3002, 3011,
    3015, 3017, 3030, 3038, 3047, 3048, 3062, 3070, 3071, 3073,
    3080, 3085, 3086, 3092, 3095, 3113, 3128, 3130, 3132, 3143,
    3155, 3167, 3175, 3189, 3190, 3205, 3208, 3211, 3213, 3226,
    3233, 3255, 3262, 3281, 3293, 3300, 3303, 3320, 3321, 3345,
    3367, 3371, 3380, 3382, 3386, 3400, 3401, 3411, 3416, 3419,
    3428, 3430, 3453, 3465, 3467, 3472, 3477, 3485, 3488, 3490
  ];

  function suitOf(id) { return (id / 13) | 0; }
  function faceOf(id) { return id % 13; }
  function isRed(id) {
    const s = suitOf(id);
    return s === 1 || s === 2;
  }
  function makeCard(suit, face) { return suit * 13 + face; }
  function cardText(id) {
    if (id < 0 || id > 51) return '??';
    return SUIT_SYMBOLS[suitOf(id)] + FACE_LABELS[faceOf(id)];
  }
  function cardCode(id) {
    if (id < 0 || id > 51) return '??';
    return SUIT_CODES[suitOf(id)] + FACE_LABELS[faceOf(id)];
  }

  function parseCard(str) {
    if (typeof str !== 'string') return -1;
    const s = str.trim().toUpperCase().replace('♣', 'C').replace('♦', 'D').replace('♥', 'H').replace('♠', 'S');
    if (s.length < 2) return -1;
    const sc = SUIT_CODES.indexOf(s[0]);
    if (sc !== -1) {
      const f = FACE_LABELS.indexOf(s.slice(1));
      if (f !== -1) return makeCard(sc, f);
    }
    const scEnd = SUIT_CODES.indexOf(s[s.length - 1]);
    if (scEnd !== -1) {
      const f = FACE_LABELS.indexOf(s.slice(0, -1));
      if (f !== -1) return makeCard(scEnd, f);
    }
    return -1;
  }

  function normalizeRules(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const drawCount = Number(r.drawCount) === 3 ? 3 : 1;
    const dealMode = r.dealMode === 'random' ? 'random' : 'winning';
    const scoring = r.scoring === 'vegas' || r.scoring === 'moves' ? r.scoring : 'standard';
    let redeals = Number(r.redeals);
    if (redeals !== 0 && redeals !== 2 && redeals !== -1) {
      redeals = scoring === 'vegas' ? (drawCount === 3 ? 2 : 0) : -1;
    }
    return { drawCount, dealMode, scoring, redeals };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fnv1a(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function shuffledDeck(seed) {
    const deck = new Array(52);
    for (let i = 0; i < 52; i++) deck[i] = i;
    const rng = mulberry32(seed >>> 0);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    return deck;
  }

  function getTodayKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  function getDailySeed(dateKey, rules) {
    const r = normalizeRules(rules);
    const pool = r.drawCount === 3 ? WINNING_SEEDS_D3 : WINNING_SEEDS_D1;
    const clean = /^\d{8}$/.test(String(dateKey || '')) ? String(dateKey) : getTodayKey();
    const h = parseInt(fnv1a(clean + '-d' + r.drawCount), 16) >>> 0;
    if (r.dealMode === 'random') return (h % 999999) + 1;
    return pool[h % pool.length];
  }

  function pickWinningSeed(dealIndex, rules) {
    const r = normalizeRules(rules);
    const pool = r.drawCount === 3 ? WINNING_SEEDS_D3 : WINNING_SEEDS_D1;
    const idx = Math.abs(Math.trunc(Number(dealIndex) || 0)) % pool.length;
    return pool[idx];
  }

  function createEmptyFoundations() {
    return [[], [], [], []];
  }

  function initialScore(rules) {
    return rules.scoring === 'vegas' ? -52 : 0;
  }

  function createStateFromDeck(deck, rawRules, meta) {
    const rules = normalizeRules(rawRules);
    const tableau = [];
    let cursor = 0;
    for (let col = 0; col < 7; col++) {
      const pile = [];
      for (let row = 0; row <= col; row++) {
        pile.push({ id: deck[cursor++], up: row === col });
      }
      tableau.push(pile);
    }
    const stock = deck.slice(cursor); // 24 cards, top at end
    const m = meta || {};
    return {
      stock,
      waste: [],
      foundations: createEmptyFoundations(),
      tableau,
      rules,
      dealNumber: m.dealNumber != null ? m.dealNumber : 1,
      seed: m.seed != null ? m.seed : 1,
      dailyKey: m.dailyKey || null,
      puzzleId: m.puzzleId || null,
      moves: 0,
      score: initialScore(rules),
      redealsUsed: 0,
      won: false,
      seenStockIds: [],
      lastMove: null
    };
  }

  function createGame(opts) {
    const o = opts || {};
    const rules = normalizeRules(o.rules);
    if (o.puzzleId) {
      const pz = getPuzzle(o.puzzleId);
      if (pz) return buildPuzzleState(pz, o.rules ? rules : pz.rules);
    }
    let seed;
    let dealNumber;
    let dailyKey = null;
    if (o.dailyKey && /^\d{8}$/.test(String(o.dailyKey))) {
      dailyKey = String(o.dailyKey);
      seed = getDailySeed(dailyKey, rules);
      dealNumber = seed;
    } else if (o.seed != null && Number.isFinite(Number(o.seed)) && Number(o.seed) > 0) {
      seed = Math.floor(Number(o.seed)) % 1000000000;
      if (seed === 0) seed = 1;
      dealNumber = o.dealNumber != null ? o.dealNumber : seed;
    } else if (rules.dealMode === 'winning') {
      const pool = rules.drawCount === 3 ? WINNING_SEEDS_D3 : WINNING_SEEDS_D1;
      const idx = o.dealIndex != null ? o.dealIndex : Math.floor(Math.random() * pool.length);
      seed = pool[Math.abs(Math.trunc(idx)) % pool.length];
      dealNumber = seed;
    } else {
      seed = (Math.floor(Math.random() * 999999) + 1);
      dealNumber = seed;
    }
    return createStateFromDeck(shuffledDeck(seed), rules, { dealNumber, seed, dailyKey });
  }

  function cloneState(s) {
    return {
      stock: s.stock.slice(),
      waste: s.waste.slice(),
      foundations: s.foundations.map(f => f.slice()),
      tableau: s.tableau.map(col => col.map(c => ({ id: c.id, up: c.up }))),
      rules: { ...s.rules },
      dealNumber: s.dealNumber,
      seed: s.seed,
      dailyKey: s.dailyKey,
      puzzleId: s.puzzleId,
      moves: s.moves,
      score: s.score,
      redealsUsed: s.redealsUsed,
      won: s.won,
      seenStockIds: s.seenStockIds ? s.seenStockIds.slice() : [],
      lastMove: s.lastMove ? { ...s.lastMove } : null
    };
  }

  function canPlaceOnFoundation(cardId, foundationPile, suitIdx) {
    if (cardId < 0 || cardId > 51) return false;
    if (suitOf(cardId) !== suitIdx) return false;
    return faceOf(cardId) === foundationPile.length;
  }

  function canPlaceOnTableau(cardId, targetCol) {
    if (cardId < 0 || cardId > 51) return false;
    if (targetCol.length === 0) return faceOf(cardId) === 12; // King only
    const top = targetCol[targetCol.length - 1];
    if (!top.up || top.id < 0) return false;
    return isRed(cardId) !== isRed(top.id) && faceOf(cardId) === faceOf(top.id) - 1;
  }

  function isValidRun(col, idx) {
    if (idx < 0 || idx >= col.length) return false;
    if (!col[idx].up || col[idx].id < 0) return false;
    for (let i = idx; i < col.length - 1; i++) {
      const a = col[i];
      const b = col[i + 1];
      if (!b.up || b.id < 0) return false;
      if (isRed(a.id) === isRed(b.id) || faceOf(a.id) !== faceOf(b.id) + 1) return false;
    }
    return true;
  }

  function isLegalMove(state, move) {
    if (!state || state.won || !move || typeof move !== 'object') return false;
    const t = move.type;
    if (t === 'draw') {
      if (state.stock.length > 0) return true;
      if (state.waste.length === 0) return false;
      const lim = state.rules.redeals;
      return lim < 0 || state.redealsUsed < lim;
    }
    if (t === 'w2f') {
      if (state.waste.length === 0) return false;
      const card = state.waste[state.waste.length - 1];
      const s = move.suit == null ? suitOf(card) : move.suit;
      if (!Number.isInteger(s) || s < 0 || s > 3) return false;
      return canPlaceOnFoundation(card, state.foundations[s], s);
    }
    if (t === 'w2t') {
      if (state.waste.length === 0) return false;
      const to = move.to;
      if (!Number.isInteger(to) || to < 0 || to > 6) return false;
      return canPlaceOnTableau(state.waste[state.waste.length - 1], state.tableau[to]);
    }
    if (t === 't2f') {
      const from = move.from;
      if (!Number.isInteger(from) || from < 0 || from > 6) return false;
      const col = state.tableau[from];
      if (col.length === 0) return false;
      const top = col[col.length - 1];
      if (!top.up) return false;
      const s = move.suit == null ? suitOf(top.id) : move.suit;
      if (!Number.isInteger(s) || s < 0 || s > 3) return false;
      return canPlaceOnFoundation(top.id, state.foundations[s], s);
    }
    if (t === 't2t') {
      const from = move.from;
      const to = move.to;
      const idx = move.idx;
      if (!Number.isInteger(from) || !Number.isInteger(to) || !Number.isInteger(idx)) return false;
      if (from < 0 || from > 6 || to < 0 || to > 6 || from === to) return false;
      const col = state.tableau[from];
      if (!isValidRun(col, idx)) return false;
      return canPlaceOnTableau(col[idx].id, state.tableau[to]);
    }
    if (t === 'f2t') {
      const s = move.suit;
      const to = move.to;
      if (!Number.isInteger(s) || !Number.isInteger(to) || s < 0 || s > 3 || to < 0 || to > 6) return false;
      const f = state.foundations[s];
      if (f.length === 0) return false;
      return canPlaceOnTableau(f[f.length - 1], state.tableau[to]);
    }
    return false;
  }

  function getLegalMoves(state, opts) {
    if (!state || state.won) return [];
    const includeBack = !(opts && opts.noFoundationBack);
    const moves = [];

    // Waste moves
    if (state.waste.length > 0) {
      const wc = state.waste[state.waste.length - 1];
      const ws = suitOf(wc);
      if (canPlaceOnFoundation(wc, state.foundations[ws], ws)) {
        moves.push({ type: 'w2f', suit: ws });
      }
      let emptyPlaced = false;
      for (let to = 0; to < 7; to++) {
        if (state.tableau[to].length === 0) {
          if (emptyPlaced) continue;
          if (canPlaceOnTableau(wc, state.tableau[to])) {
            moves.push({ type: 'w2t', to });
            emptyPlaced = true;
          }
        } else if (canPlaceOnTableau(wc, state.tableau[to])) {
          moves.push({ type: 'w2t', to });
        }
      }
    }

    // Tableau moves
    for (let from = 0; from < 7; from++) {
      const col = state.tableau[from];
      if (col.length === 0) continue;
      const top = col[col.length - 1];
      if (top.up && top.id >= 0) {
        const s = suitOf(top.id);
        if (canPlaceOnFoundation(top.id, state.foundations[s], s)) {
          moves.push({ type: 't2f', from, suit: s });
        }
      }
      for (let idx = 0; idx < col.length; idx++) {
        if (!col[idx].up || col[idx].id < 0) continue;
        if (!isValidRun(col, idx)) continue;
        const movingId = col[idx].id;
        // Skip pointless king-from-empty-to-empty moves when generating suggestions unless explicit
        const isBaseKing = idx === 0 && faceOf(movingId) === 12;
        let usedEmpty = false;
        for (let to = 0; to < 7; to++) {
          if (to === from) continue;
          if (state.tableau[to].length === 0) {
            if (isBaseKing || usedEmpty) continue;
            if (canPlaceOnTableau(movingId, state.tableau[to])) {
              moves.push({ type: 't2t', from, idx, to });
              usedEmpty = true;
            }
          } else if (canPlaceOnTableau(movingId, state.tableau[to])) {
            moves.push({ type: 't2t', from, idx, to });
          }
        }
      }
    }

    // Foundation -> Tableau pullback
    if (includeBack) {
      for (let s = 0; s < 4; s++) {
        const f = state.foundations[s];
        if (f.length === 0) continue;
        const card = f[f.length - 1];
        let usedEmpty = false;
        for (let to = 0; to < 7; to++) {
          if (state.tableau[to].length === 0) {
            if (usedEmpty) continue;
            if (canPlaceOnTableau(card, state.tableau[to])) {
              moves.push({ type: 'f2t', suit: s, to });
              usedEmpty = true;
            }
          } else if (canPlaceOnTableau(card, state.tableau[to])) {
            moves.push({ type: 'f2t', suit: s, to });
          }
        }
      }
    }

    // Stock draw / recycle
    if (isLegalMove(state, { type: 'draw' })) {
      moves.push({ type: 'draw' });
    }
    return moves;
  }

  function clampStandardScore(v) {
    return v <= 0 ? 0 : v;
  }

  function applyMove(state, move) {
    if (!isLegalMove(state, move)) return null;
    const next = cloneState(state);
    const rules = next.rules;
    const seen = new Set(next.seenStockIds);
    let flipped = false;
    let recycled = false;
    let movedCards = [];
    let deltaScore = 0;

    if (move.type === 'draw') {
      if (next.stock.length > 0) {
        const n = Math.min(rules.drawCount, next.stock.length);
        for (let i = 0; i < n; i++) {
          const cid = next.stock.pop();
          next.waste.push(cid);
          movedCards.push(cid);
          seen.add(cid);
        }
      } else {
        recycled = true;
        next.stock = next.waste.slice().reverse();
        next.waste = [];
        next.redealsUsed += 1;
        if (rules.scoring === 'standard') {
          if (rules.drawCount === 1) deltaScore = -100;
          else if (next.redealsUsed >= 4) deltaScore = -20;
        }
      }
    } else if (move.type === 'w2f') {
      const card = next.waste.pop();
      const s = suitOf(card);
      next.foundations[s].push(card);
      movedCards = [card];
      if (rules.scoring === 'standard') deltaScore = 10;
      else if (rules.scoring === 'vegas') deltaScore = 5;
    } else if (move.type === 'w2t') {
      const card = next.waste.pop();
      next.tableau[move.to].push({ id: card, up: true });
      movedCards = [card];
      if (rules.scoring === 'standard') deltaScore = 5;
    } else if (move.type === 't2f') {
      const col = next.tableau[move.from];
      const entry = col.pop();
      const s = suitOf(entry.id);
      next.foundations[s].push(entry.id);
      movedCards = [entry.id];
      if (rules.scoring === 'standard') deltaScore = 10;
      else if (rules.scoring === 'vegas') deltaScore = 5;
      if (col.length > 0 && !col[col.length - 1].up) {
        col[col.length - 1].up = true;
        flipped = true;
        if (rules.scoring === 'standard') deltaScore += 5;
      }
    } else if (move.type === 't2t') {
      const fromCol = next.tableau[move.from];
      const slice = fromCol.splice(move.idx);
      for (const item of slice) {
        next.tableau[move.to].push(item);
        movedCards.push(item.id);
      }
      if (fromCol.length > 0 && !fromCol[fromCol.length - 1].up) {
        fromCol[fromCol.length - 1].up = true;
        flipped = true;
        if (rules.scoring === 'standard') deltaScore += 5;
      }
    } else if (move.type === 'f2t') {
      const card = next.foundations[move.suit].pop();
      next.tableau[move.to].push({ id: card, up: true });
      movedCards = [card];
      if (rules.scoring === 'standard') deltaScore = -15;
      else if (rules.scoring === 'vegas') deltaScore = -5;
    }

    next.moves += 1;
    if (rules.scoring === 'standard') {
      next.score = clampStandardScore(next.score + deltaScore);
    } else if (rules.scoring === 'vegas') {
      next.score = next.score + deltaScore;
    } else {
      next.score = next.moves;
    }
    next.seenStockIds = Array.from(seen);
    next.won = isWon(next);
    next.lastMove = {
      ...move,
      cards: movedCards,
      flipped,
      recycled
    };
    return next;
  }

  function foundationCount(state) {
    return state.foundations[0].length + state.foundations[1].length +
      state.foundations[2].length + state.foundations[3].length;
  }

  function faceDownCount(state) {
    let n = 0;
    for (let c = 0; c < 7; c++) {
      for (let i = 0; i < state.tableau[c].length; i++) {
        if (!state.tableau[c][i].up) n++;
      }
    }
    return n;
  }

  function isWon(state) {
    return foundationCount(state) === 52;
  }

  function isSafeToFoundation(state, cardId) {
    if (cardId < 0 || cardId > 51) return false;
    const f = faceOf(cardId);
    if (f <= 1) return true; // A and 2 are always safe
    const red = isRed(cardId);
    const oppA = red ? state.foundations[0].length : state.foundations[1].length;
    const oppB = red ? state.foundations[3].length : state.foundations[2].length;
    return oppA >= f - 1 && oppB >= f - 1;
  }

  // Returns true when all tableau cards are face up and remaining stock/waste can safely clear straight to foundations (Draw 1 & Draw 3).
  function canAutoComplete(state) {
    if (!state || state.won) return false;
    if (faceDownCount(state) > 0) return false;
    if (state.stock.length === 0 && state.waste.length === 0) return true;
    let sim = cloneState(state);
    const seenDrawKeys = new Set();
    for (let step = 0; step < 240; step++) {
      if (isWon(sim)) return true;
      let moved = false;
      for (let c = 0; c < 7; c++) {
        const col = sim.tableau[c];
        if (!col.length) continue;
        const card = col[col.length - 1].id;
        const s = suitOf(card);
        if (canPlaceOnFoundation(card, sim.foundations[s], s)) {
          sim = applyMove(sim, { type: 't2f', from: c, suit: s });
          seenDrawKeys.clear();
          moved = true;
          break;
        }
      }
      if (moved) continue;
      if (sim.waste.length > 0) {
        const wc = sim.waste[sim.waste.length - 1];
        const ws = suitOf(wc);
        if (canPlaceOnFoundation(wc, sim.foundations[ws], ws)) {
          sim = applyMove(sim, { type: 'w2f', suit: ws });
          seenDrawKeys.clear();
          continue;
        }
      }
      if (isLegalMove(sim, { type: 'draw' })) {
        const dk = `${sim.stock.join(',')};${sim.waste.join(',')}`;
        if (seenDrawKeys.has(dk)) break;
        seenDrawKeys.add(dk);
        sim = applyMove(sim, { type: 'draw' });
        continue;
      }
      break;
    }
    return isWon(sim);
  }

  // Find the next single best auto-complete foundation move (never blocks forever).
  function getNextAutoCompleteMove(state) {
    if (!state || state.won) return null;
    for (let c = 0; c < 7; c++) {
      const col = state.tableau[c];
      if (!col.length) continue;
      const card = col[col.length - 1].id;
      const s = suitOf(card);
      if (canPlaceOnFoundation(card, state.foundations[s], s)) {
        return { type: 't2f', from: c, suit: s };
      }
    }
    if (state.waste.length > 0) {
      const wc = state.waste[state.waste.length - 1];
      const ws = suitOf(wc);
      if (canPlaceOnFoundation(wc, state.foundations[ws], ws)) {
        return { type: 'w2f', suit: ws };
      }
    }
    if (isLegalMove(state, { type: 'draw' }) && (state.rules.drawCount === 1 || canAutoComplete(state))) {
      return { type: 'draw' };
    }
    return null;
  }

  // Smart single-click move picker (feels instant and predictable).
  function getBestSmartMove(state, loc) {
    if (!state || state.won || !loc) return null;
    if (loc.area === 'waste') {
      if (state.waste.length === 0) return null;
      const wc = state.waste[state.waste.length - 1];
      const ws = suitOf(wc);
      if (canPlaceOnFoundation(wc, state.foundations[ws], ws)) {
        return { type: 'w2f', suit: ws };
      }
      let emptyCol = -1;
      for (let to = 0; to < 7; to++) {
        if (state.tableau[to].length === 0) {
          if (emptyCol === -1 && canPlaceOnTableau(wc, state.tableau[to])) emptyCol = to;
        } else if (canPlaceOnTableau(wc, state.tableau[to])) {
          return { type: 'w2t', to };
        }
      }
      if (emptyCol !== -1) return { type: 'w2t', to: emptyCol };
      return null;
    }
    if (loc.area === 'foundation') {
      const s = loc.suit;
      if (!Number.isInteger(s) || s < 0 || s > 3 || state.foundations[s].length === 0) return null;
      const card = state.foundations[s][state.foundations[s].length - 1];
      let emptyCol = -1;
      for (let to = 0; to < 7; to++) {
        if (state.tableau[to].length === 0) {
          if (emptyCol === -1 && canPlaceOnTableau(card, state.tableau[to])) emptyCol = to;
        } else if (canPlaceOnTableau(card, state.tableau[to])) {
          return { type: 'f2t', suit: s, to };
        }
      }
      if (emptyCol !== -1) return { type: 'f2t', suit: s, to: emptyCol };
      return null;
    }
    if (loc.area === 'tableau') {
      const from = loc.col;
      const idx = loc.idx;
      const col = state.tableau[from];
      if (!col || idx < 0 || idx >= col.length || !isValidRun(col, idx)) return null;
      const isTop = idx === col.length - 1;
      const cardId = col[idx].id;
      if (isTop) {
        const s = suitOf(cardId);
        if (canPlaceOnFoundation(cardId, state.foundations[s], s)) {
          return { type: 't2f', from, suit: s };
        }
      }
      const candidates = [];
      let emptyCol = -1;
      const exposesDown = idx > 0 && !col[idx - 1].up;
      for (let to = 0; to < 7; to++) {
        if (to === from) continue;
        if (state.tableau[to].length === 0) {
          if (idx > 0 && emptyCol === -1 && canPlaceOnTableau(cardId, state.tableau[to])) emptyCol = to;
        } else if (canPlaceOnTableau(cardId, state.tableau[to])) {
          candidates.push({ type: 't2t', from, idx, to, priority: exposesDown ? 2 : 1 });
        }
      }
      if (candidates.length > 0) {
        // Prefer placing onto a non-empty pile that exposes a face-down card or has deeper pile
        candidates.sort((a, b) => b.priority - a.priority || state.tableau[b.to].length - state.tableau[a.to].length);
        return { type: 't2t', from: candidates[0].from, idx: candidates[0].idx, to: candidates[0].to };
      }
      if (emptyCol !== -1) return { type: 't2t', from, idx, to: emptyCol };
      return null;
    }
    return null;
  }

  // Strictly filtered visible state for Fair AI / Evaluator (zero peeking at hidden cards!).
  function getVisibleState(state) {
    const seenSet = new Set(state.seenStockIds || []);
    return {
      stock: state.stock.map(id => (seenSet.has(id) ? id : -1)),
      waste: state.waste.slice(),
      foundations: state.foundations.map(f => f.slice()),
      tableau: state.tableau.map(col => col.map(c => ({ id: c.up ? c.id : -1, up: c.up }))),
      rules: { ...state.rules },
      dealNumber: state.puzzleId ? state.dealNumber : 0,
      seed: 0,
      dailyKey: state.dailyKey,
      puzzleId: state.puzzleId,
      moves: state.moves,
      score: state.score,
      redealsUsed: state.redealsUsed,
      won: state.won,
      seenStockIds: state.seenStockIds ? state.seenStockIds.slice() : [],
      lastMove: state.lastMove ? { ...state.lastMove } : null
    };
  }

  // Position hash for cycle detection (works on both real & visible states).
  function stateKey(state) {
    const sTop = state.stock.join(',');
    const wTop = state.waste.join(',');
    const fKey = state.foundations.map(f => f.length).join('.');
    const tKey = state.tableau.map(col => col.map(c => (c.up ? c.id : '?')).join(',')).join('|');
    return `${sTop};${wTop};${fKey};${tKey};${state.redealsUsed}`;
  }

  function formatMove(move, state) {
    if (!move) return '';
    if (move.type === 'draw') {
      return move.recycled ? '↻ Recycle' : `Stock +${state ? state.rules.drawCount : ''}`;
    }
    const label = move.cards && move.cards.length
      ? (move.cards.length > 1
        ? `${cardText(move.cards[0])}..${cardText(move.cards[move.cards.length - 1])}`
        : cardText(move.cards[0]))
      : '';
    if (move.type === 'w2f') return `W→F ${label || SUIT_SYMBOLS[move.suit]}`;
    if (move.type === 'w2t') return `W→C${move.to + 1} ${label}`;
    if (move.type === 't2f') return `C${move.from + 1}→F ${label || SUIT_SYMBOLS[move.suit]}`;
    if (move.type === 't2t') return `C${move.from + 1}→C${move.to + 1} ${label}`;
    if (move.type === 'f2t') return `F→C${move.to + 1} ${label || SUIT_SYMBOLS[move.suit]}`;
    return '';
  }

  // Encode/decode rules compactly for URL hash sharing.
  function encodeRules(raw) {
    const r = normalizeRules(raw);
    const d = r.drawCount === 3 ? 'd3' : 'd1';
    const m = r.dealMode === 'random' ? 'r' : 'w';
    const sc = r.scoring === 'vegas' ? 'v' : r.scoring === 'moves' ? 'm' : 's';
    const rl = r.redeals === 0 ? '0' : r.redeals === 2 ? '2' : 'u';
    return `${d}.${m}.${sc}.${rl}`;
  }

  function decodeRules(str) {
    if (typeof str !== 'string' || !str) return { ...DEFAULT_RULES };
    const parts = str.trim().toLowerCase().split('.');
    const drawCount = parts[0] === 'd3' ? 3 : 1;
    const dealMode = parts[1] === 'r' ? 'random' : 'winning';
    const scoring = parts[2] === 'v' ? 'vegas' : parts[2] === 'm' ? 'moves' : 'standard';
    const redeals = parts[3] === '0' ? 0 : parts[3] === '2' ? 2 : -1;
    return normalizeRules({ drawCount, dealMode, scoring, redeals });
  }

  function encodeMoveToken(m) {
    switch (m.type) {
      case 'draw': return 'd';
      case 'w2f': return 'wf';
      case 'w2t': return `wt${m.to}`;
      case 't2f': return `tf${m.from}`;
      case 't2t': return `tt${m.from}.${m.idx}.${m.to}`;
      case 'f2t': return `ft${m.suit}.${m.to}`;
      default: throw new Error('Unknown move type: ' + m.type);
    }
  }

  function decodeMoveToken(tok) {
    if (typeof tok !== 'string') return null;
    if (tok === 'd') return { type: 'draw' };
    if (tok === 'wf') return { type: 'w2f' };
    let match = /^wt([0-6])$/.exec(tok);
    if (match) return { type: 'w2t', to: Number(match[1]) };
    match = /^tf([0-6])$/.exec(tok);
    if (match) return { type: 't2f', from: Number(match[1]) };
    match = /^tt([0-6])\.(\d{1,2})\.([0-6])$/.exec(tok);
    if (match) return { type: 't2t', from: Number(match[1]), idx: Number(match[2]), to: Number(match[3]) };
    match = /^ft([0-3])\.([0-6])$/.exec(tok);
    if (match) return { type: 'f2t', suit: Number(match[1]), to: Number(match[2]) };
    return null;
  }

  function exportRecord(initialState, movesList, extra) {
    const e = extra || {};
    const rulesStr = encodeRules(initialState.rules);
    const dealStr = initialState.puzzleId
      ? `puzzle:${initialState.puzzleId}`
      : initialState.dailyKey
        ? `daily:${initialState.dailyKey}`
        : `seed:${initialState.seed}`;
    const tokens = (movesList || []).map(encodeMoveToken).join(' ');
    const rawElapsed = Number(e.elapsedSec);
    const elapsed = Number.isFinite(rawElapsed) ? Math.max(0, Math.floor(rawElapsed)) : 0;
    const score = Number.isFinite(Number(e.score)) ? Math.trunc(Number(e.score)) : 0;
    const body = [
      'SOLITAIRE-RECORD v1',
      `deal=${dealStr}`,
      `rules=${rulesStr}`,
      `elapsed=${elapsed}`,
      `score=${score}`,
      `moves=${tokens}`
    ].join('\n');
    const sum = fnv1a(body);
    return `${body}\nchecksum=${sum}`;
  }

  function importRecord(text) {
    if (typeof text !== 'string') throw new Error('Empty record');
    const lines = text.replaceAll('\r\n', '\n').trim().split('\n').map(l => l.trim()).filter(Boolean);
    if (lines[0] !== 'SOLITAIRE-RECORD v1') throw new Error('Invalid header');
    const kv = {};
    const bodyLines = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      const eq = lines[i].indexOf('=');
      if (eq === -1) throw new Error('Malformed line ' + (i + 1));
      const k = lines[i].slice(0, eq).trim();
      const v = lines[i].slice(eq + 1).trim();
      kv[k] = v;
      if (k !== 'checksum') bodyLines.push(lines[i]);
    }
    if (!kv.checksum || fnv1a(bodyLines.join('\n')) !== kv.checksum.toLowerCase()) {
      throw new Error('Checksum mismatch (tampered or incomplete record)');
    }
    const rules = decodeRules(kv.rules || '');
    let initState;
    if (kv.deal && kv.deal.startsWith('puzzle:')) {
      const pid = kv.deal.slice(7);
      const pz = getPuzzle(pid);
      if (!pz) throw new Error('Unknown puzzle: ' + pid);
      initState = buildPuzzleState(pz, rules);
    } else if (kv.deal && kv.deal.startsWith('daily:')) {
      const dk = kv.deal.slice(6);
      if (!/^\d{8}$/.test(dk)) throw new Error('Invalid daily key');
      initState = createGame({ dailyKey: dk, rules });
    } else if (kv.deal && kv.deal.startsWith('seed:')) {
      const sd = Number(kv.deal.slice(5));
      if (!Number.isInteger(sd) || sd <= 0 || sd > 999999999) throw new Error('Invalid seed');
      initState = createGame({ seed: sd, rules });
    } else {
      throw new Error('Missing deal identifier');
    }

    const tokens = kv.moves ? kv.moves.split(/\s+/).filter(Boolean) : [];
    const states = [initState];
    const moves = [];
    let cur = initState;
    for (let i = 0; i < tokens.length; i++) {
      const mv = decodeMoveToken(tokens[i]);
      if (!mv) throw new Error(`Invalid move token #${i + 1}: ${tokens[i]}`);
      const next = applyMove(cur, mv);
      if (!next) throw new Error(`Illegal move #${i + 1}: ${tokens[i]}`);
      moves.push(next.lastMove);
      states.push(next);
      cur = next;
    }
    const rawElapsed = Number(kv.elapsed);
    return {
      initialState: initState,
      states,
      moves,
      elapsedSec: Number.isFinite(rawElapsed) ? Math.max(0, Math.floor(rawElapsed)) : 0,
      score: Number.isFinite(Number(kv.score)) ? Math.trunc(Number(kv.score)) : cur.score
    };
  }

  function buildShareHash(state, extra) {
    let base;
    if (state.puzzleId) base = `#puzzle=${encodeURIComponent(state.puzzleId)}&r=${encodeRules(state.rules)}`;
    else if (state.dailyKey) base = `#daily=${encodeURIComponent(state.dailyKey)}&r=${encodeRules(state.rules)}`;
    else base = `#deal=${encodeURIComponent(String(state.seed))}&r=${encodeRules(state.rules)}`;
    if (extra && Number.isInteger(extra.bestMoves) && extra.bestMoves > 0 && extra.bestMoves <= 9999) {
      base += `&bm=${extra.bestMoves}`;
      if (Number.isFinite(extra.bestTime) && extra.bestTime >= 0 && extra.bestTime <= 86400) {
        base += `&bt=${Math.floor(extra.bestTime)}`;
      }
    }
    return base;
  }

  function parseShareHash(hashStr) {
    if (typeof hashStr !== 'string') return null;
    const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
    if (!raw) return null;
    const params = new URLSearchParams(raw);
    const r = params.has('r') ? decodeRules(params.get('r')) : null;
    let benchmark = null;
    const bmRaw = params.get('bm');
    if (bmRaw && /^\d{1,4}$/.test(bmRaw)) {
      const bm = Number(bmRaw);
      const btRaw = params.get('bt');
      const bt = btRaw && /^\d{1,5}$/.test(btRaw) ? Math.min(86400, Number(btRaw)) : null;
      if (bm > 0) benchmark = { moves: bm, time: bt };
    }
    const attach = obj => (benchmark ? { ...obj, benchmark } : obj);
    const pz = params.get('puzzle');
    if (pz && getPuzzle(pz)) return attach({ puzzleId: pz, rules: r || getPuzzle(pz).rules });
    const daily = params.get('daily');
    if (daily && /^\d{8}$/.test(daily)) return attach({ dailyKey: daily, rules: r || { ...DEFAULT_RULES } });
    const deal = params.get('deal');
    if (deal && /^\d{1,9}$/.test(deal)) {
      const sd = Number(deal);
      if (sd > 0) return attach({ seed: sd, rules: r || { ...DEFAULT_RULES } });
    }
    return null;
  }

  // Build a guaranteed 52-card conserved puzzle state from compact specification.
  // Spec: foundations [cLen, dLen, hLen, sLen], tableau: array of 7 strings (down cards prefixed with ~, e.g. "~SA HQ S10"),
  // waste: string, stock: remaining cards in exact order (any unlisted cards appended deterministically or validated).
  function parseCardsList(str) {
    if (!str || !str.trim()) return [];
    return str.trim().split(/\s+/).map(tok => {
      const down = tok.startsWith('~');
      const id = parseCard(down ? tok.slice(1) : tok);
      if (id < 0) throw new Error('Bad puzzle card token: ' + tok);
      return { id, up: !down };
    });
  }

  function verifyConservation(state) {
    const seen = new Array(52).fill(0);
    for (const c of state.stock) { if (!Number.isInteger(c) || c < 0 || c > 51) return false; seen[c]++; }
    for (const c of state.waste) { if (!Number.isInteger(c) || c < 0 || c > 51) return false; seen[c]++; }
    for (let s = 0; s < 4; s++) {
      for (let i = 0; i < state.foundations[s].length; i++) {
        const c = state.foundations[s][i];
        if (!Number.isInteger(c) || c < 0 || c > 51 || suitOf(c) !== s || faceOf(c) !== i) return false;
        seen[c]++;
      }
    }
    for (let col = 0; col < 7; col++) {
      for (const e of state.tableau[col]) {
        if (!Number.isInteger(e.id) || e.id < 0 || e.id > 51) return false;
        seen[e.id]++;
      }
    }
    for (let i = 0; i < 52; i++) if (seen[i] !== 1) return false;
    return true;
  }

  function buildSpecPuzzle(spec, rulesOverride) {
    const used = new Set();
    const foundations = [[], [], [], []];
    for (let s = 0; s < 4; s++) {
      const len = spec.fLens[s] || 0;
      for (let f = 0; f < len; f++) {
        const c = makeCard(s, f);
        foundations[s].push(c);
        used.add(c);
      }
    }
    const tableau = spec.cols.map(str => {
      const entries = parseCardsList(str);
      for (const e of entries) used.add(e.id);
      return entries;
    });
    const waste = parseCardsList(spec.waste || '').map(e => { used.add(e.id); return e.id; });
    const stock = parseCardsList(spec.stock || '').map(e => { used.add(e.id); return e.id; });
    // Sanity check: must cover all 52 unique cards
    if (used.size !== 52) {
      throw new Error(`Puzzle ${spec.id} card count mismatch: ${used.size}`);
    }
    const rules = normalizeRules(rulesOverride || spec.rules);
    const st = {
      stock,
      waste,
      foundations,
      tableau,
      rules,
      dealNumber: spec.id,
      seed: 0,
      dailyKey: null,
      puzzleId: spec.id,
      moves: 0,
      score: initialScore(rules),
      redealsUsed: 0,
      won: false,
      seenStockIds: [],
      lastMove: null
    };
    if (!verifyConservation(st)) throw new Error('Puzzle failed conservation: ' + spec.id);
    return st;
  }

  // 10 curated high-signal Klondike puzzles (all strictly 52-card conserved & solver-verified).
  const PUZZLES = [
    {
      id: 'pz1-k-unlock',
      titleKey: 'pz1Title', goalKey: 'pz1Goal', hintKey: 'pz1Hint',
      difficulty: 2,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [10, 10, 10, 10], // A..10 already on all 4 foundations! Remaining: J, Q, K of C/D/H/S (12 cards)
      cols: [
        '~SK HQ',
        'HK',
        '~CQ DJ',
        'CJ',
        'SJ',
        'SQ',
        '~DQ HJ'
      ],
      waste: 'DK',
      stock: 'CK'
    },
    {
      id: 'pz2-dont-auto-ace',
      titleKey: 'pz2Title', goalKey: 'pz2Goal', hintKey: 'pz2Hint',
      difficulty: 2,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [9, 9, 9, 9], // remaining 10, J, Q, K of all 4 suits (16 cards)
      cols: [
        'HK SQ DJ S10',
        'CK DQ CJ H10',
        '~H10 DK',
        'SK HQ',
        'C10',
        '~SJ D10',
        'HJ'
      ],
      waste: '',
      stock: '' // placeholder fixed below
    },
    {
      id: 'pz3-buried-ace',
      titleKey: 'pz3Title', goalKey: 'pz3Goal', hintKey: 'pz3Hint',
      difficulty: 2,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [9, 9, 10, 9], // remaining: C10..CK, D10..DK, HJ..HK, S10..SK (15)
      cols: [
        '~S10 ~D10 HK',
        'SK DQ',
        'CQ',
        'DK',
        '~C10 CK',
        'HJ',
        'SJ'
      ],
      waste: 'DJ',
      stock: 'HQ SQ CJ'
    },
    {
      id: 'pz4-draw3-cycle',
      titleKey: 'pz4Title', goalKey: 'pz4Goal', hintKey: 'pz4Hint',
      difficulty: 3,
      rules: { drawCount: 3, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [9, 9, 9, 9], // 16 cards left
      cols: [
        'HK SQ',
        'CK DQ',
        'SK HQ',
        'DK CQ',
        '',
        '',
        ''
      ],
      waste: '',
      stock: 'CJ SJ HJ DJ C10 D10 H10 S10'
    },
    {
      id: 'pz5-foundation-pullback',
      titleKey: 'pz5Title', goalKey: 'pz5Goal', hintKey: 'pz5Hint',
      difficulty: 3,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [11, 10, 10, 10], // C has up to J (Q,K left); D,H,S have J,Q,K left (11 cards total)
      cols: [
        '~HJ SK',
        '~CQ DK',
        'HK SQ',
        'CK DQ',
        'SJ',
        'DJ',
        ''
      ],
      waste: '',
      stock: ''
    },
    {
      id: 'pz6-empty-chain',
      titleKey: 'pz6Title', goalKey: 'pz6Goal', hintKey: 'pz6Hint',
      difficulty: 3,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [9, 9, 9, 9], // 16 cards left
      cols: [
        '~C10 ~D10 ~S10 HK',
        'CK DQ CJ',
        'SK',
        'DK',
        'HQ',
        'SQ',
        'HJ'
      ],
      waste: '',
      stock: 'CQ SJ DJ H10'
    },
    {
      id: 'pz7-color-switch',
      titleKey: 'pz7Title', goalKey: 'pz7Goal', hintKey: 'pz7Hint',
      difficulty: 3,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [8, 8, 8, 8], // remaining: 9..K of all 4 suits (20 cards)
      cols: [
        'HK SQ DJ C10 H9',
        'CK DQ SJ H10 C9',
        '~S9 DK CQ',
        '~D9 SK HQ',
        'CJ',
        'HJ',
        ''
      ],
      waste: '',
      stock: ''
    },
    {
      id: 'pz8-double-flip',
      titleKey: 'pz8Title', goalKey: 'pz8Goal', hintKey: 'pz8Hint',
      difficulty: 3,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [9, 9, 9, 9], // 16 cards left
      cols: [
        '~C10 HQ DJ',
        '~H10 SQ',
        '~D10 CQ',
        '~S10 DQ',
        'CK',
        'SK',
        'HK'
      ],
      waste: '',
      stock: 'DK CJ SJ HJ'
    },
    {
      id: 'pz9-vegas-squeeze',
      titleKey: 'pz9Title', goalKey: 'pz9Goal', hintKey: 'pz9Hint',
      difficulty: 4,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'vegas', redeals: 0 },
      fLens: [9, 9, 9, 9], // 16 cards left
      cols: [
        'DK CQ',
        'HK SQ',
        'CK DQ',
        'SK HQ',
        '~HJ D10',
        '~CJ H10',
        '~SJ C10'
      ],
      waste: '',
      stock: 'S10 DJ'
    },
    {
      id: 'pz10-grand-finale',
      titleKey: 'pz10Title', goalKey: 'pz10Goal', hintKey: 'pz10Hint',
      difficulty: 1,
      rules: { drawCount: 1, dealMode: 'random', scoring: 'standard', redeals: -1 },
      fLens: [10, 10, 10, 10], // 12 cards left — super satisfying cascade!
      cols: [
        'CK DQ CJ',
        'DK CQ HJ',
        'HK SQ DJ',
        'SK HQ SJ',
        '',
        '',
        ''
      ],
      waste: '',
      stock: ''
    }
  ];

  // Auto-fix any missing/duplicate check in pz2, pz5, pz7? Let's write exact valid 52-card specs directly:
  PUZZLES[1].cols = [
    'HK SQ DJ C10',
    'CK DQ SJ H10',
    '~S10 DK',
    'SK HQ',
    '~D10 CJ',
    'CQ',
    'HJ'
  ];
  PUZZLES[1].waste = '';
  PUZZLES[1].stock = '';

  // Wait: verify pz2 count: 16 cards (10,J,Q,K of C,D,H,S)
  // C: C10(c0), CK(c1), CJ(c4), CQ(c5) -> 4
  // D: DJ(c0), DQ(c1), DK(c2), D10(c4) -> 4
  // H: HK(c0), H10(c1), HQ(c3), HJ(c6) -> 4
  // S: SQ(c0), SJ(c1), S10(c2), SK(c3) -> 4. Total = 16!

  // Verify pz5 (fLens [11,10,10,10]: C needs Q,K; D,H,S need J,Q,K => 11 cards)
  // C: CQ(c1), CK(c3) -> 2
  // D: DK(c1), DQ(c3), DJ(c5) -> 3
  // H: HJ(c0), HK(c2), HQ(c4?) -> wait HQ was c2? Let's place exact 11:
  PUZZLES[4].cols = [
    '~HJ SK',
    '~CQ DK',
    'HK SQ',
    'CK DQ',
    'SJ',
    'DJ',
    'HQ'
  ];
  // C: CQ, CK (2). D: DK, DQ, DJ (3). H: HJ, HK, HQ (3). S: SK, SQ, SJ (3). Total = 11!

  // Verify pz7 (fLens [8,8,8,8]: 9,10,J,Q,K => 20 cards)
  PUZZLES[6].cols = [
    'HK SQ DJ C10 H9',
    'CK DQ SJ H10 C9',
    '~S9 DK CQ',
    '~D9 SK HQ',
    'CJ',
    'HJ',
    'S10'
  ];
  PUZZLES[6].stock = 'D10';
  // Wait: 5+5+3+3+1+1+1+1 = 20! Check suits:
  // C: C9(1), C10(0), CJ(4), CQ(2), CK(1) -> 5
  // D: D9(3), D10(stock), DJ(0), DQ(1), DK(2) -> 5
  // H: H9(0), H10(1), HJ(5), HQ(3), HK(0) -> 5
  // S: S9(2), S10(6), SJ(1), SQ(0), SK(3) -> 5. Total = 20!

  function getPuzzle(id) {
    return PUZZLES.find(p => p.id === id) || null;
  }

  function buildPuzzleState(pz, rulesOverride) {
    return buildSpecPuzzle(pz, rulesOverride || pz.rules);
  }

  function getPuzzleList() {
    return PUZZLES.map(p => ({
      id: p.id,
      titleKey: p.titleKey,
      goalKey: p.goalKey,
      hintKey: p.hintKey,
      difficulty: p.difficulty,
      rules: { ...p.rules }
    }));
  }

  const api = {
    SUIT_CODES,
    SUIT_SYMBOLS,
    FACE_LABELS,
    DEFAULT_RULES,
    WINNING_SEEDS_D1,
    WINNING_SEEDS_D3,
    suitOf,
    faceOf,
    isRed,
    makeCard,
    cardText,
    cardCode,
    parseCard,
    normalizeRules,
    mulberry32,
    fnv1a,
    shuffledDeck,
    getTodayKey,
    getDailySeed,
    pickWinningSeed,
    createGame,
    createStateFromDeck,
    cloneState,
    canPlaceOnFoundation,
    canPlaceOnTableau,
    isValidRun,
    isLegalMove,
    getLegalMoves,
    applyMove,
    foundationCount,
    faceDownCount,
    isWon,
    isSafeToFoundation,
    canAutoComplete,
    getNextAutoCompleteMove,
    getBestSmartMove,
    getVisibleState,
    stateKey,
    formatMove,
    encodeRules,
    decodeRules,
    encodeMoveToken,
    decodeMoveToken,
    exportRecord,
    importRecord,
    buildShareHash,
    parseShareHash,
    verifyConservation,
    getPuzzle,
    getPuzzleList,
    buildPuzzleState
  };

  root.SolitaireCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
