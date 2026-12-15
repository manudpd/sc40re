// Black-box tests for the padel/tennis scoring engine. Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, point, status, setsWon } from '../js/scoring.js';

// ---------- helpers ----------

const EV_KEYS = ['game', 'set', 'match', 'sideChange'];
// Keep only the spec keys, so harmless extra keys do not fail tests but wrong/extra spec keys do.
const evOf = ev => Object.fromEntries(EV_KEYS.filter(k => k in ev).map(k => [k, ev[k]]));
const st = s => {
  const { golden, setPoint, matchPoint } = status(s);
  return { golden, setPoint, matchPoint };
};
const CLEAR = { golden: false, setPoint: null, matchPoint: null };

// seq: string like '0011' or array of team indexes.
function play(state, seq) {
  const events = [];
  const before = [];
  for (const team of typeof seq === 'string' ? [...seq].map(Number) : seq) {
    before.push(state);
    const r = point(state, team);
    state = r.state;
    events.push(evOf(r.ev));
  }
  return { state, events, before, last: events.at(-1) };
}

const winGame = (s, team) => play(s, [team, team, team, team]).state;
function winGames(s, team, n) {
  for (let i = 0; i < n; i++) s = winGame(s, team);
  return s;
}
// Reach games a-b in the current set by alternating games (team 0 first).
function toGames(s, a, b) {
  for (let i = 0; i < Math.max(a, b); i++) {
    if (i < a) s = winGame(s, 0);
    if (i < b) s = winGame(s, 1);
  }
  return s;
}
const alt = n => '01'.repeat(n); // n points each, alternating, never 2 clear
const toTieBreak = (firstServer = 0, settings = {}) => toGames(newMatch(settings, firstServer), 6, 6);
function toSuperTb(firstServer = 0) {
  const s = winGames(newMatch({ finalSet: 'supertb' }, firstServer), 0, 6);
  return winGames(s, 1, 6);
}

// ---------- newMatch / defaults ----------

test('newMatch returns a clean, JSON-serialisable initial state', () => {
  const s = newMatch({}, 0);
  assert.deepEqual(s.points, [0, 0]);
  assert.deepEqual(s.games, [0, 0]);
  assert.deepEqual(s.sets, []);
  assert.equal(s.server, 0);
  assert.equal(s.tb, null);
  assert.equal(s.winner, null);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.deepEqual(setsWon(s), [0, 0]);
  assert.deepEqual(st(s), CLEAR);
  assert.equal(newMatch({}, 1).server, 1);
});

test('missing settings keys use the defaults (advantage, best of 3, normal final set)', () => {
  assert.equal(status(play(newMatch({}, 0), '000111').state).golden, false);
  assert.deepEqual(play(newMatch({ sets: 5 }, 0), '0001110').state.points, [4, 3], 'advantage, not golden point');
  let s = newMatch({}, 0);
  s = winGames(s, 0, 6);
  s = winGames(s, 1, 6);
  assert.equal(s.tb, null, 'third set must be a normal set');
  assert.equal(s.winner, null);
  s = winGames(s, 0, 6);
  assert.equal(s.winner, 0, 'two sets must win the match');
});

// ---------- regular games ----------

