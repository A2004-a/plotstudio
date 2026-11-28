/* ===== PlotStudio step 19 (plan 4/20): interpolation + extrapolation (linear, cubic spline, natural spline, PCHIP, Akima) ===== */
(function(){
var PC=window.PSCalc; if(!PC) return;
function pchipSlopes(x,y){
  var n=x.length,h=[],d=[],m=new Array(n),i;
  for(i=0;i<n-1;i++){h.push(x[i+1]-x[i]);d.push((y[i+1]-y[i])/h[i]);}
  if(n===2){m[0]=m[1]=d[0];return m;}
  for(i=1;i<n-1;i++){ if(d[i-1]*d[i]<=0) m[i]=0; else{var w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1];m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i]);} }
  function end(h0,h1,d0,d1){var v=((2*h0+h1)*d0-h0*d1)/(h0+h1); if(v*d0<=0) v=0; else if(d0*d1<=0&&Math.abs(v)>3*Math.abs(d0)) v=3*d0; return v;}
  m[0]=end(h[0],h[1],d[0],d[1]); m[n-1]=end(h[n-2],h[n-3],d[n-2],d[n-3]);
  return m;
}
function akimaSlopes(x,y){
  var n=x.length,D=new Array(n+3),i,m=new Array(n);
  if(n===2){var s=(y[1]-y[0])/(x[1]-x[0]);return [s,s];}
  for(i=0;i<n-1;i++)D[i+2]=(y[i+1]-y[i])/(x[i+1]-x[i]);
  D[1]=2*D[2]-D[3];D[0]=2*D[1]-D[2];D[n+1]=2*D[n]-D[n-1];D[n+2]=2*D[n+1]-D[n];
  for(i=0;i<n;i++){var w1=Math.abs(D[i+3]-D[i+2]),w2=Math.abs(D[i+1]-D[i]);m[i]=(w1+w2)<1e-14*(Math.abs(D[i+1])+Math.abs(D[i+2])+1e-300)?(D[i+1]+D[i+2])/2:(w1*D[i+1]+w2*D[i+2])/(w1+w2);}
  return m;
}
function splineSlopes(x,y,natural){
  var n=x.length,h=[],i,lo=[],di=[],up=[],rh=[],M=new Array(n),m=new Array(n);
  if(n<3){var s=(y[1]-y[0])/(x[1]-x[0]);return [s,s];}
  for(i=0;i<n-1;i++)h.push(x[i+1]-x[i]);
  if(natural){di.push(1);up.push(0);lo.push(0);rh.push(0);}
  else{var d1=n>=5?PC.derivative(x,y,1,4):PC.derivative(x,y,1,2);di.push(h[0]/3);up.push(h[0]/6);lo.push(0);rh.push((y[1]-y[0])/h[0]-d1[0]);}
  for(i=1;i<n-1;i++){lo.push(h[i-1]/6);di.push((h[i-1]+h[i])/3);up.push(h[i]/6);rh.push((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1]);}
  if(natural){lo.push(0);di.push(1);up.push(0);rh.push(0);}
  else{lo.push(h[n-2]/6);di.push(h[n-2]/3);up.push(0);rh.push(d1[n-1]-(y[n-1]-y[n-2])/h[n-2]);}
  for(i=1;i<n;i++){var f=lo[i]/di[i-1];di[i]-=f*up[i-1];rh[i]-=f*rh[i-1];}
  M[n-1]=rh[n-1]/di[n-1];for(i=n-2;i>=0;i--)M[i]=(rh[i]-up[i]*M[i+1])/di[i];
  for(i=0;i<n-1;i++)m[i]=(y[i+1]-y[i])/h[i]-h[i]*M[i]/3-h[i]*M[i+1]/6;
  m[n-1]=(y[n-1]-y[n-2])/h[n-2]+h[n-2]*M[n-2]/6+h[n-2]*M[n-1]/3;
  return m;
}
PC.slopesFor=function(x,y,method){
  if(method==='pchip') return pchipSlopes(x,y); if(method==='akima') return akimaSlopes(x,y);
  if(method==='natural') return splineSlopes(x,y,true); return splineSlopes(x,y,false); };
