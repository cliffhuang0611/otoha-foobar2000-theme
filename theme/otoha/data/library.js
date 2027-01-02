/* otoha/data/library.js -- library + playlist data: handles, title-format passes, indices, sort order
   Part of Otoha, a local music theme for foobar2000. Loaded by main.js;
   every module shares one global scope, so load order is set there. */

/* Playlist name/count are read once per playlist instead of once per card per frame -- these
   are interop calls into foobar, and the draw loops ran dozens of them every paint. Cleared by
   invalidateItems(), which every callback that can change a playlist's name or contents goes
   through -- switching between playlists is not one of them and deliberately keeps the caches. */
var plNameCache={}, plCountCache={};
function plName(pi){ if(!plNameCache.hasOwnProperty(pi)) plNameCache[pi]=plman.GetPlaylistName(pi); return plNameCache[pi]; }
function plCount(pi){ if(!plCountCache.hasOwnProperty(pi)) plCountCache[pi]=plman.PlaylistItemCount(pi); return plCountCache[pi]; }
// memoised per paint: drawNav and drawHome both call this, so it ran twice on every frame
var visPlCache=null;
function visiblePlaylists(){
  if(visPlCache) return visPlCache;
  var a=[]; for(var i=0;i<plman.PlaylistCount;i++) if(!isHiddenPl(plName(i))) a.push(i);
  visPlCache=a; return a;
}

/* The library handle list was fetched separately by getArtistList, getSongsIdx, getSearchIdx,
   loadArtist, libCovers and libCount, and the same title-formatting fields were evaluated across
   the whole library by two or three of them independently. Both are now fetched once and shared;
   invalidateLibrary() clears them alongside everything else derived from the library. */
var libItems_=null, libTFCache={};
function libItems(){
  if(libItems_===null){
    try{
      libItems_=fb.GetLibraryItems();
      // Foobar's folder monitor may lag behind a confirmed file operation.
      for(var i=libItems_.Count-1;i>=0;i--){
        var path=libItems_[i].Path;
        if(missingLibraryFiles[path]){
          if(localFileExists(path)===false)libItems_.RemoveById(i);
          else delete missingLibraryFiles[path];
        }
      }
    }catch(e){ libItems_=null; }
  }
  return libItems_;
}
function libTF(field){
  if(libTFCache.hasOwnProperty(field)) return libTFCache[field];
  var lib=libItems(), out=[];
  if(lib && lib.Count){ try{ out=TF[field].EvalWithMetadbs(lib); }catch(e){ out=[]; } }
  if(field==='year')for(var i=0;i<out.length;i++){
    var year=String(out[i]||'').replace(/^\s+|\s+$/g,'');
    out[i]=/^0+$/.test(year)||year==='?'?'':year;
  }
  libTFCache[field]=out; return out;
}

/* ------------------------- library-backed artist list ------------------------- */
var artistList=null, artistTracksMap=null, artistCandCache={};
function getArtistList(){
  if(artistList) return artistList;
  var lib=libItems();
  var out=[]; artistTracksMap=Object.create(null);
  if(lib && lib.Count){
    // "ABBA" and "Abba" are one artist; the first spelling in the library names the entry
    var names=libTF('artistName'), seen=Object.create(null);
    for(var i=0;i<names.length;i++){
      var nm=names[i]; if(!nm) continue;
      var ak=nm.toLowerCase();
      if(!seen[ak]){ seen[ak]=nm; artistTracksMap[nm]=[]; out.push({name:nm, handle:lib[i]}); }
      artistTracksMap[seen[ak]].push(lib[i]);
    }
    out.sort(function(a,b){ var an=a.name.toLowerCase(), bn=b.name.toLowerCase(); return an<bn?-1:(an>bn?1:0); });
  }
  artistList=out; return out;
}
/* artist avatar = the first of the artist's albums that actually HAS art, not simply their first
   track -- one untagged opener used to leave the whole artist on a placeholder. The candidates are
   one track per album (scan capped like plCovers, since a prolific artist's list can be long);
   coverPick settles on the first with art as they resolve, and the fallback stands in meanwhile. */
