import { newMatch, point, status, pointLabel, setsWon } from './scoring.js';
import { afterPoint, afterUndo, speak, spanishVoices, setVoice } from './voice.js';
import { pressGroups } from './presses.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

// App nativa de iOS: la envoltura define SC40RE_NATIVE antes de cargar la página. En la web, native() no hace nada.
const NATIVE = !!globalThis.SC40RE_NATIVE;
const native = msg => { if (NATIVE) window.webkit?.messageHandlers?.sc40re?.postMessage(msg); };

const HOLD_MS = 3000;  // mantener pulsado = deshacer
const GAP_MS = 300;    // pulsaciones separadas por menos de esto = una sola (rebote / auto-repetición del mando)
const DEFAULT_KEYS = { ArrowLeft: 0, ArrowUp: 0, PageUp: 0, ArrowRight: 1, ArrowDown: 1, PageDown: 1 };
const STORE_KEY = 'sc40re';
const PALETTE = [['#E3202A', 'Rojo'], ['#FF6B1A', 'Naranja'], ['#FFC21A', 'Amarillo'], ['#C6F135', 'Lima'], ['#22C55E', 'Verde'],
  ['#3EC5FF', 'Celeste'], ['#2563EB', 'Azul'], ['#A855F7', 'Morado'], ['#EC4899', 'Rosa'], ['#F4F4F4', 'Blanco']];
// Más nombres, solo para nombrar un color elegido a mano.
const NAMED = [...PALETTE, ['#111111', 'Negro'], ['#808080', 'Gris'], ['#8B5A2B', 'Marrón']];
const ROOT_KEYS = ['firstServer', 'style', 'theme', 'voiceMode']; // ajustes fuera de las reglas del partido

// ---------- Datos guardados ----------
const store = {
  names: ['', ''], // vacío = el nombre del color de su equipo
  settings: { deuce: 'advantage', sets: 3, finalSet: 'normal' },
  firstServer: 0,
  style: 'flip',   // 'flip' (paletas) | 'classic'
  theme: 'auto',   // panel de paletas: 'auto' | 'dark' | 'light'
  colors: { flip: ['#E3202A'], classic: ['#C6F135', '#3EC5FF'] }, // en paletas el rival no tiene color
  keys: {},        // tecla -> equipo
  volumeRemote: false, // app nativa: mandos selfie por el botón de volumen
  voice: true,
  voiceURI: '',    // voz elegida; vacío = la mejor voz en español
  voiceMode: 'full', // 'full' (todo) | 'points' (solo el tanteo del juego)
  match: null,     // { state, past[], names, firstServer, start, end?, swapped }
  history: [],
};
try { Object.assign(store, JSON.parse(localStorage.getItem(STORE_KEY)) ?? {}); } catch { /* datos dañados: valores por defecto */ }
const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* sin espacio: sigue en memoria */ } };
navigator.storage?.persist?.(); // que Safari no borre los datos tras días sin uso

// ---------- Aspecto: estilo, colores y tema ----------
const flip = () => store.style === 'flip';
const lightQuery = matchMedia('(prefers-color-scheme: light)');
// Luminancia relativa (WCAG) de un color #rrggbb.
const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
function applyLook() {
  const root = document.documentElement, c = flip() ? [store.colors.flip[0], '#D9D9D9'] : store.colors.classic;
  root.dataset.style = store.style;
  root.dataset.theme = store.theme === 'auto' ? (lightQuery.matches ? 'light' : 'dark') : store.theme;
  c.forEach((col, t) => {
    root.style.setProperty(`--c${t}`, col);
    root.style.setProperty(`--on${t}`, lum(col) < .4 ? '#fff' : '#000'); // texto legible sobre el color
  });
}
lightQuery.addEventListener('change', applyLook);

