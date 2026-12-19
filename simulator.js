(function (global) {
  'use strict';

  const TennisSim = (global.TennisSim = global.TennisSim || {});

  const POINT_LABELS = ['0', '15', '30', '40'];

  function otherPlayer(p) {
    return p === 0 ? 1 : 0;
  }

  function clampServePct(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 64;
    return Math.min(90, Math.max(35, num));
  }

  function normalizeConfig(config) {
    const nameA = (config && config.nameA ? String(config.nameA).trim() : '') || 'Jugador A';
    const nameB = (config && config.nameB ? String(config.nameB).trim() : '') || 'Jugador B';
    const servePctA = clampServePct(config && config.servePctA);
    const servePctB = clampServePct(config && config.servePctB);
    const bestOf = config && Number(config.bestOf) === 5 ? 5 : 3;
    const rng = config && typeof config.rng === 'function' ? config.rng : Math.random;
    const initialServer =
      config && (config.initialServer === 0 || config.initialServer === 1)
        ? config.initialServer
        : null;

    return {
      names: [nameA, nameB],
      servePct: [servePctA, servePctB],
      serveProb: [servePctA / 100, servePctB / 100],
      bestOf,
      setsToWin: Math.ceil(bestOf / 2),
      rng,
      initialServer,
    };
  }

  /**
   * Calcula quién saca en el punto `pointIndex` (0-based) de un tiebreak.
   * Regla ITF/ATP: primer punto saca `tbFirstServer`, luego alternan cada 2 puntos.
   */
  function getTiebreakServer(tbFirstServer, pointIndex) {
    if (pointIndex === 0) return tbFirstServer;
    return Math.floor((pointIndex + 1) / 2) % 2 === 1
      ? otherPlayer(tbFirstServer)
      : tbFirstServer;
  }

  /**
   * Convierte puntos de un game normal a texto de marcador ('0', '15', '30', '40', 'AD').
   */
  function formatGamePoints(p0, p1, inTiebreak) {
    if (inTiebreak) {
      return [String(p0), String(p1)];
    }
    if (p0 >= 3 && p1 >= 3) {
      if (p0 === p1) return ['40', '40'];
      return p0 > p1 ? ['AD', '40'] : ['40', 'AD'];
    }
    return [POINT_LABELS[Math.min(p0, 3)], POINT_LABELS[Math.min(p1, 3)]];
  }

  /**
   * Determina si ganar el próximo punto le daría el game/set/match al jugador `player`.
   */
  function wouldWinIfScores(state, player) {
    const opp = otherPlayer(player);
    let gameWon = false;

    if (state.inTiebreak) {
      const nextP = state.points[player] + 1;
      const oppP = state.points[opp];
      gameWon = nextP >= 7 && nextP - oppP >= 2;
    } else {
      const nextP = state.points[player] + 1;
      const oppP = state.points[opp];
      gameWon = nextP >= 4 && nextP - oppP >= 2;
    }

    if (!gameWon) {
      return { game: false, set: false, match: false };
    }

    let setWon = false;
    if (state.inTiebreak) {
      setWon = true;
    } else {
      const nextG = state.games[player] + 1;
      const oppG = state.games[opp];
      setWon = nextG >= 6 && nextG - oppG >= 2;
    }

    const matchWon = setWon && state.sets[player] + 1 >= state.config.setsToWin;
    return { game: true, set: setWon, match: matchWon };
  }

  /**
   * Calcula la etiqueta de presión antes de jugar el siguiente punto.
   */
  function getPressureInfo(state) {
    if (state.finished) return null;

    const receiver = otherPlayer(state.server);
    const serverWins = wouldWinIfScores(state, state.server);
    const receiverWins = wouldWinIfScores(state, receiver);

    if (serverWins.match) {
      return { code: 'MATCH_POINT', label: 'Match Point', forPlayer: state.server };
    }
    if (receiverWins.match) {
      return { code: 'MATCH_POINT', label: 'Match Point', forPlayer: receiver };
    }
    if (serverWins.set) {
      return { code: 'SET_POINT', label: 'Set Point', forPlayer: state.server };
    }
    if (receiverWins.set) {
      return { code: 'SET_POINT', label: 'Set Point', forPlayer: receiver };
    }
    if (!state.inTiebreak && receiverWins.game) {
      return { code: 'BREAK_POINT', label: 'Break Point', forPlayer: receiver };
    }
    if (state.inTiebreak) {
      return { code: 'TIEBREAK', label: 'Tiebreak a 7', forPlayer: null };
    }
    if (state.points[0] >= 3 && state.points[1] >= 3) {
      if (state.points[0] === state.points[1]) {
        return { code: 'DEUCE', label: 'Deuce', forPlayer: null };
      }
      const advPlayer = state.points[0] > state.points[1] ? 0 : 1;
      return { code: 'ADVANTAGE', label: 'Ventaja', forPlayer: advPlayer };
    }
    return null;
  }

  function createLiveMatch(rawConfig) {
    const config = normalizeConfig(rawConfig);
    const initialServer =
      config.initialServer !== null ? config.initialServer : config.rng() < 0.5 ? 0 : 1;

    const state = {
      config,
      sets: [0, 0],
      games: [0, 0],
      points: [0, 0],
      completedSets: [], // { g0, g1, isTiebreak, tb0, tb1, winner }
      inTiebreak: false,
      tbFirstServer: null,
      server: initialServer,
      initialServer,
      finished: false,
      winner: null,
      totalPoints: 0,
      totalGames: 0,
      tiebreaksPlayed: 0,
      breaks: [0, 0],
      pointsWon: [0, 0],
      history: [],
      lastEvent: null,
      pressure: null,
    };

    state.pressure = getPressureInfo(state);
    return state;
  }

  /**
   * Avanza el partido exactamente 1 punto (iterativo, sin recursión).
   */
  function stepLiveMatch(state) {
    if (state.finished) return null;

    const { config } = state;
    const server = state.server;
    const receiver = otherPlayer(server);
    const wasTiebreak = state.inTiebreak;
    const pressureBefore = getPressureInfo(state);

    const pointNumber = state.totalPoints + 1;
    const tbPointIndex = state.points[0] + state.points[1];
    const pointWinner = config.rng() < config.serveProb[server] ? server : receiver;
    const isServePoint = pointWinner === server;

    state.points[pointWinner] += 1;
    state.pointsWon[pointWinner] += 1;
    state.totalPoints += 1;

    let kind = isServePoint ? 'SERVE_POINT' : 'RETURN_POINT';
    let detail = isServePoint
      ? `Punto con el saque para ${config.names[pointWinner]}`
      : `Punto al resto para ${config.names[pointWinner]}`;
    let displayAfter = '';
    let gameWon = false;
    let setWon = false;
    let matchWon = false;

    const pW = state.points[pointWinner];
    const pL = state.points[otherPlayer(pointWinner)];

    if (wasTiebreak) {
      if (pW >= 7 && pW - pL >= 2) {
        gameWon = true;
        const tb0 = state.points[0];
        const tb1 = state.points[1];
        state.games[pointWinner] += 1;
        state.totalGames += 1;
        state.tiebreaksPlayed += 1;
        state.completedSets.push({
          g0: state.games[0],
          g1: state.games[1],
          isTiebreak: true,
          tb0,
          tb1,
          winner: pointWinner,
        });
        state.sets[pointWinner] += 1;
        setWon = true;

        // Siguiente set: saca quien recibió en el primer punto del tiebreak.
        state.server = otherPlayer(state.tbFirstServer);
        state.tbFirstServer = null;
        state.inTiebreak = false;
        state.games = [0, 0];
        state.points = [0, 0];

        if (state.sets[pointWinner] >= config.setsToWin) {
          matchWon = true;
          state.finished = true;
          state.winner = pointWinner;
          kind = 'MATCH_WIN';
          detail = `Partido para ${config.names[pointWinner]} tras tiebreak (${tb0}-${tb1})`;
        } else {
          kind = 'SET_WIN';
          detail = `Set y tiebreak (${tb0}-${tb1}) para ${config.names[pointWinner]}`;
        }
        displayAfter = `Set ${state.sets[0]}-${state.sets[1]}`;
      } else {
        const nextIdx = tbPointIndex + 1;
        state.server = getTiebreakServer(state.tbFirstServer, nextIdx);
        displayAfter = `TB ${state.points[0]}-${state.points[1]}`;
        if (!isServePoint) {
          kind = 'MINI_BREAK';
          detail = `Mini-quiebre de ${config.names[pointWinner]} en tiebreak`;
        } else {
          detail = `Punto de saque en TB para ${config.names[pointWinner]}`;
        }
      }
    } else {
      if (pW >= 4 && pW - pL >= 2) {
        gameWon = true;
        const isBreak = pointWinner === receiver;
        if (isBreak) state.breaks[pointWinner] += 1;

        state.games[pointWinner] += 1;
        state.totalGames += 1;
        state.points = [0, 0];

        const gW = state.games[pointWinner];
        const gL = state.games[otherPlayer(pointWinner)];

        // Alternancia estándar al terminar un game.
        const nextServer = otherPlayer(server);

        if (gW >= 6 && gW - gL >= 2) {
          state.completedSets.push({
            g0: state.games[0],
            g1: state.games[1],
            isTiebreak: false,
            tb0: null,
            tb1: null,
            winner: pointWinner,
          });
          state.sets[pointWinner] += 1;
          state.games = [0, 0];
          state.server = nextServer;
          setWon = true;

          if (state.sets[pointWinner] >= config.setsToWin) {
            matchWon = true;
            state.finished = true;
            state.winner = pointWinner;
            kind = 'MATCH_WIN';
            detail = isBreak
              ? `Quiebre y partido para ${config.names[pointWinner]} (${gW}-${gL})`
              : `Partido para ${config.names[pointWinner]} (${gW}-${gL})`;
          } else {
            kind = 'SET_WIN';
            detail = isBreak
              ? `Quiebre y set para ${config.names[pointWinner]} (${gW}-${gL})`
              : `Set para ${config.names[pointWinner]} (${gW}-${gL})`;
          }
          displayAfter = `Set ${state.sets[0]}-${state.sets[1]}`;
        } else if (state.games[0] === 6 && state.games[1] === 6) {
          state.inTiebreak = true;
          state.tbFirstServer = nextServer;
          state.server = nextServer;
          kind = isBreak ? 'BREAK' : 'GAME_HOLD';
          detail = isBreak
            ? `¡Quiebre de ${config.names[pointWinner]}! Se fuerza tiebreak (6-6)`
            : `Hold de ${config.names[pointWinner]}. Llega el tiebreak (6-6)`;
          displayAfter = '6-6 (TB)';
        } else {
          state.server = nextServer;
          kind = isBreak ? 'BREAK' : 'GAME_HOLD';
          detail = isBreak
            ? `Quiebre de ${config.names[pointWinner]} (${state.games[0]}-${state.games[1]})`
            : `Game de saque para ${config.names[pointWinner]} (${state.games[0]}-${state.games[1]})`;
          displayAfter = `${state.games[0]}-${state.games[1]}`;
        }
      } else {
        const formatted = formatGamePoints(state.points[0], state.points[1], false);
        displayAfter = `${formatted[0]}-${formatted[1]}`;
        if (state.points[0] >= 3 && state.points[1] >= 3 && state.points[0] === state.points[1]) {
          displayAfter = 'Deuce';
        }
      }
    }

    const pressureAfter = state.finished ? null : getPressureInfo(state);
    state.pressure = pressureAfter;

    const event = {
      pointNumber,
      server,
      winner: pointWinner,
      isServePoint,
      wasTiebreak,
      gameWon,
      setWon,
      matchWon,
      kind,
      detail,
      displayAfter,
      pressureBefore,
      pressureAfter,
      scoreSnapshot: {
        sets: [state.sets[0], state.sets[1]],
        games: [state.games[0], state.games[1]],
        points: formatGamePoints(state.points[0], state.points[1], state.inTiebreak),
        inTiebreak: state.inTiebreak,
      },
    };

    state.lastEvent = event;
    state.history.unshift(event);
    if (state.history.length > 180) {
      state.history.length = 180;
    }

    return event;
  }

  /**
   * Simulación rápida iterativa de 1 partido completo para Monte Carlo.
   * Mantiene exactamente las mismas reglas que el modo en vivo sin crear historial de texto.
   */
  function simulateSingleMatchFast(config) {
    const { serveProb, setsToWin, rng } = config;
    let s0 = 0;
    let s1 = 0;
    let totalGames = 0;
    let totalSets = 0;
    let tiebreaks = 0;
    let server = config.initialServer !== null ? config.initialServer : rng() < 0.5 ? 0 : 1;
    const setsList = [];

    while (s0 < setsToWin && s1 < setsToWin) {
      let g0 = 0;
      let g1 = 0;

      while (true) {
        if (g0 === 6 && g1 === 6) {
          const tbFirstServer = server;
          let tb0 = 0;
          let tb1 = 0;
          let k = 0;

          while (true) {
            const tbServer = getTiebreakServer(tbFirstServer, k);
            if (rng() < serveProb[tbServer]) {
              if (tbServer === 0) tb0 += 1;
              else tb1 += 1;
            } else {
              if (tbServer === 0) tb1 += 1;
              else tb0 += 1;
            }
            k += 1;
            if ((tb0 >= 7 || tb1 >= 7) && Math.abs(tb0 - tb1) >= 2) {
              break;
            }
          }

          if (tb0 > tb1) {
            g0 = 7;
            s0 += 1;
          } else {
            g1 = 7;
            s1 += 1;
          }
          tiebreaks += 1;
          totalGames += 13;
          totalSets += 1;
          setsList.push([g0, g1]);
          server = otherPlayer(tbFirstServer);
          break;
        }

        // Game normal
        let p0 = 0;
        let p1 = 0;
        const pServe = serveProb[server];
        while (true) {
          if (rng() < pServe) {
            if (server === 0) p0 += 1;
            else p1 += 1;
          } else {
            if (server === 0) p1 += 1;
            else p0 += 1;
          }
          if ((p0 >= 4 || p1 >= 4) && Math.abs(p0 - p1) >= 2) {
            break;
          }
        }

        if (p0 > p1) g0 += 1;
        else g1 += 1;
        server = otherPlayer(server);

        if ((g0 >= 6 || g1 >= 6) && Math.abs(g0 - g1) >= 2) {
          if (g0 > g1) s0 += 1;
          else s1 += 1;
          totalGames += g0 + g1;
          totalSets += 1;
          setsList.push([g0, g1]);
          break;
        }
      }
    }

    const winner = s0 > s1 ? 0 : 1;
    const loser = otherPlayer(winner);
    const winnerSets = winner === 0 ? s0 : s1;
    const loserSets = loser === 0 ? s0 : s1;

    // Formato ganador-perdedor por set (agrupa los 7-6 sin puntaje de TB para no diluir).
    let scoreStr = '';
    for (let i = 0; i < setsList.length; i += 1) {
      if (i > 0) scoreStr += ', ';
      const pair = setsList[i];
      scoreStr += winner === 0 ? `${pair[0]}-${pair[1]}` : `${pair[1]}-${pair[0]}`;
    }

    return {
      winner,
      setsKey: `${winner}|${winnerSets}-${loserSets}`,
      winnerSets,
      loserSets,
      scoreKey: `${winner}|${scoreStr}`,
      scoreStr,
      totalGames,
      totalSets,
      tiebreaks,
    };
  }

  /**
   * Ejecuta una simulación Monte Carlo de N partidos.
   */
  function simulateMany(rawConfig, iterations = 10000) {
    const config = normalizeConfig(rawConfig);
    const count = Math.max(100, Math.floor(Number(iterations) || 10000));
    const start = performance.now();

    const wins = [0, 0];
    let sumGames = 0;
    let sumSets = 0;
    let sumTiebreaks = 0;

    const setScoreCounts = new Map();
    const exactScoreCounts = new Map();

    for (let i = 0; i < count; i += 1) {
      const result = simulateSingleMatchFast(config);
      wins[result.winner] += 1;
      sumGames += result.totalGames;
      sumSets += result.totalSets;
      sumTiebreaks += result.tiebreaks;

      setScoreCounts.set(result.setsKey, (setScoreCounts.get(result.setsKey) || 0) + 1);
      exactScoreCounts.set(result.scoreKey, (exactScoreCounts.get(result.scoreKey) || 0) + 1);
    }

    const elapsedMs = Math.round((performance.now() - start) * 10) / 10;

    const setDistribution = Array.from(setScoreCounts.entries())
      .map(([key, n]) => {
        const [winnerStr, score] = key.split('|');
        const winner = Number(winnerStr);
        return {
          winner,
          winnerName: config.names[winner],
          score,
          count: n,
          pct: (n / count) * 100,
        };
      })
      .sort((a, b) => b.count - a.count);

    const topExactScores = Array.from(exactScoreCounts.entries())
      .map(([key, n]) => {
        const [winnerStr, score] = key.split('|');
        const winner = Number(winnerStr);
        return {
          winner,
          winnerName: config.names[winner],
          score,
          count: n,
          pct: (n / count) * 100,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      config,
      iterations: count,
      elapsedMs,
      wins,
      winPct: [(wins[0] / count) * 100, (wins[1] / count) * 100],
      avgGames: sumGames / count,
      avgSets: sumSets / count,
      avgTiebreaks: sumTiebreaks / count,
      tiebreakSetPct: (sumTiebreaks / sumSets) * 100,
      setDistribution,
      topExactScores,
    };
  }

  /**
   * Autoprueba del motor ejecutable directamente en el navegador (sin Node).
   */
  function runSelfTest() {
    const checks = [];
    function assert(name, passed, detail) {
      checks.push({ name, passed: Boolean(passed), detail });
    }

    // 1. Rotación exacta de saque en tiebreak (1 punto, luego cada 2).
    const seq = [0, 1, 2, 3, 4, 5, 6].map((k) => getTiebreakServer(0, k));
    const seqOk = seq.join(',') === '0,1,1,0,0,1,1';
    assert('Rotación de saque en tiebreak', seqOk, `Secuencia: ${seq.join(' → ')}`);

    // 2. Saque al inicio del set siguiente después de un tiebreak.
    const tbState = createLiveMatch({
      nameA: 'A',
      nameB: 'B',
      servePctA: 90,
      servePctB: 90,
      bestOf: 3,
      initialServer: 0,
      rng: () => 0.1, // siempre gana el sacador (o controlamos abajo)
    });
    // Forzamos estado 6-6 en TB con tbFirstServer = 1 y 6-0 para jugador 0
    tbState.games = [6, 6];
    tbState.inTiebreak = true;
    tbState.tbFirstServer = 1;
    tbState.server = 0;
    tbState.points = [6, 0];
    // Forzamos que gane jugador 0 (está sacando): rng 0.01 < 0.90
    stepLiveMatch(tbState);
    const nextSetServerOk = tbState.sets[0] === 1 && tbState.server === 0 && !tbState.inTiebreak;
    assert(
      'Saque del siguiente set tras tiebreak',
      nextSetServerOk,
      `Primer sacador TB: B → siguiente set abre: ${tbState.server === 0 ? 'A' : 'B'}`
    );

    // 3. Etiquetas de presión (Match Point / Set Point / Break Point).
    const bpState = createLiveMatch({
      nameA: 'A',
      nameB: 'B',
      servePctA: 64,
      servePctB: 64,
      bestOf: 3,
      initialServer: 0,
    });
    bpState.points = [2, 3];
    const bp = getPressureInfo(bpState);
    assert(
      'Detección de Break Point',
      bp && bp.code === 'BREAK_POINT' && bp.forPlayer === 1,
      bp ? `${bp.label} para ${bp.forPlayer === 0 ? 'A' : 'B'}` : 'sin etiqueta'
    );

    const mpState = createLiveMatch({
      nameA: 'A',
      nameB: 'B',
      servePctA: 64,
      servePctB: 64,
      bestOf: 3,
      initialServer: 0,
    });
    mpState.sets = [1, 0];
    mpState.games = [5, 4];
    mpState.points = [3, 0];
    const mp = getPressureInfo(mpState);
    assert(
      'Detección de Match Point',
      mp && mp.code === 'MATCH_POINT' && mp.forPlayer === 0,
      mp ? `${mp.label} para ${mp.forPlayer === 0 ? 'A' : 'B'}` : 'sin etiqueta'
    );

    // 4. Simetría estadística (64% vs 64% en 10,000 partidos ≈ 50% ± 2%).
    const sym = simulateMany(
      { nameA: 'A', nameB: 'B', servePctA: 64, servePctB: 64, bestOf: 3 },
      10000
    );
    const symOk = Math.abs(sym.winPct[0] - 50) <= 2.0;
    assert(
      'Simetría (64% vs 64%, 10,000 partidos)',
      symOk,
      `A: ${sym.winPct[0].toFixed(2)}% / B: ${sym.winPct[1].toFixed(2)}% (${sym.elapsedMs} ms)`
    );

    // 5. Dominancia clara (75% vs 55% en 3,000 partidos).
    const dom = simulateMany(
      { nameA: 'A', nameB: 'B', servePctA: 75, servePctB: 55, bestOf: 3 },
      3000
    );
    assert(
      'Dominancia (75% vs 55%, 3,000 partidos)',
      dom.winPct[0] >= 97,
      `A: ${dom.winPct[0].toFixed(2)}% (${dom.elapsedMs} ms)`
    );

    // 6. Extremos 90% vs 90% y 35% vs 35% sin bloqueo ni desbordamiento.
    const hi = simulateMany(
      { nameA: 'A', nameB: 'B', servePctA: 90, servePctB: 90, bestOf: 3 },
      1000
    );
    const lo = simulateMany(
      { nameA: 'A', nameB: 'B', servePctA: 35, servePctB: 35, bestOf: 3 },
      1000
    );
    assert(
      'Extremos (90% vs 90% y 35% vs 35%, 1,000 partidos c/u)',
      hi.wins[0] + hi.wins[1] === 1000 && lo.wins[0] + lo.wins[1] === 1000,
      `90%: ${hi.tiebreakSetPct.toFixed(1)}% sets en TB (${hi.elapsedMs} ms) · 35%: ${lo.avgGames.toFixed(1)} games prom. (${lo.elapsedMs} ms)`
    );

    // 7. Coherencia final del partido en vivo ejecutado punto por punto.
    const live = createLiveMatch({
      nameA: 'A',
      nameB: 'B',
      servePctA: 66,
      servePctB: 64,
      bestOf: 5,
    });
    let safety = 0;
    while (!live.finished && safety < 5000) {
      stepLiveMatch(live);
      safety += 1;
    }
    const setsMatch =
      live.finished &&
      live.completedSets.length === live.sets[0] + live.sets[1] &&
      live.sets[live.winner] === 3;
    assert(
      'Coherencia de partido en vivo (Bo5)',
      setsMatch,
      `Final ${live.sets[0]}-${live.sets[1]} en ${live.totalPoints} puntos`
    );

    return {
      allPassed: checks.every((c) => c.passed),
      checks,
    };
  }

  TennisSim.engine = {
    otherPlayer,
    clampServePct,
    normalizeConfig,
    getTiebreakServer,
    formatGamePoints,
    getPressureInfo,
    createLiveMatch,
    stepLiveMatch,
    simulateMany,
    runSelfTest,
  };
})(window);