var ARTIST_CAND_SCAN=24;                 // albKey() is an interop call: bound the scan, cache the result
function artistCands(name,fallback){
  if(artistCandCache.hasOwnProperty(name)) return artistCandCache[name];
  var list=artistTracksMap?artistTracksMap[name]:null, out=[], seen={}, i, h, k;
  if(!list) return fallback?[fallback]:[];   // map not built yet -> guess, but don't cache the guess
  var cap=Math.min(list.length,ARTIST_CAND_SCAN);
  for(i=0;i<cap && out.length<COVER_CANDS;i++){
    h=list[i]; if(!h) continue; k=albKey(h); if(seen[k]) continue;
    seen[k]=1; out.push(h);
  }
  if(!out.length && fallback) out.push(fallback);
  artistCandCache[name]=out; return out;
}
// the bulk warm pass's cheap guess -- no candidate scan, no album dedupe
function artistFirst(name,fallback){ var l=artistTracksMap?artistTracksMap[name]:null; return (l&&l.length)?l[0]:fallback; }
function artistCover(name,fallback){
  var c=artistCands(name,fallback), p=coverPick('ar|'+name,c,1);
  if(p.list.length) return p.list[0];
  return c.length?c[0]:(fallback||null);          // still choosing -> the old first-track guess
}
// false while the scan can still move the choice: baking a card now would freeze its placeholder
function artistCoverReady(name,fallback){ return coverPick('ar|'+name,artistCands(name,fallback),1).done; }
function loadArtist(name){
  viewArtist=name; artScroll=0; artistRowStart=0; artistAlbums=[];
  var lib=libItems();
  if(!lib || !lib.Count) return;
  var arts=libTF('artistName'), albs=libTF('album'),
      titles=libTF('title'), lens=libTF('len'), yrs=libTF('year'), nums=libTF('trackno'), discs=libTF('discno');
  var map=Object.create(null), order=[], want=String(name).toLowerCase();
  for(var i=0;i<arts.length;i++){
    if(String(arts[i]).toLowerCase()!==want) continue;
    var title=albs[i]||'Unknown Album', al=title.toLowerCase();
    if(!map[al]){ map[al]={album:title, handle:lib[i], year:yrs[i], tracks:[]}; order.push(al); }
    map[al].tracks.push({title:titles[i], dur:lens[i], handle:lib[i], trackNo:parseTagNumber(nums[i]), discNo:parseTagNumber(discs[i]), ordinal:i});
  }
  for(var j=0;j<order.length;j++){
    var album=map[order[j]];
    album.tracks.sort(albumTrackCompare);
    album.display=albumDisplayRows(album.tracks);
    artistAlbums.push(album);
  }
}

/* ---- "All Songs" library view: one index of every library track (built once, invalidated by
   the library callbacks), expanded into a flat ROW list of headers + tracks in display order,
   each carrying its own height + precomputed y. Grouping only re-sorts the index, never re-reads
   the library. Rows: {k:'g1'|'g2'|'t'}; headers also carry kind:'artist'|'album'. */
var songsIdx=null, songsRows=null, songsTracks=null, songsContentH=0, songsTotalSec=0;
var songsGroup=window.GetProperty('otoha.songsGroup','both'),songsScroll=0,songsScrollT=0,SONGS_MAXPX=0;
var sgMenuOpen=false, SG_HB=[], HB_SG=null, HB_ALLSONGS=null, HB_RGNORM=null;
var SONGS_GROUPS=[['No grouping','none'],['By artist','artist'],['By album','album'],['By artist & album','both']];
/* ---- group-list metrics: one indent step per nesting level (SG_IND) and one shared vertical
   rhythm per header -- GAP above (the divider sits at its top), artwork, PADB below. Header
   heights are DERIVED from those parts so every tier lands on the same grid. SG_H1B is the
   artist banner (same block in a slab). SG_CROP is the over-paint band hiding the top partial
   row (no clip API); it must exceed the tallest thing a row paints above its own top edge. */