/* evaluate at xq. method: linear|spline|natural|pchip|akima|nearest ; extrap: none|linear|nearest|poly */
PC.interpolate=function(x,y,xq,o){ o=o||{}; var method=o.method||'spline', ex=o.extrap||'none', n=x.length, out=new Array(xq.length);
  if(n<2) return out.fill(NaN);
  if(n<3&&method!=='nearest') method='linear';
  var m=(method==='linear'||method==='nearest')?null:PC.slopesFor(x,y,method), lin=function(i){return (y[i+1]-y[i])/(x[i+1]-x[i]);};
  for(var q=0;q<xq.length;q++){ var t=xq[q], lo=0, hi=n-1, outside=t<x[0]||t>x[n-1];
    if(!isFinite(t)){out[q]=NaN;continue;}
    if(outside){ if(ex==='none'){out[q]=NaN;continue;} var e=t<x[0]?0:n-1;
      if(ex==='nearest'){out[q]=y[e];continue;}
      if(ex==='linear'){ var sl=m?m[e]:(e===0?lin(0):lin(n-2)); out[q]=y[e]+sl*(t-x[e]); continue; } }
    if(t<=x[0]) lo=0; else if(t>=x[n-1]) lo=n-2; else{ while(hi-lo>1){var md=(lo+hi)>>1; if(x[md]<=t) lo=md; else hi=md;} }
    var h=x[lo+1]-x[lo], s=(t-x[lo])/h;
    if(method==='nearest'){ out[q]=s<0.5?y[lo]:y[lo+1]; }
    else if(!m){ out[q]=y[lo]+s*(y[lo+1]-y[lo]); }
    else{ var s2=s*s,s3=s2*s; out[q]=(2*s3-3*s2+1)*y[lo]+(s3-2*s2+s)*h*m[lo]+(-2*s3+3*s2)*y[lo+1]+(s3-s2)*h*m[lo+1]; } }
  return out; };
})();
;
/* ===== PlotStudio step 19 (plan 4/20): Interpolate / Extrapolate dialog ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,R=window._psAnalysis; if(!H2||!PC||!R||!PC.interpolate) return;
  var $=function(id){return document.getElementById(id);}, g=function(v){return String(+Number(v).toPrecision(7));};
  var esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  function open(){
    var cur=H2.cur(), ys=columns.map(function(c,i){return c.type==='Y'?i:-1;}).filter(function(i){return i>=0;});
    if(!ys.length) return setStatus('Add a Y column first.');
    var sel=cur>=0&&columns[cur].type==='Y'?cur:ys[0], row='display:flex;gap:10px;flex-wrap:wrap;align-items:center';
    var list=ys.map(function(i){return '<label style="display:block"><input type="checkbox" class="ipY" value="'+i+'"'+(i===sel?' checked':'')+'> '+esc(columns[i].name+' — '+(columns[i].longName||columns[i].name))+'</label>';}).join('');
    var xo=columns.map(function(c,i){return '<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>';}).join('');
    showPrompt('Interpolate / Extrapolate',
      '<b>Y columns</b> (tick one or more)<div style="max-height:100px;overflow:auto;border:1px solid #bbb;padding:4px;margin:4px 0 8px">'+list+'</div>'+
      '<div style="'+row+'"><label>X column <select class="num" id="ipX">'+H2.opts(H2.xcol(sel),true)+'</select></label>'+
      '<label>Method <select class="num" id="ipM"><option value="spline" selected>Cubic spline (most accurate)</option><option value="natural">Natural cubic spline</option><option value="pchip">PCHIP (no overshoot)</option><option value="akima">Akima (less wiggle)</option><option value="linear">Linear</option><option value="nearest">Nearest</option></select></label></div><br>'+
      '<div style="'+row+'"><label>New X values <select class="num" id="ipG"><option value="n" selected>evenly spaced: number of points</option><option value="s">evenly spaced: step size</option><option value="c">take X values from a column</option></select></label>'+
      '<label id="ipNw">Value <input class="num" id="ipN" style="width:80px" value="200"></label><label id="ipCw" style="display:none">Column <select class="num" id="ipC">'+xo+'</select></label></div><br>'+
      '<div style="'+row+'" id="ipRg"><label>Range from X <input class="num" id="ipA" style="width:80px" placeholder="data start"></label><label>to X <input class="num" id="ipB" style="width:80px" placeholder="data end"></label>'+
      '<label>Outside the data <select class="num" id="ipE"><option value="none" selected>leave blank</option><option value="linear">extrapolate: straight line</option><option value="poly">extrapolate: cubic continuation</option><option value="nearest">hold last value</option></select></label></div><br>'+
      '<label><input type="checkbox" id="ipP" checked> plot original points and the interpolated curve</label>',
      function(){
        var xi=+$('ipX').value, m=$('ipM').value, gm=$('ipG').value, ex=$('ipE').value;
        var picks=[].slice.call(document.querySelectorAll('.ipY:checked')).map(function(e){return +e.value;});
        if(!picks.length) return setStatus('Tick at least one Y column.');
        var first=H2.xy(picks[0],xi); if(first.x.length<2) return setStatus('Need at least 2 numeric points.');
        var xs=first.x.slice().sort(function(a,b){return a-b;}), a=parseFloat($('ipA').value), b=parseFloat($('ipB').value);
        if(!isFinite(a)) a=xs[0]; if(!isFinite(b)) b=xs[xs.length-1]; if(a>b){ var t=a;a=b;b=t; }
        var q=[];
        if(gm==='c'){ var cc=columns[+$('ipC').value]; for(var r=0;r<numRows;r++){ var v=parseFloat(cc.values[r]); if(isFinite(v)) q.push(v); } }
        else if(gm==='s'){ var st=parseFloat($('ipN').value); if(!(st>0)) return setStatus('Step size must be positive.'); var cnt=Math.floor((b-a)/st+1e-9); if(cnt>200000) return setStatus('Too many points — use a larger step.'); for(var i=0;i<=cnt;i++) q.push(a+i*st); }
        else{ var np=Math.round(parseFloat($('ipN').value)); if(!(np>=2)||np>200000) return setStatus('Number of points must be between 2 and 200000.'); for(var j=0;j<np;j++) q.push(a+(b-a)*j/(np-1)); }
        if(!q.length) return setStatus('No X values to evaluate.');
        var defs=[['X (interpolated)',q,'X']], ds=[], notes=[], pal=['#d62728','#1f77b4','#2ca02c','#9467bd','#ff7f0e','#17becf'], skipped=0;
        picks.forEach(function(y,k){
          var pr=H2.xy(y,xi), nm=columns[y].longName||columns[y].name;
          var idx=pr.x.map(function(_,i){return i;}).sort(function(p,s){return pr.x[p]-pr.x[s];});
          var x=[],v=[]; idx.forEach(function(i){ if(x.length&&pr.x[i]===x[x.length-1]) return; x.push(pr.x[i]); v.push(pr.y[i]); });
          if(x.length<2){ skipped++; return; }
          var Y=PC.interpolate(x,v,q,{method:m,extrap:ex}); defs.push([nm+' ('+m+')',Y]);
          if(k<4){ ds.push({label:nm+' data',data:x.map(function(p,i){return {x:p,y:v[i]};}),showLine:false,pointRadius:4,backgroundColor:pal[k%6],borderColor:pal[k%6]});
            ds.push({label:nm+' '+m,data:q.map(function(p,i){return {x:p,y:Y[i]};}).filter(function(p){return isFinite(p.y);}),showLine:true,pointRadius:0,borderWidth:1.8,borderColor:pal[k%6]}); }
        });
        if(defs.length<2) return setStatus('Not enough numeric points in the chosen columns.');
        H2.addCols(defs);
        if($('ipP').checked){ switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
          chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{}}}}); }
        setStatus(m+' interpolation: '+q.length+' points from X='+g(a)+' to '+g(b)+' for '+(defs.length-1)+' column(s)'+(ex!=='none'?'; outside the data: '+ex:'')+(skipped?'; skipped '+skipped+' column(s) with too few points':'')+'.');
      });
    var gsel=$('ipG'); if(gsel) gsel.onchange=function(){ var v=gsel.value; $('ipCw').style.display=v==='c'?'':'none'; $('ipNw').style.display=v==='c'?'none':''; $('ipRg').style.display=v==='c'?'none':'flex'; $('ipN').value=v==='s'?'0.1':'200'; };
  }
  window.PSInterpUI={open:open};
  R.add('Interpolate / Extrapolate (spline, PCHIP, Akima, many columns)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',228,'Step 4/20 — Interpolate / Extrapolate: cubic spline (accurate ends), natural spline, PCHIP (no overshoot), Akima, linear, nearest; evenly spaced points, step size, or X values from a column; extrapolate by straight line, cubic continuation or hold; many Y columns at once'); }catch(e){}
})();
;
/* ===== PlotStudio step 20 (plan 5/20): safe formula engine (PSExpr) + adaptive Gauss-Kronrod quadrature with improper limits ===== */
(function(){
var PC=window.PSCalc; if(!PC) return;
/* ---------- expression parser -> AST (no eval) ---------- */
function gamma(z){ if(z<0.5) return Math.PI/(Math.sin(Math.PI*z)*gamma(1-z)); z-=1; var g=7,c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7],a=c[0],t=z+g+0.5; for(var i=1;i<9;i++) a+=c[i]/(z+i); return Math.sqrt(2*Math.PI)*Math.pow(t,z+0.5)*Math.exp(-t)*a; }
function erf(x){ var s=x<0?-1:1; x=Math.abs(x); if(x<2.5){ var t=x,sum=x,k=0; for(k=1;k<80;k++){ t*=-x*x/k; var d=t/(2*k+1); sum+=d; if(Math.abs(d)<1e-17*Math.abs(sum)) break; } return s*2/Math.sqrt(Math.PI)*sum; }
  var f=0; for(var n=60;n>=1;n--) f=n/2/(x+f); return s*(1-Math.exp(-x*x)/Math.sqrt(Math.PI)/(x+f)); }
var FN={sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,sinh:Math.sinh,cosh:Math.cosh,tanh:Math.tanh,asinh:Math.asinh,acosh:Math.acosh,atanh:Math.atanh,
  exp:Math.exp,ln:Math.log,log:Math.log10,log10:Math.log10,log2:Math.log2,sqrt:Math.sqrt,cbrt:Math.cbrt,abs:Math.abs,sign:Math.sign,floor:Math.floor,ceil:Math.ceil,round:Math.round,erf:erf,gamma:gamma,
  atan2:Math.atan2,pow:Math.pow,min:Math.min,max:Math.max,sec:function(x){return 1/Math.cos(x);},csc:function(x){return 1/Math.sin(x);},cot:function(x){return 1/Math.tan(x);}};
var CONST={pi:Math.PI,e:Math.E,tau:2*Math.PI,phi:(1+Math.sqrt(5))/2};
function tokenize(s){ var t=[],i=0,m; s=String(s).replace(/²/g,'^2').replace(/³/g,'^3').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/π/g,'pi');
  while(i<s.length){ var c=s[i]; if(/\s/.test(c)){i++;continue;}
    if(m=/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i))){ t.push({t:'n',v:parseFloat(m[0])}); i+=m[0].length; continue; }
    if(m=/^[A-Za-z_][A-Za-z_0-9]*/.exec(s.slice(i))){ t.push({t:'id',v:m[0]}); i+=m[0].length; continue; }
    if('+-*/^(),'.indexOf(c)>=0){ t.push({t:c}); i++; continue; }
    throw new Error('Unexpected character "'+c+'"'); }
  return t; }
