import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, point } from '../js/scoring.js';
import { afterPoint, afterUndo, spanishVoices } from '../js/voice.js';

const N = ['Verde', 'Azul'];
const g = (t, n = 1) => String(t).repeat(4 * n);
function play(seq, settings = {}, mode) {
  let s = newMatch(settings, 0), ev = {};
  for (const c of seq) ({ state: s, ev } = point(s, +c));
  return afterPoint(s, ev, N, mode);
}

test('voz: marcador del juego, el que saca primero', () => {
  assert.equal(play('0'), 'quince cero.');
  assert.equal(play(g(0) + '1'), 'quince cero.'); // saca Azul
  assert.equal(play('0101'), 'treinta iguales.');
});

test('voz: iguales, ventaja, punto de oro y Star Point', () => {
  assert.equal(play('000111', { deuce: 'golden' }), 'Iguales. Punto de oro.');
  assert.equal(play('0001110', { deuce: 'advantage' }), 'Ventaja Verde.');
  assert.equal(play('000111' + '0101', { deuce: 'star' }), 'Iguales. Star Point.');
});

test('voz: juegos, sets, tie-break y partido', () => {
  assert.equal(play(g(0)), 'Juego Verde. Verde gana 1 a 0. Cambio de lado.');
  assert.equal(play((g(0) + g(1)).repeat(6)), 'Juego Azul. Empate a 6. Tie-break.');
  assert.equal(play(g(0, 5) + '000'), 'cero cuarenta. Bola de set para Verde.');
  assert.equal(play(g(0, 6)), 'Set para Verde, 6 0. Verde gana 1 set a 0.');
  assert.equal(play(g(0, 12)), 'Juego, set y partido, Verde. 6 0, 6 0.');
});

test('voz: deshacer dice dónde queda el marcador', () => {
  assert.equal(afterUndo(newMatch(), N), 'Punto anulado. Cero iguales.');
  const s = point(point(newMatch(), 0).state, 0).state;
  assert.equal(afterUndo(s, N), 'Punto anulado. treinta cero.');
});

test('voz solo puntos: canta el tanteo del juego y nada más', () => {
  const P = (seq, settings) => play(seq, settings, 'points');
  assert.equal(P('0'), 'quince cero.');
  assert.equal(P('000111', { deuce: 'golden' }), 'Iguales.'); // sin "Punto de oro"
  assert.equal(P('0001110'), 'Ventaja Verde.');
  assert.equal(P(g(0) + '0'), 'cero quince.'); // juego ganado antes: sin "Cambio de lado"
  assert.equal(P(g(0, 5) + '000'), 'cero cuarenta.'); // sin "Bola de set"
  assert.equal(P((g(0) + g(1)).repeat(6) + '001'), '2 a 1, Verde.'); // tie-break
  for (const seq of [g(0), g(0, 6), g(0, 12), (g(0) + g(1)).repeat(6)]) assert.equal(P(seq), ''); // juego, set, partido
  assert.equal(afterUndo(newMatch(), N, 'points'), 'Cero iguales.');
  assert.equal(afterUndo(point(newMatch(), 0).state, N, 'points'), 'quince cero.');
  assert.equal(afterUndo(point(point(newMatch(), 0).state, 0).state, N, 'points'), 'treinta cero.');
});

test('voz: español nativo primero, voces multilingües al final', () => {
  const v = (name, lang, voiceURI = name) => ({ name, lang, voiceURI });
  globalThis.speechSynthesis = { getVoices: () => [
    v('Eddy (Español (España))', 'es-ES', 'com.apple.eloquence.es-ES.Eddy'),
    v('Samantha', 'en-US'),
    v('Paulina', 'es-MX'),
    v('Mo\u0301nica', 'es-ES', 'com.apple.voice.compact.es-ES.Monica'), // tilde aparte, como en iOS
  ] };
  try { assert.deepEqual(spanishVoices().map(x => x.name), ['Mo\u0301nica', 'Paulina', 'Eddy (Español (España))']); }
  finally { delete globalThis.speechSynthesis; }
});
