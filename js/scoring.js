// Motor de puntuación de pádel / tenis. Puro: point() nunca muta el estado que recibe.

export const DEFAULTS = { deuce: 'advantage', sets: 3, finalSet: 'normal' };

export function newMatch(settings = {}, firstServer = 0) {
  return {
    settings: { ...DEFAULTS, ...settings },
    sets: [],          // sets terminados: { g:[a,b], tb:[a,b]|null }
    games: [0, 0],
    points: [0, 0],    // juego normal: 0..3 = 0/15/30/40, ventaja = 4 vs 3; tie-break: puntos reales
    deuces: 0,         // veces que el juego llegó a iguales (para Star Point)
    tb: null,          // null | 'tb' (a 7) | 'stb' (súper tie-break a 10)
    tbFirst: null,     // equipo que sacó el primer punto del tie-break
    server: firstServer,
    winner: null,
  };
}

export const setsWon = s => s.sets.reduce((w, x) => (w[x.g[0] > x.g[1] ? 0 : 1]++, w), [0, 0]);

const toWin = s => Math.ceil(s.settings.sets / 2);

// Punto decisivo en iguales: punto de oro desde el primer iguales, Star Point desde el tercero.
const sudden = s => (s.settings.deuce === 'golden' && s.deuces >= 1) || (s.settings.deuce === 'star' && s.deuces >= 3);

export function point(prev, t) {
  if (prev.winner !== null) return { state: prev, ev: {} };
  const s = structuredClone(prev), p = s.points, o = 1 - t, ev = {};
  p[t]++;
  if (s.tb) {
    const total = p[0] + p[1];
    if (p[t] >= (s.tb === 'stb' ? 10 : 7) && p[t] - p[o] >= 2) endGame(s, t, ev);
    else {
      if (total % 2) s.server = 1 - s.server; // saca 1 punto, luego 2 cada uno
      if (total % 6 === 0) ev.sideChange = true;
    }
  } else if ((p[t] >= 4 && p[t] - p[o] >= 2) || (p[t] === 4 && sudden(s))) endGame(s, t, ev);
  else if (p[0] === p[1] && p[0] >= 3) { p[0] = p[1] = 3; s.deuces++; }
  return { state: s, ev };
}

function endGame(s, t, ev) {
  const wasTb = s.tb, tbPts = wasTb ? [...s.points] : null;
  ev.game = t;
  s.games[t]++;
  s.points = [0, 0];
  s.deuces = 0;
  s.tb = null;
  // Tras un tie-break saca quien recibió su primer punto.
  s.server = wasTb ? 1 - s.tbFirst : 1 - s.server;
  const g = s.games, odd = (g[0] + g[1]) % 2 === 1;

  if (wasTb || (g[t] >= 6 && g[t] - g[1 - t] >= 2)) {
    ev.set = t;
    s.sets.push({ g: [...g], tb: tbPts });
    s.games = [0, 0];
    const w = setsWon(s);
    if (w[t] === toWin(s)) { s.winner = t; ev.match = t; return; }
    if (odd) ev.sideChange = true;
    if (s.settings.finalSet === 'supertb' && w[0] === w[1] && w[0] === toWin(s) - 1) startTb(s, 'stb');
    return;
  }
  if (odd) ev.sideChange = true;
  if (g[0] === 6 && g[1] === 6) startTb(s, 'tb');
}

function startTb(s, kind) {
  s.tb = kind;
  s.tbFirst = s.server;
}

export function status(s) {
  const r = { golden: false, setPoint: null, matchPoint: null };
  if (s.winner !== null) return r;
  r.golden = !s.tb && s.points[0] === 3 && s.points[1] === 3 && sudden(s);
  for (const t of [0, 1]) {
    const { ev } = point(s, t);
    if (ev.match === t) r.matchPoint = t;
    else if (ev.set === t) r.setPoint = t;
  }
  return r;
}

const LABEL = ['0', '15', '30', '40'];

// Texto del marcador de puntos de un equipo.
export function pointLabel(s, t) {
  if (s.tb) return String(s.points[t]);
  if (s.points[t] === 4) return 'AD';
  return LABEL[Math.min(s.points[t], 3)];
}
