const assert = require('assert');
const { Game, buildDeck } = require('../assets/engine.js');
function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const N = buildDeck().length; assert.equal(N, 96);
let turns = 0, max = 0, sharpWins = 0;
for (let s = 0; s < 6000; s++) {
  const g = new Game(2 + s % 3, rng(s)); let t = 0;
  while (g.winner < 0) {
    assert(++t < 3000, 'game never ends, seed ' + s);
    const m = g.choose(g.turn === 0);
    if (m) g.play(m.card, m.element); else g.drawCards();
    const ids = new Set([...g.draw, ...g.pile, ...g.players.flatMap(p => p.hand)].map(c => c.id));
    assert.equal(ids.size, N); assert.equal(g.draw.length + g.pile.length + g.players.reduce((a, p) => a + p.hand.length, 0), N);
  }
  turns += t; max = Math.max(max, t); if (s % 3 === 0 && g.winner === 0) sharpWins++;
}
// Specific rules
const c = (k, e, n) => ({ id: 1000 + Math.random(), k, e, n });
function set(count, hand) { const g = new Game(count, rng(1)); g.pile = [c('num', 'ember', 4)]; g.element = 'ember'; g.players[0].hand = hand.concat(c('num', 'dusk', 8)); return g; }
let x = c('gust', 'ember'), g = set(3, [x]); g.play(x); assert.equal(g.turn, 2);
x = c('whirl', 'ember'); g = set(3, [x]); g.play(x); assert.equal(g.turn, 2); assert.equal(g.dir, -1);
g = set(2, [x]); g.play(x); assert.equal(g.turn, 0);
x = c('surge', 'ember'); g = set(3, [x]); g.play(x); assert.equal(g.pending, 2);
const y = c('eclipse', null); g.players[1].hand = [y, c('num', 'ember', 1)]; assert.equal(g.can(g.players[1].hand[1]), '');
g.play(y, 'tide'); assert.equal(g.pending, 5); const before = g.players[2].hand.length; g.drawCards(); assert.equal(g.players[2].hand.length, before + 5); assert.equal(g.turn, 0); assert.equal(g.pending, 0);
x = c('num', 'bloom', 1); g = set(2, [x]); assert.equal(g.can(x), ''); g.players[0].sparks = 3; assert.equal(g.can(x), 'spark'); g.play(x); assert.equal(g.players[0].sparks, 0); assert.equal(g.element, 'bloom');
console.log('ok: 6000 games, avg turns', (turns / 6000).toFixed(1), 'max', max, 'sharp-vs-calm wins', (sharpWins / 20).toFixed(0) + '%');
