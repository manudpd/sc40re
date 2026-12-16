// Frases que canta el marcador (español) y la síntesis de voz.
import { setsWon, status } from './scoring.js';

const W = ['cero', 'quince', 'treinta', 'cuarenta'];

// "Verde gana 4 a 2" / "Empate a 3"
function lead([a, b], names, unit = '') {
  if (a === b) return `Empate a ${a}${unit}`;
  const t = a > b ? 0 : 1;
  return `${names[t]} gana ${Math.max(a, b)}${unit} a ${Math.min(a, b)}`;
}

// Marcador del juego en curso, el que saca primero.
export function pointCall(s, names) {
  const [a, b] = s.points;
  if (s.tb) return a === b ? (a ? `Empate a ${a}` : 'Cero iguales') : `${Math.max(a, b)} a ${Math.min(a, b)}, ${names[a > b ? 0 : 1]}`;
  if (a === 3 && b === 3) return 'Iguales';
  if (a === 4 || b === 4) return `Ventaja ${names[a === 4 ? 0 : 1]}`;
  if (a === b) return `${W[a]} iguales`;
  return `${W[s.points[s.server]]} ${W[s.points[1 - s.server]]}`;
}

function setText(x, w) {
  const v = x.tb && x.g[0] + x.g[1] === 1 ? x.tb : x.g; // súper tie-break: se canta por puntos
  return `${v[w]} ${v[1 - w]}`;
}

function tail(s, names) {
  const st = status(s), out = [];
  if (st.matchPoint !== null) out.push(`Bola de partido para ${names[st.matchPoint]}.`);
  else if (st.setPoint !== null) out.push(`Bola de set para ${names[st.setPoint]}.`);
  if (st.golden) out.push(s.settings.deuce === 'star' ? 'Star Point.' : 'Punto de oro.');
  return out;
}

// Frase tras un punto. ev = eventos de point(). mode 'points': solo el tanteo del juego; '' = callar.
export function afterPoint(s, ev, names, mode = 'full') {
  if (mode === 'points') return ev.game === undefined ? `${pointCall(s, names)}.` : '';
  if (ev.match !== undefined) {
    return `Juego, set y partido, ${names[ev.match]}. ${s.sets.map(x => setText(x, ev.match)).join(', ')}.`;
  }
  const out = [];
  if (ev.set !== undefined) {
    out.push(`Set para ${names[ev.set]}, ${setText(s.sets.at(-1), ev.set)}.`, `${lead(setsWon(s), names, ' sets').replace(/\b1 sets/, '1 set')}.`);
  } else if (ev.game !== undefined) {
    out.push(`Juego ${names[ev.game]}.`, `${lead(s.games, names)}.`);
  } else {
    out.push(`${pointCall(s, names)}.`);
  }
  if (ev.sideChange) out.push('Cambio de lado.');
  if (ev.game !== undefined && s.tb) out.push(s.tb === 'stb' ? 'Súper tie-break.' : 'Tie-break.');
  return [...out, ...tail(s, names)].join(' ');
}

// Frase tras deshacer: dónde queda el marcador.
export function afterUndo(s, names, mode = 'full') {
  const fresh = !s.tb && s.points[0] === 0 && s.points[1] === 0;
  if (mode === 'points') return fresh ? 'Cero iguales.' : `${pointCall(s, names)}.`;
  const where = fresh ? (s.games[0] + s.games[1] ? `${lead(s.games, names)}.` : 'Cero iguales.') : `${pointCall(s, names)}.`;
  return ['Punto anulado.', where, ...tail(s, names)].join(' ');
}

// Nombre sin tildes: iOS puede escribir «Mónica» con el acento aparte (o + ´).
const plain = v => `${v.name} ${v.voiceURI}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const lang = v => v.lang.replace('_', '-');
// Voces multilingües de iOS (Eddy, Flo, Reed…): leen español con acento extranjero. Van al final.
const FOREIGN = /eloquence|\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/;
const rank = v => FOREIGN.test(plain(v)) ? -1
  : (lang(v) === 'es-ES' ? 4 : 0) + (/premium/.test(plain(v)) ? 3 : /enhanced|mejorad/.test(plain(v)) ? 2 : 0)
    + (/monica|marisol|jorge/.test(plain(v)) ? 1 : 0);

// Voces en español del aparato, la mejor primero.
export const spanishVoices = () => 'speechSynthesis' in globalThis
  ? speechSynthesis.getVoices().filter(v => /^es([-_]|$)/i.test(v.lang)).sort((a, b) => rank(b) - rank(a))
  : [];

let voice = null, chosen = '';
const pickVoice = () => {
  const vs = spanishVoices();
  voice = vs.find(v => v.voiceURI === chosen) ?? vs[0] ?? null;
};
// Voz elegida en Ajustes (voiceURI); vacío = la mejor.
export function setVoice(uri) { chosen = uri; voice = null; }

export function speak(text, volume = 1) {
  if (!('speechSynthesis' in globalThis)) return;
  if (!voice) pickVoice();
  // La última frase manda. cancel() solo si hace falta: en iOS puede cortar el speak() siguiente.
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.volume = volume;
  u.lang = voice ? lang(voice) : 'es-ES'; // iOS ignora lang sin voz: por eso se busca una voz real
  if (voice) u.voice = voice;
  u.rate = 1.02;
  speechSynthesis.speak(u);
}

// iOS 17+: que la voz suene aunque el iPhone esté en silencio.
if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'playback';

if ('speechSynthesis' in globalThis) {
  speechSynthesis.getVoices(); // iOS carga la lista tarde: que empiece ya
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}
