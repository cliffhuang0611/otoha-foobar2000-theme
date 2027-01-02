'use strict';
// Chinese and Japanese input in the painted text fields. An IME sends: start, unconfirmed text (update),
// then end and the confirmed characters (on_char), in either order depending on the IME.
const test = require('node:test'), assert = require('node:assert'), { Host } = require('./host');

function world(where, modern = true) {
  const h = new Host();
  h.library = [['\u591c\u660e\u3051', '\u6625\u91ce'], ['\u591c\u306b\u99c6\u3051\u308b', 'YOASOBI'], ['Glow', 'Vaundy']].map(([t, a], i) => h.track(i + '.flac', { TITLE: t, ARTIST: a, ALBUM: 'A' + i, DATE: '2024' }));
  h.add('Mix', h.library.slice()); h.add('Other', []); h.load();
  h.sent = []; if (modern) h.ctx.window.SetImePosition = (x, y) => { assert.ok(Number.isInteger(x) && Number.isInteger(y)); h.sent.push([x, y]); };
  h.settle();
  if (where === 'search') h.press(76, 'ctrl');
  if (where === 'filter' || where === 'rename') { h.click(h.get('HB_PL').find(r => r.i === 0)); h.settle(); }
  if (where === 'filter') h.press(70, 'ctrl');
  if (where === 'rename') h.call('startRename', 0);
  if (where === 'playorder') { h.play(0, 0); h.settle(); h.call('openQueueFind'); }
  h.settle();
  h.compose = (...steps) => { h.call('on_ime_start'); for (const s of steps) { h.call('on_ime_update', s, s.length); h.paint(); } };
  h.commit = (s, charsFirst) => { if (charsFirst) h.type(s); h.call('on_ime_end'); if (!charsFirst) h.type(s); h.paint(); };
  h.type = s => { for (let i = 0; i < s.length; i++) h.call('on_char', s.charCodeAt(i)); };
  h.text = () => where === 'rename' ? h.get('renameEdit.text') : h.call('editText');
  h.boxText = () => h.texts.join('|');
  return h;
}
const FIELDS = ['search', 'filter', 'rename', 'playorder'];