// Isla o muesca en horizontal: iOS da la misma zona segura a los dos lados; la orientación dice en cuál está.
// window.orientation 90 = iPhone girado a la izquierda: la parte de arriba (la isla) queda a la izquierda.
function notchSide() {
  const o = typeof window.orientation === 'number' ? window.orientation : { 90: 90, 270: -90 }[window.screen.orientation?.angle];
  document.documentElement.dataset.notch = o === 90 ? 'left' : o === -90 ? 'right' : '';
}
notchSide();
addEventListener('orientationchange', notchSide);
addEventListener('resize', notchSide);
// Nombre del color con nombre más parecido (distancia RGB).
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function colorName(hex) {
  const c = rgb(hex), d = h => rgb(h).reduce((a, v, i) => a + (v - c[i]) ** 2, 0);
  return NAMED.reduce((a, b) => d(b[0]) < d(a[0]) ? b : a)[1];
}
// Color de cada equipo en el estilo actual (en paletas, las tarjetas del rival son negras).
const teamColor = t => flip() ? (t ? '#111111' : store.colors.flip[0]) : store.colors.classic[t];
// Nombres a mostrar: el escrito o, si está vacío, el del color de su equipo.
const shown = names => names.map((n, t) => n || colorName(teamColor(t)));
applyLook();

// ---------- Navegación ----------
let screen = 'home';
const renders = () => ({ home: renderHome, setup: renderSetup, settings: renderSettings, board: renderBoard, remotes: renderRemotes, history: renderHistory });
function go(name) {
  screen = name;
  for (const el of $$('.screen')) el.hidden = el.id !== name;
  learning = null;
  boardPress.reset();
  testPress.reset();
  volume.reset();
  renders()[name]();
  keepAwake(name === 'board');
  volumeButtons();
  // iOS: sin un elemento con foco, Safari puede no pasar a la página las teclas del mando.
  $('#' + name).focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b) go(b.dataset.go);
});

// ---------- Portada y nuevo partido ----------
function renderSegs() {
  for (const seg of $$('.seg')) {
    const k = seg.dataset.key, v = ROOT_KEYS.includes(k) ? store[k] : store.settings[k];
    for (const b of seg.children) b.classList.toggle('on', b.value === String(v));
  }
}

function renderSetup() {
  const auto = shown(['', '']);
  for (const t of [0, 1]) Object.assign($(`#name${t}`), { value: store.names[t], placeholder: auto[t] });
  renderSegs();
  $$('.seg.teams button').forEach((b, t) => b.textContent = shown(store.names)[t]);
  $('#finalSetField').hidden = store.settings.sets === 1;
}

function renderHome() {
  // En la app instalada, iOS anterior a 18.4 tiene wakeLock pero no funciona.
  const ios = +(/OS (\d+)_(\d+)/.exec(navigator.userAgent)?.slice(1).join('.') ?? 99);
  $('#wakeNote').hidden = NATIVE || 'wakeLock' in navigator && isSecureContext && !(navigator.standalone && ios < 18.4);

  const m = store.match;
  $('#resume').hidden = !m;
  if (m) {
    const over = m.state.winner !== null;
    $('#resumeLabel').textContent = over ? 'Partido terminado' : 'Partido en curso';
    $('#resumeScore').textContent = `${shown(m.names)[0]} ${scoreLine(m.state)} ${shown(m.names)[1]}`;
    $('#btnResume').textContent = over ? 'Ver resultado' : 'Continuar';
  }
}

function scoreLine(s) {
  const sets = s.sets.map(x => setVals(x).join('-'));
  if (s.winner === null) sets.push(s.tb === 'stb' ? s.points.join('-') : s.games.join('-'));
  return sets.join('  ');
}
// Valores a mostrar de un set (el súper tie-break se muestra por puntos).
const isStb = x => x.tb && x.g[0] + x.g[1] === 1;
const setVals = x => isStb(x) ? x.tb : x.g;

