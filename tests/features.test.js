'use strict';
// Every documented feature, driven through painted hit areas, keys and callbacks where possible.
const test = require('node:test'), assert = require('node:assert'), { Host } = require('./host');
const J = x => JSON.parse(JSON.stringify(x)), eq = (a, b, m) => assert.deepStrictEqual(J(a), b, m);

function world(o = {}) {
  const h = new Host(o);
  h.library = [
    ['Glow', 'Vaundy', 'replica', '1', '2'], ['Fuji', 'Vaundy', 'replica', '2', '1'], ['Dawn', 'Vaundy', 'replica', '1', '1'], ['Strobo', 'Vaundy', 'strobo', '', '1'],
    ['Bloom', 'Aimer', 'Walpurgis', '', '1'], ['Cloud', 'Aimer', 'Walpurgis', '', '2'], ['夜明け', '春野', '季節', '', '1'], ['Alpha', 'Zed', 'Last', '', '1']
  ].map(([t, a, l, d, n]) => h.track(t + '.flac', { TITLE: t, ARTIST: a, ALBUM: l, DISCNUMBER: d, TRACKNUMBER: n, DATE: '2024' }));
  const by = s => s.split(',').map(t => h.library.find(x => x.tags.TITLE === t));
  h.by = by; h.add('Mix', by('Glow,Alpha,Bloom,Cloud,Dawn')); h.add('Other', by('Fuji')); h.add('Empty', []);
  h.props['Playback: shuffle'] = o.shuffle ? 'true' : 'false'; h.load(); h.settle();
  h.open = i => { const r = h.get('HB_PL').find(r => r.i === i); if (r) h.click(r); else { h.active = i; h.get("view='playlist'"); } h.settle(); }; // short windows have no room for the list
  h.row = n => h.get('HB_TR')[n]; h.rowOf = t => h.get('HB_TR').find(r => h.call('trackHandle', r).tags.TITLE === t);
  h.sel = () => h.call('selectedTrackEntries').map(e => e.handle.tags.TITLE).join(',');
  h.q = t => h.get('HB_Q').find(r => r.handle.tags.TITLE === t);
  return h;
}

