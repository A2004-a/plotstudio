/* ===== PlotStudio "Auto" bar: plain-language multi-step graphing (graph A vs B -> dA/dB -> B vs dA/dB -> black A4 download) ===== */
(function(){
'use strict';
if(window.PSAuto) return;
var $=function(id){return document.getElementById(id);};
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms);});};
var raf=function(){return new Promise(function(r){requestAnimationFrame(function(){r();});});};
var norm=function(s){return String(s==null?'':s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();};
var busy=false, aliases={}, declared={};


/* ---------- bridges to app internals that are not exported on window ---------- */
function getSelectedYCols(){ return [].slice.call(document.querySelectorAll('.ycheck:checked')).map(function(cb){return +cb.value;}); }
function addGraph(){
  if(typeof window.addGraph==='function') return window.addGraph();
  snapshotState(); var idx=graphs.length, n=idx+1, name='Graph'+n;
  while(graphs.some(function(g){return g.name===name;})){ n++; name='Graph'+n; }
  graphs.push(Object.assign(defaultGraphConfig(name),{folder:(window.PSX&&PSX.newItemFolder?PSX.newItemFolder():'')}));
  loadGraph(idx); switchView('graph');
}
function refreshColumnSelectors(){ if(typeof window.refreshColumnSelectors==='function') return window.refreshColumnSelectors(); applyGraphToUI(activeGraphIdx); }
function exportCsv(){ var b=$('mExportCsv')||$('tbExportCsv'); if(b) b.click(); }

/* ---------- column lookup ---------- */
function findColRaw(s){
  s=String(s||'').trim().replace(/^["']|["']$/g,'').trim(); if(!s) return -1;
  var low=s.toLowerCase(), n=norm(s), i;
  if(aliases[low]!=null&&columns[aliases[low]]) return aliases[low];
  i=columns.findIndex(function(c){return String(c.name).toLowerCase()===low;}); if(i>=0) return i;
  i=columns.findIndex(function(c){return norm(c.longName)===n;}); if(i>=0) return i;
  i=columns.findIndex(function(c){return norm(String(c.longName).replace(/\(.*?\)/g,''))===n;}); if(i>=0) return i;
  var m=low.match(/^(?:col(?:umn)?\s*)?(\d{1,3})$/); if(m&&columns[+m[1]-1]) return +m[1]-1;
  if(n.length>=3){ var h=[]; columns.forEach(function(c,k){var ln=norm(c.longName); if(ln.split(' ').indexOf(n)>=0||ln.indexOf(n)===0) h.push(k);}); if(h.length===1) return h[0]; }
  return -1;
}
function findCol(tok){
  var s=String(tok||'').trim(); var i=findColRaw(s); if(i>=0) return i;
  var t=s.replace(/^(?:the|column|col|axis)\s+/i,'').trim(); return t!==s?findColRaw(t):-1;
}
function curX(){ try{ var v=+$('xColSelect').value; return columns[v]?v:-1; }catch(e){return -1;} }
function curY(){ try{ var y=getSelectedYCols()[0]; return columns[y]?y:-1; }catch(e){return -1;} }
function findColCtx(tok){
  var i=findCol(tok); if(i>=0) return i;
  var l=String(tok||'').trim().toLowerCase();
  if(l==='x') return curX(); if(l==='y') return curY();
  return -1;
}
function lbl(ci){ var c=columns[ci]; return c?(c.longName||c.name):'?'; }

/* ---------- operands ---------- */
var DER=/^d(\d?)\s*\(?\s*([^\/()]+?)\s*\)?\s*\/\s*d\s*\(?\s*([^()]+?)\s*\)?\s*$/i;
function ordWord(w){ w=(w||'').toLowerCase(); if(/^(second|2nd|double|2)$/.test(w)) return 2; if(/^(third|3rd|3)$/.test(w)) return 3; return 1; }
function stripPow(tok){ return String(tok).replace(/\s*\^?\s*\d$/,'').trim(); }
function parseOp(str){
  var s=String(str||'').trim().replace(/[.,;:!?]+$/,'').trim(); if(!s) return null;
  var m=s.match(DER);
  if(m){
    var order=m[1]?+m[1]:1, y=m[2].trim(), x=m[3].trim();
    if(findColCtx(y)<0) return null;
    if(findColCtx(x)<0){ var x2=stripPow(x); if(x2!==x&&findColCtx(x2)>=0) x=x2; else return null; }
    return {kind:'der',y:y,x:x,order:order,label:s};
  }
  m=s.match(/^(?:the\s+)?(?:(second|2nd|double|third|3rd)\s+)?(?:derivative|differential|differentiation|slope|gradient|rate of change)\s+(?:of\s+)?(.+)$/i);
  if(m){ if(findColCtx(m[2])<0) return null; return {kind:'derOf',col:m[2].trim(),order:ordWord(m[1]),label:s}; }
  m=s.match(/^(?:the\s+)?(?:cumulative\s+)?(?:integral|integration|area under)\s+(?:of\s+)?(.+)$/i);
  if(m){ if(findColCtx(m[1])<0) return null; return {kind:'intOf',col:m[1].trim(),label:s}; }
  if(declared[s.toLowerCase()]) return {kind:'col',ci:-1,tok:s};
  var ci=findColCtx(s); if(ci>=0) return {kind:'col',ci:ci};
  if(/^(?:it|that|this|the result|result|the derivative|derivative|the differential|differential|the integral|integral)$/i.test(s)) return {kind:'last'};
  return null;
}
function opLabel(op){
  if(!op) return '?';
  if(op.kind==='col') return op.ci>=0?(columns[op.ci]?columns[op.ci].name:'?'):(op.tok||'?');
  if(op.kind==='der') return op.label||('d'+op.y+'/d'+op.x);
  if(op.kind==='derOf') return 'd'+op.col+'/d(…)';
  if(op.kind==='intOf') return '∫'+op.col;
  if(op.kind==='last') return 'result';
  return '?';
}
function leftOperand(txt){
  var w=txt.trim().split(/\s+/), n, op;
  for(n=Math.min(w.length,7);n>=1;n--){ op=parseOp(w.slice(-n).join(' ')); if(op) return {op:op}; }
  return null;
}
function rightOperand(txt){
  var w=txt.trim().split(/\s+/), n, op;
  for(n=Math.min(w.length,7);n>=1;n--){ op=parseOp(w.slice(0,n).join(' ')); if(op) return {op:op,rest:w.slice(n).join(' ')}; }
  return null;
}

/* ---------- style / export keywords ---------- */
var COLORS={black:'#000000',red:'#c1121f',blue:'#1f5fbf',green:'#1e8449',orange:'#e67e22',purple:'#7b2cbf',violet:'#7b2cbf',brown:'#7b4a2a',grey:'#666666',gray:'#666666',pink:'#e5498a',teal:'#12809c',navy:'#1d3557',magenta:'#c2188f',cyan:'#0db7c4',yellow:'#d4a017'};
function mixHex(a,b,t){ var pa=[1,3,5].map(function(i){return parseInt(a.substr(i,2),16);}), pb=[1,3,5].map(function(i){return parseInt(b.substr(i,2),16);}); return '#'+pa.map(function(v,i){return ('0'+Math.round(v+(pb[i]-v)*t).toString(16)).slice(-2);}).join(''); }
function paletteFor(name){
  if(name==='black') return 'black';
  var key='ps_'+name;
  if(!PALETTES[key]){ var b=COLORS[name]; PALETTES[key]=[b,mixHex(b,'#000000',.35),mixHex(b,'#ffffff',.35),mixHex(b,'#000000',.6),mixHex(b,'#ffffff',.6),mixHex(b,'#808080',.4)]; }
  var sel=$('paletteSelect'); if(sel&&!sel.querySelector('option[value="'+key+'"]')){ var o=document.createElement('option'); o.value=key; o.textContent=name.charAt(0).toUpperCase()+name.slice(1)+' (auto)'; sel.appendChild(o); }
  return key;
}
function styleOpts(txt){
  var o={}, l=' '+String(txt||'').toLowerCase()+' ', m;
  m=l.match(/\b(black|red|blue|green|orange|purple|violet|brown|gr[ae]y|pink|teal|navy|magenta|cyan|yellow)\b/); if(m) o.color=m[1];
  if(/\bscatter\b|\bdots?\b|\bpoints only\b/.test(l)) o.type='scatter';
  else if(/(line|curve)[^,;]*(marker|symbol|points?)\b|\bline\s*\+\s*symbol/.test(l)) o.type='lineMarkers';
  else if(/\bbar (?:graph|chart)\b|\bcolumn (?:graph|chart)\b|\bbars?\b/.test(l)) o.type='bar';
  else if(/\barea (?:graph|chart|plot)\b|\bfilled\b/.test(l)) o.type='area';
  else if(/\bstep (?:graph|chart|plot)\b/.test(l)) o.type='step';
  else if(/\bline (?:graph|chart|plot)\b|\bline\b/.test(l)) o.type='line';
  if(/\blog(?:arithmic)?\s*(?:scale|axis|y)\b|\bsemi-?log\b|\blogarithmic\b/.test(l)) o.logY=true;
  m=String(txt||'').match(/\b(?:titled|title|named|called|heading)\s*(?:it|is)?\s*[:=]?\s*["']([^"']+)["']/i)||String(txt||'').match(/\b(?:titled|title is)\s+(.+?)(?=\s+(?:in|and|with|then)\b|[,;]|$)/i);
  if(m) o.title=m[1].trim();
  return o;
}
function hasStyle(o){ return !!(o.color||o.type||o.logY||o.title); }
function exportOpts(txt){
  var l=String(txt||'').toLowerCase();
  if(!/\b(download|export|save|a4|pdf|png|print|csv)\b/.test(l)) return null;
  var f=[]; if(/\bpdf\b/.test(l)) f.push('pdf'); if(/\bcsv\b/.test(l)) f.push('csv'); if(/\b(png|image|picture)\b/.test(l)) f.push('png'); var explicit=f.length>0; if(!explicit) f.push('png');
  var scope=/\b(both|all|together|same page|one page|single page|combined|side by side|every)\b/.test(l)?'all':'last';
  var orient=/\blandscape|wide\b/.test(l)?'landscape':(/\bportrait|tall\b/.test(l)?'portrait':'');
  return {fmts:f,scope:scope,orient:orient,explicit:explicit,a4:/\ba4\b/.test(l)};
}

/* ---------- planner ---------- */
var VERBS='find|create|make|plot|draw|graph|calculate|compute|download|export|save|differentiate|integrate|add|set|change|use|fit|show|get|generate|build|print';
var SPLIT=new RegExp('\\s*(?:\\s\\+\\s|[;\\n]+|\\.(?=\\s|$)|,?\\s*\\b(?:and\\s+then|then|after\\s+that|afterwards|next|finally|also)\\b,?|,?\\s+and\\s+(?=(?:also\\s+)?(?:'+VERBS+')\\b)|,\\s*(?=(?:'+VERBS+')\\b))\\s*','i');
function splitClauses(t){ return String(t||'').split(SPLIT).map(function(s){return s.trim();}).filter(Boolean); }
function fixGlued(s){ return s.replace(/\b([A-Za-z][A-Za-z0-9()\/]{0,20}?)vs\.?([A-Za-z(][A-Za-z0-9()\/]{0,20})\b/g,function(all,a,b){ return (findColRaw(all)>=0)?all:a+' vs '+b; }); }
var DERFIND=/\bd(\d?)\s*\(?([A-Za-z][A-Za-z0-9_]*(?: \d+)?)\)?\s*\/\s*d\(?([A-Za-z][A-Za-z0-9_]*)\)?\d?(?=[\s,.;]|$)/i;
var DERWORD=/differenti|derivativ|\bslope\b|gradient|rate of change|\bd\d?\(?[a-z0-9_]+\)?\/d\(?[a-z0-9_]+/i;
var INTWORD=/\bintegr|area under|cumulative/i;

function plan(text){
  declared={};
  var steps=[], errors=[], clauses=splitClauses(fixGlued(String(text||'').replace(/[“”]/g,'"').replace(/[‘’]/g,"'")));
  clauses.forEach(function(cl){
    var target=null;
    if(!/\s(?:vs\.?|versus|against)\s/i.test(cl)&&(DERWORD.test(cl)||INTWORD.test(cl))){
      var tm=cl.match(/\s*(?:=|->|→|\bas\b|\binto\b)\s*([A-Za-z][A-Za-z0-9_]*)\s*$/i);
      if(tm){ target=tm[1]; cl=cl.slice(0,tm.index).trim(); }
    }
    if(/^(?:use\s+|on\s+|in\s+|for\s+)?(?:the\s+)?(?:current|this|active)\s+(?:sheet|worksheet)$/i.test(cl)){ steps.push({type:'sheet',text:cl}); return; }
    var pa=cl.match(/^(?:plot|graph|draw)\s+(?:all|every|each)(?:\s+(?:y\s+)?columns?)?\s+(?:vs\.?|versus|against)\s+(.+?)(?:\s+(?:in|as)\s+.*)?$/i); if(pa){ steps.push({type:'plotall',x:pa[1].trim(),opts:styleOpts(cl),text:cl}); return; }
    var vs=cl.match(/^(.*?)\s+(?:vs\.?|versus|against|v\/s)\s+(.*)$/i), did=false, exp=exportOpts(cl);
    if(vs){
      var L=leftOperand(vs[1]), R=rightOperand(vs[2]);
      if(!L||!R){ errors.push('Could not match '+(!L?'“'+vs[1].trim().split(/\s+/).slice(-2).join(' ')+'”':'“'+vs[2].trim().split(/\s+/).slice(0,2).join(' ')+'”')+' to a column in “'+cl+'”.'); return; }
      steps.push({type:'graph',y:L.op,x:R.op,opts:styleOpts(R.rest||''),forceNew:/\b(another|new|second|next|more)\b/i.test(cl),text:cl}); did=true;
    } else if(/\b(plot|graph|draw|chart)\b/i.test(cl)&&(DERFIND.test(cl)||/\b(derivative|differential|slope)\b/i.test(cl))){
      var dm=cl.match(DERFIND), yTok,xTok,ord=1;
      if(dm){ ord=dm[1]?+dm[1]:1; yTok=dm[2]; xTok=dm[3]; } else { yTok=''; xTok=''; }
      steps.push({type:'graph',y:{kind:'der',y:yTok||'y',x:xTok||'x',order:ord,label:dm?dm[0]:'derivative'},x:{kind:'col',ci:-1,tok:xTok||'x'},opts:styleOpts(cl),forceNew:/\b(another|new|second|next|more)\b/i.test(cl),text:cl}); did=true;
    } else if(DERWORD.test(cl)){
      var d2=cl.match(DERFIND), y2='',x2='',o2=/\b(second|2nd|double)\b/i.test(cl)?2:(/\b(third|3rd)\b/i.test(cl)?3:1);
      if(d2){ o2=d2[1]?+d2[1]:o2; y2=d2[2]; x2=d2[3]; }
      else { var w=cl.match(/(?:derivative|differential|differentiate|slope|gradient)\s+(?:of\s+)?(.+?)\s+(?:with\s+respect\s+to|wrt|w\.r\.t\.?|vs\.?|versus|against|by|over)\s+(.+?)(?=\s+(?:in|and|then|with|as|on|at)\b|[,;.]|$)/i); if(w){ y2=w[1]; x2=w[2]; } }
      steps.push({type:'derive',y:y2,x:x2,order:o2,target:target,text:cl}); did=true; if(target) declared[target.toLowerCase()]=true;
    } else if(INTWORD.test(cl)){
      var im=cl.match(/(?:integr\w*|area under|cumulative(?:\s+integral)?)\s+(?:of\s+)?(.+?)\s+(?:with\s+respect\s+to|wrt|vs\.?|versus|against|by|over)\s+(.+?)(?=\s+(?:in|and|then|with|as|on|at)\b|[,;.]|$)/i), iy='', ix='';
      if(im){ iy=im[1]; ix=im[2]; } else { var im2=cl.match(/(?:integr\w*|area under|cumulative(?:\s+integral)?)\s+(?:of\s+)?([A-Za-z0-9_]+(?: \d+)?)\s*$/i); if(im2) iy=im2[1]; }
      steps.push({type:'integrate',y:iy,x:ix,target:target,text:cl}); did=true; if(target) declared[target.toLowerCase()]=true;
    } else {
      var so=styleOpts(cl);
      if(hasStyle(so)&&!exp){ steps.push({type:'style',opts:so,text:cl}); did=true; }
    }
    if(exp){ steps.push({type:'export',fmts:exp.fmts,scope:exp.scope,orient:exp.orient,explicit:exp.explicit,text:cl}); did=true; }
    if(!did&&extraStep(cl,steps)) did=true;
    if(!did) errors.push('Not understood: “'+cl+'”.');
  });
  /* merge adjacent export steps (e.g. “in A4 size page” + “and download”) */
  var merged=[]; steps.forEach(function(s){
    var p=merged[merged.length-1];
    if(s.type==='export'&&p&&p.type==='export'){ if(s.explicit&&!p.explicit){ p.fmts=s.fmts.slice(); p.explicit=true; } else if(s.explicit&&p.explicit){ s.fmts.forEach(function(f){ if(p.fmts.indexOf(f)<0) p.fmts.push(f); }); } if(s.scope==='all') p.scope='all'; if(s.orient) p.orient=s.orient; }
    else merged.push(s);
  });
  merged.forEach(function(st,i){ if(st.type==='style'&&merged.slice(i+1).some(function(n){return n.type==='graph';})) st.pending=true; });
  return {steps:merged,errors:errors};
}
function describe(s){
  if(s.type==='graph'){ var o=s.opts, extra=[]; if(o.color) extra.push(o.color); if(o.type) extra.push(o.type); if(o.logY) extra.push('log Y'); var yl=(s.y.kind==='derOf'&&s.x.kind==='col')?'d'+s.y.col+'/d'+opLabel(s.x):opLabel(s.y); return '📈 Graph '+yl+' vs '+opLabel(s.x)+(extra.length?' · '+extra.join(' · '):''); }
  if(s.type==='sheet') return '📋 Current sheet';
  if(s.type==='derive') return '∂ Differentiate '+(s.y?('d'+(s.order>1?s.order:'')+s.y+'/d'+s.x):'current graph')+(s.order>1?' (order '+s.order+')':'')+(s.target?' → '+s.target:'');
  if(s.type==='integrate') return '∫ Integrate '+(s.y?(s.y+(s.x?' d'+s.x:'')):'current graph')+(s.target?' → '+s.target:'');
  if(s.type==='style'){ var a=[]; if(s.opts.color) a.push(s.opts.color); if(s.opts.type) a.push(s.opts.type); if(s.opts.logY) a.push('log Y'); if(s.opts.title) a.push('title'); return '🎨 Style: '+a.join(', '); }
  if(s.type==='export') return '⬇ Download '+s.fmts.map(function(f){return f==='csv'?'CSV':'A4 '+f.toUpperCase();}).join(' + ')+((s.fmts.length===1&&s.fmts[0]==='csv')?'':(s.scope==='all'?' · all graphs on one page':' · last graph'))+(s.orient?' · '+s.orient:'');
  if(s.type==='plotall') return '📈 Plot all columns vs '+s.x;
  if(s.type==='math') return 'ƒ '+s.target+' = '+s.expr;
  if(s.type==='smooth') return '〰 Smooth '+s.col+(s.n?' (window '+s.n+')':'')+(s.target?' → '+s.target:'');
  if(s.type==='norm') return '⇕ Normalize '+s.col+(s.target?' → '+s.target:'');
  return s.type;
}

/* ---------- maths: derived columns ---------- */
function pairs(yi,xi){
  var X=xi>=0?columns[xi]:null, Y=columns[yi], pts=[], r, i;
  for(r=0;r<numRows;r++){ var x=X?parseFloat(X.values[r]):r+1, y=parseFloat(Y.values[r]); if(isFinite(x)&&isFinite(y)) pts.push({x:x,y:y,r:r}); }
  var ok=true; for(i=1;i<pts.length;i++){ if(pts[i].x<=pts[i-1].x){ ok=false; break; } }
  if(ok) return {pts:pts,sorted:true,dropped:0};
  pts.sort(function(a,b){return a.x-b.x;});
  var u=[],dr=0; pts.forEach(function(p){ if(u.length&&p.x===u[u.length-1].x){ dr++; return; } u.push(p); });
  return {pts:u,sorted:false,dropped:dr};
}
function fdFallback(x,y,order){
  var d=y.slice(), k;
  for(k=0;k<order;k++){ var n=d.length, o=new Array(n); for(var i=0;i<n;i++){ var a=i===0?0:i-1,b=i===n-1?n-1:i+1; o[i]=(d[b]-d[a])/(x[b]-x[a]); } d=o; }
  return d;
}
function fmtV(v){ return (typeof v==='number'&&isFinite(v))?String(+v.toPrecision(10)):''; }
function colBlank(c){ for(var r=0;r<numRows;r++){ var v=c.values[r]; if(v!==''&&v!==undefined&&v!==null) return false; } return true; }
function putColumn(key,name,out,target){
  var vals=out.map(fmtV), ci=columns.findIndex(function(c){return c._psAuto===key;}), note='';
  if(ci<0&&target){
    var low=target.toLowerCase(), ex=columns.findIndex(function(c){return String(c.name).toLowerCase()===low||String(c.longName).toLowerCase()===low;});
    if(ex>=0){ if(columns[ex]._psAuto||colBlank(columns[ex])) ci=ex; else note='Column “'+target+'” already holds data, so I made a new column named “'+target+'” instead of overwriting it.'; }
  }
  if(ci>=0){
    try{ snapshotState(); }catch(e){}
    columns[ci].values=vals; columns[ci].longName=target||name; columns[ci]._psAuto=key;
    try{renderSheet();}catch(e){} try{scheduleAutosave();}catch(e){}
  } else {
    var H2=window._psHelpers, nm=target||name;
    if(H2&&H2.addCols){ H2.addCols([[nm,out]]); ci=columns.length-1; }
    else { snapshotState(); columns.push({name:'Z'+columns.length,longName:nm,type:'Y',values:vals}); ci=columns.length-1; renderSheet(); try{scheduleAutosave();}catch(e){} }
    columns[ci]._psAuto=key;
    if(target&&!columns.some(function(c,k){return k!==ci&&String(c.name).toLowerCase()===target.toLowerCase();})){ columns[ci].name=target; try{renderSheet();}catch(e){} }
  }
  if(target) aliases[target.toLowerCase()]=ci;
  putColumn.note=note; return ci;
}
function derive(kind,yi,xi,order,target){
  var p=pairs(yi,xi); if(p.pts.length<3) throw new Error('Need at least 3 numeric points in '+columns[yi].name+(xi>=0?' and '+columns[xi].name:'')+'.');
  var x=p.pts.map(function(q){return q.x;}), y=p.pts.map(function(q){return q.y;}), d, name;
  var Y=columns[yi].name, X=xi>=0?columns[xi].name:'row';
  if(kind==='der'){ d=(window.PSCalc&&PSCalc.derivative)?PSCalc.derivative(x,y,order,4):fdFallback(x,y,order); name=(order>1?'d'+order+Y+'/d'+X+order:'d'+Y+'/d'+X); }
  else { d=(window.PSCalc&&PSCalc.cumulative)?PSCalc.cumulative(x,y,'cubic'):(function(){var c=[0];for(var i=1;i<x.length;i++)c.push(c[i-1]+(x[i]-x[i-1])*(y[i]+y[i-1])/2);return c;})(); name='∫'+Y+' d'+X; }
  var out=new Array(numRows).fill(''); p.pts.forEach(function(q,i){ out[q.r]=d[i]; });
  var key=kind+'|'+order+'|'+Y+'|'+X+(target?'|'+target:''), ci=putColumn(key,name,out,target);
  return {ci:ci,name:target||name,n:p.pts.length,sorted:p.sorted,dropped:p.dropped,note:putColumn.note};
}
function needCol(tok){ var i=findColCtx(tok); if(i<0) throw new Error('Column “'+tok+'” not found. Available: '+columns.map(function(c){return c.name+' ('+c.longName+')';}).join(', ')); return i; }
function toCol(op,partner,ctx){
  if(op.kind==='col'){ if(op.ci>=0) return op.ci; return needCol(op.tok); }
  var base=(partner&&partner.kind==='col')?(partner.ci>=0?partner.ci:needCol(partner.tok)):null, r;
  if(op.kind==='der'){ r=derive('der',needCol(op.y),needCol(op.x),op.order||1); }
  else if(op.kind==='derOf'){ if(base===null) throw new Error('To differentiate “'+op.col+'” pick a plain column on the other side of “vs”.'); r=derive('der',needCol(op.col),base,op.order||1); }
  else if(op.kind==='intOf'){ if(base===null) throw new Error('To integrate “'+op.col+'” pick a plain column on the other side of “vs”.'); r=derive('int',needCol(op.col),base,1); }
  else if(op.kind==='last'){ var li=ctx.lastDer; if(li==null||!columns[li]){ li=-1; columns.forEach(function(c,k){ if(c._psAuto) li=k; }); } if(li<0) throw new Error('There is no derived column yet — say “find dA/dB” first.'); return li; }
  else throw new Error('Unknown operand.');
  ctx.lastDer=r.ci; ctx.notes.push(r); return r.ci;
}

/* ---------- executors ---------- */
async function stepGraph(s,ctx){
  if(!columns.length) throw new Error('The worksheet has no columns.');
  var yi,xi;
  if(s.y.kind==='col'||s.y.kind==='der'){ yi=toCol(s.y,s.x,ctx); xi=toCol(s.x,s.y,ctx); }
  else { xi=toCol(s.x,s.y,ctx); yi=toCol(s.y,s.x,ctx); }
  var reuse=!s.forceNew&&!ctx.made.length&&getSelectedYCols().length===0;
  if(!reuse) addGraph();
  await sleep(40);
  var gi=activeGraphIdx, g=graphs[gi], o=Object.assign({},ctx.pending||{},s.opts||{}); ctx.pending=null;
  g.xCol=String(xi); g.yCols=[yi]; g.axis2Cols=[]; g.colorByCol=''; g.errCol=''; g.xAxisLabel=''; g.yAxisLabel='';
  g.type=o.type||'line'; if(o.color) g.palette=paletteFor(o.color); if(o.logY) g.logY=true;
  g.title=o.title||(lbl(yi)+' vs '+lbl(xi));
  applyGraphToUI(gi); try{switchView('graph');}catch(e){}
  await sleep(60);
  ctx.last={gi:gi,xi:xi,yi:yi}; ctx.made.push(gi);
  return graphs[gi].name+': '+lbl(yi)+' vs '+lbl(xi)+(o.color?' ('+o.color+')':'');
}
function defX(yi){ var k=columns.findIndex(function(c,i){return c.type==='X'&&i!==yi;}); return k; }
async function stepDerive(s,ctx,kind){
  var yi,xi;
  if(s.y){ yi=needCol(s.y); xi=s.x?needCol(s.x):defX(yi); if(xi<0&&kind==='der') xi=curX()!==yi?curX():-1; }
  else if(ctx.last){ yi=ctx.last.yi; xi=ctx.last.xi; }
  else { yi=curY(); xi=curX(); }
  if(yi<0) throw new Error('Tell me which column, e.g. “find dB/dC = D”.');
  if(xi<0&&kind==='der') throw new Error('Tell me the X column, e.g. “find dB/dC”.');
  var r=derive(kind,yi,xi,s.order||1,s.target); ctx.lastDer=r.ci;
  try{ refreshColumnSelectors(); }catch(e){}
  return 'Column “'+r.name+'” '+(s.target?'filled':'added/updated')+' ('+r.n+' points'+(xi<0?', X = row number':'')+(r.sorted?'':', sorted by '+columns[xi].name)+(r.dropped?', '+r.dropped+' duplicate X dropped':'')+').'+(r.note?' '+r.note:'');
}
async function stepStyle(s,ctx){
  if(s.pending){ ctx.pending=Object.assign(ctx.pending||{},s.opts); return 'Will apply to the next graph ('+Object.keys(s.opts).join(', ')+').'; }
  var gi=ctx.last?ctx.last.gi:activeGraphIdx, g=graphs[gi]; if(!g) throw new Error('No graph to style yet.');
  var o=s.opts; if(o.color) g.palette=paletteFor(o.color); if(o.type) g.type=o.type; if(o.logY) g.logY=true; if(o.title) g.title=o.title;
  applyGraphToUI(gi); await sleep(60); return 'Styled '+g.name+'.';
}

/* ---------- A4 page + files ---------- */
var DPI_W=1654, DPI_H=2339; /* A4 at 200 dpi */
async function capture(gi,tw,th){
  loadGraph(gi); try{switchView('graph');}catch(e){}
  await sleep(120);
  var card=$('chartCard'), cv=$('mainChart'); if(!chart) throw new Error('Nothing to capture.');
  var keep={w:card.style.width,h:card.style.height,mw:card.style.maxWidth,mh:card.style.maxHeight,fl:card.style.flex,mnw:card.style.minWidth,mnh:card.style.minHeight};
  var cssW=Math.round(tw/2), cssH=Math.round(th/2);
  function fit(w,h){ card.style.flex='none'; card.style.minWidth='0'; card.style.minHeight='0'; card.style.maxWidth='none'; card.style.maxHeight='none'; card.style.width=w+'px'; card.style.height=h+'px'; try{chart.stop();}catch(e){} chart.options.devicePixelRatio=2; chart.resize(); try{chart.update('none');}catch(e){} }
  fit(cssW+40,cssH+80); await sleep(120); await raf();
  var dw=cssW-cv.clientWidth, dh=cssH-cv.clientHeight;
  fit(cssW+40+dw,cssH+80+dh); await sleep(160); await raf();
  var out=document.createElement('canvas'); out.width=cv.width; out.height=cv.height;
  var c=out.getContext('2d'); c.fillStyle='#fff'; c.fillRect(0,0,out.width,out.height); c.drawImage(cv,0,0);
  card.style.width=keep.w; card.style.height=keep.h; card.style.maxWidth=keep.mw; card.style.maxHeight=keep.mh; card.style.flex=keep.fl; card.style.minWidth=keep.mnw; card.style.minHeight=keep.mnh;
  try{ delete chart.options.devicePixelRatio; chart.resize(); }catch(e){}
  return {canvas:out,title:graphs[gi].title||graphs[gi].name};
}
function fitText(c,txt,maxW){ var t=String(txt); while(t.length>4&&c.measureText(t).width>maxW) t=t.slice(0,-2); return t===String(txt)?t:t.replace(/\s+$/,'')+'…'; }
async function composePage(idxs,orient,pageNo,pageCount){
  var land=orient==='landscape', PW=land?DPI_H:DPI_W, PH=land?DPI_W:DPI_H;
  var pg=document.createElement('canvas'); pg.width=PW; pg.height=PH;
  var c=pg.getContext('2d'); c.fillStyle='#fff'; c.fillRect(0,0,PW,PH);
  var M=Math.round(PW*0.065), y=M, n=idxs.length, date=new Date().toISOString().slice(0,10);
  if(n>1){ c.fillStyle='#000'; c.font='700 40px Arial, sans-serif'; c.textBaseline='alphabetic'; c.fillText('PlotStudio — graph report',M,y+34); y+=84; }
  var footH=70, gap=40, availH=PH-M-footH-y, slotH=Math.floor((availH-gap*(n-1))/n), titleH=74;
  for(var k=0;k<n;k++){
    var cap=await capture(idxs[k],PW-2*M,slotH-titleH);
    c.fillStyle='#000'; c.font='700 38px Arial, sans-serif'; c.textAlign='center';
    c.fillText(fitText(c,cap.title,PW-2*M),PW/2,y+44); c.textAlign='left';
    var iw=cap.canvas.width, ih=cap.canvas.height, sc=Math.min((PW-2*M)/iw,(slotH-titleH)/ih), dw=Math.round(iw*sc), dh=Math.round(ih*sc);
    c.drawImage(cap.canvas,Math.round((PW-dw)/2),y+titleH,dw,dh);
    y+=slotH+gap;
  }
  c.fillStyle='#555'; c.font='24px Arial, sans-serif'; c.textAlign='left'; c.fillText('PlotStudio · A4 · '+date,M,PH-M+8);
  if(pageCount>1){ c.textAlign='right'; c.fillText('Page '+pageNo+' / '+pageCount,PW-M,PH-M+8); c.textAlign='left'; }
  return pg;
}
function toBlob(cv,type,q){ return new Promise(function(res){ if(cv.toBlob) cv.toBlob(function(b){res(b);},type,q); else { var d=cv.toDataURL(type,q).split(',')[1], bs=atob(d), u=new Uint8Array(bs.length); for(var i=0;i<bs.length;i++)u[i]=bs.charCodeAt(i); res(new Blob([u],{type:type})); } }); }
async function pdfFromPages(pages){
  var enc=new TextEncoder(), parts=[], pos=0, offs=[];
  function push(x){ var b=typeof x==='string'?enc.encode(x):x; parts.push(b); pos+=b.length; }
  var N=pages.length, kids=[], i;
  for(i=0;i<N;i++) kids.push((3+i*3)+' 0 R');
  push('%PDF-1.4\n');
  offs[1]=pos; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offs[2]=pos; push('2 0 obj\n<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+N+' >>\nendobj\n');
  for(i=0;i<N;i++){
    var cv=pages[i], land=cv.width>cv.height, wPt=land?841.89:595.28, hPt=land?595.28:841.89;
    var jb=new Uint8Array(await (await toBlob(cv,'image/jpeg',0.95)).arrayBuffer());
    var pn=3+i*3, imn=pn+1, cn=pn+2, content='q '+wPt+' 0 0 '+hPt+' 0 0 cm /Im0 Do Q';
    offs[pn]=pos; push(pn+' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+wPt+' '+hPt+'] /Resources << /XObject << /Im0 '+imn+' 0 R >> >> /Contents '+cn+' 0 R >>\nendobj\n');
    offs[imn]=pos; push(imn+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+cv.width+' /Height '+cv.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jb.length+' >>\nstream\n'); push(jb); push('\nendstream\nendobj\n');
    offs[cn]=pos; push(cn+' 0 obj\n<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream\nendobj\n');
  }
  var total=3+N*3, xr=pos, x='xref\n0 '+total+'\n0000000000 65535 f \n';
  for(i=1;i<total;i++) x+=('0000000000'+offs[i]).slice(-10)+' 00000 n \n';
  push(x+'trailer\n<< /Size '+total+' /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
function slug(s){ return String(s||'graph').replace(/[^\w\-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'graph'; }
async function stepExport(s,ctx){
  var msgs=[], idxs;
  if(s.fmts.indexOf('csv')>=0){ exportCsv(); msgs.push('worksheet CSV'); }
  var wantImg=s.fmts.indexOf('png')>=0||s.fmts.indexOf('pdf')>=0;
  if(wantImg){
    idxs=(s.scope==='all'&&ctx.made.length)?ctx.made.slice():[ctx.last?ctx.last.gi:activeGraphIdx];
    var PER=4, chunks=[]; for(var i=0;i<idxs.length;i+=PER) chunks.push(idxs.slice(i,i+PER));
    var orient=s.orient||(idxs.length>1?'portrait':'landscape'), body=document.body, theme=body.getAttribute('data-theme'), pages=[];
    try{
      if(theme==='dark') body.setAttribute('data-theme','light');
      for(var p=0;p<chunks.length;p++) pages.push(await composePage(chunks[p],orient,p+1,chunks.length));
    } finally { if(theme==='dark') body.setAttribute('data-theme','dark'); }
    var base=slug(graphs[idxs[idxs.length-1]].title)+'_A4';
    if(s.fmts.indexOf('png')>=0){
      for(var q=0;q<pages.length;q++){ var b=await toBlob(pages[q],'image/png'), nm=base+(pages.length>1?'_p'+(q+1):'')+'.png'; triggerDownload(URL.createObjectURL(b),nm); msgs.push(nm); await sleep(250); }
    }
    if(s.fmts.indexOf('pdf')>=0){ var pb=await pdfFromPages(pages); triggerDownload(URL.createObjectURL(pb),base+'.pdf'); msgs.push(base+'.pdf'); }
    try{ loadGraph(ctx.last?ctx.last.gi:idxs[idxs.length-1]); }catch(e){}
  }
  return 'Downloaded '+msgs.join(', ')+'.';
}
async function exec(s,ctx){
  if(s.type==='graph') return stepGraph(s,ctx);
  if(s.type==='derive') return stepDerive(s,ctx,'der');
  if(s.type==='integrate') return stepDerive(s,ctx,'int');
  if(s.type==='style') return stepStyle(s,ctx);
  if(s.type==='sheet'){ var sh=(window.sheets&&sheets[activeSheetIdx])||{}; return 'Using sheet “'+(sh.name||'current')+'”: '+numRows+' rows, '+columns.length+' columns.'; }
  if(s.type==='plotall') return stepPlotAll(s,ctx);
  if(s.type==='math'||s.type==='smooth'||s.type==='norm') return stepCalc(s,ctx);
  if(s.type==='export') return stepExport(s,ctx);
  throw new Error('Unknown step.');
}

/* ---------- UI ---------- */
var EXAMPLES=[
 'create graph A vs B, find dA/dB, then graph B vs dA/dB in black on an A4 page and download',
 'plot A vs B as scatter in red, then download PDF',
 'graph A vs B, find the second derivative, plot it vs B in blue, both graphs on one A4 page, download PDF',
 'plot B vs A with log scale titled "My run" and download',
 'current sheet + dB/dC = D + integrate A = E + black graph + plot D vs E'
];
function css(){
  if($('psAutoCss')) return;
  var st=document.createElement('style'); st.id='psAutoCss';
  st.textContent='#psAuto{flex:none;position:sticky;bottom:0;z-index:30;background:var(--panel);border-top:1px solid var(--border);padding:2px 6px;font:11.5px var(--sans);color:var(--ink);box-shadow:0 -1px 4px rgba(0,0,0,.08)}'+
  '#psAuto .pa-row{display:flex;gap:4px;align-items:center}'+
  '#psAuto .pa-tag{font-weight:700;font-size:11px;color:var(--accent);white-space:nowrap;padding-bottom:0}'+
  '#psAutoIn{flex:1;min-width:0;resize:none;height:22px;min-height:22px;max-height:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:11.5px/20px var(--sans);padding:0 6px;border:1px solid var(--border);border-radius:4px;background:var(--panel);color:var(--ink)}'+
  '#psAuto button{min-height:22px;height:22px;padding:0 7px;border:1px solid var(--border);border-radius:4px;background:var(--panel-2,var(--panel));color:var(--ink);cursor:pointer;font:600 11px var(--sans);line-height:1}'+
  '#psAuto button.pa-go{background:var(--accent);border-color:var(--accent);color:#fff}'+
  '#psAuto button[disabled]{opacity:.6;cursor:wait}'+
  '#psAutoKw{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}'+
  '#psAutoKw span{background:var(--sel);color:var(--ink);border-radius:10px;padding:2px 8px;font-size:11px}'+
  '#psAutoKw span.bad{background:#a4372f;color:#fff}'+
  '#psAutoLog{display:none;margin-top:6px;max-height:96px;overflow:auto;border:1px solid var(--border);border-radius:6px;padding:4px 8px;background:var(--panel)}'+
  '#psAutoLog div{padding:2px 0;line-height:1.35}'+
  '#psAutoLog .ok{color:var(--ok)}#psAutoLog .err{color:var(--danger)}#psAutoLog .run{color:var(--accent)}#psAutoLog small{opacity:.75;display:block;margin-left:18px}'+
  '#psAutoSaved{display:none;gap:5px;overflow-x:auto;margin-bottom:3px;-webkit-overflow-scrolling:touch}'+
  '#psAutoSaved.has-items{display:flex}'+
  '#psAutoSaved .pa-chip{display:flex;flex:none;border:1px solid var(--accent);border-radius:12px;overflow:hidden}'+
  '#psAutoSaved .pa-chip button{min-height:22px;height:22px;border:0;border-radius:0;background:var(--panel);color:var(--accent);padding:0 8px}'+
  '#psAutoSaved .pa-chip button.pa-run{font-weight:700}#psAutoSaved .pa-chip button.sure{background:var(--danger);color:#fff}'+
  '#psAutoKw:empty{display:none;margin-top:0}'+
  '@media (max-width:720px){#psAuto{padding:4px 6px}#psAutoIn{min-height:30px;height:auto;font-size:12.5px}#psAuto button{min-height:30px;height:30px}}'+
  '#psAutoBuild{display:none;margin-top:6px;padding:6px;border:1px dashed var(--border);border-radius:6px}'+
  '#psAutoBuild .pb-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}'+
  '#psAutoBuild select,#psAutoBuild input{min-height:32px;border:1px solid var(--border);border-radius:6px;background:var(--panel);color:var(--ink);font:12px var(--sans);padding:0 6px;min-width:0;width:76px}'+
  '#psAutoBuild select#pbType{width:auto;max-width:100%}#psAutoBuild label{display:flex;align-items:center;gap:3px}'+
  '#psAutoBuild select{width:auto;max-width:100%}#psAutoBuild input[type=checkbox]{width:auto;min-height:0}#psAutoBuild .pb-form{margin-top:6px;padding-top:6px;border-top:1px dashed var(--border)}'+
  '#pbList .pb-step{display:flex;gap:5px;align-items:center;padding:3px 6px;margin:3px 0;border:1px solid var(--border);border-radius:6px;background:var(--panel)}#pbList .pb-step b{color:var(--accent)}#pbList .pb-step span{flex:1;min-width:0;word-break:break-word}'+
  '#pbList .pb-step.bad{border-color:var(--danger)}#pbList .pb-step.bad span{color:var(--danger)}#pbList .pb-step.edit{background:var(--sel)}#pbList .pb-step button{min-height:30px;padding:0 7px}#pbList .pa-empty{opacity:.7;padding:4px 2px}'+
  '#psAutoHelp{display:none;margin-top:6px;max-height:130px;overflow:auto}#psAutoHelp a{display:block;padding:3px 0;color:var(--accent);cursor:pointer;text-decoration:underline}';
  document.head.appendChild(st);
}
function renderChips(P){
  var k=$('psAutoKw'); if(!k) return;
  var h=P.steps.map(function(s){return '<span>'+esc(describe(s))+'</span>';}).join('')+P.errors.map(function(e){return '<span class="bad">'+esc(e)+'</span>';}).join('');
  k.innerHTML=h;
}
function setLog(rows){
  var L=$('psAutoLog'); if(!L) return; L.style.display=rows.length?'block':'none';
  L.innerHTML=rows.map(function(r){ var ic=r.st==='ok'?'✓':r.st==='err'?'✗':r.st==='run'?'⏳':'•'; return '<div class="'+(r.st||'')+'">'+ic+' '+esc(r.t)+(r.m?'<small>'+esc(r.m)+'</small>':'')+'</div>'; }).join('');
  L.scrollTop=L.scrollHeight;
}
async function run(text){
  if(busy) return; text=String(text||'').trim(); if(!text) return;
  busy=true; stopReq=false; var btn=$('psAutoGo'), snaps=0, origSnap=window.snapshotState; if(typeof origSnap==='function') window.snapshotState=function(){ snaps++; return origSnap.apply(this,arguments); }; if(btn){ btn.disabled=true; btn.textContent='Working…'; }
  try{
    var P=plan(text); renderChips(P);
    var hp=$('psAutoHelp'); if(hp) hp.style.display='none';
    if(P.errors.length||!P.steps.length){
      setLog(P.errors.map(function(e){return {st:'err',t:e};}).concat(P.steps.length?[]:[{st:'err',t:'I found nothing to do.',m:'Try: “graph A vs B, find dA/dB, graph B vs dA/dB in black, A4 download”. Columns here: '+columns.map(function(c){return c.name+' ('+c.longName+')';}).join(', ')}]));
      return;
    }
    var rows=P.steps.map(function(s){return {st:'',t:describe(s)};}); renderChips({steps:[],errors:[]}); setLog(rows);
    aliases={}; var ctx={made:[],last:null,notes:[],pending:null}, ok=0, t0=Date.now();
    for(var i=0;i<P.steps.length;i++){
      if(stopReq){ rows[i].m='Stopped before this step.'; setLog(rows); break; }
      rows[i].st='run'; setLog(rows);
      var ts=Date.now(); try{ rows[i].m=await exec(P.steps[i],ctx); rows[i].m=(rows[i].m||'')+' ['+((Date.now()-ts)/1000).toFixed(2)+' s]'; rows[i].st='ok'; ok++; }
      catch(e){ rows[i].st='err'; rows[i].m=(e&&e.message)||String(e); setLog(rows); if(!($('pbKeep')&&$('pbKeep').checked)) break; }
      setLog(rows); await sleep(40);
    }
    rows.push({st:ok===P.steps.length?'ok':'err',t:'Summary: '+ok+' of '+P.steps.length+' steps done in '+((Date.now()-t0)/1000).toFixed(1)+' s'+(stopReq?' (stopped)':'')}); setLog(rows);
    try{ setStatus('Auto: '+ok+' of '+P.steps.length+' steps done.'); }catch(e){}
    histAdd(text,ok,P.steps.length);
  } finally { if(typeof origSnap==='function') window.snapshotState=origSnap; lastSnaps=snaps; var ub=$('pbUndo'); if(ub) ub.disabled=!snaps; busy=false; if(btn){ btn.disabled=false; btn.textContent='⚡ Run'; } }
}

/* ---------- saved one-click automations ---------- */
var STORE='psAutoSaved';
function loadSaved(){ try{ var a=JSON.parse(localStorage.getItem(STORE)||'[]'); return Array.isArray(a)?a.filter(function(x){return x&&x.name&&x.text;}):[]; }catch(e){ return []; } }
function storeSaved(a){ try{ localStorage.setItem(STORE,JSON.stringify(a)); return true; }catch(e){ return false; } }
function renderSaved(){
  var box=$('psAutoSaved'); if(!box) return; var a=loadSaved();
  box.classList.toggle('has-items', a.length > 0);
  box.innerHTML=a.length?a.map(function(x,i){return '<span class="pa-chip"><button type="button" class="pa-run" data-run="'+i+'" title="'+esc(x.text)+'">▶ '+esc(x.name)+'</button><button type="button" data-edit="'+i+'" title="Edit">✎</button><button type="button" data-ren="'+i+'" title="Rename">Aa</button>'+(i>0?'<button type="button" data-up="'+i+'" title="Move earlier">◀</button>':'')+'<button type="button" data-del="'+i+'" title="Delete">✕</button></span>';}).join(''):'';
}
function saveCurrent(){
  var ta=$('psAutoIn'), text=ta.value.trim(); if(!text){ try{setStatus('Write or build some steps first.');}catch(e){} return; }
  var P=plan(text); if(P.errors.length||!P.steps.length){ renderChips(P); setLog(P.errors.map(function(e){return {st:'err',t:e};}).concat(P.steps.length?[]:[{st:'err',t:'Nothing to save yet.'}])); return; }
  var def='Auto '+(loadSaved().length+1);
  function commit(name){ name=String(name||'').trim().slice(0,30)||def; var a=loadSaved(), k=a.findIndex(function(x){return x.name.toLowerCase()===name.toLowerCase();}); if(k>=0){ a[k].text=text; a[k].steps=bs.map(function(o){return Object.assign({},o);}); } else a.push({name:name,text:text,steps:bs.map(function(o){return Object.assign({},o);})}); if(!storeSaved(a)){ try{setStatus('Could not save: browser storage is blocked.');}catch(e){} return; } renderSaved(); try{setStatus('Saved automation “'+name+'”.');}catch(e){} }
  if(typeof window.showPrompt==='function'){
    showPrompt('Save automation','<label>Name<br><input class="num" style="width:100%" id="psAutoName" value="'+esc(def)+'"></label><p class="small">Saving a name that already exists replaces it.</p>',function(){ var el=$('psAutoName'); commit(el?el.value:def); });
  } else commit(def);
}
var bs=[], editI=-1, stopReq=false, lastSnaps=0;
function compileExpr(src){
  var tk=src.match(/\d+\.?\d*(?:e[+-]?\d+)?|[A-Za-z_]\w*|[-+*\/^(),]/gi)||[], p=0;
  var F={sqrt:Math.sqrt,abs:Math.abs,ln:Math.log,log:Math.log10,exp:Math.exp,sin:Math.sin,cos:Math.cos,tan:Math.tan};
  function bin(a,o,b){ return o==='+'?function(r){return a(r)+b(r);}:o==='-'?function(r){return a(r)-b(r);}:o==='*'?function(r){return a(r)*b(r);}:function(r){return a(r)/b(r);}; }
  function prim(){
    var t=tk[p++]; if(t===undefined) throw new Error('The formula is incomplete.');
    if(t==='('){ var e=add(); if(tk[p++]!==')') throw new Error('Missing ) in the formula.'); return e; }
    if(t==='-'){ var u=pow(); return function(r){return -u(r);}; }
    if(/^\d/.test(t)){ var v=parseFloat(t); return function(){return v;}; }
    if(/^[A-Za-z_]/.test(t)){
      var fn=F[t.toLowerCase()];
      if(tk[p]==='('&&fn){ p++; var a=add(); if(tk[p++]!==')') throw new Error('Missing ) in the formula.'); return function(r){return fn(a(r));}; }
      var ci=findColCtx(t); if(ci<0||!columns[ci]) throw new Error('Column “'+t+'” not found in the formula.');
      return function(r){return parseFloat(columns[ci].values[r]);};
    }
    throw new Error('Unexpected “'+t+'” in the formula.');
  }
  function pow(){ var b=prim(); if(tk[p]==='^'){ p++; var e=pow(); return function(r){return Math.pow(b(r),e(r));}; } return b; }
  function mul(){ var l=pow(); while(tk[p]==='*'||tk[p]==='/'){ var o=tk[p++]; l=bin(l,o,pow()); } return l; }
  function add(){ var l=mul(); while(tk[p]==='+'||tk[p]==='-'){ var o=tk[p++]; l=bin(l,o,mul()); } return l; }
  var f=add(); if(p<tk.length) throw new Error('Unexpected “'+tk[p]+'” in the formula.'); return f;
}
async function stepCalc(s,ctx){
  var out=new Array(numRows).fill(''), nm, r, ci;
  if(s.type==='math'){ var f=compileExpr(s.expr); for(r=0;r<numRows;r++){ var v=f(r); if(isFinite(v)) out[r]=v; } nm=s.target; }
  else {
    ci=needCol(s.col); var vals=[], idx=[];
    for(r=0;r<numRows;r++){ var x=parseFloat(columns[ci].values[r]); if(isFinite(x)){ vals.push(x); idx.push(r); } }
    if(vals.length<2) throw new Error('Need at least 2 numbers in '+columns[ci].name+'.');
    if(s.type==='norm'){ var mn=Math.min.apply(null,vals), mx=Math.max.apply(null,vals); if(mx===mn) throw new Error('All values are equal, so they cannot be normalized.'); vals.forEach(function(x,i){ out[idx[i]]=(x-mn)/(mx-mn); }); }
    else { var w=Math.max(3,s.n||5); if(w%2===0) w++; var h=(w-1)/2; vals.forEach(function(x,i){ var a=Math.max(0,i-h), b=Math.min(vals.length-1,i+h), sum=0; for(var k=a;k<=b;k++) sum+=vals[k]; out[idx[i]]=sum/(b-a+1); }); }
    nm=s.target||((s.type==='norm'?'n':'sm')+columns[ci].name);
  }
  putColumn('calc|'+s.type+'|'+(s.text||nm),nm,out,s.target||null);
  try{ refreshColumnSelectors(); }catch(e){}
  return 'Column “'+nm+'” filled ('+out.filter(function(v){return v!=='';}).length+' values).'+(putColumn.note?' '+putColumn.note:'');
}
async function stepPlotAll(s,ctx){
  var xi=needCol(s.x), ys=[];
  columns.forEach(function(c,i){ if(i===xi) return; var n=0; for(var r=0;r<numRows;r++) if(isFinite(parseFloat(c.values[r]))) n++; if(n>=2) ys.push(i); });
  if(!ys.length) throw new Error('There are no other numeric columns to plot.');
  ys=ys.slice(0,12);
  var reuse=!ctx.made.length&&getSelectedYCols().length===0; if(!reuse) addGraph(); await sleep(40);
  var gi=activeGraphIdx, g=graphs[gi], o=Object.assign({},ctx.pending||{},s.opts||{}); ctx.pending=null;
  g.xCol=String(xi); g.yCols=ys; g.axis2Cols=[]; g.colorByCol=''; g.errCol=''; g.xAxisLabel=''; g.yAxisLabel='';
  g.type=o.type||'line'; if(o.color) g.palette=paletteFor(o.color); if(o.logY) g.logY=true; g.title=o.title||('All columns vs '+lbl(xi));
  applyGraphToUI(gi); try{switchView('graph');}catch(e){} await sleep(60);
  ctx.last={gi:gi,xi:xi,yi:ys[0]}; ctx.made.push(gi);
  return graphs[gi].name+': '+ys.length+' column'+(ys.length===1?'':'s')+' vs '+lbl(xi);
}
function extraStep(cl,steps){
  var target=null, c2=cl, m, e;
  if(/^(?:smooth|moving|normali)/i.test(cl)){
    e=cl.match(/\s*(?:=|->|→|\bas\b|\binto\b)\s*([A-Za-z]\w*)\s*$/i); if(e){ target=e[1]; c2=cl.slice(0,e.index).trim(); }
    m=c2.match(/^(?:smooth(?:en)?|moving average(?: of)?)\s+(.+?)(?:\s+(?:window|n|over|by)\s*=?\s*(\d+)(?:\s*points)?)?$/i);
    if(m){ steps.push({type:'smooth',col:m[1].trim(),n:m[2]?+m[2]:0,target:target,text:cl}); if(target) declared[target.toLowerCase()]=true; return true; }
    m=c2.match(/^normali[sz]e\s+(.+)$/i);
    if(m){ steps.push({type:'norm',col:m[1].trim(),target:target,text:cl}); if(target) declared[target.toLowerCase()]=true; return true; }
  }
  m=cl.match(/^(?:calc(?:ulate)?\s+|math\s+)?([A-Za-z]\w*)\s*=\s*(.+)$/i);
  if(m&&/[-+*\/^()]/.test(m[2])){ steps.push({type:'math',target:m[1],expr:m[2].trim(),text:cl}); declared[m[1].toLowerCase()]=true; return true; }
  return false;
}

function histGet(){ try{ var a=JSON.parse(localStorage.getItem('psAutoHist')||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function histAdd(text,ok,total){ var a=histGet(); a.unshift({t:Date.now(),text:text,ok:ok,total:total}); try{ localStorage.setItem('psAutoHist',JSON.stringify(a.slice(0,20))); }catch(e){} }
function openHistory(){
  var a=histGet();
  var o=modal('📜 Run history',a.length?a.map(function(x,i){ var d=new Date(x.t); return '<button type="button" data-h="'+i+'" style="display:block;width:100%;text-align:left;min-height:40px;margin:4px 0;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--panel);color:var(--ink)"><b>'+(x.ok===x.total?'✓':'⚠')+' '+x.ok+'/'+x.total+' steps</b> <small style="opacity:.75">'+esc(d.toLocaleDateString()+' '+d.toLocaleTimeString())+'</small><br><small>'+esc(String(x.text).slice(0,100))+'</small></button>'; }).join('')+'<button type="button" id="psHistClr" style="min-height:34px;padding:0 10px;margin-top:6px">Clear history</button>':'<p>No runs yet.</p>');
  o.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return;
    if(b.id==='psHistClr'){ try{localStorage.removeItem('psAutoHist');}catch(z){} o.remove(); return; }
    var x=a[+b.dataset.h]; if(!x) return; o.remove(); var ta=$('psAutoIn'); if(ta){ ta.value=x.text; ta.dispatchEvent(new Event('input')); }
  });
}
function colOk(t){ t=String(t||''); return !t||findColCtx(t)>=0||!!declared[t.toLowerCase()]; }
function opOk(op){ if(!op) return ''; if(op.kind==='col') return op.ci>=0||colOk(op.tok)?'':(op.tok||'?'); if(op.kind==='der') return colOk(op.y)?(colOk(op.x)?'':op.x):op.y; if(op.kind==='derOf'||op.kind==='intOf') return colOk(op.col)?'':op.col; return ''; }
function check(text){
  var P=plan(String(text||'')), rows=[], bad=0;
  P.steps.forEach(function(s){
    var m='', w=[];
    if((s.type==='smooth'||s.type==='norm')&&!colOk(s.col)) w.push(s.col);
    if(s.type==='plotall'&&!colOk(s.x)) w.push(s.x);
    if(s.type==='derive'||s.type==='integrate'){ if(s.y&&!colOk(s.y)) w.push(s.y); if(s.x&&!colOk(s.x)) w.push(s.x); }
    if(s.type==='graph'){ var a=opOk(s.y), b=opOk(s.x); if(a) w.push(a); if(b) w.push(b); }
    if(w.length){ m='Column not found: '+w.join(', '); bad++; }
    rows.push({st:w.length?'err':'ok',t:describe(s),m:m});
  });
  P.errors.forEach(function(e){ rows.push({st:'err',t:e}); bad++; });
  if(!P.steps.length&&!P.errors.length) rows.push({st:'err',t:'Nothing to check yet.'});
  rows.unshift({st:bad?'err':'ok',t:bad?'Check: '+bad+' problem'+(bad===1?'':'s')+' found — nothing was changed.':'Check: all '+P.steps.length+' steps look good — nothing was changed.'});
  setLog(rows); renderChips({steps:[],errors:[]});
}
function nextOut(){ var used={}; columns.forEach(function(c){used[String(c.name).toLowerCase()]=1;}); bs.forEach(function(o){ if(o.out) used[o.out.toLowerCase()]=1; }); for(var i=0;i<26;i++){ var L=String.fromCharCode(65+i); if(!used[L.toLowerCase()]) return L; } return ''; }
function mapTpl(t){ var outs={}; t.s.forEach(function(o){ if(o.out) outs[o.out]=1; }); function m(x){ if(!x||outs[x]||!/^[A-Z]$/.test(x)) return x; var c=columns[x.charCodeAt(0)-65]; return c?c.name:x; } return t.s.map(function(o){ var c=Object.assign({},o); if(c.a) c.a=m(c.a); if(c.b) c.b=m(c.b); return c; }); }
var TPL=[
 {n:'Sheet, dB/dC=D, integrate A=E, black graph, D vs E',s:[{type:'sheet'},{type:'der',ord:1,a:'B',b:'C',out:'D'},{type:'int',a:'A',b:'',out:'E'},{type:'style',color:'black'},{type:'plot',a:'D',b:'E'}]},
 {n:'Plot A vs B, download A4 PDF',s:[{type:'plot',a:'A',b:'B'},{type:'dl',fmt:'pdf'}]},
 {n:'dB/dC=D, plot D vs C in blue, download PNG',s:[{type:'der',ord:1,a:'B',b:'C',out:'D'},{type:'plot',a:'D',b:'C',color:'blue'},{type:'dl',fmt:'png'}]}
];
var SHOW={plotall:['pbB','pbColor','pbKind','pbLog'],smooth:['pbA','pbOut','pbN'],norm:['pbA','pbOut'],math:['pbOut','pbText'],sheet:[],der:['pbOrd','pbA','pbB','pbOut'],int:['pbA','pbB','pbOut'],plot:['pbA','pbB','pbColor','pbKind','pbLog','pbTitle'],style:['pbColor','pbKind','pbLog'],dl:['pbFmt','pbScope','pbOrient'],raw:['pbText']};
var FIELDS=['pbN','pbOrd','pbA','pbB','pbOut','pbColor','pbKind','pbLog','pbTitle','pbFmt','pbScope','pbOrient','pbText'];
function stepText(o){
  var c=o.color?' in '+o.color:'', k=o.kind?' '+o.kind+' graph':'';
  switch(o.type){
    case 'sheet': return 'current sheet';
    case 'der': return 'd'+(o.ord>1?o.ord:'')+o.a+'/d'+o.b+(o.out?' = '+o.out:'');
    case 'int': return 'integrate '+o.a+(o.b?' wrt '+o.b:'')+(o.out?' = '+o.out:'');
    case 'plot': return 'plot '+o.a+' vs '+o.b+c+k+(o.log?' log scale':'')+(o.title?' titled "'+o.title+'"':'');
    case 'style': return ((o.color?o.color+' ':'')+(o.kind?o.kind+' ':'')+'graph'+(o.log?' log scale':'')).trim();
    case 'plotall': return 'plot all vs '+o.b+(o.color?' in '+o.color:'')+(o.kind?' as '+o.kind+' graph':'')+(o.log?' log scale':'');
    case 'smooth': return 'smooth '+o.a+(o.n?' window '+o.n:'')+(o.out?' = '+o.out:'');
    case 'norm': return 'normalize '+o.a+(o.out?' = '+o.out:'');
    case 'math': return o.out+' = '+String(o.text||'').replace(/\s*\+\s*/g,'+');
    case 'dl': return 'download '+(o.fmt==='csv'?'csv':'A4 '+o.fmt)+(o.scope==='all'?' all graphs on one page':'')+(o.orient?' '+o.orient:'');
    default: return o.text||'';
  }
}
function stepLabel(o){
  var x=[o.color,o.kind,o.log&&'log Y',o.title&&'“'+o.title+'”'].filter(Boolean).join(' · ');
  switch(o.type){
    case 'sheet': return '📋 Current sheet';
    case 'der': return '∂ d'+(o.ord>1?o.ord:'')+o.a+'/d'+o.b+(o.out?' → '+o.out:'');
    case 'int': return '∫ '+o.a+(o.b?' d'+o.b:'')+(o.out?' → '+o.out:'');
    case 'plot': return '📈 '+o.a+' vs '+o.b+(x?' · '+x:'');
    case 'style': return '🎨 '+x+' (next graph)';
    case 'plotall': return '📈 all columns vs '+o.b+(x?' · '+x:'');
    case 'smooth': return '〰 smooth '+o.a+(o.n?' (window '+o.n+')':'')+(o.out?' → '+o.out:'');
    case 'norm': return '⇕ normalize '+o.a+(o.out?' → '+o.out:'');
    case 'math': return 'ƒ '+o.out+' = '+o.text;
    case 'dl': return '⬇ '+(o.fmt==='csv'?'CSV':'A4 '+String(o.fmt).toUpperCase())+(o.scope==='all'?' · all graphs':'')+(o.orient?' · '+o.orient:'');
    default: return '✍ '+(o.text||'');
  }
}
function bsText(){ return bs.map(stepText).join(' + '); }
function rawSteps(t){ return String(t||'').split(/\s+\+\s+/).map(function(x){return x.trim();}).filter(Boolean).map(function(x){return {type:'raw',text:x};}); }
function setBS(x){ bs=(x.steps&&x.steps.length)?x.steps.map(function(o){return Object.assign({},o);}):rawSteps(x.text); editI=-1; renderList(); }
function renderList(){
  var L=$('pbList'); if(!L) return; var bad=''; try{ bad=plan(bsText()).errors.join(' '); }catch(e){}
  L.innerHTML=bs.length?bs.map(function(o,i){
    var b=function(a,t){return '<button type="button" data-a="'+a+'" data-i="'+i+'">'+t+'</button>';};
    return '<div class="pb-step'+(bad.indexOf('“'+stepText(o)+'”')>=0?' bad':'')+(i===editI?' edit':'')+'"><b>'+(i+1)+'</b><span>'+esc(stepLabel(o))+'</span>'+b('up','↑')+b('down','↓')+b('edit','✎')+b('dup','⧉')+b('del','✕')+'</div>';
  }).join(''):'<div class="pa-empty">No steps yet. Choose a step type below and tap ＋ Add step, or load a template.</div>';
}
function sync(){ var ta=$('psAutoIn'); ta.value=bsText(); ta.dispatchEvent(new Event('input')); renderList(); try{ localStorage.setItem('psAutoDraft',JSON.stringify(bs)); }catch(e){} }
function fillBuild(){
  var dl=$('pbCols'); if(dl) dl.innerHTML=columns.map(function(c){return '<option value="'+esc(c.name)+'">'+esc(c.longName)+'</option>';}).join('');
  var ta=$('psAutoIn'); if(!bs.length&&ta&&ta.value.trim()) bs=rawSteps(ta.value);
  renderList();
}
function buildShow(){
  var t=$('pbType').value;
  FIELDS.forEach(function(id){ var e=$(id), w=e.closest('label')||e; w.style.display=SHOW[t].indexOf(id)<0?'none':''; });
  if((t==='der'||t==='int'||t==='smooth'||t==='norm')&&!$('pbOut').value&&editI<0) $('pbOut').value=nextOut();
  $('pbALbl').textContent=t==='plot'?'Y':'of'; $('pbBLbl').textContent=(t==='plot'||t==='plotall')?'vs X':(t==='int'?'wrt (optional)':'wrt');
}
function readForm(){
  var t=$('pbType').value, o={type:t}, v=function(i){return $(i).value.trim();}, msg=function(m){ try{setStatus(m);}catch(e){} return null; };
  if(t==='der'||t==='int'||t==='plot'||t==='plotall'){ o.a=v('pbA'); o.b=v('pbB'); }
  if(t==='smooth'||t==='norm'){ o.a=v('pbA'); o.n=+v('pbN')||0; }
  if(t==='math') o.text=v('pbText');
  if(t==='der'||t==='int'||t==='smooth'||t==='norm'||t==='math') o.out=v('pbOut').replace(/[^A-Za-z0-9_]/g,'');
  if(t==='der') o.ord=+$('pbOrd').value;
  if(t==='plot'||t==='plotall'||t==='style'){ o.color=v('pbColor'); o.kind=v('pbKind'); o.log=$('pbLog').checked; }
  if(t==='plot') o.title=v('pbTitle').replace(/["“”]/g,'');
  if(t==='dl'){ o.fmt=v('pbFmt'); o.scope=v('pbScope'); o.orient=v('pbOrient'); }
  if(t==='raw') o.text=v('pbText');
  if((t==='der'||t==='plot')&&(!o.a||!o.b)) return msg('Fill both column boxes for this step.');
  if(t==='plotall'&&!o.b) return msg('Fill the X column box.');
  if(t==='int'&&!o.a) return msg('Fill the column to integrate.');
  if(t==='style'&&!o.color&&!o.kind&&!o.log) return msg('Pick a colour, a chart type or log Y.');
  if((t==='smooth'||t==='norm')&&!o.a) return msg('Fill the column box for this step.');
  if(t==='math'&&(!o.out||!o.text)) return msg('Fill the new column name and the formula.');
  if(t==='raw'&&!o.text) return msg('Write the step in words first.');
  return o;
}
function fillForm(o){
  $('pbType').value=o.type; buildShow();
  $('pbA').value=o.a||''; $('pbB').value=o.b||''; $('pbOut').value=o.out||''; $('pbOrd').value=o.ord||1;
  $('pbColor').value=o.color||''; $('pbKind').value=o.kind||''; $('pbLog').checked=!!o.log; $('pbTitle').value=o.title||'';
  $('pbFmt').value=o.fmt||'png'; $('pbScope').value=o.scope||'last'; $('pbOrient').value=o.orient||''; $('pbText').value=o.text||''; $('pbN').value=o.n||'';
}
function wireBuild(){
  var add=$('pbAdd');
  function idle(){ editI=-1; add.textContent='＋ Add step'; }
  $('pbType').addEventListener('change',buildShow);
  add.addEventListener('click',function(){ var o=readForm(); if(!o) return; if(editI>=0) bs[editI]=o; else bs.push(o); idle(); sync(); $('pbOut').value=''; buildShow(); });
  $('pbList').addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return; var i=+b.dataset.i, a=b.dataset.a, j;
    if(a==='edit'){ editI=i; fillForm(bs[i]); add.textContent='✓ Update step'; renderList(); return; }
    idle();
    if(a==='del') bs.splice(i,1);
    else if(a==='dup') bs.splice(i+1,0,Object.assign({},bs[i]));
    else { j=a==='up'?i-1:i+1; if(j<0||j>=bs.length) return; var t=bs[i]; bs[i]=bs[j]; bs[j]=t; }
    sync();
  });
  $('pbTpl').addEventListener('change',function(){ var k=$('pbTpl').value; if(k==='') return; bs=mapTpl(TPL[+k]); $('pbTpl').value=''; idle(); sync(); });
  $('pbClear').addEventListener('click',function(){ bs=[]; idle(); sync(); });
  $('pbRun').addEventListener('click',function(){ run($('psAutoIn').value); });
  $('pbSave').addEventListener('click',saveCurrent);
  $('pbStop').addEventListener('click',function(){ stopReq=true; });
  $('pbHist').addEventListener('click',openHistory);
  $('pbCheck').addEventListener('click',function(){ check($('psAutoIn').value); });
  try{ $('pbKeep').checked=localStorage.getItem('psAutoKeep')==='1'; }catch(e){}
  $('pbKeep').addEventListener('change',function(){ try{ localStorage.setItem('psAutoKeep',$('pbKeep').checked?'1':'0'); }catch(e){} });
  $('pbUndo').addEventListener('click',function(){ var n=lastSnaps; lastSnaps=0; $('pbUndo').disabled=true; if(!n||typeof doUndo!=='function') return; for(var i=0;i<n;i++){ try{doUndo();}catch(e){break;} } try{setStatus('Undid the last auto run ('+n+' change'+(n===1?'':'s')+').');}catch(e){} });
  $('pbExp').addEventListener('click',function(){ var a=loadSaved(); if(!a.length){ try{setStatus('No saved automations to export yet.');}catch(e){} return; } triggerDownload(URL.createObjectURL(new Blob([JSON.stringify(a,null,1)],{type:'application/json'})),'plotstudio_automations.json'); });
  $('pbImp').addEventListener('click',function(){ $('pbFile').click(); });
  $('pbFile').addEventListener('change',function(e){ var f=e.target.files[0]; if(!f) return; var r=new FileReader(); r.onload=function(){ try{ var inc=JSON.parse(r.result), a=loadSaved(), n=0; if(!Array.isArray(inc)) throw 0; inc.forEach(function(x){ if(!x||!x.name||!x.text) return; var k=a.findIndex(function(y){return y.name.toLowerCase()===String(x.name).toLowerCase();}); var it={name:String(x.name).slice(0,30),text:String(x.text),steps:Array.isArray(x.steps)?x.steps:undefined}; if(k>=0) a[k]=it; else a.push(it); n++; }); storeSaved(a); renderSaved(); try{setStatus('Imported '+n+' automation'+(n===1?'':'s')+'.');}catch(z){} }catch(z){ try{setStatus('That file is not a PlotStudio automations file.');}catch(y){} } }; r.readAsText(f); e.target.value=''; });
  try{ var d=JSON.parse(localStorage.getItem('psAutoDraft')||'[]'), ta0=$('psAutoIn'); if(Array.isArray(d)&&d.length&&!ta0.value.trim()){ bs=d; ta0.value=bsText(); renderList(); } }catch(e){}
}
function build(){
  var host=$('view-graph'); if(!host||$('psAuto')) return;
  css();
  var bar=document.createElement('div'); bar.id='psAuto';
  bar.innerHTML='<div id="psAutoSaved"></div><div class="pa-row"><span class="pa-tag">⚡ Auto</span>'+
   '<textarea id="psAutoIn" rows="1" placeholder="Describe steps (e.g. A vs B)…" title="Write in plain words, e.g. graph A vs B, find dA/dB, graph B vs dA/dB in black, A4 download" aria-label="Auto: describe the graphs you want"></textarea>'+
   '<button id="psAutoBuildBtn" title="Build steps with buttons" type="button">🧩</button><button id="psAutoSave" title="Save as a one-click automation" type="button">💾</button><button id="psAutoHelpBtn" title="Examples" type="button">?</button><button class="pa-go" id="psAutoGo" type="button">⚡ Run</button></div>'+
   '<div id="psAutoBuild"><div class="pb-row"><b>🧩 Build your own automation</b><select id="pbTpl"><option value="">📦 Templates…</option>'+TPL.map(function(t,i){return '<option value="'+i+'">'+esc(t.n)+'</option>';}).join('')+'</select><button type="button" id="pbClear">Clear</button></div>'+
   '<div id="pbList"></div>'+
   '<div class="pb-row pb-form"><select id="pbType" aria-label="Step type"><option value="sheet">📋 Current sheet</option><option value="der">∂ Differentiate</option><option value="int">∫ Integrate</option><option value="plot">📈 Plot Y vs X</option><option value="style">🎨 Style next graph</option><option value="dl">⬇ Download A4</option><option value="plotall">📈 Plot all vs X</option><option value="smooth">〰 Smooth</option><option value="norm">⇕ Normalize</option><option value="math">ƒ Column math</option><option value="raw">✍ Write in words</option></select><select id="pbOrd" aria-label="Derivative order"><option value="1">1st</option><option value="2">2nd</option><option value="3">3rd</option></select>'+
   '<label><span id="pbALbl">of</span><input id="pbA" list="pbCols" placeholder="B"></label><label><span id="pbBLbl">wrt</span><input id="pbB" list="pbCols" placeholder="C"></label><input id="pbOut" placeholder="→ D (new column)"><input id="pbN" type="number" min="3" placeholder="window 5" style="width:90px">'+
   '<select id="pbColor"><option value="">colour: auto</option><option>black</option><option>red</option><option>blue</option><option>green</option><option>orange</option><option>purple</option><option>grey</option></select><select id="pbKind"><option value="">type: auto</option><option>line</option><option>scatter</option><option>bar</option><option>area</option></select><label><input type="checkbox" id="pbLog"> log Y</label><input id="pbTitle" placeholder="title (optional)" style="width:130px">'+
   '<select id="pbFmt"><option value="png">PNG</option><option value="pdf">PDF</option><option value="csv">CSV</option></select><select id="pbScope"><option value="last">last graph</option><option value="all">all graphs, one page</option></select><select id="pbOrient"><option value="">page: auto</option><option>landscape</option><option>portrait</option></select><input id="pbText" placeholder="e.g. plot D vs E in red" style="width:100%">'+
   '<button type="button" id="pbAdd">＋ Add step</button></div><datalist id="pbCols"></datalist>'+
   '<div class="pb-row" style="margin-top:6px"><button class="pa-go" type="button" id="pbRun">⚡ Run all</button><button type="button" id="pbSave">💾 Save as one-click button</button><button type="button" id="pbCheck">👁 Check</button><button type="button" id="pbHist">📜 History</button><label style="display:flex;align-items:center;gap:3px"><input type="checkbox" id="pbKeep"> keep going if a step fails</label><button type="button" id="pbStop">■ Stop</button><button type="button" id="pbUndo" disabled>↶ Undo last run</button><button type="button" id="pbExp">⬆ Export</button><button type="button" id="pbImp">⬇ Import</button><input type="file" id="pbFile" accept=".json,application/json" style="display:none"></div><div style="opacity:.75;margin-top:4px">Add steps in order. Saved automations appear as ▶ buttons above and run the whole chain in one tap.</div></div>'+
   '<div id="psAutoKw"></div><div id="psAutoLog"></div>'+
   '<div id="psAutoHelp"><b>Tap an example:</b>'+EXAMPLES.map(function(e,i){return '<a data-i="'+i+'">'+esc(e)+'</a>';}).join('')+
   '<div style="opacity:.75;margin-top:4px">Chain steps with + : current sheet + dB/dC = D + integrate A = E + black graph + plot D vs E. “= D” names the result column. “X vs Y” means Y axis vs X axis. Words I understand: vs, derivative / differential / dA/dB / slope, second derivative, integral, colours (black, red…), scatter / line / bar / area, log scale, titled “…”, A4, PDF, PNG, CSV, download, both graphs on one page, landscape / portrait. Steps are separated by “then”, “and”, commas or full stops.</div></div>';
  host.appendChild(bar);
  var ta=$('psAutoIn'), t=0;
  function grow(){ if(!ta.value){ ta.style.height='22px'; ta.style.overflowY='hidden'; ta.style.whiteSpace='nowrap'; return; } ta.style.whiteSpace='pre-wrap'; ta.style.height='22px'; var h=Math.max(22,Math.min(76,ta.scrollHeight)); ta.style.height=h+'px'; ta.style.overflowY=ta.scrollHeight>76?'auto':'hidden'; }
  ta.addEventListener('input',function(){ grow(); if(ta.value!==bsText()){ bs=rawSteps(ta.value); editI=-1; renderList(); } clearTimeout(t); t=setTimeout(function(){ try{ renderChips(plan(ta.value)); }catch(e){} },300); });
  ta.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); run(ta.value); } });
  $('psAutoGo').addEventListener('click',function(){ run(ta.value); });
  $('psAutoSave').addEventListener('click',saveCurrent);
  $('psAutoBuildBtn').addEventListener('click',function(){ var b=$('psAutoBuild'); var open=b.style.display==='block'; b.style.display=open?'none':'block'; if(!open){ fillBuild(); buildShow(); } });
  wireBuild();
  var armed=null;
  $('psAutoSaved').addEventListener('click',function(e){
    var bt=e.target.closest('button'); if(!bt) return; var a=loadSaved();
    if(bt.dataset.run!=null){ var x=a[+bt.dataset.run]; if(x){ ta.value=x.text; grow(); setBS(x); run(x.text); } }
    else if(bt.dataset.edit!=null){ var y=a[+bt.dataset.edit]; if(y){ ta.value=y.text; grow(); setBS(y); var bb=$('psAutoBuild'); if(bb.style.display!=='block'){ bb.style.display='block'; fillBuild(); buildShow(); } try{renderChips(plan(y.text));}catch(z){} ta.focus(); } }
    else if(bt.dataset.up!=null){ var u=+bt.dataset.up; if(u>0){ var tmp=a[u]; a[u]=a[u-1]; a[u-1]=tmp; storeSaved(a); renderSaved(); } }
    else if(bt.dataset.ren!=null){ var ri=+bt.dataset.ren, rx=a[ri]; if(rx){ var mo=modal('Rename automation','<input id="psRenIn" value="'+esc(rx.name)+'" maxlength="30" style="width:100%;min-height:36px;padding:0 8px;border:1px solid var(--border);border-radius:6px;background:var(--panel);color:var(--ink)"><button type="button" id="psRenOk" style="min-height:36px;padding:0 12px;margin-top:8px">Save name</button>'); var ri2=mo.querySelector('#psRenIn'); ri2.focus(); ri2.select(); mo.querySelector('#psRenOk').addEventListener('click',function(){ var nm=ri2.value.trim().slice(0,30); if(!nm) return; var b2=loadSaved(); if(b2[ri]){ b2[ri].name=nm; storeSaved(b2); renderSaved(); } mo.remove(); }); } }
    else if(bt.dataset.del!=null){ var k=+bt.dataset.del; if(armed===k){ a.splice(k,1); storeSaved(a); armed=null; renderSaved(); } else { armed=k; bt.classList.add('sure'); bt.textContent='Delete?'; setTimeout(function(){ if(armed===k){ armed=null; renderSaved(); } },3000); } }
  });
  renderSaved();
  $('psAutoHelpBtn').addEventListener('click',function(){ var h=$('psAutoHelp'); h.style.display=h.style.display==='block'?'none':'block'; });
  $('psAutoHelp').addEventListener('click',function(e){ var a=e.target.closest('a[data-i]'); if(!a) return; ta.value=EXAMPLES[+a.dataset.i]; grow(); bs=rawSteps(ta.value); renderList(); try{ renderChips(plan(ta.value)); }catch(x){} ta.focus(); });
}
function openBuilder(){ try{switchView('graph');}catch(e){} setTimeout(function(){ var b=$('psAutoBuild'),btn=$('psAutoBuildBtn'); if(b&&btn&&b.style.display!=='block') btn.click(); var ta=$('psAutoIn'); if(ta) ta.focus(); },80); }
(function(){ var mb=$('mAutoBuilder'); if(mb) mb.addEventListener('click',openBuilder); })();
function modal(title,inner){
  var o=$('psAutoModal'); if(o) o.remove();
  o=document.createElement('div'); o.id='psAutoModal'; o.setAttribute('role','dialog'); o.setAttribute('aria-label',title);
  o.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:12px';
  o.innerHTML='<div style="background:var(--panel);color:var(--ink);border:1px solid var(--border);border-radius:10px;max-width:420px;width:100%;max-height:80vh;overflow:auto;padding:12px;font:13px var(--sans)"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>'+esc(title)+'</b><button type="button" id="psAutoModalX" style="min-height:32px;padding:0 10px">✕</button></div>'+inner+'</div>';
  document.body.appendChild(o);
  o.addEventListener('click',function(e){ if(e.target===o||e.target.id==='psAutoModalX') o.remove(); });
  return o;
}
function openRunList(){
  var a=loadSaved();
  var o=modal('▶ Run a saved automation',a.length?a.map(function(x,i){ return '<button type="button" data-r="'+i+'" style="display:block;width:100%;text-align:left;min-height:40px;margin:4px 0;padding:6px 10px;border:1px solid var(--accent);border-radius:8px;background:var(--panel);color:var(--ink)"><b>▶ '+esc(x.name)+'</b><br><small style="opacity:.75">'+esc(x.text.slice(0,90))+'</small></button>'; }).join(''):'<p>No saved automations yet. Open <b>⚡ Auto Builder</b>, add steps and tap 💾.</p><button type="button" id="psAutoOpenB" style="min-height:36px;padding:0 12px">Open Auto Builder</button>');
  o.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return;
    if(b.id==='psAutoOpenB'){ o.remove(); openBuilder(); return; }
    if(b.dataset.r==null) return; var x=a[+b.dataset.r]; if(!x) return; o.remove();
    try{switchView('graph');}catch(z){}
    var ta=$('psAutoIn'); if(ta) ta.value=x.text; setBS(x); setTimeout(function(){ run(x.text); },100);
  });
}
(function(){ var mr=$('mAutoRun'); if(mr) mr.addEventListener('click',openRunList); })();
window.PSAuto={openRunList:openRunList,openBuilder:openBuilder,plan:plan,run:run,describe:describe,build:build,_t:{findCol:findCol,parseOp:parseOp,splitClauses:splitClauses,fixGlued:fixGlued,styleOpts:styleOpts,exportOpts:exportOpts,pdfFromPages:pdfFromPages}};
if(typeof document!=='undefined'&&document.addEventListener){
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ try{build();}catch(e){console.error('PSAuto',e);} });
  else { try{build();}catch(e){console.error('PSAuto',e);} }
}
})();
