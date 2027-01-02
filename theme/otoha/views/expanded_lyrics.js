/* Expanded lyrics is a navigation destination for the current/retained track, not a track snapshot. */
var HB_EXPAND_LYRICS=null,HB_MAIN_LYRICS_CLOSE=null;
var queueWidthLarge=propNum('Queue: large width',340),queueWidthSmall=propNum('Queue: compact width',240);
function requestedQueueWidth(){return W>=1180?Math.max(260,Math.min(520,queueWidthLarge)):Math.max(220,Math.min(360,queueWidthSmall));}
function queueResizeHit(x,y){return !fsMode&&R.queue&&R.queue.w>0&&Math.abs(x-(R.queue.x-M.gap/2))<=4&&y>=R.queue.y&&y<R.queue.y+R.queue.h;}
function storeQueueWidth(width){
  if(W>=1180){queueWidthLarge=width;try{window.SetProperty('Queue: large width',width);}catch(e){}}
  else{queueWidthSmall=width;try{window.SetProperty('Queue: compact width',width);}catch(e){}}
}
function resizeQueueFromPointer(x){
  var min=W>=1180?260:220,max=W>=1180?520:360;
  var width=Math.max(min,Math.min(max,W-M.gap-x-M.gap/2));
  if(W>=1180)queueWidthLarge=width;else queueWidthSmall=width;
  on_size(W,H);repaintAll();
}
function resetQueueWidth(){drag=null;storeQueueWidth(W>=1180?340:240);on_size(W,H);repaintAll();}
function prepareExpandedLyrics(){
  rightTab='queue';queueKeyboardFocus=false;
  if(W<1180){compactQueueOpen=true;compactQueueManual=true;layout();}
  updateNP();loadLyrics();lySnap=true;
}
function openExpandedLyrics(){
  if(view==='lyrics')return;
  navObserveView();view='lyrics';prepareExpandedLyrics();navObserveView();repaintAll();
}
function closeExpandedLyrics(){
  if(!navTravel(-1))view='home';
  rightTab='lyrics';loadLyrics();lySnap=true;repaintAll();
}
function setRightTab(tab){
  if(view==='lyrics'){rightTab='queue';repaintAll();return;}
  rightTab=tab;if(tab==='lyrics'){loadLyrics();lySnap=true;}else stopLyAnim();repaintAll();
}
function drawExpandLyricsButton(gr,r){
  var size=28,x=r.x+18+Math.ceil(gr.CalcTextWidth('Queue',FONT.tab)+gr.CalcTextWidth('Lyrics',FONT.tab))+36,y=r.y+14;
  HB_EXPAND_LYRICS={x0:x,y0:y,x1:x+size,y1:y+size};
  var hot=hv(x,y,x+size,y+size);
  gr.FillRoundRect(x,y,size,size,8,8,hot?COL.hover:COL.elev);
  drawIcon(gr,'microphone',view==='lyrics'?COL.accent:COL.text2,x,y,size,size,18);
}
function drawExpandedLyrics(gr,r){
  HB_LY_ACTION=[];loadLyrics();
  var pad=Math.min(28,Math.max(12,r.w/20)),x=r.x+pad,w=Math.max(1,r.w-pad*2),closeX=r.x+r.w-pad-32;
  tL(gr,'Lyrics',FONT.sect,COL.text,x,r.y+18,Math.max(1,w-48),28);
  tL(gr,npTitleStr||'Nothing ready to play',FONT.rowTitle,COL.text,x,r.y+54,w,26);
  tL(gr,npArtistStr,FONT.plSub,COL.text2,x,r.y+82,w,22);
  HB_MAIN_LYRICS_CLOSE={x0:closeX,y0:r.y+18,x1:closeX+32,y1:r.y+50};
  gr.FillRoundRect(closeX,r.y+18,32,32,10,10,hv(closeX,r.y+18,closeX+32,r.y+50)?COL.hover:COL.elev);
  drawIcon(gr,'dismiss',COL.text2,closeX,r.y+18,32,32,18);
  var top=r.y+120,bot=r.y+r.h-84;
  if(bot>top){
    if(noLyrics())tC(gr,NP?'No lyrics found':'Choose a track to view lyrics',FONT.sect,COL.text2,x,top+Math.max(0,(bot-top)/2-14),w,28);
    else if(lyrics.synced)drawRollingLyrics(gr,x,top,w,bot,FONT.fsLyric,COL.accent,'c');
    else drawStaticLyrics(gr,x,w,top,bot,FONT.fsLyric,0.55);
  }
  var bw=Math.min(260,w);drawLyricActions(gr,r.x+(r.w-bw)/2,r.y+r.h-48,bw);
}