for (const t of [0, 1]) {
  const input = $(`#name${t}`);
  input.addEventListener('input', () => {
    store.names[t] = input.value.trim();
    $$('.seg.teams button')[t].textContent = shown(store.names)[t];
    save();
  });
  input.addEventListener('blur', () => { input.value = store.names[t]; });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
}
for (const seg of $$('.seg')) {
  seg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = seg.dataset.key;
    if (k === 'firstServer') store.firstServer = +b.value;
    else if (ROOT_KEYS.includes(k)) store[k] = b.value;
    else store.settings[k] = k === 'sets' ? +b.value : b.value;
    save();
    applyLook();
    renders()[screen]();
  });
}
$('#voiceToggle').addEventListener('change', e => { store.voice = e.target.checked; save(); });
setVoice(store.voiceURI);
const voiceSample = () => speak(`Quince cero. Juego ${shown(store.names)[0]}.`);
$('#voiceSel').addEventListener('change', e => { store.voiceURI = e.target.value; save(); setVoice(store.voiceURI); voiceSample(); });
$('#voiceTest').addEventListener('click', voiceSample);
if ('speechSynthesis' in globalThis) speechSynthesis.addEventListener?.('voiceschanged', () => { if (screen === 'settings') renderSettings(); });

// ---------- Ajustes ----------
function renderSettings() {
  renderSegs();
  $('#themeField').hidden = !flip();
  $('#c1Field').hidden = flip();
  $('#c0Label').textContent = flip() ? 'Tarjetas de tu equipo' : 'Tu equipo';
  const pv = $('.pv-classic').style, pf = $('.pv-flip').style;
  pv.setProperty('--pc0', store.colors.classic[0]);
  pv.setProperty('--pc1', store.colors.classic[1]);
  pf.setProperty('--pc0', store.colors.flip[0]);
  pf.setProperty('--pon0', lum(store.colors.flip[0]) < .4 ? '#fff' : '#000');
  for (const box of $$('.swatches')) {
    const t = +box.dataset.team, cur = (store.colors[store.style][t] ?? '').toUpperCase();
    const preset = PALETTE.some(([c]) => c === cur);
    box.innerHTML = PALETTE.map(([c, n]) => `<button class="sw${c === cur ? ' on' : ''}" style="--sw:${c}" value="${c}" aria-label="${n}" aria-pressed="${c === cur}"></button>`).join('')
      + `<label class="sw custom${preset ? '' : ' on'}" style="--sw:${preset ? 'transparent' : cur}"><input type="color" value="${cur.toLowerCase() || '#ffffff'}" aria-label="Otro color"></label>`;
  }
  $('#voiceToggle').checked = store.voice;
  const vs = spanishVoices(), sel = $('#voiceSel');
  sel.replaceChildren(...(vs.length ? vs.map(v => new Option(`${v.name} · ${v.lang}`, v.voiceURI)) : [new Option('Voz del sistema', '')]));
  sel.value = vs.some(v => v.voiceURI === store.voiceURI) ? store.voiceURI : vs[0]?.voiceURI ?? '';
  $('#remotesSummary').textContent = remotesSummary();
}
function setColor(t, c) {
  store.colors[store.style][t] = c.toUpperCase();
  save();
  applyLook();
}
$('#settings').addEventListener('click', e => {
  const b = e.target.closest('.sw[value]');
  if (b) { setColor(+b.parentElement.dataset.team, b.value); renderSettings(); }
});
// «input» mientras se mueve el selector (sin repintar: cerraría el selector); «change» al soltar.
$('#settings').addEventListener('input', e => { if (e.target.type === 'color') setColor(+e.target.closest('.swatches').dataset.team, e.target.value); });
$('#settings').addEventListener('change', e => { if (e.target.type === 'color') renderSettings(); });

$('#btnStart').addEventListener('click', () => {
  if (store.match && store.match.state.winner === null && !confirm('Hay un partido en curso. ¿Empezar uno nuevo y perderlo?')) return;
  if (store.match?.state.winner != null) archive();
  startMatch(store.firstServer);
});
$('#btnResume').addEventListener('click', () => {
  go('board');
  if (store.match.state.winner === null) onlyPoints() ? hush() : say('Partido reanudado.');
});
$('#btnAbandon').addEventListener('click', () => {
  const m = store.match;
  if (m.state.winner !== null) archive();
  else if (!confirm('¿Abandonar el partido en curso? No se guardará.')) return;
  store.match = null;
  save();
  renderHome();
});

