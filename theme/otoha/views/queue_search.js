/* otoha/views/queue_search.js -- search inside Play order, and Play next
   Part of Otoha, a local music theme for foobar2000. Loaded by main.js;
   every module shares one global scope, so load order is set there. */

/* The search only filters which rows are painted: every row keeps its real position in the order.
   Typing goes through the shared editor in search.js while queueFindTyping is set. */
var queueFindOpen=false,queueFindTyping=false,queueFindQuery='',queueFindHit=null,queueFindBar=null,queueFindCache=null,queueFindClosedAt=0;
var HB_QUEUE_FIND=null,HB_QUEUE_FIND_CLOSE=null,queueRevealTop=false;
function queueFindAvailable(){return !fsMode&&queueVisible()&&rightTab==='queue';}
function queueFindActive(){return queueFindOpen&&queueFindAvailable();}
function queueFindFocused(){return queueFindTyping&&queueFindActive();}
function queueFiltering(){return queueFindActive()&&!!queueFindQuery.trim();}
// Opens the box, or returns to it with the old query selected so that typing replaces it.
function openQueueFind(){
  if(!queueFindAvailable())return;
  if(!queueFindOpen){queueFindOpen=true;queueFindQuery='';}
  queueFindTyping=true;queueKeyboardFocus=true;
  resetEditSelection(queueFindQuery);applyKeyMode();startCaret();repaintAll();
}
// Hands the shared caret back to the main view's box, if it has one.
function blurQueueFind(){
  if(!queueFindTyping)return;
  queueFindTyping=false;if(drag==='queuefind')drag=null;
  searchCursor=searchAnchor=editText().length;searchViewStart=0;repaintAll();
}
function closeQueueFind(){
  blurQueueFind();
  queueFindOpen=false;queueFindQuery='';queueFindCache=null;queueFindClosedAt=Date.now();
  queueRevealTop=true;repaintAll();
}
// The search has done its job: show the full order around the current track, with the box still open.
function clearQueueFind(){
  if(!queueFiltering())return;
  queueFindQuery='';queueFindCache=null;queueRevealTop=true;
  if(queueFindTyping)resetEditSelection('');
}
function queueFindEdited(){queueSelection=null;queueScroll=0;}
// Positions of the matching entries. Same matching as the Ctrl+F filter in playlists.
function queueFindRows(entries){
  var c=queueFindCache;
  if(!c||c.entries!==entries){
    var list=songList(entries.map(function(e){return e.handle;}));
    c=queueFindCache={entries:entries,query:null,rows:null,fields:[TF.title,TF.artist,TF.artistName,TF.album].map(function(f){return f.EvalWithMetadbs(list);})};
  }
  if(c.query!==queueFindQuery){
    c.query=queueFindQuery;c.rows=[];
    for(var i=0;i<entries.length;i++)
      if(fuzzyTrackMatch(queueFindQuery,[c.fields[0][i],c.fields[1][i],c.fields[2][i],c.fields[3][i]]))c.rows.push(i);
  }
  return c.rows;
}

/* ------------------------- painting ------------------------- */
function drawQueueFindIcon(gr,x,y){
  HB_QUEUE_FIND={x0:x,y0:y,x1:x+28,y1:y+28};
  var over=hv(x,y,x+28,y+28);
  if(over)gr.FillRoundRect(x,y,28,28,7,7,COL.rowHover);
  drawIcon(gr,'search',over?COL.text:COL.text2,x,y,28,28,18);
}
function queueFindRect(){var b=queueFindBar;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:{x:R.queue.x,y:R.queue.y,w:R.queue.w,h:R.queue.h};}
function drawQueueFindBox(gr){
  var b=queueFindBar;if(!b)return;
  gr.FillSolidRect(b.x,b.y,b.w,b.h,COL.base);
  gr.FillRoundRect(b.x,b.y,b.w,b.h,b.h/2,b.h/2,COL.hover);
  drawIcon(gr,'search',COL.text2,b.x+12,b.y,16,b.h,16);
  var cx=b.x+b.w-32,cy=b.y+4,right=cx-2;
  HB_QUEUE_FIND_CLOSE={x0:cx,y0:cy,x1:cx+28,y1:cy+28};
  var over=hv(cx,cy,cx+28,cy+28);
  if(over)gr.FillRoundRect(cx,cy,28,28,14,14,COL.rowHover);
  drawIcon(gr,'dismiss',over?COL.text:COL.text2,cx,cy,28,28,14);
  if(queueFindQuery.trim()&&b.w>=220){
    var label=b.found+' of '+b.total,lw=Math.ceil(gr.CalcTextWidth(label,FONT.plSub))+2;
    tR(gr,label,FONT.plSub,COL.text2,right-lw,b.y,lw,b.h);right-=lw+8;
  }
  var tx=b.x+37;
  queueFindHit=drawEditText(gr,{x:tx,y:b.y,w:Math.max(1,right-tx),h:b.h,caret:18,font:FONT.rowTitle,text:queueFindQuery,
    active:queueFindFocused(),field:'playorder',hint:'Search play order',hintPad:6});
}

