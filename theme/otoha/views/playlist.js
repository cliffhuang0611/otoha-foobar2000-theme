/* otoha/views/playlist.js -- playlist view, empty state, and the file drop zone
   Part of Otoha, a local music theme for foobar2000. Loaded by main.js;
   every module shares one global scope, so load order is set there. */

function drawPlaylist(gr,r){
  HB_COLLAPSE_ALL = null;
  HB_COLLAPSE = [];
  HB_TR=[]; HB_CARD=[]; HB_PLADD_FILES=null; HB_PLADD_FOLDER=null; HB_PLGROUP=null;
  var p=activePl();
  var metaOk=ensureBuilt('meta'+p.i,function(){ return metaReady(p.i); },function(){ return metaSteps(p.i); });
  if(!metaOk || !gateReady('plart'+p.i,rowHandlesPl(p.i),0,ROW_GATE_MS)){
    if(metaOk || skelVisible('meta'+p.i)) drawViewSkeleton(gr,r);
    return;
  }
  var compact = r.w < 1050;
  var headH = compact ? 168 : M.headH;
  gr.FillGradRect(r.x,r.y,r.w,headH,90,blend(artHue(plChoice(p.i).single,p.name),COL.base,0.42),COL.base,1.0);
  var ax=r.x+M.cpad, ay=r.y+(compact?18:44), art=compact?104:M.artSz;
  drawPlCover(gr,ax,ay,art,8,p.i,p.name);
  var rx0=r.x+r.w-M.cpad, sortDirW=38, ctrlGap=8;
  if(W<1180 && compactQueueOpen && R.queueW)
    rx0=Math.min(rx0,R.queue.x-M.gap-M.cpad);

  var availCtrl=Math.max(200,rx0-(r.x+M.cpad));
  var groupPillW=compact?Math.min(180,Math.floor((availCtrl-sortDirW-ctrlGap*2)*0.52)):216;
  var sortPillW=compact?Math.min(150,availCtrl-groupPillW-sortDirW-ctrlGap*2):180;
  var controlsTotalW=groupPillW+ctrlGap+sortPillW+ctrlGap+sortDirW;

  var tx=ax+art+(compact?16:24);
  var ctrlX=compact?Math.max(r.x+M.cpad,rx0-controlsTotalW):Math.max(tx,rx0-controlsTotalW);
  var ctrlY=compact?(r.y+headH-38-16):ay+142;
  var tw=compact?Math.max(50,rx0-tx):Math.max(120,ctrlX-12-tx);

  tL(gr,'PLAYLIST',FONT.eyebrow,COL.text,tx,ay+(compact?0:6),tw,18);
  tL(gr,p.name,fitHeaderFont(gr,p.name,tw),COL.text,tx,ay+(compact?22:28),tw,compact?38:84);
  var meta0=getMeta(p.i);
  if(!compact) tL(gr,p.count+' songs'+(meta0.totalSec>0?(' '+CH_DOT+' '+fmtDur(meta0.totalSec)):''),FONT.meta,COL.text2,tx,ay+150,tw,22);

  HB_PLGROUP=drawDropPill(gr,ctrlX,ctrlY,groupPillW,38,'Group: '+labelOf(SONGS_GROUPS,plGroup,'No grouping'),plGroupMenuOpen);
  var sortX=ctrlX+groupPillW+ctrlGap;
  HB_PLSORT=drawDropPill(gr,sortX,ctrlY,sortPillW,38,'Sort: '+labelOf(PL_SORTS,plSort,'Default'),plSortMenuOpen);
  drawSortDirBtn(gr,sortX+sortPillW+ctrlGap,ctrlY,sortDirW,38,plSort!=='none');

  if(plGroup !== 'none'){
  var allBtnW = 38, allBtnX = ctrlX - ctrlGap - allBtnW;
  var allHov = hv(allBtnX, ctrlY, allBtnX + allBtnW, ctrlY + 38);
  var anyOpen = areAnyGroupsExpanded('pl:' + p.i);
  gr.FillRoundRect(allBtnX, ctrlY, allBtnW, 38, 19, 19, allHov ? COL.hover : COL.pill);
  tC(gr, anyOpen ? '-' : '+', FONT.pl, COL.text, allBtnX, ctrlY, allBtnW, 38);
  HB_COLLAPSE_ALL = {x0:allBtnX, y0:ctrlY, x1:allBtnX+allBtnW, y1:ctrlY+38, scope:'pl:' + p.i};
  }
  
  // track list
  var lx=r.x+M.cpad, rx=r.x+r.w-M.cpad;
  var listTop=r.y+headH+8;
  if(inlineFilterActive())listTop+=62;
  var rowsTop=listTop+34, cropY=r.y+r.h, viewH=cropY-rowsTop;
  var order=getPlVisibleOrder(p.i);
  var visibleCount=order.length;
  var items=getItems(p.i), meta=getMeta(p.i), shufHere=npIsShuffleOf(p.name), loc=playingLoc();
  warmOnce('pl'+p.i,items);

  var g=plGroup, flat=(g==='none');

  if(flat){
    var numW=30, durW=64, cgap=16, rh=M.rowH;
    var showAlbum = (r.w>=620);
    var albumW=showAlbum?Math.max(85,Math.round((rx-lx-numW-durW-cgap*3)*0.34)):0;
    var titleX=lx+numW+cgap;
    var titleW=rx-lx-numW-durW-albumW-cgap*(showAlbum?3:2);
    var albumX=titleX+titleW+cgap;
    var contentH=visibleCount*rh, maxPx=Math.max(0,contentH-viewH);
    PL_MAXPX=maxPx;
    playlistDropView={pl:p.i,x0:lx-8,x1:rx+6,y0:rowsTop,y1:cropY,rh:rh,count:visibleCount};
    firstRow=clampPx(firstRow,maxPx); firstRowT=clampPx(firstRowT,maxPx);

    for(var d=Math.floor(firstRow/rh); d<visibleCount; d++){
      var ry=rowsTop+d*rh-firstRow; if(ry>=cropY) break;
      var j=order[d]; var h=items[j]; if(!h){ continue; }
      var isPlaying=(loc && loc.IsValid && loc.PlaylistIndex===p.i && loc.PlaylistItemIndex===j)
                    || (shufHere && sameHandle(h,NP));
      var isMenuRow=!!(ctxMenu && ctxMenu.kind==='track' && ctxMenu.pl===p.i && ctxMenu.item===j);
      var isHover=hv(r.x,ry,r.x+r.w,ry+rh)||isMenuRow;
      if(isTrackSelected({pl:p.i,item:j}) || isMenuRow) gr.FillRoundRect(lx-8,ry,rx-lx+16,rh,4,4,COL.rowActive);
      else if(isHover) gr.FillRoundRect(lx-8,ry,rx-lx+16,rh,4,4,COL.rowHover);
      var titleCol=isPlaying?COL.accent:COL.text;
      if(isHover) drawIcon(gr,'play',COL.text,lx,ry,numW,rh,14);
      else tL(gr,String(d+1),FONT.rowNum,isPlaying?COL.accent:COL.text2,lx,ry,numW,rh);
      var cs=40, cy=ry+(rh-cs)/2, alb=meta.album[j];
      drawCover(gr,titleX,cy,cs,3,h,alb||String(j),meta.artkey[j]);
      var ttx=titleX+cs+12, ttw=titleW-cs-12;
      tL(gr,meta.title[j],FONT.rowTitle,titleCol,ttx,ry+8,ttw,20);
      tL(gr,meta.artist[j],FONT.rowArtist,COL.text2,ttx,ry+30,ttw,16);
      if(showAlbum) tL(gr,alb,FONT.rowCell,COL.text2,albumX,ry,albumW,rh);
      tR(gr,meta.len[j],FONT.rowCell,COL.text2,rx-durW,ry,durW,rh);
      HB_TR.push({x0:lx-8,y0:ry,x1:rx+8,y1:ry+rh,pl:p.i,item:j,pgx0:lx,pgx1:lx+numW});
    }
    gr.FillSolidRect(r.x,rowsTop-rh,r.w,rh,COL.base);
    gr.FillSolidRect(r.x,cropY,r.w,M.pad+2,COL.black);
    if(p.count===0 && !inlineFilterActive()){ drawPlEmpty(gr,r,rowsTop-rh,cropY); return; }
    if(visibleCount===0 && inlineFilterActive()){
      drawInlineFilterBox(gr,r);
      tC(gr,'No matching tracks',FONT.sect,COL.text2,r.x,rowsTop+44,r.w,28);
      return;
    }
    tL(gr,'#',FONT.head,COL.text2,lx,listTop,numW,20);
    tL(gr,'TITLE',FONT.head,COL.text2,titleX,listTop,titleW,20);
    if(showAlbum) tL(gr,'ALBUM',FONT.head,COL.text2,albumX,listTop,albumW,20);
    drawIcon(gr,'clock',COL.text2,rx-16,listTop,16,20,15);
    gr.DrawLine(lx,listTop+26,rx,listTop+26,1,COL.line);
    drawScrollbar(gr,rx+8,rowsTop,viewH,firstRow,maxPx,viewH,contentH,hv(r.x,r.y,r.x+r.w,cropY)||drag==='scroll');
  } else {
    // Grouped playlist rendering (mirrors drawSongs)
    var gdata=getPlGroupedData(p.i), grows=gdata.rows;
    var tind=(g==='both'?SG_IND*2:SG_IND);
    var showArtistCol=(g==='album');
    var gnumW=36, gdurW=64, gcgap=16;
    var gnumX=lx+tind, gtitleX=gnumX+gnumW+gcgap;
    var gcolW=showArtistCol?Math.round((rx-gtitleX-gdurW-gcgap*2)*0.28):0;
    var gcolX=rx-gdurW-gcgap-gcolW;
    var gtitleW=(gcolW?gcolX:rx-gdurW)-gcgap-gtitleX;

    var gcontentH=gdata.contentH, gmaxPx=Math.max(0,gcontentH-viewH);
    PL_MAXPX=gmaxPx;
    playlistDropView=null; // disable row-reordering drag when grouped
    firstRow=clampPx(firstRow,gmaxPx); firstRowT=clampPx(firstRowT,gmaxPx);

    if(p.count===0 && !inlineFilterActive()){
      gr.FillSolidRect(r.x,rowsTop-SG_CROP,r.w,SG_CROP,COL.base);
      gr.FillSolidRect(r.x,cropY,r.w,M.pad+2,COL.black);
      drawPlEmpty(gr,r,rowsTop-SG_CROP,cropY); return;
    }
    if(visibleCount===0 && inlineFilterActive()){
      gr.FillSolidRect(r.x,rowsTop-SG_CROP,r.w,SG_CROP,COL.base);
      gr.FillSolidRect(r.x,cropY,r.w,M.pad+2,COL.black);
      drawInlineFilterBox(gr,r);
      tC(gr,'No matching tracks',FONT.sect,COL.text2,r.x,rowsTop+44,r.w,28);
      return;
    }

    var j0=plFirstAt(grows,firstRow);
    if(g==='both' && j0<grows.length){
      var q0=(grows[j0].g1i!==undefined)?grows[j0].g1i:j0;
      for(var q=q0;q<grows.length;q++){
        var gq=grows[q]; if(gq.k!=='g1') continue;
        var rt=rowsTop+gq.y+gq.h-firstRow-4, rb=rowsTop+(gq.y1||0)-firstRow-8;
        if(rt>=cropY) break;
        var t0=Math.max(rt,rowsTop), t1=Math.min(rb,cropY);
        if(t1>t0) gr.FillSolidRect(lx+SG_IND/2-1,t0,2,t1-t0,RGBA(255,255,255,30));
      }
    }
    for(var idxR=j0; idxR<grows.length; idxR++){
      var row=grows[idxR], ry=rowsTop+row.y-firstRow, gh=row.h;
      if(ry>=cropY) break;
      var vy0=Math.max(ry,rowsTop), vy1=Math.min(ry+gh,cropY);
      if(vy1<=vy0) continue;
      if(row.k==='t'){
        var t=row.t, j=row.j;
        var isPlaying=(loc && loc.IsValid && loc.PlaylistIndex===p.i && loc.PlaylistItemIndex===j)
                      || (shufHere && sameHandle(t.h,NP));
        var isMenuRow=!!(ctxMenu && ctxMenu.kind==='track' && ctxMenu.pl===p.i && ctxMenu.item===j);
        var isHover=hv(lx-8,vy0,rx+8,vy1)||isMenuRow;
        if(isTrackSelected({pl:p.i,item:j}) || isMenuRow) gr.FillRoundRect(lx-8,ry,rx-lx+16,gh,4,4,COL.rowActive);
        else if(isHover) gr.FillRoundRect(lx-8,ry,rx-lx+16,gh,4,4,COL.rowHover);
        if(isHover) drawIcon(gr,'play',COL.text,gnumX,ry,gnumW,gh,14);
        else tR(gr,String(row.n),FONT.rowNum,isPlaying?COL.accent:COL.text2,gnumX,ry,gnumW-8,gh);
        tL(gr,t.title,FONT.rowTitle,isPlaying?COL.accent:COL.text,gtitleX,ry,gtitleW,gh);
        if(showArtistCol) tL(gr,t.artist,FONT.rowCell,COL.text2,gcolX,ry,gcolW,gh);
        tR(gr,t.len,FONT.rowCell,COL.text2,rx-gdurW,ry,gdurW,gh);
        HB_TR.push({x0:lx-8,y0:vy0,x1:rx+8,y1:vy1,pl:p.i,item:j,pgx0:gnumX,pgx1:gnumX+gnumW});
      } else {
        var nest=(row.k==='g2'), isArt=(row.kind==='artist'), banner=(isArt && g==='both');
        var gap=nest?SG_GAP2:SG_GAP1, acs=nest?SG_ART2:SG_ART1;
        var blockTop=ry+gap, blockH=gh-gap-(nest?SG_PADB2:SG_PADB1);
        var hx=lx+(nest?SG_IND:0), hy=blockTop+(banner?SG_SLABP:0);
        if(idxR>0 && !nest && ry+2>=rowsTop) gr.DrawLine(lx,ry+2,rx,ry+2,banner?2:1,COL.line);
        var hb0=Math.max(blockTop-(banner?0:4),rowsTop), hb1=vy1;
        var hHov=hb1>hb0 && hv(lx-8,hb0,rx+8,hb1);
        if(banner) gr.FillRoundRect(lx-8,blockTop,rx-lx+16,blockH,8,8,hHov?COL.hover:RGB(34,34,34));
        else if(hHov) gr.FillRoundRect(lx-8,blockTop-4,rx-lx+16,blockH+8,6,6,COL.rowHover);
        if(isArt) drawCircle(gr,hx,hy,acs,rowCover(row),row.label);
        else drawRounded(gr,hx,hy,acs,5,row.handle,row.seed);
        var htx=hx+acs+SG_TGAP, htw=rx-htx;
        var eyeH=banner?16:0, nameH=nest?22:26, subH=16;
        var ty0=Math.round(hy+acs/2-(eyeH+nameH+subH)/2);
        var sub=banner?(fmtNum(row.albums||1)+' album'+((row.albums||1)===1?'':'s')+'  '+CH_DOT+'  '+fmtNum(row.count)+' songs')
                      :((row.sub?row.sub+'  '+CH_DOT+'  ':'')+fmtNum(row.count)+' songs');
        if(banner) tL(gr,'ARTIST',FONT.eyebrow,COL.text3,htx,ty0,htw,eyeH);
        tL(gr,row.label,nest?FONT.sect:FONT.sect2,COL.text,htx,ty0+eyeH,htw,nameH);
        tL(gr,sub,FONT.plSub,COL.text2,htx,ty0+eyeH+nameH,htw,subH);
        
        var colBtnW = 32, colBtnX = rx - colBtnW;
        if(hb1>hb0){
          var chev = row.collapsed ? '+' : '-';
          var cHov = hv(colBtnX, hb0, rx+8, hb1);
          tC(gr, chev, FONT.sect2, cHov ? COL.accent : COL.text2, colBtnX, blockTop, colBtnW, blockH);
          HB_COLLAPSE.push({x0:colBtnX, y0:hb0, x1:rx+8, y1:hb1, scope:(view==='songs'?'songs':'pl:'+p.i), row:row});
          
          if(isArt) HB_CARD.push({x0:lx-8,y0:hb0,x1:rx+8,y1:hb1,kind:'artist',id:row.label});
          else HB_CARD.push({x0:lx-8,y0:hb0,x1:rx+8,y1:hb1,kind:'pl_album_sel',pl:p.i,items:row.items});
        }
      }
    }
    gr.FillSolidRect(r.x,rowsTop-SG_CROP,r.w,SG_CROP,COL.base);
    gr.FillSolidRect(r.x,cropY,r.w,M.pad+2,COL.black);

    tR(gr,'#',FONT.head,COL.text2,gnumX,listTop,gnumW-8,20);
    tL(gr,'TITLE',FONT.head,COL.text2,gtitleX,listTop,gtitleW,20);
    if(showArtistCol) tL(gr,'ARTIST',FONT.head,COL.text2,gcolX,listTop,gcolW,20);
    drawIcon(gr,'clock',COL.text2,rx-16,listTop,16,20,15);
    gr.DrawLine(lx,listTop+26,rx,listTop+26,1,COL.line);
    drawScrollbar(gr,rx+8,rowsTop,viewH,firstRow,gmaxPx,viewH,gcontentH,hv(r.x,r.y,r.x+r.w,cropY)||drag==='scroll');
  }

  if(plDropHover){
    var iy=rowsTop-M.rowH, ih=cropY-iy, ix=lx-12, iw=rx-lx+24, ir=Math.min(12,iw/2,ih/2);
    gr.FillRoundRect(ix,iy,iw,ih,ir,ir,colorAlpha(COL.accent,20));
    strokeRound(gr,ix,iy,iw,ih,ir,2,COL.accent);
    var lh=34, ly=iy+ih-lh-18, lw=Math.min(iw-32,pillW(gr,'Drop to add to this playlist'));
    if(lw>=lh && ih>lh+36){
      gr.FillRoundRect(cxOf(ix,iw,lw),ly,lw,lh,lh/2,lh/2,COL.accent);
      tC(gr,'Drop to add to this playlist',FONT.pl,COL.black,cxOf(ix,iw,lw),ly,lw,lh);
    }
  }
  if(inlineFilterActive())drawInlineFilterBox(gr,r);
}

