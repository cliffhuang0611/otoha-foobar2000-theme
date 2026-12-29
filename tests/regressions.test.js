'use strict';
// The bugs fixed in 1.3.1. All but the "later outside edits" guard fail against 1.3.0.
const test = require('node:test'), assert = require('node:assert'), { Host } = require('./host');
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);
const setup = (o, lists) => { const h = new Host(o); for (const [n, t] of Object.entries(lists)) h.add(n, t.split(',').map(x => h.track(x))); h.props['Playback: shuffle'] = 'false'; return h.load(); };

for (const asyncCallbacks of [false, true]) {
  const how = asyncCallbacks ? 'late callbacks' : 'immediate callbacks';
  const reordered = () => {
    const h = setup({ asyncCallbacks }, { Junk: 'J1,J2,J3', Mix: 'M1,M2,M3', Later: 'L1,L2,L3' });
    h.call('playPlaylistItem', 1, 0); h.tick(300);
    const e = h.call('playOrderEntries'); h.call('installPlayOrder', [e[0], e[2], e[1]], 0); h.tick(300);
    assert.equal(h.playOrder(), 'M1*,M3,M2'); return h;
  };
  test(`deleting another playlist keeps Play order (${how})`, () => {
    const h = reordered(); h.call('doDeletePlaylist', 0); assert.equal(h.playOrder(), 'M1*,M3,M2');
    h.tick(500); assert.equal(h.playOrder(), 'M1*,M3,M2');
    h.endTrack(); assert.equal(h.now.tags.TITLE, 'M3'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'M2');
  });
  test(`deleting or moving playlists outside Otoha keeps Play order (${how})`, () => {
    let h = reordered(); h.removePlaylist(0); h.tick(500); assert.equal(h.playOrder(), 'M1*,M3,M2');
    h = reordered(); h.movePlaylist(0, 4); h.tick(500); assert.equal(h.playOrder(), 'M1*,M3,M2');
    h.endTrack(); assert.equal(h.now.tags.TITLE, 'M3');
  });
  test(`page history follows playlists after a deletion (${how})`, () => {
    const h = setup({ asyncCallbacks }, { A: 'a', B: 'b', C: 'c' });
    const show = i => { h.active = i; h.get("view='playlist'"); h.settle(); };
    h.settle(); show(0); show(2); h.get("view='home'"); h.settle();
    h.call('doDeletePlaylist', 0); h.tick(100); h.settle();
    h.call('navTravel', -1); h.tick(); assert.equal(h.playlists[h.active].name, 'C');
    h.settle(); h.call('navTravel', -1); h.tick(); assert.equal(h.get('view'), 'home', 'the deleted page is skipped');
  });
}
test('playlist index map: removal, move, insert, rename, append', () => {
  const h = setup({}, { A: 'a' }), m = (a, b) => { const f = h.call('playlistIndexMap', a.split(''), b.split('')); return f && a.split('').map((_, i) => f(i)); };
  eq(m('abcd', 'acd'), [0, -1, 1, 2]); eq(m('abcd', 'bcda'), [3, 0, 1, 2]); eq(m('abc', 'axbc'), [0, 2, 3]); eq(m('abcd', 'ad'), [0, -1, -1, 1]);
  assert.equal(m('abc', 'axc'), null); assert.equal(m('abc', 'abcd'), null); assert.equal(m('abc', 'abc'), null);
});