var SG_IND=32, SG_GAP1=24, SG_GAP2=14, SG_PADB1=12, SG_PADB2=10;
var SG_ART1=56, SG_ART2=44, SG_TGAP=18, SG_SLABP=10;
var SG_H1=SG_GAP1+SG_ART1+SG_PADB1;                  // 92  top-level header
var SG_H1B=SG_GAP1+SG_SLABP*2+SG_ART1+SG_PADB1;      // 112 artist banner (slab around artwork)
var SG_H2=SG_GAP2+SG_ART2+SG_PADB2;                  // 68  nested header
var SG_TRH=44, SHEAD=312, SG_CROP=96;
function getSongsIdx(){
  if(songsIdx) return songsIdx;
  var lib=libItems();
  var out=[]; songsTotalSec=0;
  if(lib && lib.Count){
    var ti=libTF('title'), ar=libTF('artist'), aa=libTF('artistName'),
        al=libTF('album'), ln=libTF('len'), ls=libTF('lensec'),
        ak=libTF('albkey'), tn=libTF('trackno'), dn=libTF('discno'), yr=libTF('year');
    for(var i=0;i<ti.length;i++){
      songsTotalSec+=parseInt(ls[i],10)||0;
      var eT=ti[i]||'', eR=ar[i]||'', eA=aa[i]||'Unknown Artist', eL=al[i]||'Unknown Album';
      // sort keys are lowercased once here instead of on every comparison inside cmpStr; a sort
      // does n*log(n) comparisons, so doing it per-comparison scales as badly as the sort itself
      out.push({h:lib[i], title:eT, artist:eR, aartist:eA,
                album:eL, len:ln[i], artkey:ak[i], kG:String(ak[i]||'').toLowerCase(), year:yr[i]||'', tn:parseTagNumber(tn[i]),dn:parseTagNumber(dn[i]),
                kT:eT.toLowerCase(), kR:eR.toLowerCase(), kA:eA.toLowerCase(), kL:eL.toLowerCase()});
    }
  }
  songsIdx=out; return out;
}
/* Build steps for the All Songs view. The nine title-formatting passes are the bulk of the work
   and each is atomic, so they run one per tick rather than back to back; libTF memoises them, so
   getSongsIdx then finds everything cached and only has to assemble. */
var SONGS_FIELDS=['title','artist','artistName','album','len','lensec','albkey','trackno','discno','year'];
function songsSteps(){
  var steps=[], i;
  for(i=0;i<SONGS_FIELDS.length;i++) steps.push((function(f){ return function(){ libTF(f); }; })(SONGS_FIELDS[i]));
  steps.push(function(){ getSongsIdx(); });      // assembly only -- every field is cached by now
  steps.push(function(){ buildSongsRows(); });   // sort (atomic) + row layout
  steps.push(function(){ if(!rgStat) rgCompute(); });   // ReplayGain status for the Normalize pill
  return steps;
}
function songsReady(){ return !!songsRows; }
function cmpStr(a,b){ a=String(a).toLowerCase(); b=String(b).toLowerCase(); return a<b?-1:(a>b?1:0); }
function cmpK(a,b){ return a<b?-1:(a>b?1:0); }   // operands already lowercased once at index time
function cmpTrk(a,b){
  var ad=a.dn||2147483647,bd=b.dn||2147483647,at=a.tn||2147483647,bt=b.tn||2147483647;
  return (ad-bd)||(at-bt)||cmpStr(a.title,b.title);
}   // within an album: DISCNUMBER, TRACKNUMBER, then title

var collapsedGroups = (function(){
  var o = Object.create(null);
  try {
    var raw = window.GetProperty('otoha.collapsedGroups', '{}');
    var parsed = JSON.parse(raw);
    if(parsed && typeof parsed === 'object'){
      for(var k in parsed) if(parsed[k]) o[k] = true;
    }
  } catch(e){}
  return o;
})();

function saveCollapsedGroups(){
  try { window.SetProperty('otoha.collapsedGroups', JSON.stringify(collapsedGroups)); } catch(e){}
}

var HB_COLLAPSE = [];

function groupCollapseKey(scope, row){
  if(row.kind === 'artist') return scope + ':a:' + String(row.label).toLowerCase();
  return scope + ':al:' + String(row.sub || '').toLowerCase() + ':' + String(row.label).toLowerCase();
}