function startMatch(firstServer) {
  store.match = {
    state: newMatch(store.settings, firstServer), past: [], names: [...store.names],
    firstServer, start: Date.now(), swapped: false,
  };
  save();
  go('board');
  onlyPoints() ? hush() : say(`Empieza el partido. Saca ${shown(store.names)[firstServer]}.`);
}

// Pasa el partido terminado al historial.
function archive() {
  const m = store.match;
  if (!m || m.state.winner === null) return;
  store.history.unshift({ at: m.start, dur: (m.end ?? Date.now()) - m.start, names: shown(m.names), sets: m.state.sets, winner: m.state.winner });
  store.history.length = Math.min(store.history.length, 200);
  store.match = null;
  save();
}

// ---------- Marcador ----------
const tpl = $('#sideTpl');
const sides = [0, 1].map(t => {
  const el = tpl.content.firstElementChild.cloneNode(true);
  el.classList.add(`t${t}`);
  el.dataset.team = t;
  return el;
});
const court = $('#court');

function renderBoard() {
  const m = store.match;
  if (!m) return go('home');
  const s = m.state, st = status(s);
  court.replaceChildren(...(m.swapped ? [sides[1], sides[0]] : sides));
  court.classList.toggle('stb', s.tb === 'stb');

  for (const t of [0, 1]) {
    const el = sides[t];
    el.querySelector('.name').textContent = shown(m.names)[t];
    el.classList.toggle('serving', s.server === t && s.winner === null);
    const p = pointLabel(s, t);
    // Paletas: una sola tarjeta por marcador («40», no «4» y «0»).
    const pts = el.querySelector('.pts span');
    if (flip()) pts.innerHTML = `<b>${p}</b>`; else pts.textContent = p;
    el.querySelector('.pts').classList.toggle('ad', !s.tb && s.points[t] === 4);
    el.querySelector('.games b').textContent = s.games[t];
    el.querySelector('.tally b').textContent = setsWon(s)[t];
    const flag = el.querySelector('.flag');
    flag.textContent = st.matchPoint === t ? 'Bola de partido' : st.setPoint === t ? 'Bola de set' : '';
    flag.classList.toggle('mp', st.matchPoint === t);
    el.querySelector('.sets').innerHTML = s.sets.map(x => {
      const v = setVals(x), won = x.g[t] > x.g[1 - t];
      const sup = x.tb && !isStb(x) && !won ? `<sup>${x.tb[t]}</sup>` : '';
      return `<li class="${won ? 'won' : ''}">${v[t]}${sup}</li>`;
    }).join('');
  }

  $('#phase').textContent = s.winner !== null ? 'Final' : s.tb === 'stb' ? 'Súper tie-break' : s.tb ? 'Tie-break' : '';
  $('#board').classList.toggle('golden', st.golden);
  $('#badge').hidden = !st.golden;
  $('#badge').textContent = s.settings.deuce === 'star' ? 'Star Point' : 'Punto de oro';
  // Paletas: un solo rótulo de letras arriba, lo más importante primero.
  if (flip()) show($('#flapmsg'), st.matchPoint !== null ? 'Bola de partido' : st.setPoint !== null ? 'Bola de set'
    : st.golden ? $('#badge').textContent : s.winner !== null ? 'Final' : s.tb === 'stb' ? 'Súper tie-break' : s.tb ? 'Tie-break' : '');
  $('#btnVoice').classList.toggle('off', !store.voice);
  $('#btnVoice use').setAttribute('href', store.voice ? '#i-vol' : '#i-mute');
  tick();
  renderFinal();
}