/* ------------------------- input ------------------------- */
function queueFindBoxHit(x,y){
  var b=queueFindBar;
  return !!(queueFindActive()&&b&&inRect(x,y,{x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h})&&!(HB_QUEUE_FIND_CLOSE&&inRect(x,y,HB_QUEUE_FIND_CLOSE)));
}
function queueFindMouseDown(x,y){
  if(!queueFindBoxHit(x,y)){
    if(!(HB_QUEUE_FIND_CLOSE&&inRect(x,y,HB_QUEUE_FIND_CLOSE)))blurQueueFind();
    return false;
  }
  var shift=false;try{shift=utils.IsKeyPressed(0x10);}catch(e){}
  if(!queueFindFocused()){openQueueFind();shift=false;}
  else if(imeComposing())return true;
  var pos=searchHitCursor(x);
  if(!shift)searchAnchor=pos;
  searchCursor=pos;drag='queuefind';caretOn=true;repaintAll();return true;
}
function queueFindClick(x,y){
  if(!queueFindAvailable())return false;
  if(HB_QUEUE_FIND&&inRect(x,y,HB_QUEUE_FIND)){openQueueFind();return true;}
  if(HB_QUEUE_FIND_CLOSE&&inRect(x,y,HB_QUEUE_FIND_CLOSE)){closeQueueFind();return true;}
  return false;
}
function queueFindDoubleClick(x,y){
  // The list moves up under the pointer when the box closes: a double-clicked X must not play a track.
  if(queuePaneHit(x,y)&&Date.now()-queueFindClosedAt<600)return true;
  if(!queueFindBoxHit(x,y))return false;
  if(queueFindFocused()&&!imeComposing())searchSelectWord(searchHitCursor(x));
  drag=null;return true;
}
// Keys while typing in the box. Returns false for the app-wide shortcuts it leaves alone.
function queueFindKeyDown(vkey,ctrl,shift,alt){
  if(alt)return vkey!==37&&vkey!==39;
  if(ctrl&&(vkey===76||vkey===78)||!ctrl&&(vkey===113||vkey===116))return false;
  if(vkey===27){if(!ctrl)closeQueueFind();return true;}
  if(vkey===13){
    // Some IMEs also deliver the Enter that confirmed a word.
    if(!ctrl&&Date.now()-ime.ended>=300)blurQueueFind();
    return true;
  }
  if(ctrl&&vkey===70){openQueueFind();return true;}
  if(vkey===33||vkey===34||vkey===38||vkey===40)return true;
  editKeyDown(vkey,ctrl,shift);return true;
}

/* ------------------------- Play next -------------------------
   Moves tracks to directly after the current one. A track already in Play order is moved, never
   copied; only a track that is not in it yet is added. Source playlists are not touched. */
function playNextQueueRows(selected){
  var entries=playOrderEntries(),picks=[];
  for(var i=0;i<selected.length;i++){var e=entries[selected[i].index];if(e&&!e.current)picks.push({index:selected[i].index,entry:e});}
  applyPlayNext(entries,picks,true);
}
function playNextHandles(handles){
  var entries=playOrderEntries();applyPlayNext(entries,playNextPicks(handles,entries),false);
}
// For each track: its nearest upcoming occurrence, else its latest played one, else a new entry.
function playNextPicks(handles,entries){
  var current=queueCurrentIndex(entries),where=Object.create(null),seen=Object.create(null),picks=[],i,key;
  for(i=0;i<handles.length;i++)where[handleKey(handles[i])]=[];
  for(i=0;i<entries.length;i++){key=handleKey(entries[i].handle);if(where[key])where[key].push(i);}
  for(i=0;i<handles.length;i++){
    key=handleKey(handles[i]);if(seen[key])continue;seen[key]=true;
    var at=where[key],index=-1;
    for(var j=0;j<at.length;j++){if(at[j]!==current)index=at[j];if(at[j]>current)break;}
    if(index>=0)picks.push({index:index,entry:entries[index]});
    else if(!at.length)picks.push({index:-1,entry:{handle:handles[i],current:false}});
  }
  return picks;
}
function applyPlayNext(entries,picks,fromQueue){
  if(!picks.length)return;
  var current=queueCurrentIndex(entries),taken=Object.create(null),kept=[],at=0,i;
  for(i=0;i<picks.length;i++)if(picks[i].index>=0)taken[picks[i].index]=true;
  for(i=0;i<entries.length;i++)if(!taken[i]){kept.push(entries[i]);if(i===current)at=kept.length;}
  var next=kept.slice(0,at).concat(picks.map(function(p){return p.entry;}),kept.slice(at));
  var same=next.length===entries.length&&next.every(function(e,k){return e===entries[k];});
  if(!same)commitQueueEdit(next,at-1);
  queueSelection=null;
  if(fromQueue)setQueueSelection(picks.map(function(p,k){return at+k;}),next,at);
  if(fromQueue&&queueFiltering()){clearQueueFind();openQueueFind();}   // shows the result, ready for the next search
  if(!queueFiltering())queueRevealTop=true;
  repaintAll();
}