function isGroupCollapsed(scope, row){
  return !!collapsedGroups[groupCollapseKey(scope, row)];
}

function toggleGroupCollapse(scope, row){
  var k = groupCollapseKey(scope, row);
  if(collapsedGroups[k]) delete collapsedGroups[k];
  else collapsedGroups[k] = true;
  saveCollapsedGroups();
  if(scope === 'songs'){ if(songsIdx) buildSongsRows(); }
  else { plGroupedCache = null; }
  repaintAll();
}

var HB_COLLAPSE_ALL = null;

function areAnyGroupsExpanded(scope){
  var rows = (scope === 'songs') ? songsRows : (plGroupedCache ? plGroupedCache.rows : null);
  if(!rows) return true;
  for(var i=0; i<rows.length; i++){
    if((rows[i].k === 'g1' || rows[i].k === 'g2') && !rows[i].collapsed) return true;
  }
  return false;
}

function toggleAllGroups(scope){
  var collapse = areAnyGroupsExpanded(scope);
  var rows = (scope === 'songs') ? songsRows : (plGroupedCache ? plGroupedCache.rows : null);
  if(rows){
    for(var i=0; i<rows.length; i++){
      var r0 = rows[i];
      if(r0.k === 'g1' || r0.k === 'g2'){
        var k = groupCollapseKey(scope, r0);
        if(collapse) collapsedGroups[k] = true;
        else delete collapsedGroups[k];
      }
    }
  }
  saveCollapsedGroups();
  if(scope === 'songs'){ if(songsIdx) buildSongsRows(); }
  else { plGroupedCache = null; }
  repaintAll();
}

