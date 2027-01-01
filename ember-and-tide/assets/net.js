/* Online tables. Phones meet on public MQTT relays; every message is encrypted
   with a key made from the table code. The host's phone runs the rules. */
(function () {
  var RELAYS = window.RELAYS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt'];
  var LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var enc = new TextEncoder(), dec = new TextDecoder();

  function random(n) {
    var out = '', b = new Uint8Array(1);
    while (out.length < n) { crypto.getRandomValues(b); if (b[0] < 248) out += LETTERS[b[0] % 31]; }
    return out;
  }
  function join(parts) {
    var n = parts.reduce(function (a, p) { return a + p.length; }, 0), o = new Uint8Array(n), i = 0;
    parts.forEach(function (p) { o.set(p, i); i += p.length; });
    return o;
  }
  function str(s) { var b = enc.encode(s); return join([[b.length >> 8, b.length & 255], b]); }
  function packet(type, parts) {
    var body = join(parts), n = body.length, len = [];
    do { var d = n % 128; n = n >> 7; len.push(n ? d | 128 : d); } while (n);
    return join([[type], len, body]);
  }

  // One relay connection (MQTT 3.1.1, QoS 0) that keeps reconnecting.
  function Relay(url, topic, onMessage, onChange) {
    var ws, buf = new Uint8Array(0), self = this, stopped = false, timer, lastSeen = 0;
    this.up = false;
    function handle(type, body) {
      if (type === 2 && body[1] === 0) ws.send(packet(0x82, [[0, 1], str(topic), [0]]));
      else if (type === 9) { if (body[2] !== 128) { self.up = true; onChange(); } }
      else if (type === 3) onMessage(body.slice(2 + (body[0] << 8 | body[1])));
    }
    function open() {
      if (stopped) return;
      try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return; }
      var mine = ws; ws.binaryType = 'arraybuffer'; buf = new Uint8Array(0); lastSeen = Date.now();
      ws.onopen = function () { mine.send(packet(0x10, [str('MQTT'), [4, 2, 0, 30], str('et' + random(16))])); };
      ws.onmessage = function (e) {
        if (mine !== ws) return;
        lastSeen = Date.now(); buf = join([buf, new Uint8Array(e.data)]);
        for (;;) {
          var n = 0, shift = 0, i = 1, b;
          do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) << shift; shift += 7; } while (b & 128 && i < 5);
          if (n > 65536) { mine.close(); return; }
          if (buf.length < i + n) return;
          var type = buf[0] >> 4, body = buf.slice(i, i + n);
          buf = buf.slice(i + n); handle(type, body);
        }
      };
      ws.onclose = function () { if (mine !== ws) return; self.up = false; onChange(); clearTimeout(timer); timer = setTimeout(open, 2500); };
    }
    var ping = setInterval(function () {
      if (!ws) return;
      if (Date.now() - lastSeen > 25000) { var old = ws; ws = null; self.up = false; onChange(); try { old.close(); } catch (e) {} open(); }
      else if (self.up) ws.send(new Uint8Array([0xC0, 0]));
    }, 10000);
    this.send = function (to, data) { if (self.up && ws.readyState === 1) ws.send(packet(0x30, [str(to), data])); };
    this.stop = function () { stopped = true; clearInterval(ping); clearTimeout(timer); setTimeout(function () { try { ws.close(); } catch (e) {} }, 300); };
    open();
  }

  // role: 'host' or a guest id. Messages go out on every relay and repeats are dropped.
  async function connect(code, role, onMessage, onChange) {
    var base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    var bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('ember-and-tide'), iterations: 150000 }, base, 512));
    var key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    var room = 'et2/' + Array.from(bits.slice(32, 48)).map(function (b) { return (b + 256).toString(16).slice(1); }).join('') + '/';
    var seen = [], relays;
    async function got(data) {
      try {
        var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
        var id = Array.from(data.slice(0, 12)).join();
        if (seen.indexOf(id) >= 0) return;
        seen.push(id); if (seen.length > 200) seen.shift();
        var m = JSON.parse(dec.decode(plain));
      } catch (e) { return; } // not ours
      if (m && typeof m === 'object') onMessage(m);
    }
    var link = {
      up: function () { return relays.some(function (r) { return r.up; }); },
      send: async function (to, m) {
        var iv = crypto.getRandomValues(new Uint8Array(12));
        var c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(m))));
        var data = join([iv, c]);
        relays.forEach(function (r) { r.send(room + to, data); });
      },
      stop: function () { relays.forEach(function (r) { r.stop(); }); }
    };
    relays = RELAYS.map(function (u) { return new Relay(u, room + role, got, function () { if (relays) onChange(link.up()); }); });
    return link;
  }
  window.Net = { connect: connect, random: random };
})();
