/* Ember & Tide rules engine: no UI, runs in the app and in Node tests. */
(function (root) {
  var ELEMENTS = ['ember', 'tide', 'bloom', 'dusk'];
  var HAND = 6, MAX_SPARKS = 3;

  function buildDeck() {
    var d = [], id = 0;
    ELEMENTS.forEach(function (e) {
      for (var copy = 0; copy < 2; copy++) {
        for (var n = 1; n <= 8; n++) d.push({ id: id++, e: e, k: 'num', n: n });
        ['gust', 'whirl', 'surge'].forEach(function (k) { d.push({ id: id++, e: e, k: k }); });
      }
    });
    for (var i = 0; i < 4; i++) {
      d.push({ id: id++, e: null, k: 'prism' });
      d.push({ id: id++, e: null, k: 'eclipse' });
    }
    return d;
  }
  function shuffle(a, rnd) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function Game(count, rnd) {
    this.rnd = rnd || Math.random;
    this.players = [];
    this.draw = shuffle(buildDeck(), this.rnd);
    for (var p = 0; p < count; p++) this.players.push({ hand: this.draw.splice(0, HAND), sparks: 0 });
    var i = 0;
    while (this.draw[i].k !== 'num') i++;
    this.pile = this.draw.splice(i, 1);
    this.element = this.pile[0].e;
    this.turn = 0; this.dir = 1; this.pending = 0;
    this.drawn = null;      // card just drawn by choice; only it may be played now
    this.winner = -1;
  }
  Game.prototype.top = function () { return this.pile[this.pile.length - 1]; };
  Game.prototype.next = function (steps) {
    var n = this.players.length;
    return (((this.turn + this.dir * (steps || 1)) % n) + n) % n;
  };
  Game.prototype.fits = function (c) {
    if (this.pending) return c.k === 'surge' || c.k === 'eclipse';
    if (!c.e) return true;
    if (c.e === this.element) return true;
    var t = this.top();
    return c.k === t.k && c.n === t.n;
  };
  // 'yes' = matches, 'spark' = only by spending sparks, '' = not playable
  Game.prototype.can = function (c) {
    if (this.winner >= 0) return '';
    if (this.drawn && this.drawn.id !== c.id) return '';
    if (this.fits(c)) return 'yes';
    if (!this.pending && c.k === 'num' && this.players[this.turn].sparks >= MAX_SPARKS) return 'spark';
    return '';
  };
  Game.prototype.take = function (p, n) {
    var got = [];
    while (n-- > 0) {
      if (!this.draw.length) {
        var top = this.pile.pop();
        this.draw = shuffle(this.pile, this.rnd);
        this.pile = [top];
        if (!this.draw.length) break;
      }
      var c = this.draw.pop();
      this.players[p].hand.push(c); got.push(c);
    }
    return got;
  };
  Game.prototype.advance = function (steps) { this.turn = this.next(steps); this.drawn = null; };
  Game.prototype.play = function (c, element) {
    var how = this.can(c), me = this.players[this.turn], i = me.hand.indexOf(c);
    if (!how || i < 0) throw new Error('illegal play');
    if (!c.e && ELEMENTS.indexOf(element) < 0) throw new Error('element needed');
    if (how === 'spark') me.sparks = 0;
    me.hand.splice(i, 1);
    this.pile.push(c);
    this.element = c.e || element;
    if (c.k === 'surge') this.pending += 2;
    if (c.k === 'eclipse') this.pending += 3;
    if (!me.hand.length) { this.winner = this.turn; return how; }
    if (c.k === 'whirl') this.dir = -this.dir;
    // With two players a Whirl comes straight back, so you go again.
    this.advance(c.k === 'gust' || (c.k === 'whirl' && this.players.length === 2) ? 2 : 1);
    return how;
  };
  // Draw for the current player. Returns {cards, forced}. A forced draw ends the turn.
  Game.prototype.drawCards = function () {
    if (this.drawn) throw new Error('already drew');
    var me = this.players[this.turn], forced = this.pending > 0;
    var cards = this.take(this.turn, this.pending || 1);
    me.sparks = Math.min(MAX_SPARKS, me.sparks + 1);
    this.pending = 0;
    if (forced || !cards.length) this.advance(1);
    else {
      this.drawn = cards[0];
      if (!this.can(cards[0])) this.advance(1);
    }
    return { cards: cards, forced: forced };
  };
  Game.prototype.keep = function () { if (this.drawn) this.advance(1); };

  Game.prototype.bestElement = function (p, except) {
    var n = {}, best = null;
    this.players[p].hand.forEach(function (c) { if (c.e && c !== except) n[c.e] = (n[c.e] || 0) + 1; });
    ELEMENTS.forEach(function (e) { if (n[e] && (!best || n[e] > n[best])) best = e; });
    return best || ELEMENTS[Math.floor(this.rnd() * 4)];
  };
  // Opponents see only their own hand and everyone's card counts.
  Game.prototype.choose = function (sharp) {
    var g = this, me = this.players[this.turn];
    var opts = me.hand.filter(function (c) { return g.can(c) === 'yes'; });
    if (!opts.length) opts = me.hand.filter(function (c) { return g.can(c) === 'spark'; });
    if (!opts.length) return null;
    var pick;
    if (!sharp) pick = opts[Math.floor(this.rnd() * opts.length)];
    else {
      var danger = this.players[this.next(1)].hand.length <= 2, bestScore = -1e9;
      opts.forEach(function (c) {
        var s = g.rnd();
        if (c.e) s += 2 * me.hand.filter(function (o) { return o.e === c.e; }).length;
        if (c.k === 'prism') s -= 6;
        if (c.k === 'eclipse') s += danger ? 15 : -8;
        if (c.k === 'surge') s += danger ? 20 : 1;
        if (c.k === 'gust' || c.k === 'whirl') s += danger ? 12 : 1;
        if (s > bestScore) { bestScore = s; pick = c; }
      });
    }
    return { card: pick, element: pick.e || this.bestElement(this.turn, pick) };
  };

  var api = { Game: Game, ELEMENTS: ELEMENTS, MAX_SPARKS: MAX_SPARKS, buildDeck: buildDeck };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