function buildSongsRows(){
  var idx=getSongsIdx().slice(0), g=songsGroup, rows=[], tracks=[], i;
  if(inlineFilterActive() && filterQuery.trim()) idx=idx.filter(function(t){return fuzzyTrackMatch(filterQuery,[t.title,t.artist,t.aartist,t.album]);});
  // compares the lowercase keys precomputed in getSongsIdx -- identical ordering to cmpStr, but
  // without re-lowercasing both operands on every one of the n*log(n) comparisons
  if(g==='artist')     idx.sort(function(a,b){ return cmpK(a.kA,b.kA)||cmpK(a.kL,b.kL)||cmpTrk(a,b); });
  else if(g==='album') idx.sort(function(a,b){ return cmpK(a.kL,b.kL)||cmpK(a.kA,b.kA)||cmpTrk(a,b); });
  else if(g==='both')  idx.sort(function(a,b){ return cmpK(a.kA,b.kA)||cmpK(a.kL,b.kL)||cmpTrk(a,b); });
  else                 idx.sort(function(a,b){ return cmpK(a.kT,b.kT)||cmpK(a.kR,b.kR); });
  var curA=null, curAl=null, ref1=null, ref2=null, n=0, trH=(g==='none')?M.rowH:SG_TRH;
  var h1=(g==='both')?SG_H1B:SG_H1;
  // group on the same lowercase keys the sort uses, or two spellings of one name would alternate
  for(i=0;i<idx.length;i++){
    var t=idx[i];
    if(g==='artist'){
      if(t.kA!==curA){ curA=t.kA; n=0; ref1={k:'g1',kind:'artist',label:t.aartist,sub:'',h:h1,handle:t.h,seed:t.aartist,count:0,albums:0,cands:[],ckey:''}; rows.push(ref1); }
    } else if(g==='album'){
      if(t.kG!==curAl){ curAl=t.kG; n=0; ref1={k:'g1',kind:'album',label:t.album,sub:t.aartist+(t.year?(' '+CH_DOT+' '+t.year):''),h:h1,handle:t.h,seed:t.artkey,count:0,albums:0,items:[]}; rows.push(ref1); }
    } else if(g==='both'){
      if(t.kA!==curA){ curA=t.kA; curAl=null; ref2=null; ref1={k:'g1',kind:'artist',label:t.aartist,sub:'',h:h1,handle:t.h,seed:t.aartist,count:0,albums:0,cands:[],ckey:''}; rows.push(ref1); }
      if(t.kG!==curAl){ curAl=t.kG; n=0; ref2={k:'g2',kind:'album',label:t.album,sub:t.year||'',h:SG_H2,handle:t.h,seed:t.artkey,count:0,items:[]}; rows.push(ref2); if(ref1) ref1.albums++; }
    }
    n++; tracks.push(t);
    var ti=tracks.length-1;
    // one candidate per album for the artist header's avatar -- the first with art wins (rowCover)
    if(ref1 && ref1.cands && ref1.ckey!==t.artkey && ref1.cands.length<COVER_CANDS){ ref1.ckey=t.artkey; ref1.cands.push(t.h); }
    rows.push({k:'t',t:t,n:(g==='none'?tracks.length:n),ti:ti,h:trH});
    if(ref1){ ref1.count++; if(ref1.items) ref1.items.push(ti); }
    if(ref2){ ref2.count++; if(ref2.items) ref2.items.push(ti); }
  }

  var visRows = [], skipG1 = false, skipG2 = false;
  for(i=0; i<rows.length; i++){
    var r0 = rows[i];
    if(r0.k === 'g1'){
    skipG1 = isGroupCollapsed('songs', r0);
    skipG2 = false;
    r0.collapsed = skipG1;
    visRows.push(r0);
    } else if(r0.k === 'g2'){
    if(skipG1) continue;
    skipG2 = isGroupCollapsed('songs', r0);
    r0.collapsed = skipG2;
    visRows.push(r0);
    } else {
    if(skipG1 || skipG2) continue;
    visRows.push(r0);
    }
  }
  rows = visRows;
  
  var yy=0, songPositions=[];
  for(i=0;i<rows.length;i++){
    rows[i].y=yy;
    if(rows[i].k==='t')songPositions[rows[i].ti]=yy;
    yy+=rows[i].h;
  }
  songsTrackY=songPositions;
  // link each row to its top-level header + record where the group ends, so the connector
  // rail still draws once the header itself has scrolled off the top
  var last=-1;
  for(i=0;i<rows.length;i++){
    if(rows[i].k==='g1'){ if(last>=0) rows[last].y1=rows[i].y; last=i; }
    else if(last>=0) rows[i].g1i=last;
  }
  if(last>=0) rows[last].y1=yy;
  songsRows=rows; songsTracks=tracks; songsContentH=yy+24;
}
// first row whose bottom is below the scroll position (binary search: thousands of rows)
function songsFirstAt(py){
  var lo=0, hi=songsRows.length-1, res=songsRows.length;
  while(lo<=hi){ var m=(lo+hi)>>1; if(songsRows[m].y+songsRows[m].h>py){ res=m; hi=m-1; } else lo=m+1; }
  return res;
}
function setSongsGroup(g){
  if(g!==songsGroup){ clearTrackSelection(); songsGroup=g; window.SetProperty('otoha.songsGroup',g); songsRows=null; songsScroll=songsScrollT=0; }
  sgMenuOpen=false; repaintAll();
}
function playSongsRow(ti){
  if(!songsTracks) return;
  var hs=[]; for(var i=0;i<songsTracks.length;i++) hs.push(songsTracks[i].h);
  playHandleList(hs,ti);
}

var plCacheMap={}, plHandleMap={}, plMetaMap={};
function getItems(pi){ if(!plCacheMap[pi]){ plCacheMap[pi]=plman.GetPlaylistItems(pi); } return plCacheMap[pi]; }
// The same list as a plain array: indexing the native list crosses into foobar for every item.
function getHandles(pi){
  if(!plHandleMap[pi]){ var it=getItems(pi), a=[], n=it?it.Count:0; for(var i=0;i<n;i++) a.push(it[i]); plHandleMap[pi]=a; }
  return plHandleMap[pi];
}
function getMeta(pi){
  if(!plMetaMap[pi]){
    var list=getItems(pi), secs=TF.lensec.EvalWithMetadbs(list), tot=0;
    for(var i=0;i<secs.length;i++) tot+=parseInt(secs[i],10)||0;
    plMetaMap[pi]={ title:TF.title.EvalWithMetadbs(list), artist:TF.artist.EvalWithMetadbs(list),
                    album:TF.album.EvalWithMetadbs(list), albumArtist:TF.artistName.EvalWithMetadbs(list), len:TF.len.EvalWithMetadbs(list), artkey:TF.albkey.EvalWithMetadbs(list),
                    totalSec:tot, keys:null };
  }
  return plMetaMap[pi];
}
/* Build steps for a playlist. getItems materialises the whole item list and each TF pass runs
   over it, so on a large playlist doing these back to back is exactly the stall being avoided --
   one per tick instead. plMetaMap is only published once every field is in, so a synchronous
   getMeta() elsewhere still sees either nothing or a complete record, never a half-built one. */