const lyric = () => { const h = setup({}, { P: 's.flac,g.flac' }); h.play(0, 0); return [h, h.playlists[0].items[0]]; };
const edit = (h, t, a, text) => JSON.parse(h.call('lyricsEditorAction', t, a, text, true));
for (const kind of ['lrc', 'metadata', 'txt']) test(`the editor reopens with what was just saved (${kind})`, () => {
  const [h, t] = lyric(); edit(h, t, 'preview', '[00:01.00]old'); assert.ok(edit(h, t, kind, '[00:01.00]corrected').ok);
  assert.equal(h.call('currentLyricsText', t), '[00:01.00]corrected'); assert.equal(h.get('lyrics.lines[0].text'), 'corrected');
});
test('later outside edits are picked up once a save has landed', () => {
  const [h, t] = lyric(); edit(h, t, 'preview', '[00:01.00]old'); edit(h, t, 'lrc', '[00:01.00]mine');
  h.files['C:\\Music\\s.lrc'] = '[00:01.00]edited elsewhere'; h.get('lyricsFor=null'); h.call('loadLyrics'); assert.equal(h.get('lyrics.lines[0].text'), 'edited elsewhere');
  edit(h, t, 'metadata', '[00:01.00]tagged'); h.call('on_metadb_changed', h.list([t]), false); t.tags.SYNCEDLYRICS = '[00:01.00]retagged';
  h.call('on_metadb_changed', h.list([t]), false); h.call('loadLyrics'); assert.equal(h.get('lyrics.lines[0].text'), 'retagged');
});
test('the editor opens the same lyrics the panel shows', () => {
  const [h, t] = lyric(); t.tags.LYRICS = 'plain tag'; h.files['C:\\Music\\s.lrc'] = '[00:01.00]timed file'; h.get('lyricsFor=null'); h.call('loadLyrics');
  assert.equal(h.get('lyrics.lines[0].text'), 'timed file'); assert.equal(h.call('currentLyricsText', t), '[00:01.00]timed file');
});
test('an applied preview survives a track change over local lyrics', () => {
  const [h, t] = lyric(); h.files['C:\\Music\\s.txt'] = 'local'; edit(h, t, 'preview', '[00:01.00]preview');
  h.play(0, 1); h.call('loadLyrics'); h.play(0, 0); h.call('loadLyrics'); assert.equal(h.get('lyrics.lines[0].text'), 'preview');
});
test('LRC offset: + is sooner, wherever the tag sits', () => {
  const h = setup({}, { P: 'a' }), t = s => h.call('parseLyrics', s).lines.map(l => l.t);
  eq(t('[offset:+1000]\n[00:10.00]x'), [9]); eq(t('[00:10.00]x\n[offset:-500]'), [10.5]); eq(t('[offset:5000]\n[00:01.00]x'), [0]);
});

const cue = () => { const h = new Host(); h.add('CUE', [1, 2, 3, 4].map(i => h.track('album.flac', { TITLE: 'T' + i, ALBUM: i < 3 ? 'One' : 'Two' }, i))); return h; };
test('CUE tracks: shuffle keeps every track exactly once', () => {
  const h = cue().load(); h.call('playPlaylistItem', 0, 2); const names = h.names(h.find('__otoha_shuffle__')).split(',');
  assert.equal(names[0], 'T3'); eq(names.sort(), ['T1', 'T2', 'T3', 'T4']);
});
test('CUE tracks: removing the playing track advances once', () => {
  const h = cue(); h.props['Playback: shuffle'] = 'false'; h.load(); h.play(0, 0); h.call('removeTrackFromPl', 0, 0); h.tick(500);
  assert.equal(h.now.tags.TITLE, 'T2'); assert.equal(h.names(0), 'T2,T3,T4');
});
test('CUE tracks: own titles, own album art, one highlighted row', () => {
  const h = cue(); h.library = h.playlists[0].items; h.load(); h.play(0, 1); const it = h.playlists[0].items;
  eq(it.map(t => h.call('qRowMeta', t).t), ['T1', 'T2', 'T3', 'T4']); assert.notEqual(h.call('albKey', it[0]), h.call('albKey', it[3]));
  eq(it.map(t => h.call('sameHandle', t, h.now)), [false, true, false, false]);
});

