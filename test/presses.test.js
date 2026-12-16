import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pressGroups } from '../js/presses.js';

// Reloj falso; press(n, gap) pulsa n veces con gap ms entre pulsaciones.
function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const out = [], tick = ms => t.mock.timers.tick(ms);
  const g = pressGroups({ point: team => out.push(team), undo: () => out.push('undo') });
  const press = (n, gap = 100) => { for (let i = 0; i < n; i++) { if (i) tick(gap); g.press(); } };
  return { g, out, press, tick };
}

test('volumen: 1 pulsación = punto del equipo 0, al cerrarse el grupo', t => {
  const { out, press, tick } = setup(t);
  press(1);
  tick(449);
  assert.deepEqual(out, []); // aún puede llegar otra pulsación
  tick(1);
  assert.deepEqual(out, [0]);
});

test('volumen: 2 pulsaciones = punto del equipo 1', t => {
  const { out, press, tick } = setup(t);
  press(2, 449);
  tick(450);
  assert.deepEqual(out, [1]);
});

test('volumen: 3 y 4 pulsaciones = un solo deshacer', t => {
  const { out, press, tick } = setup(t);
  press(3);
  tick(450);
  assert.deepEqual(out, ['undo']);
  press(4);
  tick(450);
  assert.deepEqual(out, ['undo', 'undo']);
});

test('volumen: una pausa de 450 ms separa dos grupos', t => {
  const { out, press, tick } = setup(t);
  press(1);
  tick(450);
  press(2);
  tick(450);
  assert.deepEqual(out, [0, 1]);
  press(1);
  tick(450);
  press(1);
  tick(450);
  assert.deepEqual(out, [0, 1, 0, 0]);
});

test('volumen: reset descarta el grupo a medias y vuelve a contar desde cero', t => {
  const { g, out, press, tick } = setup(t);
  press(2);
  g.reset();
  tick(1000);
  assert.deepEqual(out, []);
  press(1);
  tick(450);
  assert.deepEqual(out, [0]);
});