function parse(src){ var tk=tokenize(src),p=0;
  function peek(){return tk[p];} function eat(t){ if(!tk[p]||tk[p].t!==t) throw new Error('Expected "'+t+'"'); return tk[p++]; }
  function expr(){ var l=term(); while(peek()&&(peek().t==='+'||peek().t==='-')){ var o=tk[p++].t; l={k:'b',o:o,l:l,r:term()}; } return l; }
  function term(){ var l=unary(); for(;;){ var q=peek(); if(q&&(q.t==='*'||q.t==='/')){ p++; l={k:'b',o:q.t,l:l,r:unary()}; }
      else if(q&&(q.t==='n'||q.t==='id'||q.t==='(')&&l&&(l.k==='n'||l.k==='v'||l.k==='f'||l.k==='b'&&l.o==='^'||l.k==='p')){ l={k:'b',o:'*',l:l,r:unary()}; } /* implicit multiplication: 2x, 3(x+1), x sin(x) */
      else break; } return l; }
  function unary(){ var q=peek(); if(q&&q.t==='-'){ p++; return {k:'u',a:unary()}; } if(q&&q.t==='+'){ p++; return unary(); } return pow(); }
  function pow(){ var b=atom(); if(peek()&&peek().t==='^'){ p++; var e=unary(); return {k:'b',o:'^',l:b,r:e}; } return b; }
  function atom(){ var q=tk[p]; if(!q) throw new Error('Formula ends too early');
    if(q.t==='n'){ p++; return {k:'n',v:q.v}; }
    if(q.t==='('){ p++; var e=expr(); eat(')'); return {k:'p',a:e}; }
    if(q.t==='id'){ p++; if(peek()&&peek().t==='('){ p++; var a=[]; if(peek()&&peek().t!==')'){ a.push(expr()); while(peek()&&peek().t===','){ p++; a.push(expr()); } } eat(')');
        if(!FN[q.v]) throw new Error('Unknown function "'+q.v+'"'); return {k:'f',n:q.v,a:a}; }
      return {k:'v',n:q.v}; }
    throw new Error('Unexpected "'+q.t+'"'); }
  var r=expr(); if(p<tk.length) throw new Error('Unexpected "'+(tk[p].v||tk[p].t)+'"'); return r; }
/* ---------- evaluation ---------- */
function ev(n,sc){ switch(n.k){
  case 'n': return n.v; case 'p': return ev(n.a,sc);
  case 'v': if(n.n in sc) return sc[n.n]; if(n.n in CONST) return CONST[n.n]; throw new Error('Unknown name "'+n.n+'"');
  case 'u': return -ev(n.a,sc);
  case 'b': var a=ev(n.l,sc),b=ev(n.r,sc); return n.o==='+'?a+b:n.o==='-'?a-b:n.o==='*'?a*b:n.o==='/'?a/b:Math.pow(a,b);
  case 'f': return FN[n.n].apply(null,n.a.map(function(q){return ev(q,sc);})); } }
function str(n){ switch(n.k){ case 'n': return String(+n.v.toPrecision(12)); case 'v': return n.n; case 'p': return '('+str(n.a)+')'; case 'u': return '-'+str(n.a);
  case 'b': return str(n.l)+(n.o==='^'?'^':' '+n.o+' ')+str(n.r); case 'f': return n.n+'('+n.a.map(str).join(', ')+')'; } }
