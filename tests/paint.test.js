'use strict';
/* Paint every screen at many window sizes on the strict surface, sweeping the mouse over it, then
   run long random sessions. Catches exceptions and geometry GDI+ would reject, not visual flaws. */
const test = require('node:test'), assert = require('node:assert'), { Host } = require('./host');
function build(o = {}, n = 60) {
  const h = new Host(o); h.library = Array.from({ length: n }, (_, i) => h.track(`t${i}.flac`, { TITLE: i % 7 ? 'Song ' + i : 'A very long song title that will not fit anywhere '.repeat(3), ARTIST: 'Artist ' + (i % 11), ALBUM: 'Album ' + (i % 17), DISCNUMBER: String(i % 3), TRACKNUMBER: String(i % 9), DATE: i % 2 ? '1999' : '' }));
  h.files['C:\\Music\\t1.lrc'] = Array.from({ length: 50 }, (_, i) => `[00:${String(i).padStart(2, '0')}.00]line ${i} ` + 'word '.repeat(i % 20)).join('\n'); h.files['C:\\Music\\t2.txt'] = 'plain words\n'.repeat(90);
  h.add('Big', h.library); h.add('Small', h.library.slice(0, 2)); h.add('Empty', []); for (let i = 0; i < 14; i++) h.add('A long playlist name number ' + i, h.library.slice(i, i + 5)); return h.load();
}
const screens = { home: "view='home'", homeList: "view='home';setHomeViewMode('list')", playlist: "view='playlist';plman.ActivePlaylist=0", empty: "view='playlist';plman.ActivePlaylist=2", filter: "view='playlist';plman.ActivePlaylist=0;startContextFind();searchReplace('song 1')", queueSearch: "view='playlist';openQueueFind();searchReplace('song 1')", queueSearchBoth: "view='playlist';plman.ActivePlaylist=0;startContextFind();searchReplace('a');openQueueFind();searchReplace('zzzz')", songs: "view='songs'", songsFlat: "view='songs';setSongsGroup('none')", artist: "loadArtist('Artist 1');view='artist'", album: "loadAlbum(getSearchAlbumIdx()[1]);view='album'", search: "view='search';searchQuery='song'", lyrics: 'openExpandedLyrics()', lyricsTab: "view='home';setRightTab('lyrics')",
  fsArt: 'enterFullscreen()', fsLyrics: "enterFullscreen();setFsView('lyrics')", fsBars: "enterFullscreen();setFsView('viz')", fsRadial: "enterFullscreen();setFsView('viz');setVizStyle('radial')", fsWave: "enterFullscreen();setFsView('viz');setVizStyle('wave')", rename: "view='playlist';startRename(0)", confirm: "confirmDel={kind:'playlist',pl:0,name:'Big'}", normalize: "view='songs';rgPrompt={n:5,total:60}", dup: "dupPrompt={pl:0,name:'Big',idx:[1,2,3,4,5,6,7,8],rows:Array(8).fill({t:'a',a:'b'})}", audio: 'audioOpen();audioFocus("output")', songMenu: "view='playlist';openSongMenu(getItems(0)[0],400,300,0,0);ctxMenu.subOpen=true", plMenu: 'openPlaylistMenu(0,300,300)', lyDialog: "openLyricDialog({key:lyricTrackKey(NP),handle:NP,status:'',results:[{trackName:'x',artistName:'y',duration:3,plainLyrics:'some words here '.repeat(60)}]});lyOnline=lyDialog.state" };
const sizes = [[2560, 1440], [1920, 1080], [1180, 800], [1179, 720], [900, 600], [640, 480], [521, 301], [520, 300], [300, 200], [60, 40]];
for (const [name, js] of Object.entries(screens)) test('paints: ' + name, () => {
  for (const [w, ht] of sizes) for (const song of [-1, 1, 2]) {
    const h = build({ width: w, height: ht, art: song !== 2 }); try {
      if (song >= 0) h.play(0, song); h.settle(); h.get(js); h.settle(700);
      for (let y = 5; y < ht; y += Math.max(30, ht / 9)) for (let x = 5; x < w; x += Math.max(40, w / 9)) { h.call('on_mouse_move', Math.round(x), Math.round(y)); if (h.get('dirtyAll||anyDirty()')) h.paint(); }
      h.call('on_mouse_leave'); h.call('on_playback_time'); h.tick(300); h.paint();
    } catch (e) { e.message = `${name} at ${w}x${ht}, song ${song}: ${e.message}`; throw e; }
  }
});
test('random sessions: nothing throws and the current track stays in Play order', () => {
  const N = +process.env.FUZZ || 25;
  for (let seed = 1; seed <= N; seed++) {
    let s = seed * 7919; const rnd = n => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % n; }; const h = build({ asyncCallbacks: !!(seed % 2) }, 25), log = [];
    try { for (let k = 0; k < 150; k++) {
      const x = rnd(h.width), y = rnd(h.height), op = rnd(14); log.push([op, x, y]); if (log.length > 8) log.shift();
      if (op < 4) h.click([x, y], ...(rnd(4) ? [] : ['ctrl'])); else if (op === 4) h.drag([x, y], [rnd(h.width), rnd(h.height)]); else if (op === 5) h.rclick([x, y]); else if (op === 6) { h.call('on_mouse_lbtn_down', x, y, 0); h.call('on_mouse_lbtn_up', x, y, 0); h.call('on_mouse_lbtn_dblclk', x, y, 0); }
      else if (op === 7) { h.call('on_mouse_move', x, y); h.call('on_mouse_wheel', rnd(2) ? 1 : -1); } else if (op === 8) h.press([13, 27, 27, 33, 34, 35, 36, 38, 40, 46, 113, 116][rnd(12)], ...(rnd(3) ? [] : ['shift'])); else if (op === 9) h.press([65, 67, 70, 70, 76, 78, 86, 88, 36][rnd(9)], 'ctrl'); else if (op === 10) { if (h.playing) h.endTrack(); else if (h.playlists[0].items.length) h.play(0, rnd(h.playlists[0].items.length)); }
      else if (op === 11) h.resize([1600, 1000, 700][rnd(3)], [900, 500][rnd(2)]); else if (op === 12) h.type('so'); else if (h.playlists.length > 6) h.removePlaylist(3 + rnd(3));
      h.tick(120); h.paint(); if (h.playing) { const e = h.call('playOrderEntries').filter(v => v.current); assert.equal(e.length, 1); assert.equal(e[0].handle.Path, h.now.Path); }
    } } catch (e) { e.message = `seed ${seed}, last steps ${JSON.stringify(log)}: ${e.message}`; throw e; }
  }
});
