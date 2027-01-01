(function () {
  var $ = function (id) { return document.getElementById(id); };
  var NPC = ['Wren', 'Moss', 'Kite'];
  var store = { count: '2', skill: 'calm', sound: 'on', won: 0, played: 0, seen: false, name: '', id: '' };
  try { var s = JSON.parse(localStorage.getItem('ember-tide')); for (var k in s) store[k] = s[k]; } catch (e) {}
  function save() { try { localStorage.setItem('ember-tide', JSON.stringify(store)); } catch (e) {} }

  var mode = 'solo', names = ['You'].concat(NPC), version = 0, last = null;
  // Names come from other phones: keep letters, digits and spaces only.
  function clean(n) { return String(n || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 12) || 'Guest'; }
  if (!store.id) { store.id = Net.random(12); save(); }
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
  function who(p) { return p === 0 ? 'You' : names[p]; }
  function sparkDots(n) { var h = ''; for (var i = 0; i < 3; i++) h += '<i class="sp' + (i < n ? ' on' : '') + '"></i>'; return h; }
  function status(t) { $('status').textContent = t; }
  function myTurn() { return g && g.winner < 0 && g.turn === 0 && !busy; }

  function render() {
    $('rivals').innerHTML = g.players.slice(1).map(function (p, i) {
      var n = p.hand.length, mini = '';
      for (var j = 0; j < Math.min(n, 7); j++) mini += '<div>' + backSVG() + '</div>';
      return '<div class="rival' + (g.turn === i + 1 && g.winner < 0 ? ' active' : '') + (n <= 2 ? ' low' : '') + '" id="r' + (i + 1) + '"><b>' + names[i + 1] + '</b><div class="mini">' + mini + '</div><small>' + n + (n === 1 ? ' card' : ' cards') + '</small><div>' + sparkDots(p.sparks) + '</div></div>';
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
  function doPlay(c, element) {
    if (mode === 'guest') return sendMove({ a: 'play', c: c.id, e: element || null });
    var p = g.turn, from = rectOf(p, c);
    busy = true;
    var how = g.play(c, element);
    return show({ p: p, a: 'play', c: c, e: element, how: how }, from);
  }
  function doDraw() {
    if (mode === 'guest') return sendMove({ a: 'draw' });
    busy = true;
    var p = g.turn, r = g.drawCards();
    return show({ p: p, a: 'draw', n: r.cards.length });
  }
  function doKeep() {
    if (mode === 'guest') return sendMove({ a: 'keep' });
    busy = true;
    var p = g.turn; g.keep();
    return show({ p: p, a: 'keep' });
  }
  // Host and solo: tell guests, animate, move on.
  async function show(ev, from) {
    var mySession = session;
    if (mode === 'host') { version++; last = ev; broadcast(); }
    await animate(ev, from, mySession);
    if (mySession === session) await nextTurn(mySession);
  }
  async function animate(ev, from, mySession) {
    var p = ev.p, c = ev.c;
    if (ev.a === 'play') {
      playSound(c);
      if (p === 0) renderHand(false);
      await fly(cardSVG(c, c.e ? null : ev.e), from, $('pile'));
      var text = who(p) + (p === 0 ? ' play ' : ' plays ') + (c.e ? NAMES[c.e] + ' ' : '') + (c.n || NAMES[c.k]);
      if (ev.how === 'spark') text = who(p) + (p === 0 ? ' spend' : ' spends') + ' 3 sparks on ' + NAMES[c.e] + ' ' + c.n;
      if (!c.e) text += ' and ' + (p === 0 ? 'choose ' : 'chooses ') + NAMES[ev.e];
      if (mySession === session) status(text + '.');
    } else if (ev.a === 'draw') {
      tone([p === 0 ? 240 : 190], 0.1, 'sine');
      for (var i = 0; i < Math.min(ev.n, 3); i++) {
        await fly(backSVG(), $('deck').getBoundingClientRect(), p ? $('r' + p) : $('hand'));
        if (mySession !== session) return;
      }
      status(who(p) + (p === 0 ? ' draw ' : ' draws ') + ev.n + (ev.n === 1 ? ' card' : ' cards') + ' and gain' + (p ? 's' : '') + ' a spark.');
    } else status(who(p) + (p === 0 ? ' keep it.' : ' keeps the card.'));
  }
  function prompt() {
    var t = $('status').textContent + ' ';
    if (g.turn) return status(t + 'Waiting for ' + who(g.turn) + '.');
    if (g.pending) status(t + 'Answer with Surge or Eclipse, or draw ' + g.pending + '.');
    else if (g.drawn) status('It fits! Play the card you drew, or keep it.');
    else if (!g.players[0].hand.some(function (c) { return g.can(c); })) status(t + 'Nothing fits, so tap the deck to draw.');
    else status(t + 'Your turn.');
  }
  async function nextTurn(mySession) {
    if (g.winner >= 0) { render(); await wait(500); if (mySession === session) finish(); return; }
    busy = g.turn !== 0; render();
    if (!busy) return prompt();
    var seat = mode === 'host' ? seats[g.turn] : null;
    if (seat && seat.id) {
      prompt();
      var v = version, since = Date.now();
      seat.move = null;
      while (true) {
        await wait(80);
        if (mySession !== session) return;
        var mv = seat.move; seat.move = null;
        if (mv && mv.v === v && tryMove(mv)) return;
        // Gone quiet, or thinking for over a minute: the computer takes this turn.
        if (seat.gone || Date.now() - seat.heard > AWAY || Date.now() - since > 60000) break;
      }
    } else {
      await wait(window.THINK_MS || 950);
      if (mySession !== session) return;
    }
    var m = g.choose(store.skill === 'sharp');
    if (m) return doPlay(m.card, m.element);
    if (g.drawn) return doKeep();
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
    $('box').querySelectorAll('[data-e]').forEach(function (x) { x.onclick = function () { var e = x.dataset.e; closeSheet(); if (myTurn() && g.players[0].hand.indexOf(c) >= 0 && g.can(c)) doPlay(c, e); }; });
  }

  // ---------- sheets and screens ----------
  function sheet(html, closed) {
    $('box').innerHTML = html; $('sheet').hidden = false; onClose = closed || null; $('box').scrollTop = 0;
    $('box').querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeSheet; });
  }
  function closeSheet() { $('sheet').hidden = true; $('box').innerHTML = ''; var f = onClose; onClose = null; if (f) f(); }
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
    var next = mode === 'guest' ? '<p>Waiting for ' + names[hostSeat] + ' to deal again.</p>' : '<button class="main" id="again">' + (mode === 'host' ? 'Deal again' : 'Play again') + '</button>';
    sheet('<h2>' + (won ? 'You win the round' : who(g.winner) + ' wins the round') + '</h2><p>' + (won ? 'Your hand is empty.' : 'You had ' + g.players[0].hand.length + ' left.') + ' You\u2019ve won ' + store.won + ' of ' + store.played + '.</p>' + next + '<button class="plain" id="toMenu">' + (mode === 'solo' ? 'Menu' : 'Leave table') + '</button>');
    if ($('again')) $('again').onclick = function () { closeSheet(); if (mode === 'host') deal(); else start(); };
    $('toMenu').onclick = function () { closeSheet(); leave(); };
  }
  function start() {
    session++; busy = false; mode = 'solo'; names = ['You'].concat(NPC);
    g = new Engine.Game(+store.count + 1);
    g.turn = Math.floor(Math.random() * g.players.length);
    $('menu').hidden = true; $('table').hidden = false;
    status(g.turn ? names[g.turn] + ' starts.' : '');
    nextTurn(session);
  }
  function menu() {
    session++; g = null; busy = false;
    $('table').hidden = $('lobby').hidden = true; $('menu').hidden = false;
    $('record').textContent = store.played ? 'Rounds won: ' + store.won + ' of ' + store.played : '';
  }
  function askQuit() {
    sheet('<h2>Leave this round?</h2><p>' + (mode === 'solo' ? 'It won\u2019t be saved.' : mode === 'host' ? 'This closes the table for everyone.' : 'The computer will play your cards.') + '</p><button class="main" data-close>Keep playing</button><button class="plain" id="leave">Leave</button>');
    $('leave').onclick = function () { closeSheet(); leave(); };
  }

  // ---------- online ----------
  var AWAY = window.AWAY_MS || 20000, DECK = Engine.buildDeck();
  var link = null, code = '', seats = [], bots = 0, hostSeat = 0, move = null, heardHost = 0, guestBusy = false, latest = null;

  function leave() {
    if (link) {
      if (mode === 'host') seats.slice(1).forEach(function (s) { if (s.id) link.send(s.id, { t: 'closed' }); });
      else link.send('host', { t: 'bye', id: store.id });
      // Let the goodbye finish encrypting before the link closes.
      var old = link; setTimeout(old.stop, 400);
    }
    link = null; move = null; latest = null; guestBusy = false; mode = 'solo'; menu();
  }
  function askName(title, withCode, go) {
    sheet('<h2>' + title + '</h2><label>Your name<input id="inName" maxlength="12" autocomplete="off"></label>' +
      (withCode ? '<label>Table code<input id="inCode" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="6 letters or numbers"></label>' : '') +
      '<p id="inErr"></p><button class="main" id="inGo">' + (withCode ? 'Join' : 'Create table') + '</button><button class="plain" data-close>Cancel</button>');
    $('inName').value = store.name;
    $('inGo').onclick = function () {
      if (!$('inName').value.trim()) { $('inErr').textContent = 'Enter a name first.'; return; }
      var c = withCode ? $('inCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      if (withCode && c.length !== 6) { $('inErr').textContent = 'The code has 6 letters or numbers.'; return; }
      store.name = clean($('inName').value); save(); closeSheet(); go(c);
    };
  }
  async function open(role, theCode) {
    session++; mode = role; code = theCode; g = null; version = 0; last = null; latest = null; move = null; guestBusy = false;
    bots = 0; seats = [{ name: store.name }]; heardHost = 0;
    $('menu').hidden = true; $('lobby').hidden = false; lobby();
    var mySession = session;
    try {
      var l = await Net.connect(code, role === 'host' ? 'host' : store.id, function (m) { if (link === l) (mode === 'host' ? hostGot : guestGot)(m); }, function () { if (link === l) { if (!g) lobby(); beat(); } });
      if (mySession !== session) { l.stop(); return; }
      link = l; lobby(); beat();
    } catch (e) { menu(); sheet('<h2>Online play isn\u2019t available</h2><p>Update Android System WebView in the Play Store, then try again.</p><button class="main" data-close>OK</button>'); }
  }
  function lobby(note) {
    var up = link && link.up(), host = mode === 'host', list = seats.map(function (s) { return s.name; });
    if (host) for (var i = 0; i < bots; i++) list.push(NPC[i] + ' (computer)');
    $('lobbyCode').textContent = code;
    $('lobbyList').innerHTML = list.map(function (n) { return '<li>' + n + '</li>'; }).join('');
    $('lobbyNote').textContent = note || (!up ? 'Connecting\u2026 check your internet if this takes long.' : host ? (list.length < 2 ? 'Share the code. Friends tap Join on their phone.' : 'Ready when you are. Up to 4 can play.') : heardHost ? 'You\u2019re in. Waiting for the host to deal.' : 'Looking for the table\u2026 check the code if this takes long.');
    $('share').hidden = !host; $('addBot').hidden = !host || list.length >= 4; $('dropBot').hidden = !host || !bots;
    $('deal').hidden = !host; $('deal').disabled = !up || list.length < 2;
  }
  function deal() {
    if (mode !== 'host') return;
    session++; busy = false;
    // People who left between rounds lose their seat.
    seats = seats.filter(function (s, i) { return !i || (s.id ? !s.gone : false); });
    var bot = Math.min(bots, 4 - seats.length);
    if (seats.length + bot < 2) bot = bots = 1;
    for (var i = 0; i < bot; i++) seats.push({ name: NPC[i] });
    names = seats.map(function (s) { return s.name; });
    g = new Engine.Game(seats.length);
    g.turn = Math.floor(Math.random() * seats.length);
    version++; last = null; broadcast();
    $('lobby').hidden = true; $('table').hidden = false;
    status(who(g.turn) + (g.turn ? ' starts.' : ' start.'));
    nextTurn(session);
  }
  // What one guest may see: their own cards, and counts for everyone else.
  function viewFor(i) {
    if (!g) return { t: 'lobby', names: seats.map(function (s) { return s.name; }).concat(NPC.slice(0, bots)) };
    return {
      t: 'state', v: version, seat: i, names: names, hand: g.players[i].hand.map(function (c) { return c.id; }),
      counts: g.players.map(function (p) { return p.hand.length; }), sparks: g.players.map(function (p) { return p.sparks; }),
      top: g.top().id, el: g.element, turn: g.turn, dir: g.dir, pending: g.pending, win: g.winner,
      drawn: g.drawn && g.turn === i ? g.drawn.id : -1,
      last: last && { p: last.p, a: last.a, c: last.c ? last.c.id : -1, e: last.e || null, n: last.n || 0, how: last.how || '' }
    };
  }
  function broadcast() { if (link) seats.forEach(function (s, i) { if (i && s.id && !s.gone) link.send(s.id, viewFor(i)); }); }
  function hostGot(m) {
    if (typeof m.id !== 'string' || !/^[A-Z0-9]{12}$/.test(m.id)) return;
    var s = seats.filter(function (x) { return x.id === m.id; })[0];
    if (m.t === 'hi') {
      if (!s) {
        if (g) return link.send(m.id, { t: 'no', why: 'That round has already started. Ask for a new table.' });
        if (seats.length + bots >= 4) return link.send(m.id, { t: 'no', why: 'That table is full.' });
        s = { id: m.id, name: clean(m.name) }; seats.push(s); tone([440, 660], 0.1);
      }
      var back = s.gone; s.gone = false; s.heard = Date.now();
      if (!g) { lobby(); broadcast(); } else if (back) broadcast();
    } else if (s && m.t === 'move') { s.heard = Date.now(); s.move = m; }
    else if (s && m.t === 'bye') {
      if (g) s.gone = true; else { seats.splice(seats.indexOf(s), 1); lobby(); broadcast(); }
    }
  }
  // Apply a guest's move if it's legal. Returns true if it was.
  function tryMove(m) {
    if (m.a === 'play') {
      var c = g.players[g.turn].hand.filter(function (x) { return x.id === m.c; })[0];
      if (!c || !g.can(c) || (!c.e && Engine.ELEMENTS.indexOf(m.e) < 0)) return false;
      doPlay(c, m.e); return true;
    }
    if (m.a === 'draw' && !g.drawn) { doDraw(); return true; }
    if (m.a === 'keep' && g.drawn) { doKeep(); return true; }
    return false;
  }
  function sendMove(m) {
    m.t = 'move'; m.id = store.id; m.v = version; move = m; busy = true;
    if (link) link.send('host', m);
  }
  function guestGot(m) {
    heardHost = Date.now();
    if (m.t === 'lobby' && Array.isArray(m.names)) { if (!g) { seats = m.names.slice(0, 4).map(function (n) { return { name: clean(n) }; }); lobby(); } }
    else if (m.t === 'no' || m.t === 'closed') {
      var why = m.t === 'no' ? String(m.why) : 'The host closed the table.';
      leave(); sheet('<h2>Back to the menu</h2><p id="why"></p><button class="main" data-close>OK</button>'); $('why').textContent = why;
    } else if (m.t === 'state' && m.v > version && (!latest || m.v > latest.v) && okState(m)) { latest = m; if (!guestBusy) guestApply(); }
  }
  function okState(m) {
    var n = Array.isArray(m.names) ? m.names.length : 0, idx = function (x) { return Number.isInteger(x) && x >= 0 && x < n; };
    return n >= 2 && n <= 4 && idx(m.seat) && idx(m.turn) && (m.win === -1 || idx(m.win)) && DECK[m.top] && Engine.ELEMENTS.indexOf(m.el) >= 0 &&
      [m.counts, m.sparks].every(function (a) { return Array.isArray(a) && a.length === n && a.every(Number.isInteger); }) &&
      Array.isArray(m.hand) && m.hand.every(function (i) { return DECK[i]; }) && Number.isInteger(m.pending) &&
      (!m.last || (idx(m.last.p) && Number.isInteger(m.last.n) && (m.last.a !== 'play' || (DECK[m.last.c] && (DECK[m.last.c].e || Engine.ELEMENTS.indexOf(m.last.e) >= 0)))));
  }
  async function guestApply() {
    guestBusy = true;
    var mySession = session;
    while (latest) {
      var m = latest, n = m.names.length, mine = function (p) { return (p - m.seat + n) % n; }, fresh = !g || g.winner >= 0;
      latest = null; version = m.v; move = null; busy = true;
      names = m.names.map(function (_, i) { return clean(m.names[(i + m.seat) % n]); }); hostSeat = mine(0);
      // Each phone shows its own player first, in the same playing order.
      var ng = Object.create(Engine.Game.prototype);
      ng.players = m.names.map(function (_, i) { var s = (i + m.seat) % n; return { sparks: m.sparks[s], hand: i ? new Array(Math.min(96, Math.max(0, m.counts[s]))).fill(0) : m.hand.map(function (c) { return DECK[c]; }) }; });
      ng.pile = [DECK[m.top]]; ng.element = m.el; ng.turn = mine(m.turn); ng.dir = m.dir < 0 ? -1 : 1;
      ng.pending = m.pending; ng.winner = m.win < 0 ? -1 : mine(m.win); ng.drawn = DECK[m.drawn] || null;
      if (fresh) {
        onClose = null; closeSheet(); $('lobby').hidden = true; $('table').hidden = false;
        g = ng; status(ng.winner < 0 ? who(ng.turn) + (ng.turn ? ' starts.' : ' start.') : '');
      } else if (m.last) {
        var ev = { p: mine(m.last.p), a: m.last.a, c: DECK[m.last.c], e: m.last.e, n: m.last.n, how: m.last.how };
        await animate(ev, ev.a === 'play' ? rectOf(ev.p, ev.c) : null, mySession);
        if (mySession !== session) return;
      }
      g = ng;
      if (latest) continue;
      busy = g.turn !== 0; render();
      if (g.winner >= 0) { busy = true; finish(); } else prompt();
    }
    guestBusy = false;
  }
  // Repeats cover lost messages and show who is still here.
  function beat() {
    if (!link) return;
    if (mode === 'host') {
      if (!g) { var n = seats.length; seats = seats.filter(function (s, i) { return !i || Date.now() - s.heard < AWAY; }); if (n !== seats.length) lobby(); }
      broadcast();
    } else {
      link.send('host', { t: 'hi', id: store.id, name: store.name });
      if (move) link.send('host', move);
      if (g && g.winner < 0 && Date.now() - heardHost > 9000) status('Connection lost. Trying to reconnect\u2026');
      else if (g && /^Connection lost/.test($('status').textContent) && !guestBusy) { status(''); prompt(); }
    }
  }
  setInterval(beat, 2500);
  $('host').onclick = function () { askName('Create a table', false, function () { open('host', Net.random(6)); }); };
  $('join').onclick = function () { askName('Join a table', true, function (c) { open('guest', c); }); };
  $('deal').onclick = deal; $('lobbyLeave').onclick = leave;
  $('addBot').onclick = function () { if (seats.length + bots < 4) bots++; lobby(); broadcast(); };
  $('dropBot').onclick = function () { bots = Math.max(0, bots - 1); lobby(); broadcast(); };
  $('share').onclick = function () {
    var t = 'Join my Ember & Tide table! Code: ' + code;
    if (window.Phone) Phone.share(t); else if (navigator.share) navigator.share({ text: t }).catch(function () {});
  };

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
  $('keep').onclick = function () { if (myTurn() && g.drawn) doKeep(); };
  window.addEventListener('resize', function () { if (g) render(); });
  // Android back button. Returns true when the game handled it.
  window.onBack = function () {
    if (!$('sheet').hidden) { if (g && g.winner >= 0) { closeSheet(); leave(); } else closeSheet(); return true; }
    if (g) { if (g.winner < 0) askQuit(); return true; }
    if (!$('lobby').hidden) { leave(); return true; }
    return false;
  };
  window.__game = function () { return g; };
  $('deck').innerHTML = backSVG();
  $('logo').innerHTML = '<svg viewBox="0 0 200 110"><g transform="translate(62 0) scale(.76)">' + sigil('ember', '#ff8a3d') + '</g><path d="M0 74Q25 54 50 74T100 74 150 74 200 74V92Q175 112 150 92T100 92 50 92 0 92Z" fill="#2fc6b5"/></svg>';
  menu();
})();