test('Escape leaves fullscreen, prompts and dropdowns', () => {
  const h = setup({}, { P: 'a,b' }); h.call('enterFullscreen'); h.call('setFsView', 'viz'); h.get('vizMenuOpen=true');
  h.press(27); assert.equal(h.get('vizMenuOpen'), false); assert.equal(h.get('fsMode'), true); h.press(27); assert.equal(h.get('fsMode'), false);
  h.get('rgPrompt={n:1,total:1}'); h.press(27); assert.equal(h.get('rgPrompt'), null); assert.equal(h.rg, 0);
  h.get("dupPrompt={pl:0,name:'P',idx:[1],rows:[]}"); h.press(27); assert.equal(h.get('dupPrompt'), null); assert.equal(h.names(0), 'a,b');
  for (const v of ['sgMenuOpen', 'plSortMenuOpen']) { h.get(v + '=true'); h.press(27); assert.equal(h.get(v), false); }
});
test('spellings that differ only in case are one artist everywhere', () => {
  const h = new Host(); h.library = [['ABBA', 'A'], ['Abba', 'B'], ['ABBA', 'C'], ['abba', 'a'], ['constructor', 'constructor']].map(([a, l], i) => h.track('t' + i, { ARTIST: a, ALBUM: l })); h.load();
  for (const g of ['artist', 'both']) { h.call('setSongsGroup', g); h.call('buildSongsRows'); eq(h.get("songsRows.filter(function(r){return r.k==='g1';}).map(function(r){return r.count;})"), [4, 1]); }
  eq(h.call('getArtistList').map(a => a.name), ['ABBA', 'constructor']); h.call('loadArtist', 'Abba');
  eq(h.get('artistAlbums').map(a => a.tracks.length), [2, 1, 1]); h.call('loadArtist', 'constructor'); assert.equal(h.get('artistAlbums').length, 1);
});
test('a track change does not re-read the whole Play order', () => {
  const h = new Host(); h.props['Playback: shuffle'] = 'false'; h.add('Big', Array.from({ length: 5000 }, (_, i) => h.track('t' + i))); h.load();
  h.play(0, 0); h.play(0, 1); h.reads = 0; h.play(0, 2); assert.ok(h.reads < 100, h.reads + ' reads');
  h.ctx.plman.InsertPlaylistItems(0, 5000, h.list([h.track('new')])); h.play(0, 3); assert.equal(h.names(h.find('__otoha_stopped__')).split(',').pop(), 'new', 'edits still reach the saved copy');
});
test('queueing tracks keeps the selection in the open playlist', () => {
  const h = setup({}, { P: 'a,b,c' }); h.get("view='playlist'"); h.settle(); h.play(0, 0); h.press(65, 'ctrl'); assert.equal(h.get('trackSel.count'), 3);
  h.press(13, 'shift'); h.tick(300); assert.equal(h.get('trackSel.count'), 3);
});
test('shuffle off, then deleting the source playlist, leaves no stray track', () => {
  const h = setup({}, { X: 'x', P: 'a,b,c,d,e' }); h.get('pbShuffle=true'); h.call('playPlaylistItem', 1, 0); h.call('toggleShuffle'); assert.equal(h.queue.length, 1);
  h.call('doDeletePlaylist', 1); h.tick(300); assert.equal(h.queue.length, 0); const next = h.playOrder().split(',')[1]; h.endTrack(); assert.equal(h.now.tags.TITLE, next);
});
test('Play order, Stop, shuffle and artist queueing work with no active playlist', () => {
  const h = setup({}, { P: 'a,b,c', Open: 'x' }); h.play(0, 0); h.active = 1; h.call('doDeletePlaylist', 1); assert.equal(h.active, -1);
  const e = h.call('playOrderEntries'); h.call('installPlayOrder', [e[0], e[2], e[1]], 0); h.tick(300); assert.equal(h.playOrder(), 'a*,c,b');
  h.active = -1; h.call('enqueueArtistHandles', [h.track('q')]); h.tick(300); assert.equal(h.playOrder(), 'a*,q,c,b');
  h.active = -1; h.call('toggleShuffle'); h.active = -1; h.call('stopPlaybackRetainingQueue'); assert.equal(h.playing, false); h.active = -1; h.call('playOrPauseRetainingQueue'); assert.equal(h.playing, true);
});
test('theme scripts are plain ASCII', () => {   // JSplitter reads them as ANSI, so anything else is garbled
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', 'theme', 'otoha');
  for (const f of fs.readdirSync(root, { recursive: true })) if (f.endsWith('.js')) assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'latin1'), /[^\x00-\x7f]/, f);
});