function renderFinal() {
  const m = store.match, s = m.state, w = s.winner;
  $('#final').hidden = w === null;
  if (w === null) return;
  $('#final').className = `final t${w}`;
  $('#finalWinner').textContent = `Gana ${shown(m.names)[w]}`;
  $('#finalMeta').textContent = `Partido terminado · ${duration((m.end ?? Date.now()) - m.start)}`;
  $('#finalTable').innerHTML = [0, 1].map(t => `<tr class="t${t}"><td>${esc(shown(m.names)[t])}</td>${s.sets.map(x => {
    const v = setVals(x), won = x.g[t] > x.g[1 - t];
    return `<td class="${won ? 'w' : ''}">${v[t]}${x.tb && !isStb(x) && !won ? `<sup>${x.tb[t]}</sup>` : ''}</td>`;
  }).join('')}</tr>`).join('');
}

function addPoint(t) {
  const m = store.match;
  if (!m || m.state.winner !== null) return;
  const { state, ev } = point(m.state, t);
  m.past.push(m.state);
  m.state = state;
  if (ev.match !== undefined) m.end = Date.now();
  save();
  renderBoard();
  flash(t);
  showEvents(state, ev);
  say(afterPoint(state, ev, shown(m.names), store.voiceMode));
  if (!wakeLock) keepAwake(true);
}

function undo() {
  const m = store.match;
  if (!m) return;
  if (!m.past.length) { banner('Nada que deshacer'); if (!onlyPoints()) say('Nada que deshacer.'); return; }
  m.state = m.past.pop();
  delete m.end;
  save();
  renderBoard();
  banner('Punto anulado');
  say(afterUndo(m.state, shown(m.names), store.voiceMode));
}

function flash(t) {
  sides[t].querySelector('.glow').animate([{ opacity: 0.45 }, { opacity: 0 }], { duration: 750, easing: 'ease-out' });
  const cards = sides[t].querySelectorAll('.pts b');
  if (cards.length) {
    for (const c of cards) c.animate([{ transform: 'perspective(600px) rotateX(-75deg)', filter: 'brightness(.5)' }, { transform: 'none', filter: 'none' }],
      { duration: 320, easing: 'cubic-bezier(.2,1.3,.5,1)' });
    return;
  }
  sides[t].querySelector('.pts span').animate(
    [{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
    { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)' },
  );
}

function showEvents(s, ev) {
  const m = store.match, order = m.swapped ? [1, 0] : [0, 1];
  const side = ev.sideChange ? 'Cambio de lado' : '';
  if (ev.match !== undefined) return;
  if (ev.set !== undefined) {
    const v = setVals(s.sets.at(-1));
    return banner(`Set ${shown(m.names)[ev.set]}`, [`${v[order[0]]} – ${v[order[1]]}`, side].filter(Boolean).join(' · '), ev.set);
  }
  if (ev.game !== undefined) {
    const sub = s.tb ? (s.tb === 'stb' ? 'Súper tie-break' : 'Tie-break') : `${s.games[order[0]]} – ${s.games[order[1]]}`;
    return banner(`Juego ${shown(m.names)[ev.game]}`, [sub, side].filter(Boolean).join(' · '), ev.game);
  }
  if (side) banner(side);
}

let bannerTimer;
function banner(title, sub = '', team = null) {
  const el = $('#banner');
  el.className = team === null ? 'banner' : `banner t${team}`;
  el.querySelector('strong').textContent = title;
  el.querySelector('span').textContent = sub;
  el.hidden = false;
  el.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.9)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 220, easing: 'ease-out' });
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.hidden = true; }, sub ? 2400 : 1600);
}

function tick() {
  const m = store.match;
  if (!m || screen !== 'board') return;
  const ms = (m.end ?? Date.now()) - m.start;
  show($('#clock'), clock(ms, flip()));
}
setInterval(tick, 1000);

$('#btnHome').addEventListener('click', () => go('home'));
$('#btnUndo').addEventListener('click', undo);
$('#btnSwap').addEventListener('click', () => { store.match.swapped = !store.match.swapped; save(); renderBoard(); });
$('#btnVoice').addEventListener('click', () => {
  store.voice = !store.voice;
  save();
  renderBoard();
  if (store.voice) speak('Voz activada.');
});
$('#btnFinalHome').addEventListener('click', () => { archive(); go('home'); });
$('#btnRematch').addEventListener('click', () => {
  const m = store.match;
  archive();
  store.names = [...m.names];
  startMatch(1 - m.firstServer);
});