// zero-track playlist: centred badge/headline/buttons, or one big drop cue while files are
// dragged over it. Degrades from the top down as the panel gets shorter.
function drawPlEmpty(gr,r,top,bottom){
  var availH=bottom-top, availW=r.w-M.cpad*2;
  if(availW<220 || availH<110) return;
  var cx=r.x+Math.round(r.w/2);
  if(plDropHover){ drawDropZone(gr,cx,top,availW,availH); return; }

  var badge=availH>=250, sub=availH>=170;
  var blockH=(badge?86:0)+40+(sub?24:0)+24+PILL_H;
  var y=top+Math.round((availH-blockH)/2);
  if(badge){
    var bs=64, bx=cx-bs/2;
    gr.FillEllipse(bx,y,bs,bs,RGBA(255,255,255,16));
    drawIcon(gr,'add',COL.text2,bx,y,bs,bs,26);
    y+=86;
  }
  tC(gr,"Let's add some songs",FONT.sect2,COL.text,r.x,y,r.w,40); y+=40;
  if(sub){ tC(gr,'Drag files here, or browse your computer.',FONT.meta,COL.text2,r.x,y,r.w,24); y+=24; }
  y+=24;
  // the pair hugs its labels and centres as a group, so widths stay balanced at any UISCALE
  var w1=pillW(gr,'Browse files'), w2=pillW(gr,'Browse folder'), gap=12;
  var px=cx-Math.round((w1+w2+gap)/2);
  HB_PLADD_FILES=drawPill(gr,px,y,w1,'Browse files',true);
  HB_PLADD_FOLDER=drawPill(gr,px+w1+gap,y,w2,'Browse folder',false);
}
// accent wash + rounded outline + label: the shape the cursor is aiming at
function drawDropZone(gr,cx,top,availW,availH){
  var bw=Math.min(560,availW), bh=Math.min(260,availH-24);
  var bx=cx-Math.round(bw/2), by=top+Math.round((availH-bh)/2), rad=Math.min(14,bw/2,bh/2);
  gr.FillRoundRect(bx,by,bw,bh,rad,rad,colorAlpha(COL.accent,26));
  strokeRound(gr,bx,by,bw,bh,rad,2,COL.accent);
  var iy=by+Math.round(bh/2)-40;
  drawIcon(gr,'add',COL.accent,bx,iy,bw,34,34);
  tC(gr,'Drop to add to this playlist',FONT.sect,COL.accent,bx,iy+44,bw,26);
}
/* Pill buttons: primary uses the accent with contrasting text, secondary is outlined. Both
   nudge outward on hover (no transforms here, so "scale" is a 2px grow) inside a padded hitbox. */
var PILL_H=42;
function pillW(gr,label){ return Math.max(140,gr.CalcTextWidth(label,FONT.pl)+48); }
function drawPill(gr,x,y,w,label,primary){
  var hb={x0:x-3,y0:y-3,x1:x+w+3,y1:y+PILL_H+3};
  var g=hv(hb.x0,hb.y0,hb.x1,hb.y1)?2:0;
  var bx=x-g, by=y-g, bw=w+g*2, bh=PILL_H+g*2, rad=bh/2;
  if(primary) gr.FillRoundRect(bx,by,bw,bh,rad,rad,accentState(!!g));
  else strokeRound(gr,bx,by,bw,bh,rad,g?2:1,g?COL.text:COL.text2);
  tC(gr,label,FONT.pl,primary?COL.onAccent:COL.text,bx,by,bw,bh);
  return hb;
}