for (const f of FIELDS) for (const charsFirst of [false, true]) test(`${f}: Japanese romaji conversion inserts only the confirmed text (${charsFirst ? 'characters, end' : 'end, characters'})`, () => {
  const h = world(f), before = h.text();
  h.compose('\uff59', '\u3088', '\u3088\uff52', '\u3088\u308b', '\u591c');
  assert.equal(h.text(), before, 'nothing is inserted while composing'); assert.ok(h.boxText().includes('\u591c'), 'the composition is painted');
  h.commit('\u591c', charsFirst); assert.equal(h.text(), '\u591c');   // Rename starts with the name selected, so it is replaced
  h.compose('\u660e'); assert.ok(h.boxText().includes('\u591c\u660e')); h.commit('\u660e', charsFirst); assert.equal(h.text(), '\u591c\u660e');
});
for (const f of FIELDS) test(`${f}: Bopomofo symbols are painted, then replaced by the chosen character`, () => {
  const h = world(f); h.compose('\u3107', '\u3107\u3127', '\u3107\u3127\u02cb', '\u591c');
  h.commit('\u591c'); assert.equal(h.text(), '\u591c'); assert.ok(!h.boxText().includes('\u3107'));
});
for (const f of FIELDS) test(`${f}: cancelling a composition restores the field, selection included`, () => {
  const h = world(f); if (f !== 'rename') h.type('Glow'); if (f !== 'rename') h.press(65, 'ctrl');
  const before = h.text(), sel = f === 'rename' ? '[renameEdit.cursor,renameEdit.anchor].join()' : '[searchCursor,searchAnchor].join()', was = h.get(sel);
  h.compose('\u3088', '\u3088\u308b', ''); h.call('on_ime_end'); h.paint();
  assert.equal(h.text(), before); assert.equal(h.get(sel), was); assert.ok(h.boxText().includes(before));
});
for (const f of FIELDS) test(`${f}: the candidate list position is inside the field, still while composing, and follows the caret`, () => {
  const h = world(f); h.sent = []; h.call('on_ime_start'); assert.equal(h.sent.length, 1, 'sent before anything is typed');
  const b = f === 'rename' ? h.get('RENAME_HB.input') : (r => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h }))(h.call('editBoxRect'));
  h.compose('\u3088'); const first = h.sent.at(-1); h.compose('\u3088\u308b\u306b'); assert.deepEqual(h.sent.at(-1), first);
  assert.ok(first[0] >= b.x0 && first[0] <= b.x1 && first[1] > (b.y0 + b.y1) / 2 && first[1] <= b.y1, `${first} in ${JSON.stringify(b)}`);
  h.commit('\u591c\u306b'); assert.ok(h.sent.at(-1)[0] > first[0], 'moves after the confirmed text');
  h.compose('\u3042'.repeat(200)); const far = h.sent.at(-1); assert.ok(far[0] >= b.x0 && far[0] <= b.x1, 'a long composition stays in the field');
});
for (const f of FIELDS) test(`${f}: keys belong to the IME while composing, and to the field again afterwards`, () => {
  const h = world(f); h.compose('\u3088'); for (const k of [8, 13, 27, 32, 37, 38, 39, 40, 46, 229]) h.press(k);
  assert.ok(h.get('activeTextField()') !== null, 'still open'); assert.ok(h.get('imeComposing()'));
  h.commit('\u591c\u660e'); h.press(37); h.press(8); assert.equal(h.text(), '\u660e');
  h.press(27); assert.equal(h.get('activeTextField()'), null, 'Escape closes the field');
});
test('confirming part of a phrase while the rest is still composing', () => {
  const h = world('search'); h.compose('\u3088\u308b\u306b'); h.type('\u591c'); h.call('on_ime_update', '\u306b', 1); h.paint();
  assert.equal(h.text(), '\u591c'); assert.ok(h.boxText().includes('\u591c\u306b')); h.commit('\u306b'); assert.equal(h.text(), '\u591c\u306b');
});
test('composing in the middle of existing text', () => {
  const h = world('search'); h.type('ab'); h.press(37); h.compose('\u3042'); assert.ok(h.boxText().includes('a\u3042b')); h.commit('\u4e9c'); assert.equal(h.text(), 'a\u4e9cb'); assert.equal(h.get('searchCursor'), 2);
});
test('search and filter results change on confirmation, not on every unconfirmed letter', () => {
  const h = world('filter'); h.type('\u591c'); h.paint(); assert.equal(h.get('HB_TR').length, 2);
  h.compose('\u3042'); assert.equal(h.get('HB_TR').length, 2); h.commit('\u660e'); h.settle(); assert.equal(h.get('HB_TR').length, 1);
});
test('text confirmed while Ctrl is held is kept; Ctrl shortcuts still type nothing', () => {
  const h = world('search'); h.compose('\u3088'); h.keys.add(0x11); h.call('on_ime_end'); h.type('\u591c'); assert.equal(h.text(), '\u591c'); h.tick(1000); h.type('x'); h.keys.clear(); assert.equal(h.text(), '\u591c');
});
test('text confirmed after its field closed goes nowhere', () => {
  const h = world('search'); h.call('startRename', 0); h.paint(); h.compose('\u3088'); h.call('cancelRename'); h.paint(); assert.ok(!h.boxText().includes('\u3088'));
  h.commit('\u591c'); assert.equal(h.get('searchQuery'), ''); h.tick(1000); h.type('a'); assert.equal(h.get('searchQuery'), 'a');
});
test('Save in the rename dialog keeps unconfirmed text', () => {
  const h = world('rename'); h.compose('\u591c'); h.click(h.get('RENAME_HB.save')); h.commit('\u591c'); assert.equal(h.playlists[0].name, '\u591c');
});
test('losing focus drops the preview and does not lock the keyboard', () => {
  const h = world('search'); h.type('ab'); h.compose('\u3042'); h.call('on_focus', false); h.paint(); assert.ok(!h.boxText().includes('\u3042')); h.call('on_focus', true); h.press(8); assert.equal(h.text(), 'a');
});
test('clicking inside the box while composing does not move the caret', () => {
  const h = world('search'); h.type('abc'); h.compose('\u3042'); const r = h.call('searchBoxRect'); h.click([r.x + 50, r.y + 20]); assert.equal(h.get('searchCursor'), 3); h.commit('\u4e9c'); assert.equal(h.text(), 'abc\u4e9c');
});
test('composing with no text field open is harmless, and fullscreen does not type into a hidden Search', () => {
  const h = world('home'); h.compose('\u3042'); h.commit('\u4e9c'); assert.equal(h.get('searchQuery'), '');
  h.press(76, 'ctrl'); h.get('fsMode=true'); h.type('x'); assert.equal(h.get('searchQuery'), '');
});
for (const f of FIELDS) test(`${f}: older JSplitter without IME support still takes confirmed text`, () => {
  const h = world(f, false); h.type('\u591c\u660e\u3051'); h.paint(); assert.equal(h.text(), '\u591c\u660e\u3051'); assert.ok(h.boxText().includes('\u591c\u660e\u3051'));
});

const GLYPHS = { 'rare kanji': '\u{20bb7}', emoji: '\u{1f3b5}', 'emoji with skin tone': '\u{1f44d}\u{1f3fd}', family: '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}', flag: '\u{1f1ef}\u{1f1f5}', 'kanji variant': '\u8fbb\u{e0100}', keycap: '1\ufe0f\u20e3', 'separate dakuten': '\u304b\u3099' };
for (const f of FIELDS) for (const [name, g] of Object.entries(GLYPHS)) test(`${f}: ${name} is one character`, () => {
  const h = world(f); h.type('a' + g + 'b'); h.paint(); assert.equal(h.text(), 'a' + g + 'b');
  const cur = f === 'rename' ? 'renameEdit.cursor' : 'searchCursor', end = 1 + g.length;
  h.press(37); assert.equal(h.get(cur), end); h.press(37); assert.equal(h.get(cur), 1); h.press(39); assert.equal(h.get(cur), end);
  h.press(8); assert.equal(h.text(), 'ab'); h.type(g); h.press(37); h.press(46); assert.equal(h.text(), 'ab');
  h.type(g); h.paint(); const hit = f === 'rename' ? 'renameHitCursor' : 'searchHitCursor', x = h.get(f === 'rename' ? 'renameEdit.hit.x' : f === 'playorder' ? 'queueFindHit.x' : 'searchTextHit.x');
  for (let i = 0; i < 200; i++) assert.ok([0, 1, end, end + 1].includes(h.call(hit, x + i)), 'a click lands between characters');
});
