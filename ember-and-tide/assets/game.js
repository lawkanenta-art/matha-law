(function () {
  var $ = function (id) { return document.getElementById(id); };
  var NPC = ['Wren', 'Moss', 'Kite'];
  var store = { count: '2', skill: 'calm', sound: 'on', won: 0, played: 0, seen: false };
  try { var s = JSON.parse(localStorage.getItem('ember-tide')); for (var k in s) store[k] = s[k]; } catch (e) {}
  function save() { try { localStorage.setItem('ember-tide', JSON.stringify(store)); } catch (e) {} }

  var g = null, session = 0, busy = false, onClose = null;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // ---------- sound ----------
  var ac = null;
  function tone(freqs, len, type) {
    if (store.sound !== 'on') return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      freqs.forEach(function (f, i) {
        var o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + i * len * 0.7;
        o.type = type || 'triangle'; o.frequency.value = f;
        v.gain.setValueAtTime(0.14, t); v.gain.exponentialRampToValueAtTime(0.001, t + len);
        o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + len);
      });
    } catch (e) {}
  }
  function playSound(c) {
    if (c.k === 'num') tone([300 + c.n * 30], 0.12);
    else if (c.k === 'gust') tone([700, 500], 0.1, 'sine');
    else if (c.k === 'whirl') tone([400, 600, 400], 0.09, 'sine');
    else if (c.k === 'surge') tone([220, 330], 0.16);
    else if (c.k === 'eclipse') tone([260, 196, 147], 0.2);
    else tone([440, 554, 659], 0.11);
  }

  // ---------- rendering ----------
  function who(p) { return p === 0 ? 'You' : NPC[p - 1]; }
  function sparkDots(n) { var h = ''; for (var i = 0; i < 3; i++) h += '<i class="sp' + (i < n ? ' on' : '') + '"></i>'; return h; }
  function status(t) { $('status').textContent = t; }
  function myTurn() { return g && g.winner < 0 && g.turn === 0 && !busy; }

  function render() {
    $('rivals').innerHTML = g.players.slice(1).map(function (p, i) {
      var n = p.hand.length, mini = '';
      for (var j = 0; j < Math.min(n, 7); j++) mini += '<div>' + backSVG() + '</div>';
      return '<div class="rival' + (g.turn === i + 1 && g.winner < 0 ? ' active' : '') + (n <= 2 ? ' low' : '') + '" id="r' + (i + 1) + '"><b>' + NPC[i] + '</b><div class="mini">' + mini + '</div><small>' + n + (n === 1 ? ' card' : ' cards') + '</small><div>' + sparkDots(p.sparks) + '</div></div>';
    }).join('');
    var t = g.top();
    $('pile').innerHTML = cardSVG(t, t.e ? null : g.element);
    $('now').innerHTML = sigilSVG(g.element) + '<span style="color:' + COLORS[g.element] + '">' + NAMES[g.element] + '</span>';
    $('dir').textContent = g.players.length > 2 ? (g.dir > 0 ? 'Play moves right \u2192' : '\u2190 Play moves left') : '';
    var mine = myTurn(), me = g.players[0];
    $('sparks').innerHTML = sparkDots(me.sparks) + (me.sparks >= 3 ? 'Sparks ready: play any number' : 'Sparks');
    $('keep').hidden = !(mine && g.drawn);
    var any = me.hand.some(function (c) { return mine && g.can(c); });
    $('deck').className = mine && !any ? 'hint' : '';
    renderHand(mine);
    // Big hands leave less room: shrink the centre cards to fit.
    var w = Math.min(innerWidth * 0.27, innerHeight * 0.155, 130, ($('centre').clientHeight - 12) / 1.4) + 'px';
    $('deck').style.width = $('pile').style.width = w;
  }
  function renderHand(mine) {
    var hand = g.players[0].hand, box = $('hand'), W = box.clientWidth, n = hand.length;
    var order = Engine.ELEMENTS.concat([null]), kinds = ['num', 'gust', 'whirl', 'surge', 'prism', 'eclipse'];
    var sorted = hand.slice().sort(function (a, b) {
      return order.indexOf(a.e) - order.indexOf(b.e) || kinds.indexOf(a.k) - kinds.indexOf(b.k) || (a.n || 0) - (b.n || 0) || a.id - b.id;
    });
    var w = Math.min(W * 0.215, window.innerHeight * 0.115, 96), h = w * 1.4;
    var perMax = Math.max(7, Math.ceil(n / 3)), rows = Math.max(1, Math.ceil(n / perMax)), per = Math.ceil(n / rows);
    var rowStep = h * (rows > 2 ? 0.5 : 0.68);
    box.style.height = h + (rows - 1) * rowStep + 'px';
    box.innerHTML = '';
    sorted.forEach(function (c, i) {
      var r = Math.floor(i / per), inRow = Math.min(per, n - r * per), col = i - r * per;
      var step = inRow > 1 ? Math.min(w + 6, (W - w) / (inRow - 1)) : 0;
      var b = document.createElement('button'), can = mine ? g.can(c) : '';
      b.style.width = w + 'px';
      b.style.left = (W - (step * (inRow - 1) + w)) / 2 + col * step + 'px';
      b.style.top = r * rowStep + 'px';
      b.className = (can || !mine ? 'ok' : '') + (can === 'spark' ? ' sparky' : '');
      if (!mine) b.style.marginTop = 0;
      b.setAttribute('aria-label', (c.e ? NAMES[c.e] + ' ' : '') + (c.n || NAMES[c.k]));
      b.dataset.id = c.id;
      b.innerHTML = cardSVG(c);
      b.onclick = function () { tapCard(c, b); };
      box.appendChild(b);
    });
  }
  function fly(svg, from, to) {
    var a = from, b = to.getBoundingClientRect(), d = document.createElement('div');
    d.className = 'fly'; d.innerHTML = svg;
    d.style.left = a.left + 'px'; d.style.top = a.top + 'px'; d.style.width = a.width + 'px';
    document.body.appendChild(d); d.getBoundingClientRect();
    d.style.transform = 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px) scale(' + b.width / a.width + ')';
    return wait(310).then(function () { d.remove(); });
  }
  function rectOf(p, c) {
    var el = p ? document.querySelector('#r' + p + ' .mini div') : document.querySelector('#hand [data-id="' + c.id + '"]');
    return (el || $('hand')).getBoundingClientRect();
  }

  // ---------- turns ----------
  async function doPlay(c, element) {
    var mySession = session, p = g.turn, from = rectOf(p, c);
    busy = true;
    var how = g.play(c, element);
    playSound(c);
    if (p === 0) renderHand(false);
    await fly(cardSVG(c, c.e ? null : element), from, $('pile'));
    if (mySession !== session) return;
    var verb = p === 0 ? ' play ' : ' plays ', text = who(p) + verb + (c.e ? NAMES[c.e] + ' ' : '') + (c.n || NAMES[c.k]);
    if (how === 'spark') text = who(p) + (p === 0 ? ' spend' : ' spends') + ' 3 sparks on ' + NAMES[c.e] + ' ' + c.n;
    if (!c.e) text += ' and ' + (p === 0 ? 'choose ' : 'chooses ') + NAMES[element];
    status(text + '.');
    await nextTurn(mySession);
  }
  async function doDraw() {
    var mySession = session, p = g.turn;
    busy = true;
    var r = g.drawCards(), n = r.cards.length;
    tone([p === 0 ? 240 : 190], 0.1, 'sine');
    for (var i = 0; i < Math.min(n, 3); i++) {
      await fly(backSVG(), $('deck').getBoundingClientRect(), p ? $('r' + p) : $('hand'));
      if (mySession !== session) return;
    }
    status(who(p) + (p === 0 ? ' draw ' : ' draws ') + n + (n === 1 ? ' card' : ' cards') + ' and gain' + (p ? 's' : '') + ' a spark.');
    await nextTurn(mySession);
  }
  async function nextTurn(mySession) {
    if (g.winner >= 0) { render(); await wait(500); if (mySession === session) finish(); return; }
    if (g.turn === 0) {
      busy = false; render();
      var t = $('status').textContent + ' ';
      if (g.pending) status(t + 'Answer with Surge or Eclipse, or draw ' + g.pending + '.');
      else if (g.drawn) status('It fits! Play the card you drew, or keep it.');
      else if (!g.players[0].hand.some(function (c) { return g.can(c); })) status(t + 'Nothing fits, so tap the deck to draw.');
      else status(t + 'Your turn.');
      return;
    }
    busy = true; render();
    await wait(950);
    if (mySession !== session) return;
    var m = g.choose(store.skill === 'sharp');
    if (m) return doPlay(m.card, m.element);
    return doDraw();
  }
  function tapCard(c, b) {
    if (!myTurn()) return;
    if (!g.can(c)) {
      b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); tone([140], 0.1, 'sine');
      status(g.pending ? 'Only Surge or Eclipse can answer. Or draw ' + g.pending + '.' : g.drawn ? 'Play the card you drew, or keep it.' : 'That needs to match ' + NAMES[g.element] + ' or the top card.');
      return;
    }
    if (c.e) return doPlay(c);
    sheet('<h2>Choose an element</h2><div class="els">' + Engine.ELEMENTS.map(function (e) {
      return '<button data-e="' + e + '" style="background:' + COLORS[e] + '">' + sigilSVG(e, '#171a2b') + NAMES[e] + '</button>';
    }).join('') + '</div><button class="plain" data-close>Cancel</button>');
    $('box').querySelectorAll('[data-e]').forEach(function (x) { x.onclick = function () { closeSheet(); doPlay(c, x.dataset.e); }; });
  }

  // ---------- sheets and screens ----------
  function sheet(html, closed) {
    $('box').innerHTML = html; $('sheet').hidden = false; onClose = closed || null; $('box').scrollTop = 0;
    $('box').querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeSheet; });
  }
  function closeSheet() { $('sheet').hidden = true; var f = onClose; onClose = null; if (f) f(); }
  function rules(then) {
    var row = function (c, t) { return '<div class="rule"><div>' + cardSVG(c) + '</div><span>' + t + '</span></div>'; };
    sheet('<h2>How to play</h2><p>Be first to empty your hand. Play a card that matches the top card\u2019s element, number or symbol. If nothing fits, draw one.</p>' +
      row({ k: 'gust', e: 'tide' }, '<b>Gust</b> blows past the next player.') +
      row({ k: 'whirl', e: 'bloom' }, '<b>Whirl</b> turns play around. With one rival, you go again.') +
      row({ k: 'surge', e: 'ember' }, '<b>Surge</b> makes the next player draw 2, unless they answer with a Surge or Eclipse. Then the total grows and passes on.') +
      row({ k: 'prism', e: null }, '<b>Prism</b> fits on anything. You choose the element.') +
      row({ k: 'eclipse', e: null }, '<b>Eclipse</b> does that too, and adds 3 cards to draw.') +
      '<p><b>Sparks:</b> each time you draw, you gain one. With three, you can play any number card, matching or not.</p><button class="main" data-close>Got it</button>', then);
  }
  function finish() {
    var won = g.winner === 0;
    store.played++; if (won) store.won++; save();
    tone(won ? [523, 659, 784, 1047] : [392, 330, 262], 0.22);
    sheet('<h2>' + (won ? 'You win the round' : who(g.winner) + ' wins the round') + '</h2><p>' + (won ? 'Your hand is empty.' : 'You had ' + g.players[0].hand.length + ' left.') + ' You\u2019ve won ' + store.won + ' of ' + store.played + '.</p><button class="main" id="again">Play again</button><button class="plain" id="toMenu">Menu</button>');
    $('again').onclick = function () { closeSheet(); start(); };
    $('toMenu').onclick = function () { closeSheet(); menu(); };
  }
  function start() {
    session++; busy = false;
    g = new Engine.Game(+store.count + 1);
    g.turn = Math.floor(Math.random() * g.players.length);
    $('menu').hidden = true; $('table').hidden = false;
    status(g.turn ? NPC[g.turn - 1] + ' starts.' : '');
    nextTurn(session);
  }
  function menu() {
    session++; g = null; busy = false;
    $('table').hidden = true; $('menu').hidden = false;
    $('record').textContent = store.played ? 'Rounds won: ' + store.won + ' of ' + store.played : '';
  }
  function askQuit() {
    sheet('<h2>Leave this round?</h2><p>It won\u2019t be saved.</p><button class="main" data-close>Keep playing</button><button class="plain" id="leave">Leave</button>');
    $('leave').onclick = function () { closeSheet(); menu(); };
  }
  [['optCount', 'count'], ['optSkill', 'skill'], ['optSound', 'sound']].forEach(function (o) {
    var bs = $(o[0]).querySelectorAll('button');
    var paint = function () { bs.forEach(function (b) { var on = b.dataset.v === store[o[1]]; b.className = on ? 'on' : ''; b.setAttribute('aria-pressed', on); }); };
    bs.forEach(function (b) { b.onclick = function () { store[o[1]] = b.dataset.v; save(); paint(); tone([500], 0.08); }; });
    paint();
  });
  $('start').onclick = function () { if (store.seen) start(); else { store.seen = true; save(); rules(start); } };
  $('how').onclick = $('help').onclick = function () { rules(); };
  $('quit').onclick = askQuit;
  $('deck').onclick = function () {
    if (!myTurn()) return;
    if (g.drawn) return status('You already drew. Play it or keep it.');
    doDraw();
  };
  $('keep').onclick = function () { if (myTurn() && g.drawn) { busy = true; g.keep(); status('You keep it.'); nextTurn(session); } };
  window.addEventListener('resize', function () { if (g) render(); });
  // Android back button. Returns true when the game handled it.
  window.onBack = function () {
    if (!$('sheet').hidden) { if (g && g.winner >= 0) { closeSheet(); menu(); } else closeSheet(); return true; }
    if (g) { if (g.winner < 0) askQuit(); return true; }
    return false;
  };
  window.__game = function () { return g; };
  $('deck').innerHTML = backSVG();
  $('logo').innerHTML = '<svg viewBox="0 0 200 110"><g transform="translate(62 0) scale(.76)">' + sigil('ember', '#ff8a3d') + '</g><path d="M0 74Q25 54 50 74T100 74 150 74 200 74V92Q175 112 150 92T100 92 50 92 0 92Z" fill="#2fc6b5"/></svg>';
  menu();
})();