function metaSteps(pi){
  var list=null, m={title:null,artist:null,album:null,albumArtist:null,len:null,artkey:null,totalSec:0,keys:null};
  return [
    function(){ list=getItems(pi); },
    function(){ m.title=TF.title.EvalWithMetadbs(list); },
    function(){ m.artist=TF.artist.EvalWithMetadbs(list); },
    function(){ m.album=TF.album.EvalWithMetadbs(list); },
    function(){ m.albumArtist=TF.artistName.EvalWithMetadbs(list); },
    function(){ m.len=TF.len.EvalWithMetadbs(list); },
    function(){ m.artkey=TF.albkey.EvalWithMetadbs(list); },
    function(){ var s=TF.lensec.EvalWithMetadbs(list), t=0, i; for(i=0;i<s.length;i++) t+=parseInt(s[i],10)||0; m.totalSec=t; },
    function(){ if(!plMetaMap[pi]) plMetaMap[pi]=m; }   // a sync getMeta() may have won the race
  ];
}
function metaReady(pi){ return !!plMetaMap[pi]; }

// jobs={} cancels any build in flight: jobStep finds no entry for its key and simply stops, so a
// job that started against the old data can never publish it
function invalidateItems(){ queueViewportCache=null;plFilteredCache=null; plGroupedCache=null; plCacheMap={}; plHandleMap={}; plMetaMap={}; plCoverCache={}; coverPickCache={}; mosaicCache={}; warmed={}; plOrderMap={}; plNameCache={}; plCountCache={}; plCardCache={}; qMetaCache={}; visPlCache=null; warmJob=null; jobs={}; gates={}; rowGate={}; shelfHandles=null; }

/* ---- Playlist view sort: only reorders how rows are DISPLAYED. Native item indices (playback,
   row menu, drag targets) are untouched, so order[displayRow] maps to the real item index. */
var plSort='none', plSortDir='asc', plSortMenuOpen=false, PL_SORT_HB=[], HB_PLSORT=null, HB_PLSORTDIR=null;
var PL_SORTS=[['Default','none'],['Title','title'],['Artist','artist'],['Album','album']];
var plOrderMap={};
// Lowercase sort keys built once per playlist and reused across re-sorts, for the same reason as
// the All Songs index: cmpStr would otherwise lowercase both operands on every comparison.
function plKeys(pi){
  var meta=getMeta(pi);
  if(!meta.keys){
    var n=meta.title.length, t=[], a=[], l=[], i;
    for(i=0;i<n;i++){ t.push(String(meta.title[i]).toLowerCase()); a.push(String(meta.artist[i]).toLowerCase()); l.push(String(meta.album[i]).toLowerCase()); }
    meta.keys={t:t,a:a,l:l};
  }
  return meta.keys;
}
function buildPlOrder(pi){
  var meta=getMeta(pi), n=meta.title.length, order=[], i;
  for(i=0;i<n;i++) order.push(i);
  // Original order is the exact foobar playlist item order (including imported M3U8 order).
  // Do not reverse it merely because the last explicit sort used Descending.
  if(plSort==='none') return order;
  var k=plKeys(pi);
  if(plSort==='title') order.sort(function(a,b){ return cmpK(k.t[a],k.t[b])||cmpK(k.a[a],k.a[b]); });
  else if(plSort==='album') order.sort(function(a,b){ return cmpK(k.l[a],k.l[b])||cmpK(k.a[a],k.a[b])||cmpK(k.t[a],k.t[b]); });
  else order.sort(function(a,b){ return cmpK(k.a[a],k.a[b])||cmpK(k.l[a],k.l[b])||cmpK(k.t[a],k.t[b]); });
  if(plSortDir==='desc') order.reverse();
  return order;
}
function getPlOrder(pi){
  var meta=getMeta(pi), n=meta.title.length, c=plOrderMap[pi];
  if(!c || c.sort!==plSort || c.dir!==plSortDir || c.n!==n){ c={sort:plSort,dir:plSortDir,n:n,order:buildPlOrder(pi)}; plOrderMap[pi]=c; }
  return c.order;
}
/* Filter only the visible playlist rows. Original playlist item indices are retained, so
   playing a track, adding to queue, and bulk actions still target the correct file. */
