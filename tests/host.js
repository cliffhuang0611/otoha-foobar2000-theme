'use strict';
/* A stand-in for foobar2000 + JSplitter, just complete enough to run the whole theme in Node.
   Playlists, the playback queue and track changes behave like the real ones, callbacks included.
   The drawing surface is strict: it throws on geometry GDI+ would reject.
   It cannot prove how anything LOOKS, or how the real host orders its callbacks. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const THEME = process.env.OTOHA_THEME || path.join(__dirname, '..', 'theme', 'otoha');
const HIDDEN = /^__otoha_/;

function handleList(a) {
  const l = a.slice();
  Object.defineProperty(l, 'Count', { get() { return this.length; } });
  l.Add = h => { l.push(h); };
  l.RemoveById = i => { l.splice(i, 1); };
  l.UpdateFileInfoFromJSON = json => {
    const v = JSON.parse(json);
    for (const h of l) for (const k in v) { if (v[k] === '') delete h.tags[k]; else h.tags[k] = v[k]; }
    l.host.tagWrites.push(v);
  };
  return l;
}

class Host {
  constructor(opt = {}) {
    Object.assign(this, { width: 1600, height: 900, asyncCallbacks: false }, opt);
    this.playlists = []; this.active = -1; this.queue = []; this.library = []; this.files = {}; this.props = {};
    this.loc = null; this.now = null; this.playing = false; this.paused = false; this.sac = false; this.order = 0;
    this.time = 0; this.clock = 1e6; this.timers = new Map(); this.timerId = 0; this.pending = [];
    this.keys = new Set(); this.popups = []; this.tagWrites = []; this.commands = []; this.calls = []; this.reads = 0;
    this.clip = null; this.textClip = ''; this.xhr = null; this.dialog = null; this.volume = -10; this.rg = 0; this.art = true;
    this.painted = 0; this.texts = [];
  }
  track(p, tags = {}, sub = 0) {
    const host = this, full = p.includes(':') ? p : 'C:\\Music\\' + p;
    if (/^[A-Z]:\\/.test(full)) this.files[full] = this.files[full] || 'audio';
    const h = {
      tags: Object.assign({ TITLE: p, ARTIST: 'Artist', ALBUM: 'Album' }, tags), Length: 200,
      get Path() { host.reads++; return full; }, get RawPath() { host.reads++; return 'file://' + full; }, get SubSong() { host.reads++; return sub; },
      GetFileInfo() {
        const names = Object.keys(h.tags);
        return { MetaFind: n => names.indexOf(n), MetaValueCount: () => 1, MetaValue: i => h.tags[names[i]] };
      }
    };
    return h;
  }
  list(a) { const l = handleList(a); l.host = this; return l; }
  add(name, tracks) { this.playlists.push({ name, items: tracks.slice(), sel: new Set() }); if (this.active < 0) this.active = 0; return this.playlists.length - 1; }
  find(name) { return this.playlists.findIndex(p => p.name === name); }
  names(i) { return this.playlists[i].items.map(h => h.tags.TITLE).join(','); }
  call(fn, ...a) { return this.ctx[fn](...a); }
  get(expr) { return vm.runInContext(expr, this.ctx); }
  fire(fn, ...a) {
    if (!this.ctx || typeof this.ctx[fn] !== 'function') return;
    if (this.asyncCallbacks) this.pending.push([fn, a]); else this.ctx[fn](...a);
  }
  drain() { let n = 0; while (this.pending.length) { const [f, a] = this.pending.shift(); if (typeof f === 'function') f(); else this.ctx[f](...a); if (++n > 20000) throw new Error('callback storm'); } }
  // run timers and pending work for `ms` of virtual time
  tick(ms = 0) {
    const end = this.clock + ms; let guard = 0;
    for (;;) {
      this.drain();
      let next = null;
      for (const [id, t] of this.timers) if (t.at <= end && (!next || t.at < next.t.at)) next = { id, t };
      if (!next) break;
      this.clock = Math.max(this.clock, next.t.at);
      if (next.t.every) next.t.at = this.clock + next.t.every; else this.timers.delete(next.id);
      next.t.fn();
      if (++guard > 20000) throw new Error('timer storm');
    }
    this.clock = end; this.drain();
  }
  // ---- playback
  start(pl, item) {
    if (this.playing) this.fire('on_playback_stop', 2);
    this.loc = pl >= 0 ? { pl, item } : null; this.playing = true; this.paused = false; this.time = 0;
    this.fire('on_playback_new_track', this.now);
  }
  play(pl, item) { if (!this.playlists[pl] || !this.playlists[pl].items[item]) return; this.orphan = false; this.now = this.playlists[pl].items[item]; this.start(pl, item); }
  next() {
    if (this.queue.length) {
      const e = this.queue.shift(); this.now = e.h; this.orphan = e.pl < 0;   // plays, but has no playlist position
      if (e.pl >= 0) this.loc = { pl: e.pl, item: e.item };
      this.start(this.loc ? this.loc.pl : -1, this.loc ? this.loc.item : -1); this.fire('on_playback_queue_changed', 2); return;
    }
    if (!this.loc) return this.stop(1);
    const items = this.playlists[this.loc.pl].items; let i = this.order === 2 ? this.loc.item : this.loc.item + 1;
    if (i >= items.length) { if (this.order === 1) i = 0; else return this.stop(1); }
    this.play(this.loc.pl, i);
  }
  endTrack() { if (this.sac) this.stop(1); else this.next(); this.tick(300); }
  stop(reason) { if (!this.playing) return; this.playing = this.paused = false; this.loc = null; this.fire('on_playback_stop', reason); this.now = null; }
  shift(fn) {
    const m = i => (i < 0 ? i : fn(i));
    this.queue.forEach(e => { e.pl = m(e.pl); });
    if (this.loc) { this.loc.pl = m(this.loc.pl); if (this.loc.pl < 0) this.loc = null; }
    this.active = m(this.active);
  }
  removePlaylist(i) { this.playlists.splice(i, 1); this.shift(x => x === i ? -1 : x > i ? x - 1 : x); this.fire('on_playlists_changed'); return true; }
  movePlaylist(a, b) { const [p] = this.playlists.splice(a, 1); this.playlists.splice(b, 0, p); this.shift(i => i === a ? b : a < b && i > a && i <= b ? i - 1 : a > b && i >= b && i < a ? i + 1 : i); this.fire('on_playlists_changed'); return true; }
  itemsChanged(pl, map, fn) { this.queue.forEach(e => { if (e.pl === pl) { e.item = map(e.item); if (e.item < 0) e.pl = e.item = -1; } }); if (this.loc && this.loc.pl === pl) { this.loc.item = map(this.loc.item); if (this.loc.item < 0) this.loc = null; } this.fire(fn, pl); }

  // ---- drawing
  graphics(w, h) {
    const host = this;
    const num = (n, ...v) => v.forEach(x => { if (typeof x !== 'number' || !isFinite(x)) throw new Error(n + ': bad number ' + x); });
    const round = (n, x, y, w, h, a, b) => { num(n, x, y, w, h, a, b); if (w <= 0 || h <= 0 || a < 0 || b < 0 || a * 2 > w + 1e-6 || b * 2 > h + 1e-6) throw new Error(`${n}: arc ${a} does not fit ${w}x${h}`); };
    const width = (s, f) => Math.round(String(s).length * f.size * 0.55);
    return {
      SetSmoothingMode() {}, SetInterpolationMode() {}, PushTransform() {}, PopTransform() {}, Rotate() {},
      FillSolidRect: (x, y, w, h, c) => num('FillSolidRect', x, y, w, h, c), FillGradRect: (...a) => num('FillGradRect', ...a),
      FillGradRectV2: (x, y, w, h) => num('FillGradRectV2', x, y, w, h), FillEllipse: (...a) => num('FillEllipse', ...a), DrawLine: (...a) => num('DrawLine', ...a),
      FillRoundRect: (x, y, w, h, a, b, c) => { round('FillRoundRect', x, y, w, h, a, b); num('FillRoundRect', c); },
      DrawRoundRect: (x, y, w, h, a, b, l, c) => { round('DrawRoundRect', x, y, w, h, a, b); num('DrawRoundRect', l, c); },
      FillPolygon() {},
      DrawImage: (img, ...a) => { if (!img || !img.isImage) throw new Error('DrawImage: no image'); num('DrawImage', ...a); },
      GdiDrawText: (s, f, c, x, y, w, h) => { if (s === undefined || s === null || !f || !f.size) throw new Error('GdiDrawText: ' + s); num('GdiDrawText', c, x, y, w, h); host.texts.push(String(s)); },
      CalcTextWidth: width, CalcTextHeight: (s, f) => Math.round(f.size * 1.3),
      EstimateLineWrap: (s, f, w) => { const n = Math.max(1, Math.floor(w / (f.size * 0.55))), out = []; s = String(s); for (let i = 0; i < Math.max(1, s.length); i += n) { const p = s.slice(i, i + n); out.push(p, width(p, f)); } return out; }
    };
  }
  image(w, h) {
    if (!(w >= 1 && h >= 1)) throw new Error(`CreateImage ${w}x${h}`);
    return { isImage: true, Width: Math.floor(w), Height: Math.floor(h), GetGraphics: () => this.graphics(w, h), ReleaseGraphics() {}, ApplyMask() {}, Resize: (a, b) => this.image(a, b), GetColourScheme: () => [0xff336699 | 0] };
  }
  paint() { this.texts = []; this.painted++; this.ctx.on_paint(this.graphics(this.width, this.height)); return this.texts; }
  // paint until loading states have settled
  settle(ms = 1500) { this.call('repaintAll'); this.paint(); this.tick(ms); this.call('repaintAll'); return this.paint(); }
  resize(w, h) { this.width = w; this.height = h; this.ctx.window.Width = w; this.ctx.window.Height = h; this.call('on_size', w, h); }
  shows(s) { return this.texts.some(t => t.includes(s)); }

  // ---- input, aimed at the rectangles the theme just painted
  press(code, ...mods) { mods.forEach(m => this.keys.add({ ctrl: 0x11, shift: 0x10, alt: 0x12 }[m])); this.call('on_key_down', code); this.keys.clear(); this.drain(); }
  type(s) { for (const c of s) this.call('on_char', c.charCodeAt(0)); }
  at(r) { if (!r) throw new Error('nothing painted there'); return [Math.round((r.x0 + r.x1) / 2), Math.round((r.y0 + r.y1) / 2)]; }
  click(r, ...mods) { const [x, y] = Array.isArray(r) ? r : this.at(r); mods.forEach(m => this.keys.add({ ctrl: 0x11, shift: 0x10 }[m])); this.call('on_mouse_move', x, y); this.call('on_mouse_lbtn_down', x, y, 0); this.call('on_mouse_lbtn_up', x, y, 0); this.keys.clear(); this.drain(); this.paint(); }
  dbl(r) { this.click(r); const [x, y] = this.at(r); this.call('on_mouse_lbtn_dblclk', x, y, 0); this.call('on_mouse_lbtn_up', x, y, 0); this.drain(); this.paint(); }
  rclick(r) { const [x, y] = Array.isArray(r) ? r : this.at(r); this.call('on_mouse_move', x, y); this.call('on_mouse_rbtn_up', x, y); this.paint(); }
  drag(from, to) {
    const a = Array.isArray(from) ? from : this.at(from), b = Array.isArray(to) ? to : this.at(to);
    this.call('on_mouse_move', ...a); this.call('on_mouse_lbtn_down', a[0], a[1], 0);
    this.call('on_mouse_move', (a[0] + b[0]) >> 1, (a[1] + b[1]) >> 1); this.paint(); this.call('on_mouse_move', ...b); this.paint();
    this.call('on_mouse_lbtn_up', b[0], b[1], 0); this.drain(); this.paint();
  }
  menu(act) { const r = this.get('CTX_HB').find(x => x.act === act); if (!r) throw new Error('no menu item ' + act); if (r.disabled) throw new Error('disabled: ' + act); this.click(r); }

  // ---- load the theme (call again to simulate Ctrl+F5 or a restart)
  load() {
    if (this.ctx) this.call('on_script_unload');
    this.timers.clear(); this.pending = [];
    const host = this, P = () => this.playlists;
    const timer = (fn, ms, every) => { const id = ++this.timerId; this.timers.set(id, { fn, at: this.clock + Math.max(1, ms), every: every ? Math.max(1, ms) : 0 }); return id; };
    const window = {
      Width: this.width, Height: this.height, DPI: 96, JsMemoryStats: { MemoryUsage: 1e8, TotalMemoryUsage: 1e8, TotalMemoryLimit: 25e8 },
      GetProperty: (k, d) => k in this.props ? this.props[k] : (this.props[k] = d), SetProperty: (k, v) => { this.props[k] = v; },
      SetTimeout: (f, ms) => timer(f, ms), ClearTimeout: id => this.timers.delete(id), SetInterval: (f, ms) => timer(f, ms, true), ClearInterval: id => this.timers.delete(id),
      Repaint() {}, RepaintRect() {}, DefineScript() {}, SetCursor() {}, Reload: () => this.calls.push('Reload'), CreateTooltip: () => ({ Activate() {}, Deactivate() {} }),
      CreatePopupMenu: () => ({ TrackPopupMenu: () => 5 })
    };
    const tf = f => {
      const g = h => { const t = h.tags, aa = t['ALBUM ARTIST'] || t.ARTIST || '?', r = {
        '%title%': t.TITLE, '[%title%]': t.TITLE, '[%artist%]': t.ARTIST, '[%album%]': t.ALBUM, '%length%': '3:20', '%length_seconds%': '200',
        '%album artist% - %album%': aa + ' - ' + (t.ALBUM || '?'), '%album artist%': aa, '$if(%date%,$year(%date%),)': t.DATE, '[%tracknumber%]': t.TRACKNUMBER, '[%discnumber%]': t.DISCNUMBER,
        '$if(%replaygain_track_gain%,1,0)': t.RG ? '1' : '0' }; if (!(f in r)) throw new Error('title format ' + f); return r[f] || ''; };
      return { EvalWithMetadb: g, EvalWithMetadbs: l => Array.from(l, g) };
    };
    const fb = {
      get IsPlaying() { return host.playing; }, get IsPaused() { return host.paused; }, GetNowPlaying: () => this.now, TitleFormat: tf,
      get PlaybackTime() { return host.time; }, set PlaybackTime(v) { host.time = v; }, get PlaybackLength() { return host.playing ? 200 : 0; },
      get StopAfterCurrent() { return host.sac; }, set StopAfterCurrent(v) { host.sac = v; }, get Volume() { return host.volume; }, set Volume(v) { host.volume = v; },
      get ReplaygainMode() { return host.rg; }, set ReplaygainMode(v) { host.rg = v; },
      Next: () => this.next(), Prev: () => { this.calls.push('Prev'); if (this.loc && this.loc.item > 0) this.play(this.loc.pl, this.loc.item - 1); }, Stop: () => this.stop(0),
      PlayOrPause: () => { if (this.playing) { this.paused = !this.paused; this.fire('on_playback_pause', this.paused); } else if (this.active >= 0) this.play(this.active, 0); },
      GetLibraryItems: () => this.list(this.library), CreateHandleList: () => this.list([]), ShowPopupMessage: m => this.popups.push(m),
      CopyHandleListToClipboard: l => { this.clip = Array.from(l); return true; }, CheckClipboardContents: () => !!this.clip, GetClipboardContents: () => this.list(this.clip || []),
      RunContextCommandWithMetadb: (c, l) => { this.commands.push([c, l.length]); if (/^File Operations\/Delete file\(s\)$/.test(c)) { for (const h of l) delete this.files[h.Path]; return true; } return /Properties|Open containing|ReplayGain\/Scan/.test(c); },
      RunMainMenuCommand: c => { this.commands.push([c]); return true; }, SavePlaylist: () => this.calls.push('Save:' + this.playlists[this.active].name),
      AddFiles: () => this.calls.push('AddFiles:' + this.active), AddDirectory: () => this.calls.push('AddDirectory:' + this.active),
      GetOutputDevices: () => JSON.stringify([{ name: 'DAC', output_id: 'o1', device_id: 'd1', active: true }, { name: 'Speakers', output_id: 'o2', device_id: 'd2' }]), SetOutputDevice: (a, b) => this.calls.push('Output:' + b),
      GetDSPPresets: () => JSON.stringify([{ name: 'Flat', active: true }, { name: 'Crossfeed' }]), SetDSPPreset: i => this.calls.push('DSP:' + i),
      GetAudioChunk: () => { const n = 4096, d = new Float32Array(n * 2); for (let i = 0; i < n; i++) d[i * 2] = d[i * 2 + 1] = Math.sin(i * 2 * Math.PI * 440 / 44100); return { Data: d, ChannelCount: 2, SampleCount: n, SampleRate: 44100 }; },
      CreateMainMenuManager: () => ({ Init: r => this.calls.push('Menu:' + r), BuildMenu() {}, ExecuteByID() {} }), CreateContextMenuManager: () => ({ InitContext: l => this.calls.push('Native:' + l.length), BuildMenu() {}, ExecuteByID() {} }),
      RegisterMainMenuCommand() {}, UnregisterMainMenuCommand() {}
    };
    const removeSel = i => { const p = P()[i], map = [], keep = []; p.items.forEach((h, k) => { if (p.sel.has(k)) map.push(-1); else { map.push(keep.length); keep.push(h); } }); p.items = keep; p.sel.clear(); this.itemsChanged(i, k => map[k], 'on_playlist_items_removed'); };
    const plman = {
      get PlaylistCount() { return host.playlists.length; }, get ActivePlaylist() { return host.active; }, set ActivePlaylist(v) { if (!(v >= 0 && v < host.playlists.length)) throw new Error('put_ActivePlaylist failed: Index is out of bounds'); if (v !== host.active) { host.active = v; host.fire('on_playlist_switch'); } },
      get PlaybackOrder() { return host.order; }, set PlaybackOrder(v) { host.order = v; },
      GetPlaylistName: i => P()[i] ? P()[i].name : '', PlaylistItemCount: i => P()[i] ? P()[i].items.length : 0, GetPlaylistItems: i => this.list(P()[i] ? P()[i].items : []),
      IsPlaylistLocked: i => !!(P()[i] || {}).locked, IsAutoPlaylist: i => !!(P()[i] || {}).auto, GetPlaylistLockedActions: () => [],
      CreatePlaylist: (i, n) => { this.playlists.splice(i, 0, { name: n, items: [], sel: new Set() }); this.fire('on_playlists_changed'); return i; },
      FindOrCreatePlaylist: n => { const i = this.find(n); return i >= 0 ? i : plman.CreatePlaylist(P().length, n); },
      RenamePlaylist: (i, n) => { P()[i].name = n; this.fire('on_playlists_changed'); }, RemovePlaylist: i => this.removePlaylist(i), MovePlaylist: (a, b) => this.movePlaylist(a, b),
      ClearPlaylist: i => { P()[i].items = []; P()[i].sel.clear(); this.itemsChanged(i, () => -1, 'on_playlist_items_removed'); },
      InsertPlaylistItems: (i, at, l) => { const n = l.length; if (!n) return; P()[i].items.splice(at, 0, ...l); this.itemsChanged(i, k => k >= at ? k + n : k, 'on_playlist_items_added'); },
      UndoBackup: i => this.calls.push('Undo:' + i), ClearPlaylistSelection: i => P()[i].sel.clear(), SetPlaylistSelectionSingle: (i, k, on) => on ? P()[i].sel.add(k) : P()[i].sel.delete(k), SetPlaylistSelection: (i, a) => a.forEach(k => P()[i].sel.add(k)),
      RemovePlaylistSelection: i => removeSel(i),
      MovePlaylistSelection: (i, d) => { const p = P()[i], [k] = p.sel, t = k + d, [h] = p.items.splice(k, 1); p.items.splice(t, 0, h); p.sel = new Set([t]); this.itemsChanged(i, x => x === k ? t : k < t && x > k && x <= t ? x - 1 : k > t && x >= t && x < k ? x + 1 : x, 'on_playlist_items_reordered'); return true; },
      GetPlaybackQueueContents: () => this.queue.map(e => ({ PlaylistIndex: e.pl, PlaylistItemIndex: e.item, Handle: e.h })), FlushPlaybackQueue: () => { this.queue = []; this.fire('on_playback_queue_changed', 1); },
      AddItemToPlaybackQueue: h => { this.queue.push({ pl: -1, item: -1, h }); this.fire('on_playback_queue_changed', 0); }, AddPlaylistItemToPlaybackQueue: (p, i) => { this.queue.push({ pl: p, item: i, h: P()[p].items[i] }); this.fire('on_playback_queue_changed', 0); },
      RemoveItemFromPlaybackQueue: i => { this.queue.splice(i, 1); this.fire('on_playback_queue_changed', 1); }, RemoveItemsFromPlaybackQueue: a => { this.queue = this.queue.filter((e, i) => !a.includes(i)); this.fire('on_playback_queue_changed', 1); },
      GetPlayingItemLocation: () => this.loc && !this.orphan ? { IsValid: true, PlaylistIndex: this.loc.pl, PlaylistItemIndex: this.loc.item } : { IsValid: false }, ExecutePlaylistDefaultAction: (p, i) => this.play(p, i)
    };
    const utils = {
      IsKeyPressed: k => this.keys.has(k), IsFile: p => p in this.files, FileTest: p => p in this.files, ReadUTF8: p => this.files[p], WriteTextFile: (p, t) => { this.files[p] = t; return true; },
      SetClipboardText: t => { this.textClip = t; }, GetClipboardText: () => this.textClip, ShowHtmlDialog: (a, html, o) => { this.dialog = { html, o }; },
      GetAlbumArtAsyncV2: () => ({ then: ok => { this.pending.push([() => ok(this.art ? { image: this.image(600, 600) } : null), []]); } })
    };
    const gdi = { Font: (n, s) => ({ name: n, size: s }), CreateImage: (w, h) => this.image(w, h), LoadSVG: (x, s) => this.image(s, s) };
    class FakeDate extends Date { static now() { return host.clock; } }
    class ActiveXObject { constructor() { host.xhr = this; this.readyState = 0; } open(m, u) { this.url = u; } setRequestHeader() {} send() {} abort() { this.aborted = true; } getResponseHeader() { return this.retry || null; } reply(s, b) { this.readyState = 4; this.status = s; this.responseText = typeof b === 'string' ? b : JSON.stringify(b); host.tick(150); } }
    this.ctx = null;
    const ctx = vm.createContext({ window, fb, plman, utils, gdi, console, Date: FakeDate, ActiveXObject });
    const run = f => vm.runInContext(fs.readFileSync(path.join(THEME, f), 'utf8'), ctx, { filename: f });
    ctx.include = run; run('main.js'); this.ctx = ctx; this.drain();
    return this;
  }
  // the Play order as the panel lists it: titles, * marks the current row
  playOrder() { return this.call('playOrderEntries').map(e => e.handle.tags.TITLE + (e.current ? '*' : '')).join(','); }
  visible() { return this.playlists.filter(p => !HIDDEN.test(p.name)).map(p => p.name).join(','); }
}
module.exports = { Host };