window.PSExpr={parse:parse,eval:ev,toString:str,FN:FN,CONST:CONST,
  /* compile "formula" to function(x) with optional parameter scope; throws on syntax errors, unknown names are checked once */
  compile:function(src,scope,vars){ var ast=parse(src),sc=Object.assign({},scope||{}),v=vars||['x']; sc[v[0]]=0; ev(ast,sc);
    return function(x){ sc[v[0]]=x; return ev(ast,sc); }; },
  parseParams:function(s){ var o={}; String(s||'').split(/[;,\n]+/).forEach(function(p){ p=p.trim(); if(!p) return; var m=/^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(p); if(!m) throw new Error('Parameter "'+p+'" should look like a=2'); o[m[1]]=ev(parse(m[2]),o); }); return o; },
  value:function(s,scope){ s=String(s).trim().toLowerCase(); if(/^\+?(inf|infinity|∞)$/.test(s)) return Infinity; if(/^-(inf|infinity|∞)$/.test(s)) return -Infinity; return ev(parse(s),scope||{}); }};
/* ---------- adaptive Gauss-Kronrod G7K15 (QUADPACK-style global bisection) ---------- */
var XGK=[0.991455371120812639206854697526329,0.949107912342758524526189684047851,0.864864423359769072789712788640926,0.741531185599394439863864773280788,0.586087235467691130294144838258730,0.405845151377397166906606412076961,0.207784955007898467600689403773245,0];
var WGK=[0.022935322010529224963732008058970,0.063092092629978553290700663189204,0.104790010322250183839876322541518,0.140653259715525918745189590510238,0.169004726639267902826583426598550,0.190350578064785409913256402421014,0.204432940075298892414161999234649,0.209482141084727828012999174891714];
var WG=[0.129484966168869693270611432679082,0.279705391489276667901467771423780,0.381830050505118944950369775488975,0.417959183673469387755102040816327];
function gk15(f,a,b,cnt){ var c=(a+b)/2,h=(b-a)/2,fc=f(c),rk=fc*WGK[7],rg=fc*WG[3],j; cnt.n++;
  for(j=0;j<7;j++){ var d=h*XGK[j],f1=f(c-d),f2=f(c+d),s=f1+f2; cnt.n+=2; rk+=WGK[j]*s; if(j%2===1) rg+=WG[(j-1)/2]*s; }
  var I=rk*h, E=Math.abs((rk-rg)*h); if(E>0){ var sc=Math.abs(I); E=Math.min(E,sc*Math.pow(200*E/(sc||1),1.5)||E); if(!(E>=0)) E=Math.abs((rk-rg)*h); }
  return {a:a,b:b,I:I,E:Math.max(E,50*2.2e-16*Math.abs(I))}; }
