'use strict';
// Searching inside Play order, and Play next, which moves tracks instead of copying them.
const test = require('node:test'), assert = require('node:assert'), { Host } = require('./host');
function world(o = {}) {
  const h = new Host(o);
  const t = [['One', 'Toe'], ['Two', 'Toe'], ['Three', 'Vaundy'], ['Four', 'Vaundy'], ['Five', 'Aimer'], ['Six', 'Aimer'], ['New', 'Zed']].map(([a, b], i) => h.track(i + '.flac', { TITLE: a, ARTIST: b, ALBUM: 'Album ' + b }));
  h.library = t; h.add('Mix', t.slice(0, 6)); h.add('Lib', t.slice()); h.load();
  if (!o.idle) h.play(0, 1); h.settle();
  h.open = i => { h.active = i; h.get("view='playlist'"); h.settle(); };
  h.q = s => h.get('HB_Q').find(r => r.handle.tags.TITLE === s); h.rows = () => h.get('HB_Q').map(r => r.handle.tags.TITLE).join(',');
  h.main = s => h.get('HB_TR').find(r => h.call('trackHandle', r).tags.TITLE === s);
  h.seek = s => { h.click(h.q('Two')); h.press(70, 'ctrl'); h.type(s); h.paint(); };
  h.playNext = (s, where = h.q) => { h.settle(); h.rclick(where(s)); h.menu('playnext'); h.tick(300); h.settle(); };
  return h;
}
const START = 'One,Two*,Three,Four,Five,Six';