var plFilteredCache=null;
function getPlVisibleOrder(pi){
  var order=getPlOrder(pi);
  if(!inlineFilterActive() || !filterQuery.trim()) return order;
  var q=filterQuery,cache=plFilteredCache;
  if(cache && cache.pi===pi && cache.query===q && cache.sort===plSort && cache.dir===plSortDir && cache.count===order.length) return cache.order;
  var m=getMeta(pi),filtered=[];
  for(var i=0;i<order.length;i++){
    var j=order[i];
    if(fuzzyTrackMatch(q,[m.title[j],m.artist[j],m.albumArtist[j],m.album[j]])) filtered.push(j);
  }
  plFilteredCache={pi:pi,query:q,sort:plSort,dir:plSortDir,count:order.length,order:filtered};
  return filtered;
}
// Entering Default never changes the remembered direction. When returning to a
// named sort, the user's last Ascending/Descending choice is restored.
function setPlSort(s){ plSort=s; plFilteredCache=null; plGroupedCache=null; plSortMenuOpen=false; repaintAll(); }
function togglePlSortDir(){ if(plSort==='none') return; plSortDir=(plSortDir==='asc')?'desc':'asc'; plFilteredCache=null; plGroupedCache=null; repaintAll(); }

/* ---- Playlist view grouping (mirrors All Songs grouping while preserving real playlist item indices) ---- */
var plGroup=window.GetProperty('otoha.plGroup','none'), plGroupMenuOpen=false, PL_GROUP_HB=[], HB_PLGROUP=null;
var plGroupedCache=null, PL_TRACK_Y=null;

function setPlGroup(g){
  if(g!==plGroup){ clearTrackSelection(); plGroup=g; window.SetProperty('otoha.plGroup',g); plGroupedCache=null; firstRow=firstRowT=0; }
  plGroupMenuOpen=false; repaintAll();
}

function plFirstAt(rows,py){
  var lo=0, hi=rows.length-1, res=rows.length;
  while(lo<=hi){ var m=(lo+hi)>>1; if(rows[m].y+rows[m].h>py){ res=m; hi=m-1; } else lo=m+1; }
  return res;
}