test('Home: playlists, artists, grid/list toggle is remembered', () => {
  const h = world(); for (const s of ['Your Playlists', 'Mix', 'Artists in your library', 'Vaundy', 'Aimer']) assert.ok(h.shows(s), s);
  assert.ok(!h.texts.some(t => t.includes('__otoha')), 'internal playlists stay hidden');
  h.click(h.get('HB_HOME_VIEW')[1]); assert.equal(h.get('homeViewMode'), 'list'); assert.ok(h.shows('4 songs')); h.load(); assert.equal(h.get('homeViewMode'), 'list');
});
test('clicking cards opens playlists and artists', () => {
  const h = world(); h.click(h.get('HB_CARD').find(c => c.kind === 'pl' && c.id === 1)); assert.equal(h.get('view'), 'playlist'); assert.equal(h.active, 1);
  h.press(36, 'ctrl'); h.settle(); assert.equal(h.get('view'), 'home'); h.click(h.get('HB_CARD').find(c => c.id === 'Vaundy')); assert.equal(h.get('view'), 'artist'); h.settle();
  eq(h.get('artistAlbums')[0].tracks.map(t => t.title), ['Dawn', 'Glow', 'Fuji'], 'disc then track order'); h.click(h.get('HB_ARTBACK')); assert.equal(h.get('view'), 'home');
});
test('playlist sorting is display-only until applied', () => {
  const h = world(); h.open(0); h.click(h.get('HB_PLSORT')); h.click(h.get('PL_SORT_HB').find(r => r.v === 'title')); h.settle();
  const shown = () => h.get('HB_TR').map(r => h.call('trackHandle', r).tags.TITLE).join(',');
  assert.equal(shown(), 'Alpha,Bloom,Cloud,Dawn,Glow'); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Cloud,Dawn');
  h.click(h.get('HB_PLSORTDIR')); h.settle(); assert.equal(shown(), 'Glow,Dawn,Cloud,Bloom,Alpha');
  h.rclick(h.get('HB_PL').find(r => r.i === 0)); h.menu('applysort'); assert.equal(h.names(0), 'Glow,Dawn,Cloud,Bloom,Alpha'); assert.equal(h.get('plSort'), 'none');
});
test('drag reorders playlist tracks, together, and not while sorted', () => {
  const h = world(); h.open(0); const a = h.at(h.row(0)), b = h.row(3); h.drag(a, [a[0], b.y1 - 3]); assert.equal(h.names(0), 'Alpha,Bloom,Cloud,Glow,Dawn'); h.settle();
  h.click(h.rowOf('Cloud')); h.click(h.rowOf('Dawn'), 'ctrl'); assert.equal(h.sel(), 'Cloud,Dawn'); const c = h.at(h.rowOf('Cloud')); h.drag(c, [c[0], h.row(0).y0 + 3]); assert.equal(h.names(0), 'Cloud,Dawn,Alpha,Bloom,Glow');
  h.get("plSort='title'"); h.settle(); const before = h.names(0), p = h.at(h.row(0)); h.drag(p, [p[0], h.row(3).y1 - 3]); assert.equal(h.names(0), before);
});
test('selection: click, ctrl, shift, arrows, all, clear', () => {
  const h = world(); h.open(0); h.click(h.row(0)); assert.equal(h.sel(), 'Glow'); h.click(h.row(2), 'shift'); assert.equal(h.sel(), 'Glow,Alpha,Bloom'); h.click(h.row(1), 'ctrl'); assert.equal(h.sel(), 'Glow,Bloom');
  h.press(65, 'ctrl'); assert.equal(h.get('trackSel.count'), 5); h.press(65, 'ctrl', 'shift'); assert.equal(h.sel(), ''); h.press(40); h.press(40); assert.equal(h.sel(), 'Alpha'); h.press(40, 'shift'); assert.equal(h.sel(), 'Alpha,Bloom'); h.press(27); assert.equal(h.sel(), '');
});
test('copy, cut, paste; locked playlists refuse edits', () => {
  const h = world(); h.open(0); h.click(h.row(0)); h.press(67, 'ctrl'); h.press(86, 'ctrl'); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Cloud,Dawn,Glow');
  h.settle(); h.click(h.row(1)); h.press(88, 'ctrl'); assert.equal(h.names(0), 'Glow,Bloom,Cloud,Dawn,Glow'); h.open(1); h.press(86, 'ctrl'); assert.equal(h.names(1), 'Fuji,Alpha');
  h.playlists[1].locked = true; h.press(86, 'ctrl'); h.settle(); h.click(h.row(0)); h.press(46); assert.equal(h.names(1), 'Fuji,Alpha');
});
test('Delete removes entries; Shift+Delete asks, then deletes files', () => {
  const h = world(); h.open(0); h.click(h.row(1)); h.press(46); assert.equal(h.names(0), 'Glow,Bloom,Cloud,Dawn'); assert.ok(h.files['C:\\Music\\Alpha.flac']);
  h.settle(); h.click(h.row(0)); h.press(46, 'shift'); assert.equal(h.get('confirmDel.kind'), 'files'); h.press(27); assert.ok(h.files['C:\\Music\\Glow.flac'], 'cancelled');
  h.press(46, 'shift'); h.press(13); assert.ok(!h.files['C:\\Music\\Glow.flac']); h.tick(1000); assert.ok(!h.call('getSearchIdx').some(t => t.title === 'Glow'));
});
test('playlist menu: create, rename, duplicate, dedupe, missing, clear, delete, save, add files', () => {
  const h = world(), menu = (i, a) => { h.settle(); h.rclick(h.get('HB_PL').find(r => r.i === i)); h.menu(a); };
  h.click(h.get('HB_ADDPL')); assert.equal(h.visible(), 'Mix,Other,Empty,New Playlist'); h.press(113); h.press(65, 'ctrl'); h.type('Évening 夜'); h.press(13); assert.equal(h.visible(), 'Mix,Other,Empty,Évening 夜');
  menu(0, 'duplicate'); const c = h.find('Mix (copy)'); assert.equal(h.names(c), h.names(0)); h.playlists[0].items.push(h.by('Glow')[0]); h.call('on_playlist_items_added', 0);
  menu(0, 'dedupe'); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Cloud,Dawn'); delete h.files['C:\\Music\\Cloud.flac']; menu(0, 'missing'); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Dawn');
  menu(1, 'save'); assert.ok(h.calls.includes('Save:Other')); menu(1, 'addfiles'); assert.ok(h.calls.includes('AddFiles:1')); menu(c, 'clear'); h.click(h.get('CONF_HB').del); assert.equal(h.names(c), '');
  menu(c, 'delete'); h.click(h.get('CONF_HB').cancel); assert.ok(h.find('Mix (copy)') >= 0); menu(c, 'delete'); h.click(h.get('CONF_HB').del); assert.equal(h.find('Mix (copy)'), -1);
});
test('sidebar drag reorders playlists; dropping tracks on playlists appends', () => {
  const h = world(); let r = h.get('HB_PL'); h.drag(r[0], [h.at(r[0])[0], r[2].y1 - 2]); assert.equal(h.visible(), 'Other,Empty,Mix');
  h.open(2); h.drag(h.rowOf('Bloom'), h.get('HB_PL').find(x => x.i === 0)); assert.equal(h.names(0), 'Fuji,Bloom'); h.settle(); h.drag(h.rowOf('Dawn'), h.get('HB_ADDPL')); assert.equal(h.names(h.find('New Playlist')), 'Dawn'); assert.equal(h.get('view'), 'playlist');
});
test('dropping files imports, and duplicates can be skipped or kept', () => {
  const h = world(); h.open(0); const [x, y] = h.at(h.get('R.main') && { x0: h.get('R.main.x'), x1: h.get('R.main.x+R.main.w'), y0: h.get('R.main.y'), y1: h.get('R.main.y+R.main.h') });
  const drop = () => { const a = { IsInternal: false, Effect: 1 }; h.call('on_drag_enter', a, x, y, 0); h.paint(); h.call('on_drag_drop', a, x, y, 0); assert.equal(a.Playlist, 0); h.ctx.plman.InsertPlaylistItems(a.Playlist, a.Base, h.list(h.by('Glow,Fuji'))); h.tick(500); h.paint(); };
  drop(); assert.ok(h.shows('1 song is already here')); h.click(h.get('DUP_HB').skip); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Cloud,Dawn,Fuji'); drop(); h.click(h.get('DUP_HB').keep); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Cloud,Dawn,Fuji,Glow,Fuji');
});
test('double-click plays; Enter plays and queues a selection; Shift+Enter queues', () => {
  const h = world(); h.open(0); h.dbl(h.row(1)); assert.equal(h.now.tags.TITLE, 'Alpha'); assert.equal(h.playOrder(), 'Glow,Alpha*,Bloom,Cloud,Dawn'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Bloom');
  h.settle(); h.click(h.rowOf('Dawn')); h.click(h.rowOf('Glow'), 'ctrl'); h.press(13, 'shift'); h.tick(300); assert.equal(h.playOrder(), 'Glow,Alpha,Bloom*,Glow,Dawn,Cloud,Dawn'); h.press(13); h.tick(300); assert.equal(h.now.tags.TITLE, 'Glow'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Dawn');
});
test('Play order: select, remove, drag to reorder, paste, clear', () => {
  const h = world(); h.open(0); h.dbl(h.row(0)); h.settle(); h.click(h.q('Bloom')); h.press(46); h.settle(); assert.equal(h.playOrder(), 'Glow*,Alpha,Cloud,Dawn'); h.click(h.q('Glow')); h.press(46); assert.equal(h.playOrder(), 'Glow*,Alpha,Cloud,Dawn', 'playing row is protected');
  h.settle(); const d = h.at(h.q('Dawn')); h.drag(d, [d[0], h.q('Alpha').y0 + 3]); assert.equal(h.playOrder(), 'Glow*,Dawn,Alpha,Cloud'); assert.equal(h.names(0), 'Glow,Alpha,Bloom,Cloud,Dawn', 'source untouched'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Dawn');
  h.clip = h.by('Fuji'); h.settle(); h.click(h.q('Dawn')); h.press(86, 'ctrl'); assert.equal(h.playOrder(), 'Glow,Dawn*,Fuji,Alpha,Cloud'); h.settle(); h.dbl(h.q('Alpha')); assert.equal(h.playOrder(), 'Glow,Dawn,Fuji,Alpha*,Cloud');
  h.settle(); h.click(h.get('HB_QUEUE_CLEAR')); h.press(13); assert.equal(h.playOrder(), 'Glow,Dawn,Fuji,Alpha*'); h.endTrack(); assert.equal(h.playing, false);
});
test('dragging a track into Play order inserts it', () => {
  const h = world(); h.open(0); h.dbl(h.row(0)); h.open(1); const q = h.q('Bloom'); h.drag(h.rowOf('Fuji'), [h.at(q)[0], q.y0 + 3]); assert.equal(h.playOrder(), 'Glow*,Alpha,Fuji,Bloom,Cloud,Dawn'); h.endTrack(); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Fuji');
});
test('Stop keeps the order, across a restart too, and Play resumes it', () => {
  for (const native of [false, true]) {
    const h = world(); h.open(0); h.dbl(h.row(1)); h.settle(); if (native) h.stop(0); else h.click(h.get('HB_CTRL').find(c => c.act === 'stop')); assert.equal(h.playing, false); assert.equal(h.playOrder(), 'Glow,Alpha*,Bloom,Cloud,Dawn');
    h.load(); h.settle(); assert.equal(h.playOrder(), 'Glow,Alpha*,Bloom,Cloud,Dawn'); h.click(h.get('HB_CTRL').find(c => c.act === 'play')); assert.equal(h.now.tags.TITLE, 'Alpha'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Bloom');
  }
});
test('reloading the panel mid-song keeps a reordered queue', () => {
  const h = world(); h.open(0); h.dbl(h.row(0)); const e = h.call('playOrderEntries'); h.call('installPlayOrder', [e[0], e[4], e[1]], 0); h.load(); h.settle(); assert.equal(h.playOrder(), 'Glow*,Dawn,Alpha'); h.endTrack(); assert.equal(h.now.tags.TITLE, 'Dawn');
});
test('shuffle shows the real order; off returns to the source; repeat modes', () => {
  const h = world({ shuffle: true }); h.open(0); h.dbl(h.row(2)); const o = h.playOrder().replace('*', '').split(','); assert.equal(o[0], 'Bloom'); eq(o.slice().sort(), ['Alpha', 'Bloom', 'Cloud', 'Dawn', 'Glow']);
  for (const t of o.slice(1, 3)) { h.endTrack(); assert.equal(h.now.tags.TITLE, t); } h.settle(); const cur = h.now.tags.TITLE, src = 'Glow,Alpha,Bloom,Cloud,Dawn'.split(','), nx = src[src.indexOf(cur) + 1];
  h.click(h.get('HB_CTRL').find(c => c.act === 'shuffle')); assert.equal(h.now.tags.TITLE, cur); h.endTrack(); if (nx) assert.equal(h.now.tags.TITLE, nx); else assert.equal(h.playing, false);
  const r = world(), rep = () => { r.settle(); r.click(r.get('HB_CTRL').find(c => c.act === 'repeat')); }; r.open(0); r.dbl(r.row(4)); rep(); assert.equal(r.order, 1); r.endTrack(); assert.equal(r.now.tags.TITLE, 'Glow'); rep(); assert.equal(r.order, 2); r.endTrack(); assert.equal(r.now.tags.TITLE, 'Glow'); rep(); assert.equal(r.order, 0);
});
test('transport: next, previous, seek, volume, pause', () => {
  const h = world(), c = a => { h.settle(); h.click(h.get('HB_CTRL').find(x => x.act === a)); }; h.open(0); h.dbl(h.row(1)); c('next'); assert.equal(h.now.tags.TITLE, 'Bloom'); h.time = 50; c('prev'); assert.equal(h.time, 0); assert.equal(h.now.tags.TITLE, 'Bloom'); c('prev'); assert.equal(h.now.tags.TITLE, 'Alpha');
  c('play'); assert.equal(h.paused, true); h.click(h.get('HB_SEEK')); assert.ok(Math.abs(h.time - 100) < 2); h.click(h.get('HB_VOL')); assert.ok(h.volume > -11 && h.volume < -9);
});
test('artist page queues albums, and everything', () => {
  const h = world(); h.open(0); h.dbl(h.row(4)); h.press(36, 'ctrl'); h.settle(); h.click(h.get('HB_CARD').find(c => c.id === 'Vaundy')); h.settle(); h.click(h.get('HB_ARTQUEUE')); h.tick(300); assert.equal(h.playOrder(), 'Glow,Alpha,Bloom,Cloud,Dawn*,Dawn,Glow,Fuji,Strobo');
  h.settle(); h.rclick(h.rowOf('Fuji')); h.menu('enqueuealbum'); h.tick(300); assert.equal(h.playOrder().split(',').length, 12); h.settle(); h.dbl(h.rowOf('Glow')); assert.equal(h.playOrder(), 'Dawn,Glow*,Fuji', 'plays within the album');
});
test('track menu: queue, add to playlist, folder, properties, native menu', () => {
  const h = world(); h.open(0); const m = a => { h.settle(); h.rclick(h.row(0)); h.menu(a); }; m('enqueue'); assert.equal(h.queue.length, 1); m('folder'); m('properties'); eq(h.commands.map(c => c[0]), ['Open containing folder', 'Properties']); m('native'); assert.ok(h.calls.includes('Native:1'));
  h.settle(); h.rclick(h.row(0)); h.menu('destinations'); h.menu('dest:1'); assert.equal(h.names(1), 'Fuji,Glow'); m('trkremove'); assert.equal(h.names(0), 'Alpha,Bloom,Cloud,Dawn');
});
test('All Songs: every grouping, playing, and opening an artist', () => {
  const h = world(); h.click(h.get('HB_ALLSONGS')); h.settle(); assert.ok(h.shows('8 songs'));
  for (const v of ['none', 'artist', 'album', 'both']) { h.click(h.get('HB_SG')); h.click(h.get('SG_HB').find(r => r.v === v)); h.settle(); assert.equal(h.get('songsTracks.length'), 8); assert.ok(h.get('HB_TR').length); }
  h.dbl(h.row(0)); assert.equal(h.now.tags.TITLE, 'Bloom'); assert.equal(h.call('playOrderEntries').length, 8); h.settle(); h.click(h.get('HB_CARD').find(c => c.kind === 'artist')); assert.equal(h.get('view'), 'artist');
});
test('search: any word order, partial words, typos, Japanese, albums, editing', () => {
  const h = world(), go = s => { h.press(76, 'ctrl'); h.press(65, 'ctrl'); h.type(s); h.settle(); return h.get('searchTrks').map(t => t.title).sort().join(','); };
  assert.equal(go('rep vau'), 'Dawn,Fuji,Glow'); assert.equal(go('walpurgsi'), 'Bloom,Cloud'); assert.equal(go('夜'), '夜明け'); assert.equal(go('zzzz'), ''); assert.ok(h.shows('No results')); go('replica'); h.click(h.get('HB_CARD').find(c => c.kind === 'album')); assert.equal(h.get('view'), 'album'); h.settle(); assert.ok(h.shows('Disc 1') && h.shows('Disc 2'));
  h.dbl(h.rowOf('Glow')); assert.equal(h.playOrder(), 'Dawn,Glow*,Fuji'); h.settle(); h.click(h.get('HB_ALBBACK')); assert.equal(h.get('view'), 'search');
  go('ab cd'); h.press(8, 'ctrl'); assert.equal(h.get('searchQuery'), 'ab '); h.press(36); h.press(46); assert.equal(h.get('searchQuery'), 'b '); h.press(65, 'ctrl'); h.press(88, 'ctrl'); assert.equal(h.textClip, 'b '); h.press(86, 'ctrl'); assert.equal(h.get('searchQuery'), 'b ');
});
test('Ctrl+F filters playlists and All Songs without changing them', () => {
  const h = world(); h.open(0); h.press(70, 'ctrl'); h.type('aimer'); h.settle(); assert.equal(h.get('HB_TR').length, 2); assert.equal(h.names(0).split(',').length, 5); h.press(27); h.settle(); assert.equal(h.get('HB_TR').length, 5);
  h.click(h.get('HB_ALLSONGS')); h.settle(); h.press(70, 'ctrl'); h.type('vaundy'); h.settle(); assert.equal(h.get('songsTracks.length'), 4); h.click(h.get('HB_FILTER_CLOSE')); h.settle(); assert.equal(h.get('songsTracks.length'), 8);
});
test('Back and Forward restore pages and scroll positions', () => {
  const h = world({ height: 520 }); h.open(0); h.get('firstRow=firstRowT=60'); h.settle(); h.open(1); h.press(37, 'alt'); h.settle(); assert.equal(h.active, 0); assert.equal(h.get('firstRow'), 60); h.press(39, 'alt'); h.settle(); assert.equal(h.active, 1); h.press(37, 'alt'); h.press(37, 'alt'); h.settle(); assert.equal(h.get('view'), 'home');
});
test('lyrics: sources in order, synced highlight, partial timing, wheel', () => {
  const h = world(), t = h.by('Glow')[0], show = () => { h.get('lyricsFor=null'); h.settle(); return h.get("lyrics==='none'?'none':lyrics.lines[0].text"); }; h.play(0, 0); h.settle(); h.click(h.get('HB_TABS').find(x => x.tab === 'lyrics')); assert.equal(show(), 'none'); assert.ok(h.shows('No lyrics found'));
  h.files['C:\\Music\\Glow.txt'] = 'txt'; assert.equal(show(), 'txt'); t.tags.LYRICS = 'tag'; assert.equal(show(), 'tag'); h.files['C:\\Music\\Glow.lrc'] = '[00:01.00]lrc\n[00:05.00]two'; assert.equal(show(), 'lrc'); h.time = 6; h.call('on_playback_time'); h.tick(500); assert.equal(h.call('currentLyricLine'), 1); t.tags.SYNCEDLYRICS = '[00:01.00]synced tag'; assert.equal(show(), 'synced tag');
  t.tags.SYNCEDLYRICS = '[00:01.00]a\n' + 'plain\n'.repeat(80); show(); assert.equal(h.get('lyrics.partial'), true); assert.equal(h.get('lyrics.lines.length'), 81); h.get('mx=R.queue.x+20;my=R.queue.y+200'); h.call('on_mouse_wheel', -1); assert.ok(h.get('lyStScroll') > 0);
});
test('LRCLIB: search, choose, use, errors, rate limit, cancel', () => {
  const h = world(), res = [{ trackName: 'Glow', artistName: 'Vaundy', albumName: 'x', duration: 200, syncedLyrics: '[00:01.00]one' }, { trackName: 'Glow', artistName: 'Vaundy', duration: 200, plainLyrics: 'two' }, { instrumental: true, plainLyrics: 'no' }]; h.play(0, 0); assert.equal(h.xhr, null, 'never automatic'); h.call('searchOnlineLyrics'); assert.match(h.xhr.url, /^https:\/\/lrclib\.net\/api\/search\?track_name=Glow&artist_name=Vaundy$/); h.paint(); h.xhr.reply(200, res); h.paint();
  assert.equal(h.get('lyOnline.results.length'), 2); h.press(40); h.paint(); h.press(13); assert.equal(h.get('lyrics.lines[0].text'), 'two'); assert.equal(h.tagWrites.length, 0); h.call('searchOnlineLyrics'); h.xhr.reply(500, ''); assert.match(h.get('lyOnline.status'), /500/); h.press(27); h.call('searchOnlineLyrics'); h.press(27); assert.ok(h.xhr.aborted); h.call('searchOnlineLyrics'); h.xhr.retry = '30'; h.xhr.reply(429, ''); assert.match(h.get('lyOnline.status'), /Rate limited/);
  const x = h.xhr; h.call('searchOnlineLyrics'); assert.equal(h.xhr, x, 'waits before retrying');
});
test('lyrics editor: confirmations, timestamps, seeking, normalised tags, deletion', () => {
  const h = world(), t = h.by('Glow')[0], act = (a, v, y) => JSON.parse(h.call('lyricsEditorAction', t, a, v, !!y)); h.play(0, 0); h.time = 61.239; assert.equal(act('time').stamp, '[01:01.23]'); act('seekrelative', '-5'); assert.ok(Math.abs(h.time - 56.239) < .01); assert.equal(act('lrc', 'no times').ok, false); assert.equal(act('txt', '').ok, false);
  assert.ok(act('lrc', '[00:01.00]a').ok); assert.ok(act('lrc', '[00:01.00]b').confirm); assert.equal(h.files['C:\\Music\\Glow.lrc'], '[00:01.00]a'); assert.ok(act('metadata', '[00:01.00]b').confirm); assert.ok(act('metadata', '[00:01.00]b', true).ok); assert.equal(t.tags.SYNCEDLYRICS, '[00:01.00]b'); assert.equal(t.tags.LYRICS, 'b');
  h.call('openLyricsEditor', t, 'x'); assert.ok(h.dialog.html.includes('Edit lyrics')); h.settle(); h.click(h.get('HB_TABS').find(x => x.tab === 'lyrics')); h.settle(); h.click(h.get('HB_LY_ACTION')[0]); h.menu('lydelete'); h.press(13); assert.ok(!('LYRICS' in t.tags) && !('SYNCEDLYRICS' in t.tags)); assert.ok(h.files['C:\\Music\\Glow.lrc']);
});
test('expanded lyrics opens in the main view and returns', () => {
  const h = world(); h.open(0); h.play(0, 0); h.settle(); h.click(h.get('HB_EXPAND_LYRICS')); assert.equal(h.get('view'), 'lyrics'); h.settle(); assert.ok(h.shows('Play order')); h.press(27); assert.equal(h.get('view'), 'playlist'); assert.equal(h.get('rightTab'), 'lyrics');
});
test('output device, DSP preset, stop after current', () => {
  const h = world(), pick = (s, i) => { h.settle(); h.click(h.get('HB_AUDIO')[0]); h.click(h.get('AUDIO_ROW_HB').find(r => r.section === s && r.type === 'section')); h.click(h.get('AUDIO_ROW_HB').filter(r => r.type === 'item')[i]); }; pick('output', 1); pick('dsp', 1); assert.ok(h.calls.includes('Output:d2') && h.calls.includes('DSP:1')); h.play(0, 0); pick('scheduler', 0); assert.equal(h.sac, true); h.endTrack(); assert.equal(h.playing, false);
});
test('Normalize asks before scanning, then toggles', () => {
  const h = world(); h.click(h.get('HB_ALLSONGS')); h.settle(); h.click(h.get('HB_RGNORM')); assert.ok(h.shows('Normalize volume?')); assert.equal(h.commands.length, 0); h.click(h.get('RG_HB').scan); assert.equal(h.rg, 1); assert.deepEqual(h.commands[0], ['ReplayGain/Scan per-file track gain', 8]); h.library.forEach(t => { t.tags.RG = 1; }); h.call('on_metadb_changed', h.list(h.library), false); h.settle(); h.click(h.get('HB_RGNORM')); assert.equal(h.rg, 0); h.click(h.get('HB_RGNORM')); assert.equal(h.rg, 1);
});
test('fullscreen: art, lyrics, both visualizers', () => {
  const h = world(); h.open(0); h.dbl(h.row(0)); h.settle(); h.click(h.get('HB_CTRL').find(c => c.act === 'fullscreen')); assert.ok(h.shows('PLAYING FROM PLAYLIST') && h.shows('Mix')); h.click(h.get('HB_FS').find(c => c.act === 'viz')); h.tick(400); h.paint(); assert.ok(Math.max(...h.get('vizBars')) > .3); h.click(h.get('HB_VIZ')); h.click(h.get('VIZ_HB').find(r => r.v === 'radial')); h.tick(100); h.paint(); assert.equal(h.get('vizStyle'), 'radial');
  h.click(h.get('HB_FS').find(c => c.act === 'lyrics')); assert.ok(h.shows('No lyrics found')); const v = h.volume; h.call('on_mouse_wheel', -1); assert.ok(h.volume < v); h.click(h.get('HB_CTRL').find(c => c.act === 'fullscreen')); assert.equal(h.get('fsMode'), false);
});
test('sidebar and queue widths drag, persist and reset; compact queue toggles', () => {
  const h = world(), g = h.get('M.gap/2'); let x = h.get('R.navX+R.navW') + g; h.drag([x, 400], [x + 80, 400]); assert.ok(h.get('R.navW') >= 260); x = h.get('R.queue.x') - g; h.drag([x, 400], [x - 100, 400]); assert.ok(Math.abs(h.get('R.queueW') - 440) < 8); h.load(); assert.ok(h.get('R.navW') >= 260 && h.get('R.queueW') > 430);
  h.call('on_mouse_lbtn_dblclk', h.get('R.queue.x') - g, 400, 0); assert.equal(h.get('R.queueW'), 340); h.resize(1000, 700); h.settle(); const o = h.get('compactQueueOpen'); h.click(h.get('HB_QUEUE_TOGGLE')); assert.equal(h.get('compactQueueOpen'), !o);
});
test('shortcuts, menu strip, wheel, refresh, menu commands, unload', () => {
  const h = world({ height: 420 }); h.press(78, 'ctrl'); assert.ok(h.find('New Playlist') > 0); h.open(0); h.press(35); h.tick(1000); h.settle(); assert.ok(h.get('firstRow') > 0); h.press(36); h.tick(1000); h.settle(); assert.equal(h.get('firstRow'), 0); h.get('mx=R.main.x+50;my=R.main.y+300'); h.call('on_mouse_wheel', -1); h.tick(1000); h.settle(); assert.ok(h.get('firstRow') > 0); h.press(116); h.settle(); h.press(116, 'ctrl'); assert.ok(h.calls.includes('Reload'));
  h.click(h.get('HB_MENU')[0]); assert.ok(h.calls.includes('Menu:file')); h.call('on_main_menu_dynamic', 4718); assert.equal(h.get('view'), 'home'); h.call('enterFullscreen'); h.call('setFsView', 'viz'); h.call('on_script_unload'); assert.equal([...h.timers.values()].filter(t => t.every).length, 0, 'no timers left running');
});

test('DSP Manager opens from the audio icon and from the DSP preset menu', () => {
  const h = world(), cmd = 'Playback/DSP settings/Preferences', ran = () => h.commands.filter(c => c[0] === cmd).length;
  h.settle(); const b = h.get('HB_AUDIO')[0], mid = r => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
  assert.equal(h.call('on_mouse_rbtn_up', ...mid(b)), true); assert.equal(ran(), 1); assert.equal(h.get('audioPopup'), null);
  h.click(b); h.paint(); h.click(h.get('AUDIO_ROW_HB').find(r => r.section === 'dsp' && r.type === 'section')); h.paint();
  const rows = h.get('AUDIO_ROW_HB'), edit = rows.find(r => r.type === 'editdsp'), items = rows.filter(r => r.type === 'item'), sub = h.get('audioPopup.subRect');
  assert.ok(edit.y1 <= sub.y1 && items.every(r => r.y1 <= edit.y0), 'below the presets, inside the menu');
  h.click(edit); assert.equal(ran(), 2); assert.equal(h.get('audioPopup'), null);
  h.click(b); h.paint(); h.click(h.get('AUDIO_ROW_HB').find(r => r.section === 'output' && r.type === 'section')); h.paint();
  assert.ok(!h.get('AUDIO_ROW_HB').some(r => r.type === 'editdsp'), 'only in the DSP menu');
});