test('regular game: points count 0-3 and four straight points win the game', () => {
  const r = play(newMatch({}, 0), '0000');
  assert.deepEqual(r.before.map(x => x.points), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.deepEqual(r.events.slice(0, 3), [{}, {}, {}]);
  assert.deepEqual(r.last, { game: 0, sideChange: true });
  assert.deepEqual(r.state.games, [1, 0]);
  assert.deepEqual(r.state.points, [0, 0]);
});

test('regular game: a game is won from 30-40 in every deuce mode', () => {
  for (const deuce of ['golden', 'star', 'advantage']) {
    const r = play(newMatch({ deuce }, 0), '110011');
    assert.deepEqual(r.before[5].points, [2, 3], deuce);
    assert.deepEqual(r.last, { game: 1, sideChange: true }, deuce);
    assert.deepEqual(r.state.games, [0, 1], deuce);
  }
});

test('golden point: 40-40 is golden and the next point wins the game', () => {
  const s = play(newMatch({ deuce: 'golden' }, 0), '000111').state;
  assert.deepEqual(s.points, [3, 3]);
  assert.equal(status(s).golden, true);
  assert.equal(status(play(newMatch({ deuce: 'golden' }, 0), '00011').state).golden, false, '40-30 is not golden');
  const r = play(s, '1');
  assert.deepEqual(r.last, { game: 1, sideChange: true });
  assert.deepEqual(r.state.games, [0, 1]);
  assert.deepEqual(r.state.points, [0, 0]);
});

test('advantage: deuce, advantage, back to deuce; the game needs two clear points', () => {
  let s = play(newMatch({ deuce: 'advantage' }, 0), '000111').state;
  assert.deepEqual(s.points, [3, 3]);
  for (const [team, pts] of [[0, [4, 3]], [1, [3, 3]], [1, [3, 4]], [0, [3, 3]], [0, [4, 3]]]) {
    assert.equal(status(s).golden, false);
    const r = play(s, [team]);
    assert.deepEqual(r.last, {}, `no game yet, expected ${pts}`);
    assert.deepEqual(r.state.points, pts);
    s = r.state;
  }
  const r = play(s, '0');
  assert.deepEqual(r.last, { game: 0, sideChange: true });
  assert.deepEqual(r.state.games, [1, 0]);
  assert.deepEqual(r.state.points, [0, 0]);
});

test('star point: advantage on the 1st and 2nd deuce, golden point on the 3rd', () => {
  let r = play(newMatch({ deuce: 'star' }, 0), '000111'); // deuce 1
  assert.deepEqual(r.state.points, [3, 3]);
  assert.equal(status(r.state).golden, false);
  r = play(r.state, '0');
  assert.deepEqual(r.state.points, [4, 3]);
  assert.deepEqual(r.last, {});
  r = play(r.state, '1'); // deuce 2
  assert.deepEqual(r.state.points, [3, 3]);
  assert.equal(status(r.state).golden, false);
  r = play(r.state, '1');
  assert.deepEqual(r.state.points, [3, 4], 'deuce 2 must play advantage, not golden');
  assert.deepEqual(r.last, {});
  r = play(r.state, '0'); // deuce 3
  assert.deepEqual(r.state.points, [3, 3]);
  assert.equal(status(r.state).golden, true);
  const win = play(r.state, '1');
  assert.deepEqual(win.last, { game: 1, sideChange: true });
  assert.deepEqual(win.state.games, [0, 1]);
});

test('star point: the deuce count resets in each new game', () => {
  // Game 1: deuce x3, decided on the star point.
  let s = play(newMatch({ deuce: 'star' }, 0), '000111' + '01' + '10' + '0').state;
  assert.deepEqual(s.games, [1, 0]);
  s = play(s, '000111').state;
  assert.equal(status(s).golden, false, 'first deuce of game 2 is not golden');
  const r = play(s, '0');
  assert.deepEqual(r.state.points, [4, 3]);
  assert.deepEqual(r.state.games, [1, 0]);
});

// ---------- sets and tie-breaks ----------

test('set: ends at 6-4, recorded with tb null, games and points reset', () => {
  const s = toGames(newMatch({}, 0), 5, 4);
  assert.deepEqual(s.games, [5, 4]);
  const r = play(s, '0000');
  assert.deepEqual(r.last, { game: 0, set: 0 });
  assert.deepEqual(r.state.sets, [{ g: [6, 4], tb: null }]);
  assert.deepEqual(r.state.games, [0, 0]);
  assert.deepEqual(r.state.points, [0, 0]);
  assert.equal(r.state.tb, null);
  assert.equal(r.state.winner, null);
  assert.deepEqual(setsWon(r.state), [1, 0]);
});

test('set: 6-5 continues, 7-5 ends', () => {
  let s = winGame(toGames(newMatch({}, 0), 5, 5), 0);
  assert.deepEqual(s.games, [6, 5]);
  assert.deepEqual(s.sets, []);
  assert.equal(s.tb, null);
  const r = play(s, '0000');
  assert.deepEqual(r.last, { game: 0, set: 0 });
  assert.deepEqual(r.state.sets, [{ g: [7, 5], tb: null }]);
});

test('set: 6-6 starts a tie-break', () => {
  const s = toTieBreak();
  assert.deepEqual(s.games, [6, 6]);
  assert.deepEqual(s.points, [0, 0]);
  assert.equal(s.tb, 'tb');
  assert.deepEqual(s.sets, []);
});

test('tie-break: points are raw counts, 4-0 does not win, 7-0 does', () => {
  let r = play(toTieBreak(), '0000');
  assert.deepEqual(r.state.points, [4, 0]);
  assert.ok(r.events.every(e => !('game' in e)), 'no game at 4-0 in a tie-break');
  assert.equal(r.state.tb, 'tb');
  r = play(r.state, '000');
  assert.deepEqual(r.last, { game: 0, set: 0, sideChange: true });
  assert.deepEqual(r.state.sets, [{ g: [7, 6], tb: [7, 0] }]);
});

test('tie-break: 7-5 ends the set, recorded as { g:[7,6], tb:[7,5] }', () => {
  const r = play(toTieBreak(), alt(5) + '00');
  assert.ok(r.events.slice(0, -1).every(e => !('game' in e)), 'no game before 7-5');
  assert.deepEqual(r.last, { game: 0, set: 0, sideChange: true });
  assert.deepEqual(r.state.sets, [{ g: [7, 6], tb: [7, 5] }]);
  assert.equal(r.state.tb, null);
  assert.deepEqual(r.state.games, [0, 0]);
  assert.deepEqual(r.state.points, [0, 0]);
});

test('tie-break: 7-6 continues, 8-6 wins (team 1)', () => {
  let r = play(toTieBreak(), alt(6) + '1');
  assert.deepEqual(r.state.points, [6, 7]);
  assert.deepEqual(r.last, {});
  assert.equal(r.state.tb, 'tb');
  r = play(r.state, '1');
  assert.deepEqual(r.last, { game: 1, set: 1, sideChange: true });
  assert.deepEqual(r.state.sets, [{ g: [6, 7], tb: [6, 8] }]);
  assert.deepEqual(setsWon(r.state), [0, 1]);
});

// ---------- serve ----------

test('serve: alternates every game, not every point', () => {
  let s = newMatch({}, 0);
  assert.equal(s.server, 0);
  s = play(s, '00').state;
  assert.equal(s.server, 0, 'same server inside a game');
  s = play(s, '00').state;
  assert.equal(s.server, 1);
  s = winGame(s, 1);
  assert.equal(s.server, 0);
  s = winGame(s, 0);
  assert.equal(s.server, 1);
  assert.equal(winGame(newMatch({}, 1), 0).server, 0);
});

test('serve: keeps alternating into the next set (no reset to the first server)', () => {
  const s = winGame(toGames(newMatch({}, 0), 5, 3), 0); // 6-3, 9 games played
  assert.equal(s.sets.length, 1);
  assert.equal(s.server, 1);
});

test('serve: tie-break order is A, B, B, A, A, B, B, ...', () => {
  const servers = s => play(s, alt(5)).before.map(x => x.server);
  assert.deepEqual(servers(toTieBreak(0)), [0, 1, 1, 0, 0, 1, 1, 0, 0, 1]);
  assert.deepEqual(servers(toTieBreak(1)), [1, 0, 0, 1, 1, 0, 0, 1, 1, 0]);
});

test('serve: after a tie-break the team that received its first point serves the next set', () => {
  // TB first served by 0, won 7-0 (7 points).
  assert.equal(play(toTieBreak(0), '0000000').state.server, 1);
  // TB first served by 1, won 5-7 by team 1 (12 points).
  assert.equal(play(toTieBreak(1), alt(5) + '11').state.server, 0);
});

// ---------- side changes ----------

test('side change: after games 1, 3, 5 of a set, never after even games or mid-game', () => {
  let s = newMatch({}, 0);
  const lasts = [];
  for (const team of [0, 1, 0, 1, 0]) {
    const r = play(s, [team, team, team, team]);
    assert.deepEqual(r.events.slice(0, 3), [{}, {}, {}]);
    lasts.push(r.last);
    s = r.state;
  }
  assert.deepEqual(lasts, [
    { game: 0, sideChange: true },
    { game: 1 },
    { game: 0, sideChange: true },
    { game: 1 },
    { game: 0, sideChange: true },
  ]);
});

test('side change: at the end of a 3-6 set (odd), then again after game 1 of the new set', () => {
  const r = play(toGames(newMatch({}, 0), 3, 5), '1111');
  assert.deepEqual(r.last, { game: 1, set: 1, sideChange: true });
  assert.deepEqual(r.state.sets, [{ g: [3, 6], tb: null }]);
  assert.deepEqual(setsWon(r.state), [0, 1]);
  assert.deepEqual(play(r.state, '0000').last, { game: 0, sideChange: true });
});

test('side change: in a tie-break every 6 points, and when the 7-6 set ends', () => {
  const r = play(toTieBreak(), alt(6) + '00'); // 8-6, 14 points
  const at = r.events.flatMap((e, i) => (e.sideChange ? [i + 1] : []));
  assert.deepEqual(at, [6, 12, 14]);
  assert.deepEqual(r.events[5], { sideChange: true });
  assert.deepEqual(r.events[11], { sideChange: true });
  assert.deepEqual(r.last, { game: 0, set: 0, sideChange: true });
});

test('side change: never on the match-winning point', () => {
  // Best of 1 won 6-3: 9 games would mean a change, but the match is over.
  const r = play(toGames(newMatch({ sets: 1 }, 0), 5, 3), '0000');
  assert.deepEqual(r.last, { game: 0, set: 0, match: 0 });
  assert.equal(r.state.winner, 0);
});

// ---------- match ----------

test('match: best of 3 ends when a team wins 2 sets', () => {
  const s = winGames(newMatch({}, 0), 0, 6);
  assert.equal(s.winner, null);
  assert.deepEqual(setsWon(s), [1, 0]);
  const r = play(winGames(s, 0, 5), '0000');
  assert.deepEqual(r.last, { game: 0, set: 0, match: 0 });
  assert.equal(r.state.winner, 0);
  assert.deepEqual(setsWon(r.state), [2, 0]);
  assert.deepEqual(r.state.sets, [{ g: [6, 0], tb: null }, { g: [6, 0], tb: null }]);
});

test('match: best of 5 needs 3 sets', () => {
  let s = newMatch({ sets: 5 }, 0);
  for (const team of [0, 1, 0, 1]) s = winGames(s, team, 6);
  assert.equal(s.winner, null);
  assert.deepEqual(setsWon(s), [2, 2]);
  assert.equal(s.tb, null);
  s = winGames(s, 1, 6);
  assert.equal(s.winner, 1);
  assert.deepEqual(setsWon(s), [2, 3]);
});

test('match: after the winner, point() returns an unchanged state and ev {}; status is clear', () => {
  const s = winGames(newMatch({ sets: 1 }, 0), 1, 6);
  assert.equal(s.winner, 1);
  const json = JSON.stringify(s);
  for (const team of [0, 1]) {
    const r = point(s, team);
    assert.deepEqual(r.state, s);
    assert.deepEqual(r.ev, {});
  }
  assert.equal(JSON.stringify(s), json);
  assert.deepEqual(st(s), CLEAR);
});

// ---------- super tie-break final set ----------

test('supertb: at one set all, the deciding set is a super tie-break from its start', () => {
  let s = newMatch({ finalSet: 'supertb' }, 0);
  assert.equal(s.tb, null);
  s = winGames(s, 0, 6);
  assert.equal(s.tb, null, 'second set is normal');
  s = winGames(s, 1, 6);
  assert.equal(s.tb, 'stb');
  assert.deepEqual(s.games, [0, 0]);
  assert.deepEqual(s.points, [0, 0]);
  assert.deepEqual(setsWon(s), [1, 1]);
  assert.equal(s.winner, null);
});

test('supertb: 7-0 does not win; 10-8 wins the match, recorded as { g:[1,0], tb:[10,8] }', () => {
  let r = play(toSuperTb(), '0000000');
  assert.deepEqual(r.state.points, [7, 0]);
  assert.equal(r.state.winner, null);
  assert.ok(r.events.every(e => !('game' in e)));

  r = play(toSuperTb(), alt(8) + '00'); // 18th point: also a 6-multiple, but it ends the match
  assert.deepEqual(r.last, { game: 0, set: 0, match: 0 });
  assert.equal(r.state.winner, 0);
  assert.deepEqual(r.state.sets[2], { g: [1, 0], tb: [10, 8] });
  assert.deepEqual(setsWon(r.state), [2, 1]);
});

test('supertb: 10-9 continues, 11-9 wins', () => {
  let r = play(toSuperTb(), alt(9) + '1');
  assert.deepEqual(r.state.points, [9, 10]);
  assert.deepEqual(r.last, {});
  assert.equal(r.state.winner, null);
  assert.equal(r.state.tb, 'stb');
  r = play(r.state, '1');
  assert.deepEqual(r.last, { game: 1, set: 1, match: 1 });
  assert.equal(r.state.winner, 1);
  assert.deepEqual(r.state.sets[2], { g: [0, 1], tb: [9, 11] });
});

test('supertb: serve and side changes follow the tie-break rules', () => {
  const r = play(toSuperTb(0), alt(6)); // 12 points, 6-6
  assert.deepEqual(r.before.map(x => x.server), [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0]);
  const at = r.events.flatMap((e, i) => (e.sideChange ? [i + 1] : []));
  assert.deepEqual(at, [6, 12]);
  assert.deepEqual(r.events[5], { sideChange: true });
});

test('supertb: in best of 5 it starts only at two sets all', () => {
  let s = newMatch({ sets: 5, finalSet: 'supertb' }, 0);
  s = winGames(winGames(s, 0, 6), 1, 6);
  assert.equal(s.tb, null, '1-1 in best of 5 is a normal set');
  s = winGames(winGames(s, 0, 6), 1, 6);
  assert.equal(s.tb, 'stb');
});

test('finalSet normal: the third set is a normal set with a normal tie-break', () => {
  let s = newMatch({ finalSet: 'normal' }, 0);
  s = winGames(winGames(s, 0, 6), 1, 6);
  assert.equal(s.tb, null);
  s = toGames(s, 6, 6);
  assert.equal(s.tb, 'tb');
  const r = play(s, '0000000');
  assert.equal(r.state.winner, 0);
  assert.deepEqual(r.state.sets[2], { g: [7, 6], tb: [7, 0] });
});

// ---------- status ----------

test('status: set point at 5-4 40-15 for the leading team only', () => {
  const s = toGames(newMatch({}, 0), 5, 4);
  assert.deepEqual(st(s), CLEAR);
  assert.deepEqual(st(play(s, '0001').state), { golden: false, setPoint: 0, matchPoint: null });
  assert.deepEqual(st(play(s, '1110').state), CLEAR, '15-40 at 5-4 only gives 5-5');
  const m = toGames(newMatch({}, 0), 4, 5);
  assert.deepEqual(st(play(m, '1110').state), { golden: false, setPoint: 1, matchPoint: null });
});

test('status: with advantage, set point only for the team holding advantage', () => {
  const s = toGames(newMatch({ deuce: 'advantage' }, 0), 5, 4);
  assert.deepEqual(st(play(s, '000111').state), CLEAR);
  assert.deepEqual(st(play(s, '0001110').state), { golden: false, setPoint: 0, matchPoint: null });
  assert.deepEqual(st(play(s, '0001111').state), CLEAR);
});

test('status: golden and set point together at 5-4 40-40 (golden deuce)', () => {
  const s = play(toGames(newMatch({ deuce: 'golden' }, 0), 5, 4), '000111').state;
  assert.deepEqual(st(s), { golden: true, setPoint: 0, matchPoint: null });
});

test('status: match point replaces set point when the set would win the match', () => {
  const won1 = winGames(newMatch({}, 0), 0, 6);
  assert.deepEqual(st(play(toGames(won1, 5, 4), '000').state), { golden: false, setPoint: null, matchPoint: 0 });
  // The team that lost set 1 only has a set point.
  assert.deepEqual(st(play(toGames(won1, 4, 5), '111').state), { golden: false, setPoint: 1, matchPoint: null });
  // Best of 1: every set point is a match point.
  const bo1 = toGames(newMatch({ sets: 1 }, 0), 5, 4);
  assert.deepEqual(st(play(bo1, '000').state), { golden: false, setPoint: null, matchPoint: 0 });
});

test('status: tie-break set point at 6-5 and 6-0, none at 5-5 or 6-6, never golden at 3-3', () => {
  const tb = toTieBreak();
  assert.deepEqual(st(play(tb, alt(3)).state), CLEAR);
  assert.deepEqual(st(play(tb, alt(5)).state), CLEAR);
  assert.deepEqual(st(play(tb, alt(5) + '0').state), { golden: false, setPoint: 0, matchPoint: null });
  assert.deepEqual(st(play(tb, alt(6)).state), CLEAR);
  assert.deepEqual(st(play(tb, '000000').state), { golden: false, setPoint: 0, matchPoint: null });
  // Tie-break in a set that would win the match.
  const tb2 = toGames(winGames(newMatch({}, 0), 0, 6), 6, 6);
  assert.deepEqual(st(play(tb2, alt(5) + '0').state), { golden: false, setPoint: null, matchPoint: 0 });
});

test('status: super tie-break match point at 9-7 and 9-10, none at 9-9', () => {
  const s = toSuperTb();
  assert.deepEqual(st(play(s, alt(7) + '00').state), { golden: false, setPoint: null, matchPoint: 0 });
  assert.deepEqual(st(play(s, alt(9)).state), CLEAR);
  assert.deepEqual(st(play(s, alt(9) + '1').state), { golden: false, setPoint: null, matchPoint: 1 });
});

// ---------- purity / serialisation ----------

test('purity: point() never mutates its input state', () => {
  const states = [
    newMatch({}, 0),
    play(newMatch({ deuce: 'advantage' }, 0), '0001110').state, // advantage
    play(newMatch({ deuce: 'star' }, 0), '000111' + '01' + '10').state, // star point
    play(toGames(newMatch({}, 0), 5, 4), '000').state, // next point 0 ends the set
    play(toTieBreak(), alt(6) + '0').state, // next point 0 ends the tie-break
    play(toGames(winGames(newMatch({ finalSet: 'supertb' }, 0), 0, 6), 0, 5), '111').state, // next point 1 starts the super TB
    play(toSuperTb(), alt(9) + '1').state, // next point 1 ends the match
    winGames(newMatch({ sets: 1 }, 0), 0, 6), // finished
  ];
  for (const s of states) {
    for (const team of [0, 1]) {
      const before = JSON.stringify(s);
      point(s, team);
      assert.equal(JSON.stringify(s), before);
    }
  }
});

test('purity: earlier states stay intact after later points (safe undo history)', () => {
  let s = newMatch({ deuce: 'star', finalSet: 'supertb' }, 1);
  const history = [];
  let x = 12345;
  for (let i = 0; i < 1000 && s.winner === null; i++) {
    history.push([s, JSON.stringify(s)]);
    x = (x * 48271) % 2147483647; // deterministic pseudo-random rally winner
    s = point(s, x < 1073741823 ? 0 : 1).state;
  }
  assert.notEqual(s.winner, null, 'match should finish');
  for (const [old, json] of history) assert.equal(JSON.stringify(old), json);
});

test('state survives a JSON round-trip and play continues identically', () => {
  for (const mid of [
    play(toTieBreak(), alt(3)).state,
    play(newMatch({ deuce: 'star' }, 0), '000111' + '01').state, // deuce 2: count must survive
  ]) {
    const clone = JSON.parse(JSON.stringify(mid));
    const seq = '10' + alt(3) + '00' + '0000'.repeat(3);
    const a = play(mid, seq);
    const b = play(clone, seq);
    assert.deepEqual(b.state, a.state);
    assert.deepEqual(b.events, a.events);
    assert.deepEqual(st(play(clone, '10').state), st(play(mid, '10').state));
  }
});
