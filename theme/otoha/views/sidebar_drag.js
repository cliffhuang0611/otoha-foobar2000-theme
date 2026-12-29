/* Drag playlist rows to change foobar2000's stored playlist order. */
var sidebarPlaylistDrag=null,sidebarPlaylistViewport=null,sidebarPlaylistTimer=null;
function beginSidebarPlaylistDrag(row,x,y){
  if(typeof plman.MovePlaylist!=='function')return;
  var names=[];for(var i=0;i<plman.PlaylistCount;i++)names.push(plman.GetPlaylistName(i));
  sidebarPlaylistDrag={from:row.i,x:x,y:y,moved:false,names:names,name:plman.GetPlaylistName(row.i)};
}
function sidebarPlaylistInsertion(x,y){
  var r=sidebarPlaylistViewport;
  if(!r||!sidebarPlaylistDrag||x<r.x0||x>=r.x1||y<r.y0||y>=r.y1)return null;
  var index=Math.max(0,Math.min(r.playlists.length,Math.floor((y-r.y0+navScroll+r.rh/2)/r.rh)));
  return {index:index,y:Math.max(r.y0,Math.min(r.y1-1,r.y0+index*r.rh-navScroll))};
}
function stopSidebarPlaylistScroll(){if(sidebarPlaylistTimer!==null){window.ClearInterval(sidebarPlaylistTimer);sidebarPlaylistTimer=null;}}
function sidebarPlaylistScrollDirection(){
  if(!sidebarPlaylistDrag||!sidebarPlaylistDrag.moved||!sidebarPlaylistInsertion(mx,my))return 0;
  var r=sidebarPlaylistViewport;
  return my<r.y0+28&&navScroll>0?-1:my>r.y1-28&&navScroll<NAV_MAX?1:0;
}
function updateSidebarPlaylistDrag(x,y){
  var d=sidebarPlaylistDrag;if(!d)return;
  if(!d.moved&&Math.abs(x-d.x)+Math.abs(y-d.y)<6)return;
  d.moved=true;drag='playlistorder';clearPlaylistNameTooltip();
  if(!sidebarPlaylistScrollDirection())stopSidebarPlaylistScroll();
  else if(sidebarPlaylistTimer===null)sidebarPlaylistTimer=window.SetInterval(function(){
    var dir=sidebarPlaylistScrollDirection();if(!dir){stopSidebarPlaylistScroll();return;}
    navScroll=navScrollT=clampPx(navScroll+dir*14,NAV_MAX);repaintAll();
  },40);
  repaintAll();
}
function sidebarPlaylistMoveTarget(playlists,from,before){
  var at=playlists.indexOf(from);if(at<0)return -1;
  var remaining=playlists.filter(function(pl){return pl!==from;}),slot=before-(at<before?1:0);
  slot=Math.max(0,Math.min(slot,remaining.length));
  var proposed=remaining.slice();proposed.splice(slot,0,from);
  if(proposed.every(function(pl,i){return pl===playlists[i];}))return -1;
  if(slot<remaining.length){var target=remaining[slot];return target-(from<target?1:0);}
  var last=remaining[remaining.length-1];return last+(from>last?1:0);
}
function remapMovedPlaylistIndex(index,from,to){
  if(index===from)return to;
  if(from<to&&index>from&&index<=to)return index-1;
  if(from>to&&index>=to&&index<from)return index+1;
  return index;
}
/* foobar identifies playlists by position, so deleting, moving or inserting one shifts the rest.
   Anything here that remembers a position has to follow. Otoha's own edits say exactly what moved
   (playlistChangeHint); changes made elsewhere are worked out from the names before and after.
   Whichever runs first, the direct call or on_playlists_changed, consumes the hint, so a change is
   applied exactly once. */
