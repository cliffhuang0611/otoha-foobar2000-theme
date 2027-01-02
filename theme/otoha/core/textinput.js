/* otoha/core/textinput.js -- IME composition and character steps for the painted text fields
   Part of Otoha, a local music theme for foobar2000. Loaded by main.js;
   every module shares one global scope, so load order is set there. */

/* Search, the Ctrl+F filter and Rename are painted, so Windows cannot see their caret.
   JSplitter 3.9.8+ hands a panel the IME's unconfirmed text (on_ime_*) and accepts the caret
   position back (window.SetImePosition). Older versions never call these, and typing works
   as before with the IME's own window.

   Unconfirmed text is only ever PAINTED. It stays out of the query or name, so cancelling a
   composition restores the field exactly; confirmed text arrives through on_char. */
var ime={field:null,text:'',cursor:0,x:0,y:0,sent:'',ended:0};
var charHigh='';   // first half of a surrogate pair; on_char delivers the halves separately

// identifies the text field that takes typing right now, or null
function activeTextField(){
  if(lyDialog)return null;
  if(renameEdit)return renameEdit;
  if(fsMode||ctxMenu||confirmDel||dupPrompt||rgPrompt||audioPopup||!editInputActive())return null;
  if(queueFindFocused())return 'playorder';
  return inlineFilterActive()?'filter:'+filterScope:'search';
}
function imeComposing(){ return ime.text!=='' && ime.field!==null && ime.field===activeTextField(); }

/* What a field should paint: its text with any composition standing in for the selection.
   a/b bound the composition within the painted text. */
function imeView(text,cursor,anchor){
  if(!imeComposing())return {text:text,cursor:cursor,composing:false,a:0,b:0};
  var from=Math.min(cursor,anchor),to=Math.max(cursor,anchor);
  return {text:text.slice(0,from)+ime.text+text.slice(to),cursor:from+ime.cursor,
          composing:true,a:from,b:from+ime.text.length};
}
/* Called while painting the active field. The candidate list is anchored to the start of the
   composition, so it stays still while the text grows. */
function imePlace(x,y){
  ime.x=Math.round(x);ime.y=Math.round(y);
  var key=ime.x+','+ime.y;
  if(key!==ime.sent){ime.sent=key;imeSend();}
}
function imeSend(){
  if(typeof window.SetImePosition!=='function')return;
  try{window.SetImePosition(ime.x,ime.y);}catch(e){}
}
function imeRepaint(){
  caretOn=true;
  if(renameEdit||!editInputActive()){repaintAll();return;}
  var b=editBoxRect();markDirty();dirtySearch=true;window.RepaintRect(b.x,b.y,b.w,b.h);
}
function on_ime_start(){
  ime.field=activeTextField();ime.text='';ime.cursor=0;charHigh='';
  if(ime.field!==null){imeSend();imeRepaint();}
}
function on_ime_update(text,cursor){
  if(ime.field===null)return;
  ime.text=String(text||'');
  cursor=Number(cursor);
  ime.cursor=cursor>=0&&cursor<=ime.text.length?cursor:ime.text.length;
  imeRepaint();
}
function on_ime_end(){
  var had=ime.field!==null;
  ime.text='';ime.cursor=0;ime.ended=Date.now();   // field is kept: the confirmed characters follow
  if(had)imeRepaint();
}
// The IME owns these while it is composing, even if one also reaches the panel.
function imeOwnsKey(vkey){
  return imeComposing()&&(vkey===8||vkey===9||vkey===13||vkey===27||vkey===46||(vkey>=32&&vkey<=40));
}
/* Text to insert for one on_char call, or '' for none. */
function typedText(code,ctrl,alt){
  if(code<32||code===127)return '';
  var fromIme=ime.text!==''||Date.now()-ime.ended<300;
  // Confirmed after the page or dialog it was typed into went away: it belongs nowhere.
  if(fromIme&&ime.field!==activeTextField())return '';
  // Ctrl/Alt letters are shortcuts, but an IME may confirm text while Ctrl is down.
  if((ctrl||alt)&&!fromIme)return '';
  if(code>=0xD800&&code<=0xDBFF){charHigh=String.fromCharCode(code);return '';}
  var high=charHigh;charHigh='';
  if(code>=0xDC00&&code<=0xDFFF)return high?high+String.fromCharCode(code):'';
  return String.fromCharCode(code);
}

/* One visible character can be several UTF-16 units: rare kanji, emoji, variation selectors,
   combining marks. The caret and Delete must never stop inside one. */
var GLYPH_COMPLEX=/[\u0300-\u036f\u200d\u20e3\u3099\u309a\ud800-\udfff\ufe00-\ufe0f]/;
var GLYPH_NEXT=/[\u{1f1e6}-\u{1f1ff}]{2}|[^](?:[\u0300-\u036f\u20e3\u3099\u309a\ufe00-\ufe0f\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}\u{e0100}-\u{e01ef}]|\u200d[^])*/gu;
// the character containing position pos, as [start,end]; a boundary counts as the one after it
function glyphAt(s,pos){
  if(!GLYPH_COMPLEX.test(s))return [pos,Math.min(s.length,pos+1)];
  var at=0,m;GLYPH_NEXT.lastIndex=0;
  while((m=GLYPH_NEXT.exec(s))){
    if(pos<at+m[0].length)return [at,at+m[0].length];
    at+=m[0].length;
  }
  return [s.length,s.length];
}
function glyphSnap(s,pos){ return pos<=0?0:pos>=s.length?s.length:glyphAt(s,pos)[0]; }
function glyphLeft(s,pos){ return pos<=0?0:glyphAt(s,pos-1)[0]; }
function glyphRight(s,pos){ return pos>=s.length?s.length:glyphAt(s,pos)[1]; }