test('Ctrl+F searches Play order only when the queue has focus', () => {
  const h = world(); h.open(0); h.click(h.q('Four')); h.press(70, 'ctrl'); h.paint(); assert.ok(h.get('queueFindFocused()')); assert.ok(!h.get('filterOpen')); assert.ok(h.shows('Search play order'));
  h.type('vaundy'); h.paint(); assert.equal(h.rows(), 'Three,Four'); assert.ok(h.shows('2 of 6')); assert.equal(h.playOrder(), START);
  h.click(h.main('One')); h.press(70, 'ctrl'); h.paint(); assert.ok(h.get('inlineFilterActive()')); assert.ok(!h.get('queueFindFocused()'));
});
test('the icon opens the box; X and Escape restore the full order', () => {
  const h = world(); h.click(h.get('HB_QUEUE_FIND')); h.type('six'); h.paint(); assert.equal(h.rows(), 'Six'); assert.equal(h.get('HB_QUEUE_FIND'), null);
  h.click(h.get('HB_QUEUE_FIND_CLOSE')); assert.equal(h.rows(), 'One,Two,Three,Four,Five,Six'); h.seek('zzz'); assert.ok(h.shows('No matches in Play order')); h.press(27); h.paint(); assert.equal(h.get('HB_Q').length, 6);
});
test('double-clicking X does not play the track that moves under the pointer', () => {
  const h = world(); h.seek('six'); const x = h.at(h.get('HB_QUEUE_FIND_CLOSE')); h.click(x); h.call('on_mouse_lbtn_dblclk', ...x, 0); h.call('on_mouse_lbtn_up', ...x, 0); assert.equal(h.now.tags.TITLE, 'Two');
});
test('Enter only finishes the search', () => {
  const h = world(); h.open(0); h.click(h.main('Five')); h.seek('four'); h.press(13); h.paint(); assert.equal(h.rows(), 'Four'); assert.ok(!h.get('queueFindFocused()')); h.press(13);
  assert.equal(h.playOrder(), START); assert.equal(h.now.tags.TITLE, 'Two'); h.press(27); assert.ok(!h.get('queueFindOpen'));
});
test('the Enter that confirms an IME word does not finish the search', () => {
  const h = world(); h.seek(''); h.call('on_ime_start'); h.call('on_ime_update', '\u591c', 1); h.call('on_ime_end'); h.type('\u591c'); h.press(13); assert.ok(h.get('queueFindFocused()')); h.tick(1000); h.press(13); assert.ok(!h.get('queueFindFocused()'));
});
test('editing keys stay in the box: Delete and Ctrl+V never change tracks', () => {
  const h = world(); h.open(0); h.press(65, 'ctrl'); h.seek('fo'); h.press(36); h.press(46); assert.equal(h.get('queueFindQuery'), 'o'); h.textClip = 'f'; h.clip = h.library.slice(); h.press(36); h.press(86, 'ctrl'); assert.equal(h.get('queueFindQuery'), 'fo');
  assert.equal(h.get('confirmDel'), null); assert.equal(h.playOrder(), START); assert.equal(h.names(0), 'One,Two,Three,Four,Five,Six');
});
test('two boxes keep separate text, and clicking moves the caret between them', () => {
  const h = world(); h.open(0); h.press(70, 'ctrl'); h.type('on'); h.seek('six'); assert.equal(h.get('filterQuery'), 'on'); assert.ok(h.shows('on') && h.shows('six'));
  const r = h.call('searchBoxRect'); h.click([r.x + 200, r.y + 20]); h.type('e'); assert.equal(h.get('filterQuery'), 'one'); assert.equal(h.get('queueFindQuery'), 'six'); h.click(h.get('({x0:queueFindBar.x+40,y0:queueFindBar.y,x1:queueFindBar.x+100,y1:queueFindBar.y+36})')); h.press(35); h.type('x'); assert.equal(h.get('queueFindQuery'), 'sixx');
});
test('Play next moves a found track, clears the search for the next one, and the latest pick goes first', () => {
  const h = world(); h.seek('five'); h.playNext('Five'); assert.equal(h.playOrder(), 'One,Two*,Five,Three,Four,Six'); assert.ok(h.get('queueFindFocused()')); assert.equal(h.get('queueFindQuery'), ''); assert.equal(h.get('HB_Q').length, 6, 'the full order is back');
  h.type('six'); h.paint(); assert.equal(h.rows(), 'Six'); h.playNext('Six'); assert.equal(h.playOrder(), 'One,Two*,Six,Five,Three,Four');
  assert.equal(h.now.tags.TITLE, 'Two'); assert.equal(h.names(0), 'One,Two,Three,Four,Five,Six', 'the playlist is untouched');
  for (const t of ['Six', 'Five', 'Three', 'Four']) { h.endTrack(); assert.equal(h.now.tags.TITLE, t); }
});
test('Play next moves an already played track, and several tracks together', () => {
  const h = world(); h.playNext('One'); assert.equal(h.playOrder(), 'Two*,One,Three,Four,Five,Six'); h.click(h.q('Four')); h.click(h.q('Six'), 'ctrl'); h.playNext('Six'); assert.equal(h.playOrder(), 'Two*,Four,Six,One,Three,Five'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Four');
});
test('Play next from a playlist moves what is there and adds only what is not', () => {
  const h = world(); h.open(1); h.playNext('Five', h.main); assert.equal(h.playOrder(), 'One,Two*,Five,Three,Four,Six'); h.playNext('New', h.main); assert.equal(h.playOrder(), 'One,Two*,New,Five,Three,Four,Six'); h.playNext('New', h.main); assert.equal(h.playOrder(), 'One,Two*,New,Five,Three,Four,Six');
  assert.equal(h.names(1), 'One,Two,Three,Four,Five,Six,New'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'New');
  h.rclick(h.main('New')); assert.ok(h.get('CTX_HB').find(r => r.act === 'playnext').disabled, 'the playing track cannot follow itself');
});
test('with two copies, the clicked one moves; from a playlist, the nearest upcoming one', () => {
  const h = world(); h.call('insertQueueTracks', [h.library[2]], 6); assert.equal(h.playOrder(), START + ',Three'); h.settle(); h.rclick(h.get('HB_Q')[6]); h.menu('playnext'); assert.equal(h.playOrder(), 'One,Two*,Three,Three,Four,Five,Six');
  const g = world(); g.call('insertQueueTracks', [g.library[4]], 0); g.open(1); g.playNext('Five', g.main); assert.equal(g.playOrder(), 'Five,One,Two*,Five,Three,Four,Six');
});
test('Play next after Stop, after Clear upcoming, and with nothing loaded', () => {
  const h = world(); h.click(h.get('HB_CTRL').find(c => c.act === 'stop')); h.settle(); h.playNext('Six'); assert.equal(h.playOrder(), 'One,Two*,Six,Three,Four,Five'); assert.ok(!h.playing); h.call('doCtrl', 'play'); assert.equal(h.now.tags.TITLE, 'Two'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Six');
  const c = world(); c.call('clearManualQueue'); c.open(1); c.playNext('New', c.main); c.endTrack(); assert.equal(c.now && c.now.tags.TITLE, 'New');
  const n = world({ idle: true }); n.open(1); n.playNext('New', n.main); n.call('doCtrl', 'play'); assert.equal(n.now.tags.TITLE, 'New');
});
test('hidden rows are safe: range selection, Delete and dragging', () => {
  const h = world(); h.seek('e'); assert.equal(h.rows(), 'One,Two,Three,Five,Six'); h.type('\u0008'); h.press(65, 'ctrl'); h.type('aimer'); h.paint(); h.press(65, 'ctrl'); h.type('i'); h.paint(); assert.equal(h.rows(), 'Five,Six');
  h.press(65, 'ctrl'); h.type('o'); h.paint(); const shown = h.rows(); assert.equal(shown, 'One,Two,Four'); h.click(h.q('Two')); h.click(h.q('Four'), 'shift'); h.press(46); h.paint(); assert.equal(h.playOrder(), 'One,Two*,Three,Five,Six'); h.press(46); assert.equal(h.playOrder(), 'One,Two*,Three,Five,Six', 'the next Delete never takes a hidden row');
  const d = world(); d.seek('o'); d.drag(d.q('Four'), d.q('One')); assert.equal(d.playOrder(), START);
});
test('closing the search shows the current track with the next one below it', () => {
  const h = new Host(); h.library = Array.from({ length: 300 }, (_, i) => h.track(i + '.flac', { TITLE: 'Song ' + i })); h.add('Long', h.library); h.load(); h.play(0, 150); h.settle();
  h.click(h.get('HB_QUEUE_FIND')); h.type('song 290'); h.paint(); h.rclick(h.get('HB_Q')[0]); h.menu('playnext'); h.settle();
  const around = () => h.get('HB_Q').slice(0, 4).map(r => r.handle.tags.TITLE).join(); assert.equal(around(), 'Song 149,Song 150,Song 290,Song 151', 'Play next already shows it'); h.press(27); h.paint();
  assert.equal(h.get('HB_Q').slice(0, 4).map(r => r.handle.tags.TITLE).join(), 'Song 149,Song 150,Song 290,Song 151'); assert.equal(h.call('playOrderEntries').length, 300);
});
test('results stay put when the track changes while searching', () => {
  const h = world(); h.seek('aimer'); h.endTrack(); h.settle(); assert.equal(h.rows(), 'Five,Six'); assert.equal(h.playOrder(), 'One,Two,Three*,Four,Five,Six');
});
test('double-clicking a result plays it and clears the search; removing one keeps the results', () => {
  const h = world(); h.seek('aimer'); h.dbl(h.q('Six')); h.settle(); assert.equal(h.now.tags.TITLE, 'Six'); assert.equal(h.playOrder(), 'One,Two,Three,Four,Five,Six*'); assert.equal(h.get('queueFindQuery'), ''); assert.ok(h.get('queueFindOpen'));
  const r = world(); r.seek('aimer'); r.rclick(r.q('Five')); r.menu('queueremove'); r.paint(); assert.equal(r.rows(), 'Six'); assert.equal(r.get('queueFindQuery'), 'aimer');
});
