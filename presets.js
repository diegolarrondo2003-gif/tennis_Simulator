(function (global) {
  'use strict';

  const TennisSim = (global.TennisSim = global.TennisSim || {});

  TennisSim.DEFAULTS = {
    playerAId: 'sinner',
    playerBId: 'alcaraz',
    bestOf: 3,
    iterations: 10000,
    minServe: 35,
    maxServe: 90,
  };

  /**
   * Porcentajes aproximados de puntos ganados con el saque (orientativos).
   */
  TennisSim.PRESETS = [
    { id: 'sinner', name: 'Jannik Sinner', servePct: 68, group: 'ATP Actuales' },
    { id: 'alcaraz', name: 'Carlos Alcaraz', servePct: 65, group: 'ATP Actuales' },
    { id: 'zverev', name: 'Alexander Zverev', servePct: 67, group: 'ATP Actuales' },
    { id: 'medvedev', name: 'Daniil Medvedev', servePct: 63, group: 'ATP Actuales' },
    { id: 'federer', name: 'Roger Federer', servePct: 68, group: 'Leyendas' },
    { id: 'djokovic', name: 'Novak Djokovic', servePct: 67, group: 'Leyendas' },
    { id: 'nadal', name: 'Rafael Nadal', servePct: 65, group: 'Leyendas' },
    { id: 'isner', name: 'John Isner', servePct: 73, group: 'Leyendas' },
    { id: 'big-server', name: 'Sacador potente', servePct: 72, group: 'Arquetipos' },
    { id: 'balanced', name: 'Jugador equilibrado', servePct: 63, group: 'Arquetipos' },
    { id: 'defender', name: 'Defensor / Devolvedor', servePct: 58, group: 'Arquetipos' },
  ];
})(window);