// ---------- Pulsaciones: corta = punto, larga (3 s) = deshacer ----------
// Vale para teclas de mandos Bluetooth y para toques en pantalla.
function pressDetector({ onPress, onHold, onDown = () => {}, onEnd = () => {} }) {
  const active = new Map();
  return {
    down(id, team) {
      const h = active.get(id);
      if (h) { clearTimeout(h.up); h.up = null; return; } // auto-repetición o rebote: sigue la misma pulsación
      const n = { team, held: false, up: null };
      n.timer = setTimeout(() => { n.held = true; onEnd(team); onHold(team); }, HOLD_MS);
      active.set(id, n);
      onDown(team);
    },
    up(id) {
      const h = active.get(id);
      if (!h) return;
      clearTimeout(h.up);
      h.up = setTimeout(() => {
        active.delete(id);
        clearTimeout(h.timer);
        if (!h.held) { onEnd(h.team); onPress(h.team); }
      }, GAP_MS);
    },
    // Pulsación perdida (sin keyup, gesto del sistema, cambio de pantalla): se descarta sin punto ni deshacer.
    cancel(id) {
      const h = active.get(id);
      if (!h) return;
      clearTimeout(h.timer);
      clearTimeout(h.up);
      active.delete(id);
      onEnd(h.team);
    },
    reset() { for (const id of [...active.keys()]) this.cancel(id); },
  };
}

const boardPress = pressDetector({
  onPress: addPoint,
  onHold: undo,
  onDown: t => sides[t].classList.add('holding'),
  onEnd: t => sides[t].classList.remove('holding'),
});

for (const el of sides) {
  const t = +el.dataset.team, id = `touch${t}`;
  el.addEventListener('pointerdown', e => { e.preventDefault(); boardPress.down(id, t); });
  for (const type of ['pointerup', 'pointerleave']) el.addEventListener(type, () => boardPress.up(id));
  el.addEventListener('pointercancel', () => boardPress.cancel(id));
}

const keyId = e => e.code && e.code !== 'Unidentified' ? e.code
  : e.key && e.key !== 'Unidentified' ? e.key : `k${e.keyCode}`;
// Si los dos equipos tienen tecla asignada solo valen esas; si no, también las flechas.
const keyTeam = id => {
  const own = Object.values(store.keys);
  return (own.includes(0) && own.includes(1) ? store.keys : { ...DEFAULT_KEYS, ...store.keys })[id];
};

// Tecla de un mando: un solo camino para los eventos del navegador y los de la app nativa.
function keyDown(id, repeat) {
  if (screen === 'remotes') logKey('↓', id, repeat);
  if (learning !== null) { if (!repeat) learnKey(id); return; }
  const t = keyTeam(id);
  if (t === undefined || (screen !== 'board' && screen !== 'remotes')) return;
  $('#' + screen).focus({ preventScroll: true }); // que Enter/Espacio del mando no pulse un botón con foco
  (screen === 'board' ? boardPress : testPress).down(id, t);
}
function keyUp(id) {
  if (screen === 'remotes') { logKey('↑', id); testPress.up(id); }
  if (screen === 'board') boardPress.up(id);
}
// Tecla que es del marcador: la página no debe hacer nada más con ella (pulsar un botón, desplazar).
const remoteKey = id => learning !== null || (keyTeam(id) !== undefined && (screen === 'board' || screen === 'remotes'));

// En la app nativa las teclas llegan también como evento nativo: las del navegador solo se anulan (sin puntos dobles).
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const id = keyId(e);
  if (remoteKey(id)) e.preventDefault();
  if (!NATIVE) keyDown(id, e.repeat);
});
addEventListener('keyup', e => {
  const id = keyId(e);
  if (remoteKey(id)) e.preventDefault();
  if (!NATIVE) keyUp(id);
});