PC.quad=function(F,a,b,o){ o=o||{}; var rel=o.rel||1e-10,abs=o.abs||1e-14,maxN=o.maxIntervals||1000,sign=1,cnt={n:0},f=F,A=a,B=b,bad=0;
  if(a===b) return {value:0,err:0,evals:0,intervals:0,ok:true};
  if(a>b){ var t=a;a=b;b=t; sign=-1; A=a;B=b; }
  var g=function(x){ var v=F(x); if(!isFinite(v)){ bad++; return 0; } return v; };
  if(isFinite(a)&&isFinite(b)){ f=g; A=a; B=b; }
  else if(isFinite(a)){ f=function(t){ var u=1-t; return g(a+t/u)/(u*u); }; A=0;B=1; }
  else if(isFinite(b)){ f=function(t){ var u=1-t; return g(b-t/u)/(u*u); }; A=0;B=1; }
  else{ f=function(t){ var u=1-t*t; return g(t/u)*(1+t*t)/(u*u); }; A=-1;B=1; }
  var segs=[gk15(f,A,B,cnt)], I=segs[0].I, E=segs[0].E, n=1;
  /* start from a few equal pieces so that narrow features are not missed */
  if(!o.noSplit){ segs=[]; var K=8; I=0;E=0; for(var k=0;k<K;k++){ var s=gk15(f,A+(B-A)*k/K,A+(B-A)*(k+1)/K,cnt); segs.push(s); I+=s.I; E+=s.E; } n=K; }
  while(E>Math.max(abs,rel*Math.abs(I))&&n<maxN){
    var w=0,i; for(i=1;i<segs.length;i++) if(segs[i].E>segs[w].E) w=i;
    var s0=segs[w],m=(s0.a+s0.b)/2; if(m<=s0.a||m>=s0.b) break;
    var l=gk15(f,s0.a,m,cnt),r=gk15(f,m,s0.b,cnt); segs[w]=l; segs.push(r); I=0;E=0; for(i=0;i<segs.length;i++){ I+=segs[i].I; E+=segs[i].E; } n=segs.length; }
  return {value:sign*I,err:E,evals:cnt.n,intervals:n,ok:E<=Math.max(abs,rel*Math.abs(I))*10&&bad===0,bad:bad}; };
})();
;
/* ===== PlotStudio step 20 (plan 5/20): Integrate a formula f(x) — adaptive quadrature with error estimate, improper limits ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,PE=window.PSExpr,R=window._psAnalysis; if(!H2||!PC||!PE||!R||!PC.quad) return;
  var $=function(id){return document.getElementById(id);}, g=function(v){return isFinite(v)?String(+Number(v).toPrecision(12)):String(v);};
  function putCols(defs){ snapshotState(); var mx=Math.max.apply(null,defs.map(function(d){return d[1].length;}));
    while(numRows<mx){ columns.forEach(function(c){c.values.push('');}); numRows++; }
    defs.forEach(function(d){ var idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:d[0],type:d[2]||'Y',values:Array.from({length:numRows},function(_,i){return i<d[1].length?String(d[1][i]):'';})}); });
    renderSheet(); scheduleAutosave(); }
  var last={f:'exp(-x^2)',p:'',a:'-inf',b:'inf'};
  function open(){
    var row='display:flex;gap:10px;flex-wrap:wrap;align-items:center';
    showPrompt('Integrate a formula',
      '<label>f(x) = <input class="num" id="qF" style="width:96%" value="'+last.f.replace(/"/g,'&quot;')+'" placeholder="e.g. sin(x)/x   or   a*exp(-x^2)"></label><br><br>'+
      '<label>Constants (optional) <input class="num" id="qP" style="width:70%" value="'+last.p+'" placeholder="a=2; b=0.5"></label><br><br>'+
      '<div style="'+row+'"><label>From X <input class="num" id="qA" style="width:90px" value="'+last.a+'"></label><label>to X <input class="num" id="qB" style="width:90px" value="'+last.b+'"></label>'+
      '<label>Accuracy <select class="num" id="qT"><option value="1e-6">1e-6</option><option value="1e-8">1e-8</option><option value="1e-10" selected>1e-10</option><option value="1e-12">1e-12</option></select></label></div>'+
      '<div style="font-size:11px;color:#555;margin:6px 0">Limits can be numbers, pi, e, expressions like 2*pi, or inf / -inf. Functions: sin cos tan asin acos atan sinh cosh tanh exp ln log sqrt abs erf gamma …</div>'+
      '<div style="'+row+'"><label><input type="checkbox" id="qG" checked> plot f(x) with the area shaded</label><label><input type="checkbox" id="qW" checked> write the result to the worksheet</label></div>',
      function(){
        var fs=$('qF').value.trim(), ps=$('qP').value, as=$('qA').value, bs=$('qB').value, rel=parseFloat($('qT').value);
        last={f:fs,p:ps,a:as,b:bs}; if(!fs) return setStatus('Type a formula f(x).');
        var sc,f,a,b; try{ sc=PE.parseParams(ps); f=PE.compile(fs,sc); a=PE.value(as,sc); b=PE.value(bs,sc); }catch(e){ return setStatus('Formula problem: '+e.message); }
        if(isNaN(a)||isNaN(b)) return setStatus('Limits must be numbers (or inf / -inf).');
        var r=PC.quad(f,a,b,{rel:rel,abs:1e-14,maxIntervals:2000});
        if(!isFinite(r.value)) return setStatus('The integral does not converge (the result is not finite).');
        if($('qW').checked) putCols([['Integral of f(x)',[fs]],['From X',[as]],['To X',[bs]],['Value',[g(r.value)]],['Error estimate ±',[g(r.err)]],['f evaluations',[r.evals]],['Subintervals',[r.intervals]]]);
        if($('qG').checked){ var lo=isFinite(a)?a:(isFinite(b)?b-10:-10), hi=isFinite(b)?b:(isFinite(a)?a+10:10); if(lo>hi){var t=lo;lo=hi;hi=t;} if(lo===hi){lo-=1;hi+=1;}
          var pad=(hi-lo)*(isFinite(a)&&isFinite(b)?0.08:0), L=lo-pad, Hh=hi+pad, pts=[],inside=[],N=500;
          for(var i=0;i<=N;i++){ var x=L+(Hh-L)*i/N, y=f(x); if(isFinite(y)){ pts.push({x:x,y:y}); if(x>=Math.min(a,b)&&x<=Math.max(a,b)) inside.push({x:x,y:y}); } }
          switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
          chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'f(x) = '+fs,data:pts,showLine:true,pointRadius:0,borderWidth:2,borderColor:'#1f77b4'},{label:'∫ = '+g(r.value),data:inside,showLine:true,pointRadius:0,borderWidth:0,fill:'origin',backgroundColor:'rgba(31,119,180,.28)'}]},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:'x'}},y:{title:{display:true,text:'f(x)'}}}}}); }
        setStatus('∫ f(x) dx from '+as+' to '+bs+' = '+g(r.value)+'  (error estimate ±'+g(r.err)+', '+r.evals+' evaluations, '+r.intervals+' subintervals'+(r.ok?'':'; NOT fully converged — result may be unreliable, e.g. a singularity or oscillation')+(r.bad?'; '+r.bad+' undefined points were treated as 0':'')+').');
      });
  }
  window.PSQuadUI={open:open};
  R.add('Integrate a Formula f(x) (adaptive, improper limits, error estimate)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',229,'Step 5/20 — integrate a typed formula: safe formula parser (no eval), adaptive Gauss–Kronrod quadrature, infinite and singular-endpoint limits, constants, error estimate and evaluation count, shaded plot'); }catch(e){}
})();
;
/* ===== PlotStudio step 21 (plan 6/20): symbolic differentiation of formulas (PSExpr.diff / simplify / format) ===== */
(function(){
var PE=window.PSExpr; if(!PE) return;
var N=function(v){return {k:'n',v:v};}, V=function(n){return {k:'v',n:n};};
function isN(a,v){return a.k==='n'&&(v===undefined||a.v===v);}
function neg(a){ if(a.k==='n') return N(-a.v); if(a.k==='u') return a.a; return {k:'u',a:a}; }
function add(a,b){ if(isN(a,0)) return b; if(isN(b,0)) return a; if(a.k==='n'&&b.k==='n') return N(a.v+b.v); if(b.k==='u') return sub(a,b.a); if(b.k==='n'&&b.v<0) return sub(a,N(-b.v)); return {k:'b',o:'+',l:a,r:b}; }
function sub(a,b){ if(isN(b,0)) return a; if(isN(a,0)) return neg(b); if(a.k==='n'&&b.k==='n') return N(a.v-b.v); if(b.k==='u') return add(a,b.a); return {k:'b',o:'-',l:a,r:b}; }
function mul(a,b){ if(isN(a,0)||isN(b,0)) return N(0); if(isN(a,1)) return b; if(isN(b,1)) return a; if(isN(a,-1)) return neg(b); if(isN(b,-1)) return neg(a);
  if(a.k==='n'&&b.k==='n') return N(a.v*b.v); if(a.k==='u') return neg(mul(a.a,b)); if(b.k==='u') return neg(mul(a,b.a));
  if(b.k==='n'&&a.k!=='n') return mul(b,a); /* numbers first */
  if(a.k==='n'&&b.k==='b'&&b.o==='*'&&b.l.k==='n') return mul(N(a.v*b.l.v),b.r);
  return {k:'b',o:'*',l:a,r:b}; }
function div(a,b){ if(isN(a,0)) return N(0); if(isN(b,1)) return a; if(a.k==='n'&&b.k==='n'&&b.v!==0){ var q=a.v/b.v; if(Math.abs(q*b.v-a.v)<1e-12*Math.abs(a.v)) return N(q); }
  if(a.k==='u') return neg(div(a.a,b)); if(b.k==='u') return neg(div(a,b.a)); return {k:'b',o:'/',l:a,r:b}; }
function pw(a,b){ if(isN(b,0)) return N(1); if(isN(b,1)) return a; if(isN(a,1)) return N(1); if(a.k==='n'&&b.k==='n'){ var v=Math.pow(a.v,b.v); if(isFinite(v)) return N(v); } return {k:'b',o:'^',l:a,r:b}; }
function fn(n,a){ return {k:'f',n:n,a:a}; }
function norm(n){ switch(n.k){ case 'p': return norm(n.a); case 'u': return neg(norm(n.a)); case 'b': var l=norm(n.l),r=norm(n.r); return n.o==='+'?add(l,r):n.o==='-'?sub(l,r):n.o==='*'?mul(l,r):n.o==='/'?div(l,r):pw(l,r);
  case 'f': return fn(n.n,n.a.map(norm)); default: return n; } }
function has(n,v){ switch(n.k){ case 'v': return n.n===v; case 'n': return false; case 'u': case 'p': return has(n.a,v); case 'b': return has(n.l,v)||has(n.r,v); case 'f': return n.a.some(function(q){return has(q,v);}); } }
function d(n,v){
  if(!has(n,v)) return N(0);
  switch(n.k){
  case 'v': return N(1);
  case 'u': return neg(d(n.a,v));
  case 'b': var l=n.l,r=n.r;
    if(n.o==='+') return add(d(l,v),d(r,v)); if(n.o==='-') return sub(d(l,v),d(r,v));
    if(n.o==='*') return add(mul(d(l,v),r),mul(l,d(r,v)));
    if(n.o==='/'){ if(!has(r,v)) return div(d(l,v),r); return div(sub(mul(d(l,v),r),mul(l,d(r,v))),pw(r,N(2))); }
    if(!has(r,v)) return mul(mul(r,pw(l,sub(r,N(1)))),d(l,v));
    if(!has(l,v)) return mul(mul(n,fn('ln',[l])),d(r,v));
    return mul(n,add(mul(d(r,v),fn('ln',[l])),div(mul(r,d(l,v)),l)));
  case 'f': var u=n.a[0],du;
    if(n.n==='atan2'){ var y=n.a[0],x=n.a[1]; return div(sub(mul(x,d(y,v)),mul(y,d(x,v))),add(pw(x,N(2)),pw(y,N(2)))); }
    if(n.n==='pow') return d(pw(n.a[0],n.a[1]),v);
    du=d(u,v); var c;
    switch(n.n){
      case 'sin': c=fn('cos',[u]); break; case 'cos': c=neg(fn('sin',[u])); break; case 'tan': c=div(N(1),pw(fn('cos',[u]),N(2))); break;
      case 'asin': c=div(N(1),fn('sqrt',[sub(N(1),pw(u,N(2)))])); break; case 'acos': c=neg(div(N(1),fn('sqrt',[sub(N(1),pw(u,N(2)))]))); break; case 'atan': c=div(N(1),add(N(1),pw(u,N(2)))); break;
      case 'sinh': c=fn('cosh',[u]); break; case 'cosh': c=fn('sinh',[u]); break; case 'tanh': c=div(N(1),pw(fn('cosh',[u]),N(2))); break;
      case 'asinh': c=div(N(1),fn('sqrt',[add(pw(u,N(2)),N(1))])); break; case 'acosh': c=div(N(1),fn('sqrt',[sub(pw(u,N(2)),N(1))])); break; case 'atanh': c=div(N(1),sub(N(1),pw(u,N(2)))); break;
      case 'exp': c=n; break; case 'ln': c=div(N(1),u); break; case 'log': case 'log10': c=div(N(1),mul(u,N(Math.LN10))); break; case 'log2': c=div(N(1),mul(u,N(Math.LN2))); break;
      case 'sqrt': c=div(N(1),mul(N(2),n)); break; case 'cbrt': c=div(N(1),mul(N(3),pw(n,N(2)))); break; case 'abs': c=fn('sign',[u]); break;
      case 'erf': c=mul(N(2/Math.sqrt(Math.PI)),fn('exp',[neg(pw(u,N(2)))])); break;
      case 'sec': c=mul(n,fn('tan',[u])); break; case 'csc': c=neg(mul(n,fn('cot',[u]))); break; case 'cot': c=neg(div(N(1),pw(fn('sin',[u]),N(2)))); break;
      case 'sign': case 'floor': case 'ceil': case 'round': return N(0);
      default: throw new Error('No derivative rule for '+n.n+'()'); }
    return mul(c,du);
  } }

/* ---- canonical simplifier: flatten products/sums, combine powers and like terms ---- */
function rank(b){ return b.k==='v'?0:b.k==='f'?2:1; }
function isInt(v){return Math.abs(v-Math.round(v))<1e-12;}
function mf(n,e,acc){
  switch(n.k){
  case 'n': if(n.v===0&&e<0){ addFactor(acc,n,e); } else acc.c*=Math.pow(n.v,e); return;
  case 'u': if(isInt(e)){ acc.c*=(Math.abs(Math.round(e))%2?-1:1); mf(n.a,e,acc); } else addFactor(acc,simp(n),e); return;
  case 'b':
    if(n.o==='*'&&true){ mf(n.l,e,acc); mf(n.r,e,acc); return; }
    if(n.o==='/'){ mf(n.l,e,acc); mf(n.r,-e,acc); return; }
    if(n.o==='^'&&n.r.k==='n'){
      if(!isInt(e)){ addFactor(acc,simp(n),e); return; }
      var q=e*n.r.v, bs=n.l; if((bs.k==='b'&&(bs.o==='*'||bs.o==='/')||bs.k==='u')&&!isInt(q)){ addFactor(acc,simp(n),e); return; }
      mf(bs,q,acc); return; }
    break; }
  addFactor(acc,simp(n),e); }
function addFactor(acc,base,e){ if(base.k==='n'){ acc.c*=Math.pow(base.v,e); return; } var key=pr(base)[0]; var f=acc.f[key]; if(f) f.e+=e; else{ acc.f[key]={base:base,e:e}; acc.order.push(key); } }
function mform(n,sign){ var acc={c:sign||1,f:{},order:[]}; mf(n,1,acc); return acc; }
function sig(acc){ return acc.order.filter(function(k){return Math.abs(acc.f[k].e)>1e-12;}).sort().map(function(k){return k+'^'+(+acc.f[k].e.toPrecision(10));}).join('*'); }
function rebuild(acc){
  var ks=acc.order.filter(function(k){return Math.abs(acc.f[k].e)>1e-12;});
  ks.sort(function(a,b){ var ra=rank(acc.f[a].base),rb=rank(acc.f[b].base); return ra-rb||(a<b?-1:a>b?1:0); });
  var nums=[],dens=[],c=acc.c;
  ks.forEach(function(k){ var f=acc.f[k]; var ae=Math.abs(f.e), node=isInt(ae-1)&&Math.abs(ae-1)<1e-12?f.base:pw(f.base,N(+ae.toPrecision(12))); (f.e>0?nums:dens).push(node); });
  var ac=Math.abs(c), dc=1;
  if(ac!==1&&!isInt(ac)&&isInt(1/ac)){ dc=Math.round(1/ac); ac=1; }
  var top=nums.length?nums.reduce(function(a,b){return mul(a,b);}):null;
  if(ac!==1) top=top?mul(N(ac),top):N(ac); if(!top) top=N(1);
  var bot=dens.length?dens.reduce(function(a,b){return mul(a,b);}):null; if(dc!==1) bot=bot?mul(N(dc),bot):N(dc);
  var r=bot?div(top,bot):top; return c<0?neg(r):r; }
function sumTerms(n,sign,out){ if(n.k==='b'&&n.o==='+'){ sumTerms(n.l,sign,out); sumTerms(n.r,sign,out); } else if(n.k==='b'&&n.o==='-'){ sumTerms(n.l,sign,out); sumTerms(n.r,-sign,out); } else if(n.k==='u') sumTerms(n.a,-sign,out); else out.push({s:sign,n:n}); }
function simp(n){
  switch(n.k){
  case 'n': case 'v': return n;
  case 'p': return simp(n.a);
  case 'f': { var a=n.a.map(simp), x=a[0]; if(a.length===1&&x.k==='n'){ if(x.v===0&&(n.n==='sin'||n.n==='tan'||n.n==='sinh'||n.n==='tanh'||n.n==='asin'||n.n==='atan'||n.n==='sqrt'||n.n==='abs'||n.n==='erf')) return N(0); if(x.v===0&&(n.n==='cos'||n.n==='cosh'||n.n==='exp')) return N(1); if(x.v===1&&(n.n==='ln'||n.n==='log'||n.n==='log10'||n.n==='log2')) return N(0); }
    return fn(n.n,a); }
  case 'b': case 'u': {
    var isSum=(n.k==='b'&&(n.o==='+'||n.o==='-'))||(n.k==='u'&&n.a.k==='b'&&(n.a.o==='+'||n.a.o==='-'));
    if(!isSum){ if(n.k==='b'&&n.o==='^'){ var l=simp(n.l),r=simp(n.r); if(r.k==='n'){ return rebuild(mform(pw(l,r),1)); } return pw(l,r); } return rebuild(mform(n,1)); }
    var terms=[]; sumTerms(n,1,terms); var map={},ord=[];
    terms.forEach(function(t){ var a=mform(t.n,t.s), k=sig(a); if(map[k]){ map[k].c+=a.c; } else{ map[k]=a; ord.push(k); } });
    var live=ord.filter(function(k){return Math.abs(map[k].c)>1e-14;}); if(!live.length) return N(0);
    live=live.filter(function(k){return k!=='';}).concat(live.filter(function(k){return k==='';}));
    var res=null; live.forEach(function(k){ var t=rebuild(map[k]); res=res===null?t:add(res,t); }); return res; } }
  return n; }

/* ---- printing with minimal parentheses ---- */
function pr(n){ switch(n.k){
  case 'n': { var s=String(+n.v.toPrecision(12)); return [s,n.v<0?3:5]; }
  case 'v': return [n.n,5];
  case 'u': { var a=pr(n.a); return ['-'+(a[1]<=1?'('+a[0]+')':a[0]),3]; }
  case 'f': return [n.n+'('+n.a.map(function(q){return pr(q)[0];}).join(', ')+')',5];
  case 'b': { var L=pr(n.l),R=pr(n.r),o=n.o;
    if(o==='+') return [L[0]+' + '+R[0],1];
    if(o==='-') return [L[0]+' - '+(R[1]<=1?'('+R[0]+')':R[0]),1];
    if(o==='*') return [(L[1]<2?'('+L[0]+')':L[0])+'*'+(R[1]<=2?'('+R[0]+')':R[0]).replace(/^\((.*)\)$/,function(m,i){return R[1]===2&&!/[\/]/.test(i)?i:m;}),2];
    if(o==='/') return [(L[1]<2?'('+L[0]+')':L[0])+'/'+(R[1]<=2?'('+R[0]+')':R[0]),2];
    var RS=R[0],RP=R[1]; if(n.r.k==='n'&&!isInt(n.r.v)){ for(var q=2;q<=12;q++){ var pp=Math.round(n.r.v*q); if(Math.abs(n.r.v-pp/q)<1e-11){ RS=pp+'/'+q; RP=pp<0?3:2; break; } } }
    return [(L[1]<5?'('+L[0]+')':L[0])+'^'+(RP<5?(RP<4?'('+RS+')':RS):RS),4]; } } }
PE.format=function(n){ return pr(n)[0]; };
PE.simplify=function(src){ return simp(norm(typeof src==='string'?PE.parse(src):src)); };
PE.diff=function(src,v,order){ var n=PE.simplify(src); for(var i=0;i<(order||1);i++) n=simp(d(n,v||'x')); return n; };
PE.variables=function(src){ var out=[],seen={}; (function w(n){ if(n.k==='v'){ if(!seen[n.n]&&!(n.n in PE.CONST)){ seen[n.n]=1; out.push(n.n); } } else if(n.k==='u'||n.k==='p') w(n.a); else if(n.k==='b'){ w(n.l); w(n.r); } else if(n.k==='f') n.a.forEach(w); })(typeof src==='string'?PE.parse(src):src); return out; };
PE.compileAst=function(ast,scope){ var sc=Object.assign({},scope||{}); return function(x,extra){ sc.x=x; if(extra) Object.assign(sc,extra); return PE.eval(ast,sc); }; };
})();
;
/* ===== PlotStudio step 21 (plan 6/20): Symbolic Derivative dialog (formulas, fit equations, partial derivatives) ===== */
(function(){
  var H2=window._psHelpers,PE=window.PSExpr,R=window._psAnalysis; if(!H2||!PE||!R||!PE.diff) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  var last={f:'',p:'',a:'',b:'',n:'200',o:'2'};
  function putCols(defs){ snapshotState(); var mx=Math.max.apply(null,defs.map(function(d){return d[1].length;}));
    while(numRows<mx){ columns.forEach(function(c){c.values.push('');}); numRows++; }
    defs.forEach(function(d){ var idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:d[0],type:d[2]||'Y',values:Array.from({length:numRows},function(_,i){return i<d[1].length?String(d[1][i]):'';})}); });
    renderSheet(); scheduleAutosave(); }
  function fromFit(){ try{ var e=document.getElementById('customEqInput'); var v=e&&e.value?e.value.trim():''; return v.replace(/\*\*/g,'^').replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=\s*/i,''); }catch(_){ return ''; } }
  function describe(src,order){ /* returns {lines:[...], error} */
    try{ var vars=PE.variables(src), lines=[], i; var ast=PE.simplify(src); lines.push("f(x) = "+PE.format(ast));
      for(i=1;i<=order;i++) lines.push((i===1?"f′(x)":i===2?"f″(x)":"f"+'⁽'+i+'⁾'+"(x)")+" = "+PE.format(PE.diff(src,'x',i)));
      vars.filter(function(v){return v!=='x';}).forEach(function(v){ lines.push("∂f/∂"+v+" = "+PE.format(PE.diff(src,v,1))); });
      return {lines:lines}; }
    catch(e){ return {error:e.message}; } }
  function open(){
    var pre=last.f||fromFit()||'a*exp(-b*x)+c', row='display:flex;gap:10px;flex-wrap:wrap;align-items:center';
    var xs=[]; try{ var xi=H2.xcol(-1); if(xi>=0) columns[xi].values.forEach(function(v){ v=parseFloat(v); if(isFinite(v)) xs.push(v); }); }catch(_){}
    var da=last.a!==''?last.a:(xs.length?String(Math.min.apply(null,xs)):'-5'), db=last.b!==''?last.b:(xs.length?String(Math.max.apply(null,xs)):'5');
    showPrompt('Symbolic derivative',
      '<label>f(x) = <input class="num" id="sdF" style="width:96%" value="'+pre.replace(/"/g,'&quot;')+'" placeholder="e.g. a*sin(b*x)+c"></label>'+
      '<div style="font-size:11px;color:#555;margin:3px 0 6px">'+(fromFit()&&!last.f?'Loaded from the Custom fit equation box. ':'')+'Other letters (a, b, c …) are treated as constants / fit parameters.</div>'+
      '<div style="'+row+'"><label>Highest order <select class="num" id="sdO"><option>1</option><option>2</option><option>3</option><option>4</option></select></label></div>'+
      '<div id="sdOut" style="margin:8px 0;padding:6px 8px;background:#f4f8fc;border:1px solid #c9d8e8;font:12px Consolas,monospace;max-height:170px;overflow:auto;white-space:pre-wrap"></div>'+
      '<b>Evaluate &amp; plot (optional)</b><div style="'+row+';margin-top:4px"><label>Constants <input class="num" id="sdP" style="width:130px" value="'+last.p+'" placeholder="a=2; b=0.5; c=1"></label>'+
      '<label>x from <input class="num" id="sdA" style="width:60px" value="'+da+'"></label><label>to <input class="num" id="sdB" style="width:60px" value="'+db+'"></label><label>points <input class="num" id="sdN" style="width:55px" value="'+last.n+'"></label></div><br>'+
      '<div style="'+row+'"><label><input type="checkbox" id="sdG" checked> plot f and its derivatives</label><label><input type="checkbox" id="sdW" checked> write columns and formulas to the worksheet</label></div>',
      function(){
        var src=$('sdF').value.trim(), order=+$('sdO').value; last.f=src; last.p=$('sdP').value; last.a=$('sdA').value; last.b=$('sdB').value; last.n=$('sdN').value;
        var dsc=describe(src,order); if(dsc.error) return setStatus('Formula problem: '+dsc.error);
        var sc; try{ sc=PE.parseParams(last.p); }catch(e){ return setStatus('Constants: '+e.message); }
        var vars=PE.variables(src).filter(function(v){return v!=='x';}), missing=vars.filter(function(v){return !(v in sc);});
        var texts=dsc.lines;
        if(missing.length){ if($('sdW').checked) putCols([['Symbolic derivative formulas',texts]]); return setStatus('Formulas written. To evaluate and plot, give values for: '+missing.join(', ')+' (e.g. '+missing.map(function(v){return v+'=1';}).join('; ')+').'); }
        var a=parseFloat($('sdA').value), b=parseFloat($('sdB').value), N=Math.round(parseFloat($('sdN').value));
        if(!isFinite(a)||!isFinite(b)||a===b) return setStatus('Give a valid x range.'); if(!(N>=2)||N>100000) return setStatus('Points must be between 2 and 100000.'); if(a>b){ var t=a;a=b;b=t; }
        var f0=PE.compile(src,sc), D=[]; for(var i=1;i<=order;i++) D.push(PE.compileAst(PE.diff(src,'x',i),sc));
        var X=[],Y=[],DY=D.map(function(){return [];}); for(var k=0;k<N;k++){ var x=a+(b-a)*k/(N-1); X.push(x); Y.push(f0(x)); D.forEach(function(g,j){ DY[j].push(g(x)); }); }
        if($('sdW').checked){ var defs=[['x',X,'X'],['f(x)',Y]]; DY.forEach(function(c,j){ defs.push(['f'+['′','″','‴','⁗'][j]+'(x) (exact)',c]); }); defs.push(['Symbolic derivative formulas',texts]); putCols(defs); }
        if($('sdG').checked){ var pal=['#1f77b4','#d62728','#2ca02c','#9467bd','#ff7f0e'], ds=[{label:'f(x)',data:X.map(function(q,i){return {x:q,y:Y[i]};}).filter(function(p){return isFinite(p.y);}),showLine:true,pointRadius:0,borderWidth:2,borderColor:pal[0]}];
          DY.forEach(function(c,j){ ds.push({label:'f'+['′','″','‴','⁗'][j]+'(x)',data:X.map(function(q,i){return {x:q,y:c[i]};}).filter(function(p){return isFinite(p.y);}),showLine:true,pointRadius:0,borderWidth:1.6,borderColor:pal[j+1],borderDash:j?[6,3]:[]}); });
          switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
          chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:'x'}},y:{}}}}); }
        setStatus(texts.slice(0,2).join('   |   ')+(order>1?'   (all orders in the worksheet)':''));
      });
    var upd=function(){ var d=describe($('sdF').value.trim(),+$('sdO').value), o=$('sdOut'); if(!o) return; o.textContent=d.error?('⚠ '+d.error):d.lines.join('\n'); o.style.color=d.error?'#b00':'#111'; };
    setTimeout(function(){ if($('sdF')){ $('sdF').oninput=upd; $('sdO').onchange=upd; $('sdO').value=last.o; upd(); } },0);
    $('sdO')&&($('sdO').onchange=function(){ last.o=$('sdO').value; upd(); });
  }
  window.PSSymDiffUI={open:open};
  R.add('Symbolic Derivative (formula or fit equation, partial derivatives)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',230,'Step 6/20 — symbolic differentiation: exact f′ f″ f‴ f⁗ of any typed formula or the Custom-fit equation, partial derivatives ∂f/∂a for fit parameters, simplified output, live preview, evaluation and plot'); }catch(e){}
})();
