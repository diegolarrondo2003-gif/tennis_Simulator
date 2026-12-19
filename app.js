(function (global) {
  'use strict';

  const { PRESETS, DEFAULTS, engine } = global.TennisSim;

  const SPEED_MS = {
    1: 650,
    3: 220,
    10: 60,
  };

  const state = {
    bestOf: DEFAULTS.bestOf,
    isDirty: false,
    liveMatch: null,
    liveTimer: null,
    livePaused: false,
    liveSpeed: 1,
    lastResult: null,
  };

  const el = {
    presetA: document.getElementById('preset-a'),
    presetB: document.getElementById('preset-b'),
    nameA: document.getElementById('name-a'),
    nameB: document.getElementById('name-b'),
    serveA: document.getElementById('serve-a'),
    serveB: document.getElementById('serve-b'),
    serveValueA: document.getElementById('serve-value-a'),
    serveValueB: document.getElementById('serve-value-b'),
    formatBo3: document.getElementById('format-bo3'),
    formatBo5: document.getElementById('format-bo5'),
    btnSimulate: document.getElementById('btn-simulate'),
    btnLive: document.getElementById('btn-live'),
    dirtyBanner: document.getElementById('dirty-banner'),

    resultsContext: document.getElementById('results-context'),
    resNameA: document.getElementById('res-name-a'),
    resNameB: document.getElementById('res-name-b'),
    resPctA: document.getElementById('res-pct-a'),
    resPctB: document.getElementById('res-pct-b'),
    resWinsA: document.getElementById('res-wins-a'),
    resWinsB: document.getElementById('res-wins-b'),
    winBarA: document.getElementById('win-bar-a'),
    winBarB: document.getElementById('win-bar-b'),
    kpiSets: document.getElementById('kpi-sets'),
    kpiGames: document.getElementById('kpi-games'),
    kpiTb: document.getElementById('kpi-tb'),
    setDistList: document.getElementById('set-dist-list'),
    exactScoresList: document.getElementById('exact-scores-list'),
    simMeta: document.getElementById('sim-meta'),

    liveSection: document.getElementById('live-section'),
    livePressure: document.getElementById('live-pressure'),
    tvHeadRow: document.getElementById('tv-head-row'),
    tvBody: document.getElementById('tv-body'),
    btnLiveToggle: document.getElementById('btn-live-toggle'),
    btnLiveSkip: document.getElementById('btn-live-skip'),
    btnLiveRestart: document.getElementById('btn-live-restart'),
    speedBtns: Array.from(document.querySelectorAll('.speed-btn')),
    liveStatsStrip: document.getElementById('live-stats-strip'),
    liveEmpty: document.getElementById('live-empty'),
    liveHistory: document.getElementById('live-history'),

    btnSelfTest: document.getElementById('btn-self-test'),
    selfTestList: document.getElementById('self-test-list'),
  };

  function getConfig() {
    return {
      nameA: el.nameA.value.trim() || 'Jugador A',
      nameB: el.nameB.value.trim() || 'Jugador B',
      servePctA: Number(el.serveA.value),
      servePctB: Number(el.serveB.value),
      bestOf: state.bestOf,
    };
  }

  function populatePresetSelect(selectEl, defaultId) {
    selectEl.innerHTML = '';

    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'Personalizado';
    selectEl.appendChild(customOpt);

    const groups = new Map();
    PRESETS.forEach((p) => {
      if (!groups.has(p.group)) groups.set(p.group, []);
      groups.get(p.group).push(p);
    });

    groups.forEach((items, groupName) => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = groupName;
      items.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.name} (${p.servePct}%)`;
        optgroup.appendChild(opt);
      });
      selectEl.appendChild(optgroup);
    });

    selectEl.value = defaultId;
  }

  function applyPreset(side, presetId) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (side === 'a') {
      el.nameA.value = preset.name;
      el.serveA.value = String(preset.servePct);
      el.serveValueA.textContent = `${preset.servePct}%`;
    } else {
      el.nameB.value = preset.name;
      el.serveB.value = String(preset.servePct);
      el.serveValueB.textContent = `${preset.servePct}%`;
    }
    markDirty();
  }

  function markDirty() {
    if (!state.lastResult) return;
    state.isDirty = true;
    el.dirtyBanner.classList.remove('hidden');
  }

  function clearDirty() {
    state.isDirty = false;
    el.dirtyBanner.classList.add('hidden');
  }

  function formatNumber(n) {
    return n.toLocaleString('es-MX');
  }

  function renderBarList(container, items) {
    container.innerHTML = '';
    if (!items.length) return;
    const maxPct = Math.max(...items.map((item) => item.pct), 1);

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'bar-row';

      const meta = document.createElement('div');
      meta.className = 'bar-row-meta';

      const labelGroup = document.createElement('div');
      labelGroup.className = 'bar-label-group';

      const dot = document.createElement('span');
      dot.className = `winner-dot ${item.winner === 0 ? 'a' : 'b'}`;
      labelGroup.appendChild(dot);

      const scoreSpan = document.createElement('span');
      scoreSpan.className = 'bar-label-score tabular';
      scoreSpan.textContent = item.score;
      labelGroup.appendChild(scoreSpan);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'bar-label-name';
      nameSpan.textContent = item.winnerName;
      labelGroup.appendChild(nameSpan);

      const pctSpan = document.createElement('span');
      pctSpan.className = 'bar-pct tabular';
      pctSpan.textContent = `${item.pct.toFixed(1)}%`;

      const countSmall = document.createElement('small');
      countSmall.textContent = `(${formatNumber(item.count)})`;
      pctSpan.appendChild(countSmall);

      meta.appendChild(labelGroup);
      meta.appendChild(pctSpan);

      const track = document.createElement('div');
      track.className = 'bar-track';

      const fill = document.createElement('div');
      fill.className = `bar-fill ${item.winner === 0 ? 'a' : 'b'}`;
      fill.style.width = `${Math.max(2, (item.pct / maxPct) * 100)}%`;
      track.appendChild(fill);

      row.appendChild(meta);
      row.appendChild(track);
      container.appendChild(row);
    });
  }

  function renderMonteCarlo(result) {
    state.lastResult = result;
    clearDirty();

    const { config, wins, winPct } = result;
    el.resultsContext.textContent = `Mejor de ${config.bestOf} · Tiebreak a 7 en cada set · ${config.servePct[0]}% vs ${config.servePct[1]}%`;

    el.resNameA.textContent = config.names[0];
    el.resNameB.textContent = config.names[1];
    el.resPctA.textContent = `${winPct[0].toFixed(1)}%`;
    el.resPctB.textContent = `${winPct[1].toFixed(1)}%`;
    el.resWinsA.textContent = `${formatNumber(wins[0])} victorias`;
    el.resWinsB.textContent = `${formatNumber(wins[1])} victorias`;

    el.winBarA.style.width = `${winPct[0]}%`;
    el.winBarB.style.width = `${winPct[1]}%`;

    el.kpiSets.textContent = result.avgSets.toFixed(2);
    el.kpiGames.textContent = result.avgGames.toFixed(1);
    el.kpiTb.textContent = `${result.tiebreakSetPct.toFixed(1)}%`;

    renderBarList(el.setDistList, result.setDistribution);
    renderBarList(el.exactScoresList, result.topExactScores);

    el.simMeta.textContent = `${formatNumber(result.iterations)} partidos simulados en ${result.elapsedMs} ms (promedio de ${result.avgTiebreaks.toFixed(2)} tiebreaks por partido).`;
  }

  function runMonteCarlo() {
    const config = getConfig();
    el.btnSimulate.disabled = true;
    const prevLabel = el.btnSimulate.textContent;
    el.btnSimulate.textContent = 'Simulando...';

    // Permite pintar el estado antes de ejecutar los 10,000 partidos.
    requestAnimationFrame(() => {
      try {
        const result = engine.simulateMany(config, DEFAULTS.iterations);
        renderMonteCarlo(result);
      } finally {
        el.btnSimulate.disabled = false;
        el.btnSimulate.textContent = prevLabel;
      }
    });
  }

  /* ===================== Partido en vivo ===================== */

  function stopLiveTimer() {
    if (state.liveTimer !== null) {
      clearTimeout(state.liveTimer);
      state.liveTimer = null;
    }
  }

  function scheduleNextPoint() {
    stopLiveTimer();
    const match = state.liveMatch;
    if (!match || match.finished || state.livePaused) return;

    const delay = SPEED_MS[state.liveSpeed] || SPEED_MS[1];
    state.liveTimer = setTimeout(() => {
      const event = engine.stepLiveMatch(match);
      renderLiveBoard(event);
      if (!match.finished && !state.livePaused) {
        scheduleNextPoint();
      } else {
        updateLiveControls();
      }
    }, delay);
  }

  function updateLiveControls() {
    const match = state.liveMatch;
    if (!match) {
      el.btnLiveToggle.disabled = true;
      el.btnLiveSkip.disabled = true;
      el.btnLiveToggle.textContent = 'Pausar';
      return;
    }
    if (match.finished) {
      el.btnLiveToggle.disabled = true;
      el.btnLiveSkip.disabled = true;
      el.btnLiveToggle.textContent = 'Finalizado';
    } else {
      el.btnLiveToggle.disabled = false;
      el.btnLiveSkip.disabled = false;
      el.btnLiveToggle.textContent = state.livePaused ? 'Reanudar' : 'Pausar';
    }
  }

  function renderPressureBadge(match) {
    const badge = el.livePressure;
    badge.className = 'pressure-badge';

    if (!match) {
      badge.classList.add('hidden');
      return;
    }

    if (match.finished) {
      badge.classList.add('final');
      badge.textContent = `Final · Gana ${match.config.names[match.winner]}`;
      return;
    }

    const p = match.pressure;
    if (!p) {
      badge.classList.add('neutral');
      badge.textContent = match.inTiebreak ? 'Tiebreak a 7' : 'En juego';
      return;
    }

    if (p.code === 'MATCH_POINT') {
      badge.classList.add('match');
      badge.textContent = `Match Point · ${match.config.names[p.forPlayer]}`;
    } else if (p.code === 'SET_POINT') {
      badge.classList.add('set');
      badge.textContent = `Set Point · ${match.config.names[p.forPlayer]}`;
    } else if (p.code === 'BREAK_POINT') {
      badge.classList.add('break');
      badge.textContent = `Break Point · ${match.config.names[p.forPlayer]}`;
    } else if (p.code === 'ADVANTAGE') {
      badge.classList.add('neutral');
      badge.textContent = `Ventaja · ${match.config.names[p.forPlayer]}`;
    } else {
      badge.classList.add('neutral');
      badge.textContent = p.label;
    }
  }

  function renderLiveBoard(lastEvent) {
    const match = state.liveMatch;
    if (!match) return;

    const totalCols = match.config.bestOf;
    const formattedPts = engine.formatGamePoints(
      match.points[0],
      match.points[1],
      match.inTiebreak
    );

    // Cabecera
    el.tvHeadRow.innerHTML = '';
    const thPlayer = document.createElement('th');
    thPlayer.textContent = 'Jugador';
    el.tvHeadRow.appendChild(thPlayer);

    for (let i = 0; i < totalCols; i += 1) {
      const th = document.createElement('th');
      th.textContent = `S${i + 1}`;
      el.tvHeadRow.appendChild(th);
    }

    const thPts = document.createElement('th');
    thPts.textContent = match.inTiebreak ? 'TB' : 'Pts';
    el.tvHeadRow.appendChild(thPts);

    // Filas de jugadores
    el.tvBody.innerHTML = '';
    for (let player = 0; player < 2; player += 1) {
      const tr = document.createElement('tr');
      if (match.finished && match.winner === player) {
        tr.classList.add('winner-row');
      }

      const tdPlayer = document.createElement('td');
      tdPlayer.className = 'tv-player-cell';
      const inner = document.createElement('div');
      inner.className = 'tv-player-inner';

      const serveDot = document.createElement('span');
      serveDot.className = 'serve-indicator';
      if (!match.finished && match.server === player) {
        serveDot.classList.add('serving');
      }
      serveDot.title = !match.finished && match.server === player ? 'Al saque' : '';

      const stripe = document.createElement('span');
      stripe.className = `tv-player-stripe ${player === 0 ? 'a' : 'b'}`;

      const name = document.createElement('span');
      name.className = 'tv-player-name';
      name.textContent = match.config.names[player];

      inner.appendChild(serveDot);
      inner.appendChild(stripe);
      inner.appendChild(name);
      tdPlayer.appendChild(inner);
      tr.appendChild(tdPlayer);

      for (let s = 0; s < totalCols; s += 1) {
        const td = document.createElement('td');
        td.className = 'set-cell tabular';

        if (s < match.completedSets.length) {
          const cs = match.completedSets[s];
          const val = player === 0 ? cs.g0 : cs.g1;
          td.textContent = String(val);
          if (cs.winner === player) {
            td.classList.add('set-won');
          }
          if (cs.isTiebreak && cs.winner !== player) {
            const sup = document.createElement('sup');
            sup.textContent = String(player === 0 ? cs.tb0 : cs.tb1);
            td.appendChild(sup);
          }
        } else if (!match.finished && s === match.completedSets.length) {
          td.classList.add('game-cell');
          td.textContent = String(match.games[player]);
        } else {
          td.textContent = '-';
        }
        tr.appendChild(td);
      }

      const tdPts = document.createElement('td');
      tdPts.className = 'point-cell tabular';
      tdPts.textContent = match.finished ? '—' : formattedPts[player];
      if (lastEvent && lastEvent.winner === player && !match.finished) {
        tdPts.classList.add('flash');
      }
      tr.appendChild(tdPts);

      el.tvBody.appendChild(tr);
    }

    renderPressureBadge(match);

    // Strip de estadísticas rápidas
    el.liveStatsStrip.classList.remove('hidden');
    el.liveStatsStrip.innerHTML = '';
    const stats = [
      ['Puntos jugados', String(match.totalPoints)],
      ['Puntos A / B', `${match.pointsWon[0]} / ${match.pointsWon[1]}`],
      ['Quiebres A / B', `${match.breaks[0]} / ${match.breaks[1]}`],
      ['Tiebreaks', String(match.tiebreaksPlayed)],
    ];
    stats.forEach(([label, val]) => {
      const span = document.createElement('span');
      span.textContent = `${label}: `;
      const strong = document.createElement('strong');
      strong.textContent = val;
      span.appendChild(strong);
      el.liveStatsStrip.appendChild(span);
    });

    // Historial
    if (match.history.length > 0) {
      el.liveEmpty.classList.add('hidden');
      el.liveHistory.classList.remove('hidden');
      el.liveHistory.innerHTML = '';

      const visible = match.history.slice(0, 60);
      visible.forEach((ev) => {
        const li = document.createElement('li');
        li.className = 'history-item';
        if (ev.kind === 'BREAK') li.classList.add('break');
        if (ev.kind === 'SET_WIN') li.classList.add('set-win');
        if (ev.kind === 'MATCH_WIN') li.classList.add('match-win');
        if (ev.kind === 'MINI_BREAK') li.classList.add('mini-break');

        const main = document.createElement('div');
        main.className = 'history-main';

        const detail = document.createElement('span');
        detail.className = 'history-detail';
        detail.textContent = ev.detail;

        const meta = document.createElement('span');
        meta.className = 'history-meta tabular';
        const parts = [`Pt #${ev.pointNumber}`];
        parts.push(`Saca: ${match.config.names[ev.server]}`);
        if (ev.pressureBefore && (ev.pressureBefore.code === 'BREAK_POINT' || ev.pressureBefore.code === 'SET_POINT' || ev.pressureBefore.code === 'MATCH_POINT')) {
          parts.push(ev.pressureBefore.label);
        }
        meta.textContent = parts.join(' · ');

        main.appendChild(detail);
        main.appendChild(meta);

        const score = document.createElement('span');
        score.className = 'history-score tabular';
        score.textContent = ev.displayAfter;

        li.appendChild(main);
        li.appendChild(score);
        el.liveHistory.appendChild(li);
      });
    } else {
      el.liveEmpty.classList.remove('hidden');
      el.liveHistory.classList.add('hidden');
    }
  }

  function startLiveMatch(shouldScroll) {
    stopLiveTimer();
    const config = getConfig();
    state.liveMatch = engine.createLiveMatch(config);
    state.livePaused = false;

    renderLiveBoard(null);
    updateLiveControls();
    scheduleNextPoint();

    if (shouldScroll) {
      el.liveSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function togglePauseLive() {
    if (!state.liveMatch || state.liveMatch.finished) return;
    state.livePaused = !state.livePaused;
    updateLiveControls();
    if (state.livePaused) {
      stopLiveTimer();
    } else {
      scheduleNextPoint();
    }
  }

  function skipLiveToEnd() {
    const match = state.liveMatch;
    if (!match || match.finished) return;
    stopLiveTimer();
    let lastEvent = null;
    while (!match.finished) {
      lastEvent = engine.stepLiveMatch(match);
    }
    state.livePaused = false;
    renderLiveBoard(lastEvent);
    updateLiveControls();
  }

  /* ===================== Autoprueba ===================== */

  function runAndRenderSelfTest() {
    el.btnSelfTest.disabled = true;
    el.btnSelfTest.textContent = 'Probando...';
    el.selfTestList.innerHTML = '';

    requestAnimationFrame(() => {
      try {
        const result = engine.runSelfTest();
        result.checks.forEach((chk) => {
          const li = document.createElement('li');
          li.className = `self-test-item${chk.passed ? '' : ' fail'}`;

          const name = document.createElement('span');
          name.className = 'self-test-name';
          name.textContent = `${chk.passed ? '✓' : '✕'} ${chk.name}`;

          const detail = document.createElement('span');
          detail.className = 'self-test-detail tabular';
          detail.textContent = chk.detail;

          li.appendChild(name);
          li.appendChild(detail);
          el.selfTestList.appendChild(li);
        });
      } finally {
        el.btnSelfTest.disabled = false;
        el.btnSelfTest.textContent = 'Ejecutar autoprueba de nuevo';
      }
    });
  }

  /* ===================== Inicialización ===================== */

  function bindEvents() {
    el.presetA.addEventListener('change', (e) => applyPreset('a', e.target.value));
    el.presetB.addEventListener('change', (e) => applyPreset('b', e.target.value));

    el.nameA.addEventListener('input', () => {
      el.presetA.value = 'custom';
      markDirty();
    });
    el.nameB.addEventListener('input', () => {
      el.presetB.value = 'custom';
      markDirty();
    });

    el.serveA.addEventListener('input', (e) => {
      el.serveValueA.textContent = `${e.target.value}%`;
      el.presetA.value = 'custom';
      markDirty();
    });
    el.serveB.addEventListener('input', (e) => {
      el.serveValueB.textContent = `${e.target.value}%`;
      el.presetB.value = 'custom';
      markDirty();
    });

    [el.formatBo3, el.formatBo5].forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextBestOf = Number(btn.dataset.bestOf);
        if (nextBestOf === state.bestOf) return;
        state.bestOf = nextBestOf;
        el.formatBo3.classList.toggle('active', state.bestOf === 3);
        el.formatBo5.classList.toggle('active', state.bestOf === 5);
        markDirty();
      });
    });

    el.btnSimulate.addEventListener('click', runMonteCarlo);
    el.btnLive.addEventListener('click', () => startLiveMatch(true));
    el.btnLiveRestart.addEventListener('click', () => startLiveMatch(false));
    el.btnLiveToggle.addEventListener('click', togglePauseLive);
    el.btnLiveSkip.addEventListener('click', skipLiveToEnd);

    el.speedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.liveSpeed = Number(btn.dataset.speed) || 1;
        el.speedBtns.forEach((b) => b.classList.toggle('active', b === btn));
        if (state.liveMatch && !state.liveMatch.finished && !state.livePaused) {
          scheduleNextPoint();
        }
      });
    });

    el.btnSelfTest.addEventListener('click', runAndRenderSelfTest);
  }

  function init() {
    populatePresetSelect(el.presetA, DEFAULTS.playerAId);
    populatePresetSelect(el.presetB, DEFAULTS.playerBId);
    applyPreset('a', DEFAULTS.playerAId);
    applyPreset('b', DEFAULTS.playerBId);

    const initNameA = document.getElementById('live-init-name-a');
    const initNameB = document.getElementById('live-init-name-b');
    if (initNameA) initNameA.textContent = el.nameA.value;
    if (initNameB) initNameB.textContent = el.nameB.value;

    bindEvents();
    runMonteCarlo();
  }

  init();
})(window);