const held = new Set(); // teclas nativas pulsadas: otro «down» del mismo código es auto-repetición
const typing = () => document.activeElement?.matches('input:not([type=checkbox]), select, textarea');
if (NATIVE) addEventListener('sc40re-native', ({ detail: d }) => {
  if (d.type === 'volume') {
    if (screen !== 'board' && screen !== 'remotes') return;
    if (screen === 'remotes') logKey('↓', 'Volumen');
    volume.press();
  }
  if (d.type !== 'key') return;
  const repeat = d.down && held.has(d.code);
  d.down ? held.add(d.code) : held.delete(d.code);
  if (typing()) return;
  if (d.down && [...held].some(c => /^(Meta|Control|Alt)/.test(c))) return; // atajo de teclado, como en el navegador
  d.down ? keyDown(d.code, repeat) : keyUp(d.code);
});

// ---------- Mandos ----------
let learning = null, learned = { id: null, at: 0 };

function remotesSummary() {
  const k = teamKeys();
  if (k[0] && k[1]) return `${shown(store.names)[0]}: ${k[0]} · ${shown(store.names)[1]}: ${k[1]}`;
  return 'Sin asignar: valen las flechas ← y →';
}
const teamKeys = () => [0, 1].map(t => Object.keys(store.keys).find(k => store.keys[k] === t));

function renderRemotes() {
  const k = teamKeys();
  for (const t of [0, 1]) {
    const card = $(`.assign.t${t}`);
    card.querySelector('.nm').textContent = shown(store.names)[t];
    card.querySelector('.key').textContent = learning === t ? 'Pulsa ahora el mando…' : k[t] ? `Tecla: ${k[t]}` : 'Sin asignar';
    card.classList.toggle('learning', learning === t);
    card.classList.toggle('done', learning !== t && !!k[t]);
    card.querySelector('button').textContent = learning === t ? 'Cancelar' : 'Asignar';
  }
  $('#volumeCard').hidden = !NATIVE;
  $('#volumeToggle').checked = store.volumeRemote;
  const n = shown(store.names);
  $('#volumeHint').textContent = `Todos los mandos selfie envían el mismo botón. 1 pulsación: punto de ${n[0]}. 2 pulsaciones seguidas: punto de ${n[1]}. 3 pulsaciones: deshacer.`;
}

$$('[data-learn]').forEach(b => b.addEventListener('click', () => {
  const t = +b.dataset.learn;
  learning = learning === t ? null : t;
  $('#learnWarn').hidden = true;
  b.blur();
  renderRemotes();
}));

function learnKey(id) {
  if (id === learned.id && performance.now() - learned.at < 1000) return; // rebote del mando recién asignado
  const t = learning, other = store.keys[id];
  if (other !== undefined && other !== t) {
    $('#learnWarn').textContent = `Esa tecla (${id}) ya es de ${shown(store.names)[other]}. Los dos mandos envían la misma tecla: usa otro botón del mando o un mando distinto.`;
    $('#learnWarn').hidden = false;
    return;
  }
  for (const k of Object.keys(store.keys)) if (store.keys[k] === t) delete store.keys[k];
  store.keys[id] = t;
  learned = { id, at: performance.now() };
  save();
  $('#learnWarn').hidden = true;
  // Si falta el otro equipo, se pasa a asignarlo.
  learning = teamKeys()[1 - t] ? null : 1 - t;
  renderRemotes();
}

$('#btnResetKeys').addEventListener('click', () => { store.keys = {}; learning = null; save(); renderRemotes(); });

const testPress = pressDetector({
  onPress: t => testOut(t, 'punto'),
  onHold: t => testOut(t, 'deshacer'),
  onDown: t => testOut(t, '…'),
});
function testOut(t, what) {
  const el = $('#testOut');
  el.className = t === null ? 'test-out' : `test-out t${t}`;
  el.textContent = t === null ? what : `${shown(store.names)[t]} · ${what}`;
}

