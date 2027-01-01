/* All artwork is drawn here as SVG. */
var COLORS = { ember: '#ff8a3d', tide: '#2fc6b5', bloom: '#ff6f9c', dusk: '#a98bff' };
var DEEP = { ember: '#7d2c12', tide: '#0c4a52', bloom: '#7a1d48', dusk: '#3a2680' };
var NAMES = { ember: 'Ember', tide: 'Tide', bloom: 'Bloom', dusk: 'Dusk', gust: 'Gust', whirl: 'Whirl', surge: 'Surge', prism: 'Prism', eclipse: 'Eclipse' };
// Element sigils, each in a 100x100 box
function sigil(e, fill) {
  var s = {
    ember: '<path d="M52 4C60 26 86 38 82 66 79 86 65 96 50 96 32 96 18 84 18 65 18 50 28 42 32 28 40 34 43 40 43 47 52 36 55 22 52 4Z"/>',
    tide: '<path d="M4 40Q20 14 38 30T72 30Q84 20 96 30V50Q84 40 72 50T38 50Q20 34 4 60ZM4 74Q20 48 38 64T72 64Q84 54 96 64V84Q84 74 72 84T38 84Q20 68 4 94Z"/>',
    bloom: [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="50" cy="25" rx="15" ry="22" transform="rotate(' + a + ' 50 50)"/>'; }).join(''),
    dusk: '<path d="M64 6A45 45 0 1 0 94 68 37 37 0 0 1 64 6Z"/><path d="M76 22l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/>'
  }[e];
  return '<g fill="' + fill + '">' + s + '</g>';
}
function sigilSVG(e, fill) { return '<svg viewBox="0 0 100 100">' + sigil(e, fill || COLORS[e]) + '</svg>'; }
function strokes(d, c, w) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + (w || 9) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
var SHAPE = 'M14 2H86L98 14V126L86 138H14L2 126V14Z'; // clipped-corner tile
var clipN = 0;
function wrap(bg, inner) {
  var id = 'c' + (clipN++);
  return '<svg viewBox="0 0 100 140"><defs><clipPath id="' + id + '"><path d="' + SHAPE + '"/></clipPath></defs><g clip-path="url(#' + id + ')"><rect width="100" height="140" fill="' + bg + '"/>' + inner + '</g><path d="' + SHAPE + '" fill="none" stroke="#12142a" stroke-width="3"/></svg>';
}
function glyph(k, c) {
  if (k === 'gust') return strokes('M12 38H60Q76 38 76 25T60 14M12 56H82M12 74H52Q66 74 66 86T52 96', c);
  if (k === 'whirl') return strokes('M52 54Q44 48 52 42 66 38 68 54 68 74 48 74 26 72 28 48 32 20 58 22 88 26 86 60', c);
  if (k === 'surge') return strokes('M16 60L50 28 84 60M16 88L50 56 84 88', c, 12);
  return '';
}
function cardSVG(c, chosen) {
  var label = function (t, col) { return '<text x="11" y="23" font-family="sans-serif" font-size="15" font-weight="700" fill="' + col + '">' + t + '</text>'; };
  if (c.k === 'prism') {
    var bands = ['ember', 'tide', 'bloom', 'dusk'].map(function (e, i) { return '<path d="M50 74L100 ' + (44 + i * 20) + 'V' + (64 + i * 20) + 'Z" fill="' + COLORS[e] + '"/>'; }).join('');
    return wrap('#f3ead9', (chosen ? '<rect y="106" width="100" height="34" fill="' + COLORS[chosen] + '"/>' : '') + '<path d="M0 90L44 76" stroke="#171a2b" stroke-width="4"/>' + bands + '<path d="M48 42L76 98H20Z" fill="#171a2b"/>' + label('Prism', '#171a2b'));
  }
  if (c.k === 'eclipse') return wrap('#171a2b', (chosen ? '<rect y="106" width="100" height="34" fill="' + COLORS[chosen] + '"/>' : '') + '<circle cx="50" cy="74" r="36" fill="#ffd479"/><circle cx="55" cy="71" r="32" fill="#171a2b"/><text x="55" y="86" text-anchor="middle" font-family="serif" font-size="42" font-weight="700" fill="#f3ead9">3</text>' + label('Eclipse', '#f3ead9'));
  var col = COLORS[c.e], deep = DEEP[c.e];
  var hill = '<path d="M0 92Q28 70 56 88T100 80V140H0Z" fill="' + deep + '"/>';
  if (c.k === 'num') return wrap(col, hill + '<g transform="translate(42 84) scale(.5)">' + sigil(c.e, col) + '</g><text x="11" y="64" font-family="serif" font-size="68" font-weight="700" fill="#171a2b">' + c.n + '</text>');
  return wrap(deep, '<path d="M0 0H100V30H0Z" fill="' + col + '"/><g transform="translate(16 36) scale(.68)">' + glyph(c.k, col) + '</g><g transform="translate(9 108) scale(.23)">' + sigil(c.e, col) + '</g>' + (c.k === 'surge' ? '<text x="88" y="131" text-anchor="end" font-family="serif" font-size="32" font-weight="700" fill="#f3ead9">2</text>' : '') + label(NAMES[c.k], '#171a2b'));
}
function backSVG() {
  return wrap('#3a4066', '<path d="M0 84Q25 64 50 84T100 84V140H0Z" fill="#2fc6b5"/><path d="M0 104Q25 84 50 104T100 104V140H0Z" fill="#0c4a52"/><circle cx="50" cy="48" r="20" fill="#ff8a3d"/>');
}