function getPlGroupedData(pi){
  var g=plGroup;
  if(g==='none') return null;
  var order=getPlVisibleOrder(pi);
  var q=inlineFilterActive()?filterQuery:'';
  var c=plGroupedCache;
  if(c && c.pi===pi && c.group===g && c.sort===plSort && c.dir===plSortDir && c.query===q && c.count===order.length) return c;

  var items=getItems(pi), meta=getMeta(pi);
  var list=[], i, j;
  for(i=0;i<order.length;i++){
    j=order[i];
    var h=items[j]; if(!h) continue;
    var eA=meta.albumArtist[j]||'Unknown Artist';
    var eL=meta.album[j]||'Unknown Album';
    var ak=meta.artkey[j]||'';
    list.push({
      j:j, h:h, title:meta.title[j]||'', artist:meta.artist[j]||'', aartist:eA,
      album:eL, len:meta.len[j]||'', artkey:ak,
      kA:eA.toLowerCase(), kG:String(ak).toLowerCase(), kL:eL.toLowerCase(), kT:String(meta.title[j]||'').toLowerCase(),
      origPos:i
    });
  }

  // Group contiguous tracks properly by sorting by Artist / Album while keeping original order inside
  if(g==='artist')     list.sort(function(a,b){ return cmpK(a.kA,b.kA)||cmpK(a.kL,b.kL)||(a.origPos-b.origPos); });
  else if(g==='album') list.sort(function(a,b){ return cmpK(a.kL,b.kL)||cmpK(a.kA,b.kA)||(a.origPos-b.origPos); });
  else if(g==='both')  list.sort(function(a,b){ return cmpK(a.kA,b.kA)||cmpK(a.kL,b.kL)||(a.origPos-b.origPos); });

  var rows=[], curA=null, curAl=null, ref1=null, ref2=null, n=0, trH=SG_TRH;
  var h1=(g==='both')?SG_H1B:SG_H1;
  for(i=0;i<list.length;i++){
    var t=list[i];
    if(g==='artist'){
      if(t.kA!==curA){ curA=t.kA; n=0; ref1={k:'g1',kind:'artist',label:t.aartist,sub:'',h:h1,handle:t.h,seed:t.aartist,count:0,albums:0,cands:[],ckey:''}; rows.push(ref1); }
    } else if(g==='album'){
      if(t.kG!==curAl){
      curAl=t.kG; n=0;
      ref1={k:'g1',kind:'album',label:t.album,sub:t.aartist,h:h1,handle:t.h,seed:t.artkey,count:0,albums:0,items:[]};
      rows.push(ref1);
      }
    } else if(g==='both'){
      if(t.kA!==curA){
      curA=t.kA; curAl=null;
      ref2=null;
      ref1={k:'g1',kind:'artist',label:t.aartist,sub:'',h:h1,handle:t.h,seed:t.aartist,count:0,albums:0,cands:[],ckey:''};
      rows.push(ref1);
      }
      if(t.kG!==curAl){
      curAl=t.kG; n=0; ref2={k:'g2',kind:'album',label:t.album,sub:'',h:SG_H2,handle:t.h,seed:t.artkey,count:0, items:[]}; rows.push(ref2); if(ref1) ref1.albums++; }
    }
    n++;
    if(ref1 && ref1.cands && ref1.ckey!==t.artkey && ref1.cands.length<COVER_CANDS){ ref1.ckey=t.artkey; ref1.cands.push(t.h); }
    rows.push({k:'t',t:t,j:t.j,n:n,h:trH});
    if(ref1) ref1.count++;
    if(ref2) ref2.count++;
    if(ref1 && ref1.items) ref1.items.push(t.j);
    if(ref2 && ref2.items) ref2.items.push(t.j);
  }

  var scope = 'pl:' + pi, visRows = [], skipG1 = false, skipG2 = false;
  for(i=0; i<rows.length; i++){
      var r0 = rows[i];
      if(r0.k === 'g1'){
        skipG1 = isGroupCollapsed(scope, r0);
        skipG2 = false;
        r0.collapsed = skipG1;
        visRows.push(r0);
      } else if(r0.k === 'g2'){
        if(skipG1) continue;
        skipG2 = isGroupCollapsed(scope, r0);
        r0.collapsed = skipG2;
        visRows.push(r0);
      } else {
        if(skipG1 || skipG2) continue;
        visRows.push(r0);
      }
  }
  rows = visRows;
  
  var yy=0, trackY={};
  for(i=0;i<rows.length;i++){
    rows[i].y=yy;
    if(rows[i].k==='t') trackY[rows[i].j]=yy;
    yy+=rows[i].h;
  }
  var last=-1;
  for(i=0;i<rows.length;i++){
    if(rows[i].k==='g1'){ if(last>=0) rows[last].y1=rows[i].y; last=i; }
    else if(last>=0) rows[i].g1i=last;
  }
  if(last>=0) rows[last].y1=yy;

  PL_TRACK_Y=trackY;
  c={pi:pi,group:g,sort:plSort,dir:plSortDir,query:q,count:order.length,rows:rows,contentH:yy+24,trackY:trackY};
  plGroupedCache=c;
  return c;
}