var playlistNames=null,playlistChangeHint=null;
function readPlaylistNames(){var a=[];for(var i=0;i<plman.PlaylistCount;i++)a.push(plman.GetPlaylistName(i));return a;}
// returns a function old index -> new index (-1 = gone), or null when nothing moved
function playlistIndexMap(before,after){
  var n=before.length,m=after.length,p=0,s=0;
  while(p<n&&p<m&&before[p]===after[p])p++;
  while(s<n-p&&s<m-p&&before[n-1-s]===after[m-1-s])s++;
  if(p===n&&n<=m)return null;                        // unchanged, or only appended to
  if(n===m){                                         // a rename keeps positions; a move permutes names
    if(before.slice().sort().join('\u0001')!==after.slice().sort().join('\u0001'))return null;
  }
  return function(i){
    if(i<p)return i;
    if(i>=n-s)return i+m-n;
    var name=before[i],at=after.indexOf(name,p);
    return at>=p&&at<m-s?at:-1;
  };
}
function remapPlaylistReferences(remap){
  var kept=[],pos=-1,i,page,to;
  for(i=0;i<navPages.length;i++){
    page=navPages[i];to=page.pl>=0?remap(page.pl):page.pl;
    if(page.view==='playlist'&&to<0)continue;        // its playlist is gone: nothing to go back to
    page.pl=to;if(page.view==='playlist')page.key='playlist:'+to;
    if(!kept.length||kept[kept.length-1].key!==page.key)kept.push(page);
    if(i<=navPos)pos=kept.length-1;
  }
  navPages=kept;navPos=pos;
  if(shuffleHandoff&&(shuffleHandoff.pl=remap(shuffleHandoff.pl))<0)dropOrphanedHandoff();
  if(playOrderPreview&&(playOrderPreview.pl=remap(playOrderPreview.pl))<0)playOrderPreview=null;
  if(dupWatch&&(dupWatch.pl=remap(dupWatch.pl))<0){if(dupWatch.timer)window.ClearTimeout(dupWatch.timer);dupWatch=null;}
  if(dupPrompt&&(dupPrompt.pl=remap(dupPrompt.pl))<0)dupPrompt=null;
  if(renameEdit&&(renameEdit.pl=remap(renameEdit.pl))<0)renameEdit=null;
  if(confirmDel&&confirmDel.pl!==undefined&&(confirmDel.pl=remap(confirmDel.pl))<0)confirmDel=null;
  if(ctxMenu&&(ctxMenu.kind==='pl'||ctxMenu.kind==='song')){ctxMenu=null;CTX_HB=[];}   // its targets are positions too
  if(navRevealPl>=0)navRevealPl=remap(navRevealPl);
  if(filterScope.indexOf('pl:')===0){
    to=remap(Number(filterScope.slice(3)));
    if(to>=0)filterScope='pl:'+to;else{filterOpen=false;filterQuery='';filterScope='';}
  }
  if(trackSel.context.indexOf('pl:')===0)clearTrackSelection();
}
/* The hand-off is Otoha's own bookmark in the native queue, not something the user queued. Once its
   playlist is gone it would play as a stray track, so remove it and carry on in the current order. */
function dropOrphanedHandoff(){
  var h=shuffleHandoff.handle,q=plman.GetPlaybackQueueContents();shuffleHandoff=null;
  for(var i=q.length-1;i>=0;i--)if(q[i].PlaylistIndex<0&&sameHandle(q[i].Handle,h)){
    upNextMutation++;try{plman.RemoveItemFromPlaybackQueue(i);}finally{upNextMutation--;}
    return;
  }
}
function syncPlaylistReferences(){
  var hint=playlistChangeHint,before=playlistNames,after=readPlaylistNames(),map=null;
  playlistChangeHint=null;playlistNames=after;
  if(hint)map=hint.removed!==undefined
    ?function(i){return i===hint.removed?-1:i>hint.removed?i-1:i;}
    :function(i){return remapMovedPlaylistIndex(i,hint.from,hint.to);};
  else if(before)map=playlistIndexMap(before,after);
  if(!map)return;
  invalidateItems();remapPlaylistReferences(map);persistQueueState();
}
function finishSidebarPlaylistDrag(x,y){
  var d=sidebarPlaylistDrag,target=sidebarPlaylistInsertion(x,y),playlists=sidebarPlaylistViewport?sidebarPlaylistViewport.playlists.slice():[];
  cancelSidebarPlaylistDrag();
  if(!d||!d.moved)return false;
  trackClickModifiers=null;
  if(!target||d.names.length!==plman.PlaylistCount)return true;
  for(var i=0;i<d.names.length;i++)if(plman.GetPlaylistName(i)!==d.names[i])return true;
  var to=sidebarPlaylistMoveTarget(playlists,d.from,target.index);if(to<0)return true;
  var active=plman.ActivePlaylist,scroll=firstRow,scrollTarget=firstRowT;
  try{
    playlistChangeHint={from:d.from,to:to};
    if(plman.MovePlaylist(d.from,to)===false)throw new Error('Playlist movement was rejected.');
    syncPlaylistReferences();
    var nextActive=remapMovedPlaylistIndex(active,d.from,to);
    if(plman.ActivePlaylist!==nextActive)restoreActivePlaylist(nextActive);
    firstRow=scroll;firstRowT=scrollTarget;clearTrackSelection();invalidateItems();persistQueueState();
  }catch(e){playlistChangeHint=null;fb.ShowPopupMessage('Could not reorder playlists: '+String(e),'Otoha');}
  repaintAll();return true;
}
function cancelSidebarPlaylistDrag(){stopSidebarPlaylistScroll();sidebarPlaylistDrag=null;if(drag==='playlistorder')drag=null;repaintAll();}
function drawSidebarPlaylistDrag(gr){
  var d=sidebarPlaylistDrag;if(!d||!d.moved)return;
  var target=sidebarPlaylistInsertion(mx,my),r=sidebarPlaylistViewport;
  if(target)gr.FillSolidRect(r.x0+10,target.y-1,r.x1-r.x0-24,2,COL.accent);
  var w=Math.min(260,W-16),h=62,x=Math.max(8,Math.min(mx+3,W-w-8)),y=Math.max(8,Math.min(my+3,H-h-8));
  gr.FillRoundRect(x,y,w,h,8,8,COL.elev);strokeRound(gr,x,y,w,h,8,1,COL.line);
  tL(gr,d.name,FONT.pl,COL.text,x+12,y+8,w-24,22);
  tL(gr,'Move playlist',FONT.plSub,COL.accent,x+12,y+33,w-24,18);
}