// Mandos selfie (app nativa): el botón de volumen hace lo mismo que un mando; en Mandos, solo se prueba.
const volume = pressGroups({
  point: t => screen === 'board' ? addPoint(t) : testOut(t, 'punto'),
  undo: () => screen === 'board' ? undo() : testOut(null, 'deshacer'),
});
// La app nativa captura el volumen solo en el marcador y en Mandos (para probar); en el resto, el volumen es normal.
const volumeButtons = () => native({ type: 'volumeButtons',
  on: store.volumeRemote && (screen === 'board' || screen === 'remotes') && document.visibilityState === 'visible' });
$('#volumeToggle').addEventListener('change', e => { store.volumeRemote = e.target.checked; save(); volumeButtons(); });

let logT0 = 0;
function logKey(dir, id, repeat = false) {
  const now = performance.now(), dt = logT0 ? Math.round(now - logT0) : 0;
  logT0 = now;
  const li = document.createElement('li');
  li.textContent = `${dir} ${id}${repeat ? ' (repetición)' : ''}  +${dt} ms`;
  $('#testLog').prepend(li);
  while ($('#testLog').children.length > 6) $('#testLog').lastChild.remove();
}

// ---------- Historial ----------
function renderHistory() {
  const list = store.history;
  $('#historyEmpty').hidden = list.length > 0;
  $('#btnClearHistory').hidden = list.length === 0;
  $('#historyList').innerHTML = list.map(h => `
    <li class="card match">
      <div class="m-head"><time>${new Date(h.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time><span>${duration(h.dur)}</span></div>
      ${[0, 1].map(t => `<div class="m-row t${t}${h.winner === t ? ' win' : ''}"><span class="dot"></span><strong>${esc(h.names[t])}</strong><span class="m-sets">${h.sets.map(x => `<b class="${x.g[t] > x.g[1 - t] ? 'w' : ''}">${setVals(x)[t]}</b>`).join('')}</span></div>`).join('')}
    </li>`).join('');
}
$('#btnClearHistory').addEventListener('click', () => {
  if (!confirm('¿Borrar todos los partidos del historial?')) return;
  store.history = [];
  save();
  renderHistory();
});

// ---------- Utilidades ----------
function say(text) { if (store.voice && text) speak(text); }
// Solo puntos: frase muda en el toque, porque iOS solo activa la voz dentro de un gesto.
function hush() { if (store.voice) speak(' ', 0); }
const onlyPoints = () => store.voiceMode === 'points';

// short: sin segundos a partir de 1 h (las tarjetas de paletas no caben).
function clock(ms, short = false) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return h ? (short ? `${h}:${mm}` : `${h}:${mm}:${ss}`) : `${m}:${ss}`;
}
// Paletas: cada letra o número en su tarjeta (<b>); espacios y signos sueltos (<i>). Clásico: texto normal.
function show(el, text) {
  if (!flip()) { el.textContent = text; return; }
  el.innerHTML = [...String(text)].map(c => /[\p{L}\p{N}]/u.test(c) ? `<b>${c}</b>` : `<i>${c.trim()}</i>`).join('');
}
function duration(ms) {
  const min = Math.round(ms / 60000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Pantalla siempre encendida durante el partido.
let wakeLock = null, wakeReq = null, wantAwake = false;
async function keepAwake(on) {
  wantAwake = on;
  if (NATIVE) return native({ type: 'keepAwake', on }); // la app nativa desactiva el bloqueo automático de iOS
  if (!on) { wakeLock?.release(); wakeLock = null; return; }
  if (wakeLock || wakeReq || !('wakeLock' in navigator)) return;
  try {
    wakeReq = navigator.wakeLock.request('screen');
    const l = await wakeReq;
    if (!wantAwake) { l.release(); return; }
    wakeLock = l;
    l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; });
  } catch { /* sin gesto del usuario o no soportado: se reintenta en el siguiente punto */ }
  finally { wakeReq = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantAwake) keepAwake(true);
  if (document.visibilityState === 'hidden') { boardPress.reset(); testPress.reset(); volume.reset(); held.clear(); }
  volumeButtons();
});

if (!NATIVE && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js'); // la app nativa lleva los archivos dentro

// Siempre se abre en la portada: el toque en «Continuar» desbloquea voz y pantalla encendida en iOS.
go('home');
