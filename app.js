/*
 * Klondike Solitaire UI Controller.
 * Zero external dependencies. MIT License (c) 2026 TaiOne.
 */
'use strict';

(function () {
  const STORE_KEY = 'solitaire:state:v1';
  const SCHEMA_VER = 1;
  const Core = window.SolitaireCore;
  const AI = window.SolitaireAI;
  const Cards = window.PokerCards;

  const $ = id => document.getElementById(id);

  // ---------- Safe Persistent Storage ----------
  function readStore() {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || data.schemaVersion !== SCHEMA_VER) return null;
      return data;
    } catch {
      return null;
    }
  }

  function writeStore(obj) {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({ ...obj, schemaVersion: SCHEMA_VER }));
    } catch { /* ignore quota / private mode errors */ }
  }

  function emptyStats() {
    return {
      d1: { played: 0, wins: 0, bestMoves: null, bestTime: null },
      d3: { played: 0, wins: 0, bestMoves: null, bestTime: null }
    };
  }

  // ---------- App Runtime State ----------
  const saved = readStore() || {};
  let langPref = saved.langPref || 'auto';
  let currentLang = resolveLang();
  let feltTheme = ['pine', 'linen', 'navy', 'dark'].includes(saved.feltTheme) ? saved.feltTheme : 'pine';
  let fourColor = Boolean(saved.fourColor);
  let level = Math.max(1, Math.min(6, Number(saved.level) || 6));
  let evalEnabled = false;
  let allowSolver = false;
  let stats = saved.stats && saved.stats.d1 && saved.stats.d3 ? saved.stats : emptyStats();
  let rules = Core.normalizeRules(saved.rules || Core.DEFAULT_RULES);

  let history = [];      // array of Solitaire states
  let movesLog = [];     // array of lastMove objects (length === history.length - 1)
  let cursor = 0;        // index in history
  let elapsedSec = 0;
  let timerId = null;
  let timerRunning = false;
  let autoTimerId = null;
  let countedStartedKey = null;
  let countedWonKey = null;
  let hintHighlight = null; // { area, col?, idx?, suit? }
  let lastTapMoveTime = 0;
  let lastAbandonedGame = null;
  let challengeTarget = null;
  let shareTargetState = null;
  let dragState = null;

  // ---------- Localization ----------
  function resolveLang() {
    try {
      const qs = new URLSearchParams(location.search).get('lang');
      if (qs && Object.prototype.hasOwnProperty.call(messages, qs)) return qs;
    } catch { /* ignore */ }
    if (langPref && langPref !== 'auto' && Object.prototype.hasOwnProperty.call(messages, langPref)) {
      return langPref;
    }
    return detectLanguage(navigator.languages, navigator.language);
  }

  function t(key, vars) {
    const dict = messages[currentLang] || messages.en;
    let str = dict[key] != null ? dict[key] : (messages.en[key] != null ? messages.en[key] : key);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll('{' + k + '}', String(v));
      }
    }
    return str;
  }

  function applyLanguage() {
    currentLang = resolveLang();
    const isRtl = currentLang === 'ar';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.title = t('appTitle');
    const verEl = $('version');
    if (verEl && typeof RELEASE === 'string') {
      verEl.textContent = `${RELEASE} by TaiOne`;
    }

    document.querySelectorAll('[data-text]').forEach(el => {
      const k = el.getAttribute('data-text');
      if (k) el.textContent = t(k);
    });

    // Rebuild language dropdown keeping native names
    const sel = $('language');
    if (sel) {
      const targetVal = langPref === 'auto' ? 'auto' : currentLang;
      if (sel.options.length !== Object.keys(messages).length + 1) {
        sel.replaceChildren();
        const autoOpt = document.createElement('option');
        autoOpt.value = 'auto';
        autoOpt.textContent = t('auto');
        sel.appendChild(autoOpt);
        for (const [code, dict] of Object.entries(messages)) {
          const opt = document.createElement('option');
          opt.value = code;
          opt.textContent = dict.name;
          sel.appendChild(opt);
        }
      } else {
        sel.options[0].textContent = t('auto');
      }
      sel.value = targetVal;
    }

    // Rebuild level selector
    const lvSel = $('levelSelect');
    if (lvSel) {
      lvSel.replaceChildren();
      for (let i = 1; i <= 6; i++) {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = t('aiLevel', { n: i });
        lvSel.appendChild(opt);
      }
      lvSel.value = String(level);
    }

    const shareBtn = $('shareBtn');
    if (shareBtn) { shareBtn.title = t('share'); shareBtn.setAttribute('aria-label', t('share')); }
    const helpBtn = $('help');
    if (helpBtn) { helpBtn.title = t('help'); helpBtn.setAttribute('aria-label', t('help')); }

    renderAll();
  }

  function applyAppearance() {
    document.documentElement.dataset.felt = feltTheme;
    if ($('helpFeltSelect')) $('helpFeltSelect').value = feltTheme;
    if ($('helpFourColor')) $('helpFourColor').checked = fourColor;
  }

  function savePreferencesAndSession() {
    const st = currentState();
    const recordObj = {
      langPref,
      feltTheme,
      fourColor,
      level,
      rules,
      stats
    };
    if (st && !st.won) {
      recordObj.activeGame = {
        deal: st.puzzleId ? { puzzleId: st.puzzleId } : (st.dailyKey ? { dailyKey: st.dailyKey } : { seed: st.seed }),
        rules: st.rules,
        moves: movesLog.slice(0, cursor).map(m => Core.encodeMoveToken(m)),
        elapsedSec
      };
    } else {
      recordObj.activeGame = null;
    }
    writeStore(recordObj);
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function hideToast() {
    const el = $('appToast');
    if (!el) return;
    clearTimeout(toastTimer);
    toastTimer = null;
    try {
      if (el.matches(':popover-open')) el.hidePopover();
    } catch {
      el.hidden = true;
    }
    el.classList.remove('has-action');
  }

  function showToast(msg, opts) {
    const el = $('appToast');
    if (!el) return;
    const o = opts || {};
    el.replaceChildren();
    if (o.actionText && typeof o.onAction === 'function') {
      el.classList.add('has-action');
      const span = document.createElement('span');
      span.textContent = msg;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action-btn';
      btn.textContent = o.actionText;
      btn.onclick = () => {
        hideToast();
        o.onAction();
      };
      el.append(span, btn);
    } else {
      el.classList.remove('has-action');
      el.textContent = msg;
    }
    try {
      if (!el.matches(':popover-open')) el.showPopover();
    } catch {
      el.hidden = false;
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, o.duration || (o.actionText ? 5500 : 1850));
  }

  // ---------- Core State Helpers ----------
  function currentState() {
    return history[cursor];
  }

  function gameKeyOf(st) {
    if (!st) return '';
    if (st.puzzleId) return 'p:' + st.puzzleId;
    if (st.dailyKey) return 'd:' + st.dailyKey + ':d' + st.rules.drawCount;
    return 's:' + st.seed + ':d' + st.rules.drawCount + ':' + st.rules.scoring;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function stopAutoComplete() {
    if (autoTimerId) {
      clearTimeout(autoTimerId);
      autoTimerId = null;
    }
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    timerRunning = false;
  }

  function ensureTimerStarted() {
    const st = currentState();
    if (!st || st.won || timerRunning) return;
    timerRunning = true;
    timerId = setInterval(() => {
      const cur = currentState();
      if (!cur || cur.won || document.hidden) return;
      elapsedSec += 1;
      const tm = $('hudTime');
      if (tm) tm.textContent = formatTime(elapsedSec);
    }, 1000);
  }

  function clearDrag() {
    if (!dragState) return;
    dragState = null;
    const ghost = $('dragGhost');
    if (ghost) {
      ghost.hidden = true;
      ghost.replaceChildren();
    }
    clearDropHighlights();
    document.querySelectorAll('.is-dragging').forEach(n => n.classList.remove('is-dragging'));
  }

  function cleanup(opts) {
    stopAutoComplete();
    stopTimer();
    clearDrag();
    if (opts && opts.clearToast && toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function startNewGame(opts) {
    cleanup();
    const o = opts || {};
    const targetRules = Core.normalizeRules(o.rules || rules);
    const st = Core.createGame({
      seed: o.seed,
      dailyKey: o.dailyKey,
      puzzleId: o.puzzleId,
      rules: targetRules
    });
    if (!o.puzzleId) rules = { ...st.rules };
    history = [st];
    movesLog = [];
    cursor = 0;
    elapsedSec = 0;
    hintHighlight = null;
    lastTapMoveTime = 0;
    countedStartedKey = null;
    countedWonKey = null;
    challengeTarget = o.benchmark || null;
    if ($('roundResult')) $('roundResult').hidden = true;
    savePreferencesAndSession();
    renderAll();
  }

  function restoreAbandonedGame() {
    if (!lastAbandonedGame) return;
    const snap = lastAbandonedGame;
    lastAbandonedGame = null;
    cleanup();
    history = snap.history.map(Core.cloneState);
    movesLog = snap.movesLog.slice();
    cursor = snap.cursor;
    elapsedSec = snap.elapsedSec;
    rules = { ...snap.rules };
    countedStartedKey = snap.countedStartedKey;
    countedWonKey = snap.countedWonKey;
    challengeTarget = snap.challengeTarget;
    hintHighlight = null;
    const cur = currentState();
    if (cur && !cur.won && cur.moves > 0) ensureTimerStarted();
    if ($('roundResult')) $('roundResult').hidden = !(cur && cur.won);
    savePreferencesAndSession();
    renderAll();
    showToast(t('restoredPrevDeal'));
  }

  function startNewGameWithUndo(opts) {
    const st = currentState();
    const hadProgress = Boolean(st && st.moves > 0 && !st.won);
    if (hadProgress) {
      lastAbandonedGame = {
        history: history.map(Core.cloneState),
        movesLog: movesLog.slice(),
        cursor,
        elapsedSec,
        rules: { ...rules },
        countedStartedKey,
        countedWonKey,
        challengeTarget: challengeTarget ? { ...challengeTarget } : null
      };
    } else {
      lastAbandonedGame = null;
    }
    startNewGame(opts);
    if (hadProgress) {
      showToast(t('newDealToast'), {
        actionText: t('restorePrevDeal'),
        onAction: restoreAbandonedGame,
        duration: 5500
      });
    }
  }

  function replayCurrentDeal() {
    const st = history[0];
    if (!st) return;
    cleanup();
    history = [Core.cloneState(st)];
    movesLog = [];
    cursor = 0;
    elapsedSec = 0;
    hintHighlight = null;
    lastTapMoveTime = 0;
    countedStartedKey = null;
    countedWonKey = null;
    challengeTarget = o.benchmark || null;
    if ($('roundResult')) $('roundResult').hidden = true;
    savePreferencesAndSession();
    renderAll();
  }

  function restoreAbandonedGame() {
    if (!lastAbandonedGame) return;
    const snap = lastAbandonedGame;
    lastAbandonedGame = null;
    cleanup();
    history = snap.history.map(Core.cloneState);
    movesLog = snap.movesLog.slice();
    cursor = snap.cursor;
    elapsedSec = snap.elapsedSec;
    rules = { ...snap.rules };
    countedStartedKey = snap.countedStartedKey;
    countedWonKey = snap.countedWonKey;
    challengeTarget = snap.challengeTarget;
    hintHighlight = null;
    const cur = currentState();
    if (cur && !cur.won && cur.moves > 0) ensureTimerStarted();
    if ($('roundResult')) $('roundResult').hidden = !(cur && cur.won);
    savePreferencesAndSession();
    renderAll();
    showToast(t('restoredPrevDeal'));
  }

  function startNewGameWithUndo(opts) {
    const st = currentState();
    const hadProgress = Boolean(st && st.moves > 0 && !st.won);
    if (hadProgress) {
      lastAbandonedGame = {
        history: history.map(Core.cloneState),
        movesLog: movesLog.slice(),
        cursor,
        elapsedSec,
        rules: { ...rules },
        countedStartedKey,
        countedWonKey,
        challengeTarget: challengeTarget ? { ...challengeTarget } : null
      };
    } else {
      lastAbandonedGame = null;
    }
    startNewGame(opts);
    if (hadProgress) {
      showToast(t('newDealToast'), {
        actionText: t('restorePrevDeal'),
        onAction: restoreAbandonedGame,
        duration: 5500
      });
    }
  }

  function markGameStartedIfNeeded(st) {
    const gk = gameKeyOf(st);
    if (!st.puzzleId && countedStartedKey !== gk) {
      countedStartedKey = gk;
      const bucket = st.rules.drawCount === 3 ? stats.d3 : stats.d1;
      bucket.played += 1;
    }
  }

  function markGameWonIfNeeded(st) {
    if (!st.won) return;
    stopTimer();
    stopAutoComplete();
    markGameStartedIfNeeded(st);
    const gk = gameKeyOf(st);
    if (!st.puzzleId && countedWonKey !== gk) {
      countedWonKey = gk;
      const bucket = st.rules.drawCount === 3 ? stats.d3 : stats.d1;
      bucket.wins += 1;
      if (bucket.bestMoves == null || st.moves < bucket.bestMoves) bucket.bestMoves = st.moves;
      if (bucket.bestTime == null || elapsedSec < bucket.bestTime) bucket.bestTime = elapsedSec;
    }
  }

  function commitMove(move, opts) {
    const st = currentState();
    if (!st || st.won) return false;
    const next = Core.applyMove(st, move);
    if (!next) return false;
    if (!(opts && opts.fromAuto)) stopAutoComplete();
    lastAbandonedGame = null;
    ensureTimerStarted();
    markGameStartedIfNeeded(st);

    if (cursor < history.length - 1) {
      history = history.slice(0, cursor + 1);
      movesLog = movesLog.slice(0, cursor);
    }
    history.push(next);
    movesLog.push(next.lastMove);
    cursor = history.length - 1;
    hintHighlight = null;
    if (next.won) markGameWonIfNeeded(next);
    savePreferencesAndSession();
    renderAll();
    return true;
  }

  function undoMove() {
    stopAutoComplete();
    clearDrag();
    if (cursor <= 0) return;
    cursor -= 1;
    hintHighlight = null;
    const cur = currentState();
    if (cur && !cur.won && cur.moves > 0) ensureTimerStarted();
    if ($('roundResult')) $('roundResult').hidden = true;
    savePreferencesAndSession();
    renderAll();
  }

  function forwardMove() {
    stopAutoComplete();
    clearDrag();
    if (cursor >= history.length - 1) return;
    cursor += 1;
    hintHighlight = null;
    const cur = currentState();
    if (cur.won) markGameWonIfNeeded(cur);
    else if (cur.moves > 0) ensureTimerStarted();
    savePreferencesAndSession();
    renderAll();
  }

  function jumpToStep(stepIdx) {
    stopAutoComplete();
    clearDrag();
    const target = Math.max(0, Math.min(history.length - 1, stepIdx));
    cursor = target;
    hintHighlight = null;
    const cur = currentState();
    if (cur.won) stopTimer();
    else if (cur.moves > 0) ensureTimerStarted();
    if ($('roundResult')) $('roundResult').hidden = !cur.won;
    savePreferencesAndSession();
    renderAll();
  }

  function startAutoComplete() {
    const st = currentState();
    if (!st || st.won || !Core.canAutoComplete(st)) return;
    stopAutoComplete();
    function step() {
      const cur = currentState();
      if (!cur || cur.won) { autoTimerId = null; return; }
      const mv = Core.getNextAutoCompleteMove(cur);
      if (!mv) { autoTimerId = null; return; }
      if (!commitMove(mv, { fromAuto: true })) { autoTimerId = null; return; }
      if (!currentState().won) {
        autoTimerId = setTimeout(step, 68);
      } else {
        autoTimerId = null;
      }
    }
    step();
  }

  function computeHintTarget(move) {
    if (!move) return null;
    if (move.type === 'draw') return { area: 'stock' };
    if (move.type === 'w2f' || move.type === 'w2t') return { area: 'waste' };
    if (move.type === 't2f') {
      const col = currentState().tableau[move.from];
      return { area: 'tableau', col: move.from, idx: col.length - 1 };
    }
    if (move.type === 't2t') return { area: 'tableau', col: move.from, idx: move.idx };
    if (move.type === 'f2t') return { area: 'foundation', suit: move.suit };
    return null;
  }

  function triggerHintHighlight() {
    const st = currentState();
    if (!st || st.won) return;
    const visited = new Set(history.slice(Math.max(0, cursor - 24), cursor + 1).map(s => Core.stateKey(s)));
    const mv = AI.chooseMove(st, level, { visited });
    if (!mv) { showToast(t('evalNoMoves')); return; }
    hintHighlight = computeHintTarget(mv);
    renderBoard();
    showToast(Core.formatMove(mv, st));
  }

  function triggerAiStep() {
    const st = currentState();
    if (!st || st.won) return;
    const visited = new Set(history.slice(Math.max(0, cursor - 24), cursor + 1).map(s => Core.stateKey(s)));
    const mv = AI.chooseMove(st, level, { visited });
    if (!mv) { showToast(t('evalNoMoves')); return; }
    commitMove(mv);
  }

  // ---------- Card Rendering ----------
  function isHinted(area, colIdx, cardIdx, suitIdx) {
    if (!hintHighlight) return false;
    if (hintHighlight.area !== area) return false;
    if (area === 'stock' || area === 'waste') return true;
    if (area === 'foundation') return hintHighlight.suit === suitIdx;
    if (area === 'tableau') return hintHighlight.col === colIdx && cardIdx >= hintHighlight.idx;
    return false;
  }

  function renderBoard() {
    const st = currentState();
    if (!st) return;
    const isNarrow = window.innerWidth <= 959;

    // Top HUD
    const badge = $('modeBadge');
    if (badge) {
      if (st.puzzleId) badge.textContent = t('modePuzzle');
      else if (st.dailyKey) badge.textContent = t('modeDaily') + ' · ' + st.dailyKey.slice(4, 6) + '/' + st.dailyKey.slice(6, 8);
      else badge.textContent = t('modeDeal', { n: st.seed });
    }
    const drawTxt = st.rules.drawCount === 3 ? t('draw3') : t('draw1');
    const scTxt = st.rules.scoring === 'vegas' ? t('scVegas') : (st.rules.scoring === 'moves' ? t('scMoves') : t('scStandard'));
    const modeTxt = st.rules.dealMode === 'random' ? t('dealRandom') : t('dealWinning');
    $('ruleTag').textContent = `${drawTxt} · ${st.puzzleId ? t('modePuzzle') : modeTxt} · ${scTxt.split(' ')[0]}`;
    const chBadge = $('challengeBadge');
    if (chBadge) {
      if (challengeTarget && challengeTarget.moves > 0) {
        chBadge.textContent = t('challengeTarget', {
          moves: challengeTarget.moves,
          time: challengeTarget.time != null ? formatTime(challengeTarget.time) : '—'
        });
        chBadge.hidden = false;
      } else {
        chBadge.hidden = true;
      }
    }
    $('hudMoves').textContent = String(st.moves);
    $('hudScore').textContent = String(st.score);
    $('hudTime').textContent = formatTime(elapsedSec);

    // Puzzle banner
    const pzBanner = $('puzzleBanner');
    if (st.puzzleId) {
      const pz = Core.getPuzzle(st.puzzleId);
      if (pz) {
        pzBanner.hidden = false;
        $('puzzleBannerTitle').textContent = t(pz.titleKey);
        $('puzzleBannerGoal').textContent = t(pz.goalKey);
      }
    } else {
      pzBanner.hidden = true;
    }

    // Stock pile
    const stockEl = $('stockPile');
    stockEl.classList.remove('empty-ok', 'empty-lock', 'hinted');
    const canRecycle = st.waste.length > 0 && (st.rules.redeals < 0 || st.redealsUsed < st.rules.redeals);
    if (st.stock.length > 0) {
      stockEl.innerHTML = Cards.renderCardSVG(0, { faceDown: true, fourColor }) +
        `<span class="stock-badge">${st.stock.length}</span>`;
    } else {
      stockEl.innerHTML = '';
      stockEl.classList.add(canRecycle ? 'empty-ok' : 'empty-lock');
    }
    if (isHinted('stock')) stockEl.classList.add('hinted');
    stockEl.disabled = st.won || (st.stock.length === 0 && !canRecycle);

    // Waste pile (show up to 3 fanned cards in Draw 3, top 1 in Draw 1)
    const wasteEl = $('wastePile');
    const fan = document.createElement('div');
    fan.className = 'waste-fan';
    const showCount = st.rules.drawCount === 3 ? Math.min(3, st.waste.length) : Math.min(1, st.waste.length);
    const startIdx = st.waste.length - showCount;
    for (let i = 0; i < showCount; i++) {
      const cid = st.waste[startIdx + i];
      const isTop = i === showCount - 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'waste-card' + (isTop ? ' top-card' : ' is-back') + (isTop && isHinted('waste') ? ' hinted' : '');
      const offsetPct = showCount === 1 ? 0 : (i * (isNarrow ? 22 : 24));
      btn.style.left = offsetPct + '%';
      btn.setAttribute('aria-label', Cards.cardLabel(cid));
      btn.innerHTML = Cards.renderCardSVG(cid, { fourColor, hinted: isTop && isHinted('waste') });
      if (isTop && !st.won) {
        bindCardPointer(btn, { area: 'waste', cardIds: [cid] });
      }
      fan.appendChild(btn);
    }
    wasteEl.replaceChildren(fan);

    // Foundations
    for (let s = 0; s < 4; s++) {
      const fel = $('f' + s);
      fel.dataset.suitGlyph = Cards.SUIT_SYMBOLS[s];
      fel.classList.remove('drop-valid');
      const pile = st.foundations[s];
      fel.classList.toggle('has-cards', pile.length > 0);
      if (pile.length > 0) {
        const cid = pile[pile.length - 1];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kcard-btn' + (isHinted('foundation', null, null, s) ? ' hinted' : '');
        btn.setAttribute('aria-label', Cards.cardLabel(cid));
        btn.innerHTML = Cards.renderCardSVG(cid, { fourColor, hinted: isHinted('foundation', null, null, s) });
        if (!st.won) {
          bindCardPointer(btn, { area: 'foundation', suit: s, cardIds: [cid] });
        }
        fel.replaceChildren(btn);
      } else {
        fel.replaceChildren();
      }
    }

    // Tableau columns with adaptive vertical compression so even 18 cards fit cleanly
    const gridEl = $('tableauGrid');
    const colHeight = gridEl.clientHeight || (isNarrow ? 440 : 480);
    const estCardWidth = Math.max(42, (gridEl.clientWidth - (isNarrow ? 18 : 48)) / 7);
    const estCardHeight = estCardWidth * (100 / 70);
    const availOffset = Math.max(120, colHeight - estCardHeight - 10);

    for (let c = 0; c < 7; c++) {
      const colEl = $('col' + c);
      colEl.classList.remove('drop-valid');
      const col = st.tableau[c];
      colEl.classList.toggle('has-cards', col.length > 0);

      let downStep = isNarrow ? 9 : 13;
      let upStep = isNarrow ? 22 : 27;
      let downCount = 0;
      let upCount = 0;
      for (let i = 0; i < col.length - 1; i++) {
        if (col[i].up) upCount++; else downCount++;
      }
      const needed = downCount * downStep + upCount * upStep;
      if (needed > availOffset && needed > 0) {
        const ratio = availOffset / needed;
        downStep = Math.max(5, Math.floor(downStep * ratio));
        upStep = Math.max(14, Math.floor(upStep * ratio));
      }

      const frag = document.createDocumentFragment();
      let y = 0;
      for (let i = 0; i < col.length; i++) {
        const entry = col[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        const hinted = entry.up && isHinted('tableau', c, i);
        btn.className = 'tcard ' + (entry.up ? 'face-up' : 'face-down') + (hinted ? ' hinted' : '');
        btn.style.top = y + 'px';
        btn.style.zIndex = String(i + 1);
        if (entry.up) {
          btn.setAttribute('aria-label', Cards.cardLabel(entry.id));
          btn.innerHTML = Cards.renderCardSVG(entry.id, { fourColor, hinted });
          if (!st.won && Core.isValidRun(col, i)) {
            const stackIds = col.slice(i).map(x => x.id);
            bindCardPointer(btn, { area: 'tableau', col: c, idx: i, cardIds: stackIds });
          }
          y += upStep;
        } else {
          btn.disabled = true;
          btn.tabIndex = -1;
          btn.setAttribute('aria-hidden', 'true');
          btn.innerHTML = Cards.renderCardSVG(0, { faceDown: true, fourColor });
          y += downStep;
        }
        frag.appendChild(btn);
      }
      colEl.replaceChildren(frag);
    }

    // Undo / Forward / Auto Complete controls
    const canUndo = cursor > 0;
    const canFwd = cursor < history.length - 1;
    $('undoBtn').disabled = !canUndo;
    $('redoBtn').disabled = !canFwd;
    $('tableUndoBtn').disabled = !canUndo;
    if ($('tableRedoBtn')) $('tableRedoBtn').disabled = !canFwd;
    const canAuto = !st.won && Core.canAutoComplete(st);
    $('autoCompleteBtn').hidden = !canAuto;
    if ($('tableBottomBar')) $('tableBottomBar').classList.toggle('has-auto', canAuto);

    // Victory overlay
    const resEl = $('roundResult');
    if (st.won) {
      const dealLabel = st.puzzleId ? t(Core.getPuzzle(st.puzzleId).titleKey) : (st.dailyKey ? st.dailyKey : '#' + st.seed);
      let subText = t('wonSub', { deal: dealLabel, moves: st.moves, time: formatTime(elapsedSec), score: st.score });
      if (challengeTarget && challengeTarget.moves > 0) {
        const beat = st.moves < challengeTarget.moves ||
          (st.moves === challengeTarget.moves && (challengeTarget.time == null || elapsedSec <= challengeTarget.time));
        if (beat) {
          subText += ' · ' + t('challengeBeat', {
            moves: challengeTarget.moves,
            time: challengeTarget.time != null ? formatTime(challengeTarget.time) : '—'
          });
        }
      }
      $('resultSub').textContent = subText;
      resEl.hidden = false;
    } else {
      resEl.hidden = true;
    }
  }

  // ---------- Unified Click / Double-Click / Pointer Drag ----------
  function canDragMoveTo(st, drag, target) {
    if (target.kind === 'foundation') {
      if (drag.cardIds.length !== 1) return null;
      if (drag.area === 'waste') {
        const mv = { type: 'w2f', suit: target.suit };
        return Core.isLegalMove(st, mv) ? mv : null;
      }
      if (drag.area === 'tableau') {
        const mv = { type: 't2f', from: drag.col, suit: target.suit };
        return Core.isLegalMove(st, mv) ? mv : null;
      }
      return null;
    }
    if (target.kind === 'tableau') {
      if (drag.area === 'waste') {
        const mv = { type: 'w2t', to: target.col };
        return Core.isLegalMove(st, mv) ? mv : null;
      }
      if (drag.area === 'tableau') {
        if (drag.col === target.col) return null;
        const mv = { type: 't2t', from: drag.col, idx: drag.idx, to: target.col };
        return Core.isLegalMove(st, mv) ? mv : null;
      }
      if (drag.area === 'foundation') {
        const mv = { type: 'f2t', suit: drag.suit, to: target.col };
        return Core.isLegalMove(st, mv) ? mv : null;
      }
    }
    return null;
  }

  function highlightValidDropTargets(st, drag) {
    for (let s = 0; s < 4; s++) {
      const ok = Boolean(canDragMoveTo(st, drag, { kind: 'foundation', suit: s }));
      $('f' + s).classList.toggle('drop-valid', ok);
    }
    for (let c = 0; c < 7; c++) {
      const ok = Boolean(canDragMoveTo(st, drag, { kind: 'tableau', col: c }));
      $('col' + c).classList.toggle('drop-valid', ok);
    }
  }

  function clearDropHighlights() {
    for (let s = 0; s < 4; s++) $('f' + s).classList.remove('drop-valid');
    for (let c = 0; c < 7; c++) $('col' + c).classList.remove('drop-valid');
  }

  function findBestDropTarget(st, drag, ghostRect) {
    let bestMove = null;
    let bestOverlap = 0;
    const checkBox = (el, target) => {
      const mv = canDragMoveTo(st, drag, target);
      if (!mv) return;
      const r = el.getBoundingClientRect();
      const ox = Math.max(0, Math.min(ghostRect.right, r.right) - Math.max(ghostRect.left, r.left));
      const oy = Math.max(0, Math.min(ghostRect.bottom, r.bottom) - Math.max(ghostRect.top, r.top));
      const area = ox * oy;
      if (area > bestOverlap) {
        bestOverlap = area;
        bestMove = mv;
      }
    };
    for (let s = 0; s < 4; s++) checkBox($('f' + s), { kind: 'foundation', suit: s });
    for (let c = 0; c < 7; c++) checkBox($('col' + c), { kind: 'tableau', col: c });
    return bestMove;
  }

  function bindCardPointer(el, meta) {
    el.addEventListener('pointerdown', ev => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      const st = currentState();
      if (!st || st.won) return;
      ev.preventDefault();
      const rect = el.getBoundingClientRect();
      dragState = {
        ...meta,
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        offX: ev.clientX - rect.left,
        offY: ev.clientY - rect.top,
        width: rect.width,
        height: rect.height,
        active: false,
        sourceEl: el
      };
      try { el.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    });

    el.addEventListener('pointermove', ev => {
      if (!dragState || dragState.pointerId !== ev.pointerId) return;
      const dx = ev.clientX - dragState.startX;
      const dy = ev.clientY - dragState.startY;
      if (!dragState.active && Math.hypot(dx, dy) > 6) {
        dragState.active = true;
        const ghost = $('dragGhost');
        ghost.style.width = dragState.width + 'px';
        const stepY = window.innerWidth <= 959 ? 21 : 25;
        ghost.style.height = (dragState.height + (dragState.cardIds.length - 1) * stepY) + 'px';
        ghost.replaceChildren();
        dragState.cardIds.forEach((cid, i) => {
          const wrap = document.createElement('div');
          wrap.className = 'drag-ghost-card';
          wrap.style.top = (i * stepY) + 'px';
          wrap.innerHTML = Cards.renderCardSVG(cid, { fourColor, selected: true });
          ghost.appendChild(wrap);
        });
        ghost.hidden = false;
        dragState.sourceEl.classList.add('is-dragging');
        if (dragState.area === 'tableau') {
          const colEl = $('col' + dragState.col);
          for (let i = dragState.idx; i < colEl.children.length; i++) {
            colEl.children[i].classList.add('is-dragging');
          }
        }
        highlightValidDropTargets(currentState(), dragState);
      }
      if (dragState.active) {
        const ghost = $('dragGhost');
        ghost.style.transform = `translate3d(${ev.clientX - dragState.offX}px, ${ev.clientY - dragState.offY}px, 0)`;
      }
    });

    const endDrag = ev => {
      if (!dragState || dragState.pointerId !== ev.pointerId) return;
      const ds = dragState;
      dragState = null;
      const ghost = $('dragGhost');
      if (ds.active) {
        const gRect = ghost.getBoundingClientRect();
        ghost.hidden = true;
        ghost.replaceChildren();
        clearDropHighlights();
        document.querySelectorAll('.is-dragging').forEach(n => n.classList.remove('is-dragging'));
        const mv = findBestDropTarget(currentState(), ds, gRect);
        if (mv) {
          commitMove(mv);
          return;
        }
        renderBoard();
        return;
      }
      // Single-click smart move with short 180ms guard against accidental double-tap on newly exposed cards
      const now = Date.now();
      if (now - lastTapMoveTime < 180) return;

      const st = currentState();
      if (!st || st.won) return;
      const move = Core.getBestSmartMove(st, ds);
      if (move) {
        lastTapMoveTime = now;
        commitMove(move);
      } else {
        showToast(t('noMoveHint'));
      }
    };

    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }

  // ---------- Side Panels: Stats, Record, Eval ----------
  function renderStats() {
    const st = currentState();
    const isD3 = st && st.rules.drawCount === 3;
    const b = isD3 ? stats.d3 : stats.d1;
    $('statWins').textContent = String(b.wins);
    const rate = b.played > 0 ? Math.min(100, Math.round((b.wins / b.played) * 100)) : 0;
    $('statRate').textContent = `${rate}%`;
    $('statBestMoves').textContent = b.bestMoves != null ? String(b.bestMoves) : '—';
    $('statBestTime').textContent = b.bestTime != null ? formatTime(b.bestTime) : '—';
    $('statsScopeNote').textContent = isD3 ? t('statsScopeD3') : t('statsScopeD1');
  }

  function renderRecord() {
    const log = $('moveLog');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < movesLog.length; i++) {
      const li = document.createElement('li');
      if (i + 1 === cursor) li.className = 'current';
      li.textContent = Core.formatMove(movesLog[i], history[i]);
      li.onclick = () => jumpToStep(i + 1);
      frag.appendChild(li);
    }
    log.replaceChildren(frag);
    if (log.lastElementChild && cursor === movesLog.length) {
      log.lastElementChild.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderEval() {
    const btn = $('evalToggleBtn');
    const pill = $('evalStatusTag');
    const body = $('evalBody');
    const mBar = $('mobileEvalBar');
    btn.setAttribute('aria-pressed', evalEnabled ? 'true' : 'false');
    pill.textContent = evalEnabled ? t('evalOn') : t('evalOff');
    pill.classList.toggle('on', evalEnabled);

    if (!evalEnabled) {
      const p = document.createElement('p');
      p.className = 'eval-empty';
      p.textContent = t('evalPrompt');
      const enableBtn = document.createElement('button');
      enableBtn.type = 'button';
      enableBtn.className = 'act-btn primary';
      enableBtn.textContent = t('evalEnableBtn');
      enableBtn.onclick = () => {
        evalEnabled = true;
        renderEval();
      };
      body.replaceChildren(p, enableBtn);
      mBar.hidden = true;
      return;
    }

    const st = currentState();
    const visited = new Set(history.slice(Math.max(0, cursor - 24), cursor + 1).map(s => Core.stateKey(s)));
    const info = AI.analyzePosition(st, { visited, allowSolver });

    const parts = [];
    const tagTxt = info.fairMode ? t('evalFairTag') : t('evalSolverTag');
    parts.push(`<div class="eval-summary"><span>${escapeHtml(t('evalWinChance'))}</span><span class="eval-badge">${escapeHtml(tagTxt)}</span><strong class="eval-rate" dir="ltr">${info.winEstimate}%</strong></div>`);

    if (info.status === 'won_soon') {
      parts.push(`<div class="eval-ok">${escapeHtml(t('evalWonSoon'))}</div>`);
    } else if (info.solverStatus === 'winnable') {
      parts.push(`<div class="eval-ok">${escapeHtml(t('evalWinnable'))}</div>`);
    } else if (info.deadlockWarning) {
      parts.push(`<div class="eval-warn">${escapeHtml(t('evalDeadlock'))}</div>`);
    }

    const listEl = document.createElement('div');
    listEl.innerHTML = parts.join('');
    if (info.recommendations.length > 0 && !st.won) {
      const ul = document.createElement('div');
      ul.className = 'eval-move-list';
      info.recommendations.forEach((rec, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'eval-move-item';
        const reasonTxt = t('reason_' + rec.reason);
        b.innerHTML = `<span class="eval-cards-txt">${i + 1}. ${escapeHtml(rec.label)}</span><span class="eval-meta">${escapeHtml(reasonTxt)}</span>`;
        b.onclick = () => {
          hintHighlight = computeHintTarget(rec.move);
          renderBoard();
          commitMove(rec.move);
        };
        ul.appendChild(b);
      });
      listEl.appendChild(ul);
    }

    if (!st.won) {
      const act = document.createElement('div');
      act.className = 'eval-actions';
      const stepBtn = document.createElement('button');
      stepBtn.type = 'button';
      stepBtn.className = 'act-btn primary';
      stepBtn.textContent = t('evalStepBtn');
      stepBtn.onclick = triggerAiStep;
      const hintBtn = document.createElement('button');
      hintBtn.type = 'button';
      hintBtn.className = 'act-btn';
      hintBtn.textContent = t('evalHintBtn');
      hintBtn.onclick = triggerHintHighlight;
      act.append(stepBtn, hintBtn);
      listEl.appendChild(act);
    }

    body.replaceChildren(listEl);

    // Compact mobile live line on table tab
    if (info.recommendations.length > 0 && !st.won && window.innerWidth <= 959) {
      mBar.textContent = `◎ ${info.winEstimate}% · ${info.recommendations[0].label}`;
      mBar.hidden = false;
    } else {
      mBar.hidden = true;
    }
  }

  function escapeHtml(s) {
    return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  }

  function renderAll() {
    applyAppearance();
    renderBoard();
    renderStats();
    renderRecord();
    renderEval();
  }

  // ---------- Dialogs ----------
  function openModeDialog() {
    const st = currentState();
    const r = st ? st.rules : rules;
    $('rDrawCount').value = String(r.drawCount);
    $('rDealMode').value = r.dealMode;
    $('rScoring').value = r.scoring;
    $('rRedeals').value = String(r.redeals);
    $('dealJumpInput').value = st && !st.puzzleId ? String(st.seed) : '';
    applyAppearance();
    $('modeDialog').showModal();
  }

  function openIoDialog() {
    const st = history[0];
    const rec = Core.exportRecord(st, movesLog.slice(0, cursor), { elapsedSec, score: currentState().score });
    $('ioTextarea').value = rec;
    $('ioStatus').textContent = '';
    $('ioDialog').showModal();
  }

  function openPuzzleDialog() {
    const box = $('puzzleList');
    box.replaceChildren();
    Core.getPuzzleList().forEach((pz, idx) => {
      const card = document.createElement('div');
      card.className = 'puzzle-item';
      const h = document.createElement('h3');
      h.textContent = `${idx + 1}. ${t(pz.titleKey)}`;
      const p = document.createElement('p');
      p.textContent = t(pz.goalKey);
      const actions = document.createElement('div');
      actions.className = 'puzzle-item-actions';
      const playB = document.createElement('button');
      playB.type = 'button';
      playB.className = 'mini-btn';
      playB.textContent = t('loadPuzzle');
      playB.onclick = () => {
        $('puzzleDialog').close();
        startNewGame({ puzzleId: pz.id });
      };
      const shB = document.createElement('button');
      shB.type = 'button';
      shB.className = 'mini-btn';
      shB.textContent = t('sharePuzzle');
      shB.onclick = () => {
        const tmp = Core.createGame({ puzzleId: pz.id });
        openShareDialog(tmp);
      };
      actions.append(playB, shB);
      card.append(h, p, actions);
      box.appendChild(card);
    });
    $('puzzleDialog').showModal();
  }

  function buildShareUrl(st) {
    const base = location.origin + location.pathname;
    const extra = st && st.won && st.moves > 0 ? { bestMoves: st.moves, bestTime: elapsedSec } : null;
    const hash = Core.buildShareHash(st, extra);
    return base + hash;
  }

  function openShareDialog(targetState) {
    const st = targetState || currentState();
    shareTargetState = st;
    const shareUrl = buildShareUrl(st);
    $('shareUrlInput').value = shareUrl;
    if (st.puzzleId) $('shareDesc').textContent = t('shareDescPuzzle');
    else if (st.dailyKey) $('shareDesc').textContent = t('shareDescDaily', { d: st.dailyKey });
    else $('shareDesc').textContent = t('shareDescDeal', { n: st.seed });

    const qrBox = $('shareQrBox');
    try {
      const qr = QrEncode(shareUrl, 'M');
      qrBox.innerHTML = qr.toSvg({ pixelSize: 184, margin: 2, fg: '#2c2a26', bg: '#ffffff' });
    } catch {
      qrBox.textContent = shareUrl;
    }

    const natBtn = $('shareNativeBtn');
    if (natBtn) natBtn.hidden = typeof navigator.share !== 'function';
    $('shareDialog').showModal();
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => showToast(t('copied')), () => fallbackCopy(text));
    }
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(t('copied')); } catch { /* ignore */ }
    ta.remove();
  }

  // ---------- Event Wiring ----------
  function wireEvents() {
    $('language').addEventListener('change', e => {
      langPref = e.target.value;
      applyLanguage();
      savePreferencesAndSession();
    });
    $('levelSelect').addEventListener('change', e => {
      level = Math.max(1, Math.min(6, Number(e.target.value) || 6));
      savePreferencesAndSession();
      if (evalEnabled) renderEval();
    });
    $('shareBtn').onclick = () => openShareDialog();
    $('resultShareBtn').onclick = () => openShareDialog();
    $('help').onclick = () => $('helpDialog').showModal();

    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = $(btn.getAttribute('data-close'));
        if (d && d.open) d.close();
      });
    });

    $('stockPile').onclick = () => commitMove({ type: 'draw' });
    $('undoBtn').onclick = undoMove;
    $('tableUndoBtn').onclick = undoMove;
    $('redoBtn').onclick = forwardMove;
    if ($('tableRedoBtn')) $('tableRedoBtn').onclick = forwardMove;
    $('tableHintBtn').onclick = triggerHintHighlight;
    $('puzzleHintBtn').onclick = () => {
      const st = currentState();
      const pz = st && st.puzzleId ? Core.getPuzzle(st.puzzleId) : null;
      showToast(pz ? t(pz.hintKey) : t('noMoveHint'));
    };
    $('autoCompleteBtn').onclick = startAutoComplete;
    $('newRoundBtn').onclick = () => startNewGameWithUndo({ rules });
    $('tableNewBtn').onclick = () => startNewGameWithUndo({ rules });
    $('resultNextBtn').onclick = () => startNewGame({ rules });
    $('resultReplayBtn').onclick = replayCurrentDeal;
    $('replayDealBtn').onclick = replayCurrentDeal;
    $('dailyBtn').onclick = () => startNewGame({ dailyKey: Core.getTodayKey(), rules });
    $('modeDailyBtn').onclick = () => { $('modeDialog').close(); startNewGame({ dailyKey: Core.getTodayKey(), rules }); };
    $('modeBtn').onclick = openModeDialog;
    $('ioBtn').onclick = openIoDialog;
    $('puzzleBtn').onclick = openPuzzleDialog;

    $('evalToggleBtn').onclick = () => {
      evalEnabled = !evalEnabled;
      renderEval();
      if (evalEnabled && window.innerWidth > 959) {
        setSideTab('eval');
      }
    };
    $('allowSolverToggle').addEventListener('change', e => {
      allowSolver = e.target.checked;
      renderEval();
    });

    $('resetStatsBtn').onclick = () => {
      const isD3 = currentState() && currentState().rules.drawCount === 3;
      stats[isD3 ? 'd3' : 'd1'] = { played: 0, wins: 0, bestMoves: null, bestTime: null };
      savePreferencesAndSession();
      renderStats();
      showToast(t('statsResetDone'));
    };

    // Desktop side tabs
    function setSideTab(target) {
      $('paneSide').dataset.sideTab = target;
      document.querySelectorAll('.side-tab-btn').forEach(b => {
        const active = b.getAttribute('data-side-target') === target;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }
    document.querySelectorAll('.side-tab-btn').forEach(b => {
      b.addEventListener('click', () => setSideTab(b.getAttribute('data-side-target')));
    });

    // Mobile 3 bottom tabs
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.addEventListener('click', () => {
        const target = b.getAttribute('data-tab-target');
        $('workspace').dataset.tab = target;
        document.querySelectorAll('.tab-btn').forEach(x => x.classList.toggle('active', x === b));
        if (target === 'table') renderBoard();
        if (target === 'eval') {
          if (!evalEnabled) evalEnabled = true;
          renderEval();
        }
      });
    });

    // Mode dialog apply & appearance sync
    $('applyModeBtn').onclick = () => {
      const nextRules = Core.normalizeRules({
        drawCount: Number($('rDrawCount').value),
        dealMode: $('rDealMode').value,
        scoring: $('rScoring').value,
        redeals: Number($('rRedeals').value)
      });
      rules = nextRules;
      $('modeDialog').close();
      startNewGameWithUndo({ rules: nextRules });
    };
    $('dealJumpBtn').onclick = () => {
      const num = Math.floor(Number($('dealJumpInput').value));
      if (!Number.isInteger(num) || num <= 0 || num > 999999999) return;
      const nextRules = Core.normalizeRules({
        drawCount: Number($('rDrawCount').value),
        dealMode: $('rDealMode').value,
        scoring: $('rScoring').value,
        redeals: Number($('rRedeals').value)
      });
      $('modeDialog').close();
      startNewGame({ seed: num, rules: nextRules });
    };
    const syncFelt = val => { feltTheme = val; applyAppearance(); savePreferencesAndSession(); };
    const syncFour = val => { fourColor = Boolean(val); applyAppearance(); renderBoard(); savePreferencesAndSession(); };
    $('helpFeltSelect').addEventListener('change', e => syncFelt(e.target.value));
    $('helpFourColor').addEventListener('change', e => syncFour(e.target.checked));

    // IO Record Dialog
    $('ioCopyBtn').onclick = () => copyText($('ioTextarea').value);
    $('ioDownloadBtn').onclick = () => {
      const blob = new Blob([$('ioTextarea').value], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', blobUrl);
      a.download = `solitaire-${currentState().puzzleId || currentState().seed}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    };
    $('ioImportBtn').onclick = () => {
      try {
        const res = Core.importRecord($('ioTextarea').value);
        cleanup();
        history = res.states;
        movesLog = res.moves;
        cursor = history.length - 1;
        elapsedSec = res.elapsedSec;
        const importedSt = currentState();
        countedStartedKey = null;
        countedWonKey = importedSt && importedSt.won ? gameKeyOf(importedSt) : null;
        if (!importedSt.puzzleId) rules = { ...importedSt.rules };
        hintHighlight = null;
        $('ioStatus').textContent = t('recordLoaded');
        $('ioDialog').close();
        savePreferencesAndSession();
        renderAll();
        showToast(t('recordLoaded'));
      } catch (err) {
        $('ioStatus').textContent = t('recordError', { err: err.message });
      }
    };

    // Share Dialog actions
    $('shareCopyLinkBtn').onclick = () => copyText($('shareUrlInput').value);
    $('shareCopyChallengeBtn').onclick = () => {
      const st = shareTargetState || currentState();
      const dealLabel = st.puzzleId ? t(Core.getPuzzle(st.puzzleId).titleKey) : (st.dailyKey ? `${t('modeDaily')} ${st.dailyKey}` : `#${st.seed}`);
      const report = t('challengeReport', {
        deal: dealLabel,
        moves: st.moves,
        time: formatTime(elapsedSec)
      }) + '\n' + $('shareUrlInput').value;
      copyText(report);
    };
    $('shareCopyRecordBtn').onclick = () => {
      const rec = Core.exportRecord(history[0], movesLog.slice(0, cursor), { elapsedSec, score: currentState().score });
      copyText(rec);
    };
    $('shareNativeBtn').onclick = () => {
      if (navigator.share) {
        navigator.share({ title: t('appTitle'), url: $('shareUrlInput').value }).catch(() => {});
      }
    };

    // Keyboard shortcuts
    document.addEventListener('keydown', ev => {
      const tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.key === '?' && !ev.ctrlKey && !ev.metaKey) {
        if (!$('helpDialog').open) $('helpDialog').showModal();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) forwardMove(); else undoMove();
        return;
      }
      if (ev.key.toLowerCase() === 'z' && !ev.ctrlKey && !ev.metaKey) { undoMove(); return; }
      if (ev.key.toLowerCase() === 'y' && !ev.ctrlKey && !ev.metaKey) { forwardMove(); return; }
      if (ev.key.toLowerCase() === 'h' && !ev.ctrlKey && !ev.metaKey) { triggerHintHighlight(); return; }
      if (ev.key === ' ' || ev.key.toLowerCase() === 'd') {
        if (document.querySelector('dialog[open]')) return;
        ev.preventDefault();
        commitMove({ type: 'draw' });
      }
    });

    // Resize adaptive column overlap & lifecycle cleanup
    let resizeRaf = null;
    window.addEventListener('resize', () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => renderBoard());
    });
    window.addEventListener('blur', clearDrag);
    window.addEventListener('pagehide', () => {
      if (resizeRaf) { cancelAnimationFrame(resizeRaf); resizeRaf = null; }
      cleanup({ clearToast: true });
    });

    // Fatal error escape hatch (no page reload method literal anywhere)
    const showFatal = msg => {
      const ov = $('fatalOverlay');
      if (ov) { $('fatalMsg').textContent = String(msg || 'Error'); ov.hidden = false; }
    };
    window.addEventListener('error', ev => showFatal(ev.message));
    window.addEventListener('unhandledrejection', ev => showFatal(ev.reason));
    $('fatalResetBtn').onclick = () => {
      try { window.localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
      location.replace(location.href);
    };
    $('fatalReloadBtn').onclick = () => location.replace(location.href);
  }

  // ---------- Boot ----------
  function boot() {
    applyLanguage();
    wireEvents();

    // 1. Deep-link hash takes top priority (#deal=... / #daily=... / #puzzle=...)
    const fromHash = Core.parseShareHash(location.hash);
    if (fromHash) {
      startNewGame(fromHash);
      return;
    }

    // 2. Restore unfinished active game if valid
    if (saved.activeGame && saved.activeGame.deal) {
      try {
        const g = saved.activeGame;
        const init = Core.createGame({ ...g.deal, rules: g.rules });
        let cur = init;
        const hist = [init];
        const log = [];
        for (const tok of (g.moves || [])) {
          const mv = Core.decodeMoveToken(tok);
          const next = mv && Core.applyMove(cur, mv);
          if (!next) throw new Error('Corrupt saved move');
          hist.push(next);
          log.push(next.lastMove);
          cur = next;
        }
        history = hist;
        movesLog = log;
        cursor = hist.length - 1;
        elapsedSec = Math.max(0, Math.floor(Number(g.elapsedSec) || 0));
        countedStartedKey = cur.moves > 0 ? gameKeyOf(cur) : null;
        countedWonKey = cur.won ? gameKeyOf(cur) : null;
        if (!cur.puzzleId) rules = { ...cur.rules };
        renderAll();
        return;
      } catch { /* fall through to new game */ }
    }

    // 3. Default first-load winning deal (1 second to play!)
    startNewGame({ rules });
  }

  // Safe hook for installed SW update guard & automated verification
  window.solitaireCanRefresh = () => {
    const st = currentState();
    return !st || st.moves === 0 || st.won;
  };
  window.SolitaireApp = {
    getState: () => {
      const st = currentState();
      return {
        seed: st.seed,
        dailyKey: st.dailyKey,
        puzzleId: st.puzzleId,
        moves: st.moves,
        score: st.score,
        cursor,
        historyLen: history.length,
        won: st.won,
        foundationCount: Core.foundationCount(st),
        faceDownCount: Core.faceDownCount(st),
        canAuto: Core.canAutoComplete(st),
        rules: { ...st.rules },
        elapsedSec
      };
    },
    loadPuzzle: id => startNewGame({ puzzleId: id }),
    startSeed: (seed, rawRules) => startNewGame({ seed, rules: rawRules || rules }),
    autoComplete: startAutoComplete,
    commitMove,
    undo: undoMove,
    forward: forwardMove,
    playAiStep: triggerAiStep,
    openShare: () => openShareDialog()
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
