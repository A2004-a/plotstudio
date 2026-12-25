/* ===== PlotStudio step 30 (plan 15/20): Transforms Pro — continuous Fourier F(ω)=∫f(t)e^{-iωt}dt (ω or Hz, 3 normalisations) and Laplace F(s)=∫f(t)e^{-st}dt (real or complex s)
   of a worksheet curve — the cubic Hermite / spline interpolant is integrated against e^{-pt} with 12-point Gauss–Legendre on sub-panels (no FFT leakage, uneven X allowed, any
   frequency grid) — or of a typed formula f(t) by composite Gauss–Legendre with a built-in error estimate (M vs 2M panels) and Laplace truncation bound; inverse Laplace of a typed F(s)
   by fixed Talbot (complex contour, ~1e-12) with Gaver–Stehfest fallback, each with a built-in consistency check ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,PE=window.PSExpr,R=window._psAnalysis; if(!H2||!PC||!PE||!PC.slopesFor||!PE.compileAst||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return '–'; var a=Math.abs(v); return (a>=1e7||(a<1e-4&&a>0))?v.toExponential(6):String(+v.toPrecision(10)); };
  /* 12-point Gauss–Legendre nodes by Newton iteration on P12 */
  var GT=[],GW=[]; (function(){ var n=12,i,k; for(i=0;i<n/2;i++){ var z=Math.cos(Math.PI*(i+0.75)/(n+0.5)),pp=0; for(k=0;k<100;k++){ var p1=1,p2=0,j; for(j=1;j<=n;j++){ var p3=p2; p2=p1; p1=((2*j-1)*z*p2-(j-1)*p3)/j; } pp=n*(z*p1-p2)/(z*z-1); var z1=z; z=z1-p1/pp; if(Math.abs(z-z1)<1e-16) break; }
    GT[i]=-z; GT[n-1-i]=z; GW[i]=GW[n-1-i]=2/((1-z*z)*pp*pp); } })();
  function panelsFor(p,len){ return Math.max(1,Math.min(400,Math.ceil((Math.abs(p[0])+Math.abs(p[1]))*len/8))); }
  /* ∫ over [a,b] of g(t)·e^{-(σ+iω)t}, g real: returns [re,im] */
  function gl(g,a,b,p,np){ var re=0,im=0,w=(b-a)/np,q,k; for(q=0;q<np;q++){ var lo=a+q*w,mid=lo+w/2,hw=w/2; for(k=0;k<12;k++){ var t=mid+hw*GT[k],e=Math.exp(-p[0]*t),v=g(t)*GW[k]*hw*e; re+=v*Math.cos(p[1]*t); im-=v*Math.sin(p[1]*t); } } return [re,im]; }
  /* worksheet curve: exact per-interval cubic × exponential */
  function dataTransform(x,y,m,p){ var n=x.length,re=0,im=0,i; for(i=0;i<n-1;i++){ var h=x[i+1]-x[i],s=(y[i+1]-y[i])/h,c2=(3*s-2*m[i]-m[i+1])/h,c3=(m[i]+m[i+1]-2*s)/(h*h),y0=y[i],m0=m[i],
        g=function(u){ return y0+u*(m0+u*(c2+u*c3)); },r=gl(g,0,h,p,panelsFor(p,h)),ex=Math.exp(-p[0]*x[i]),c=Math.cos(p[1]*x[i]),sn=-Math.sin(p[1]*x[i]);
      re+=ex*(r[0]*c-r[1]*sn); im+=ex*(r[0]*sn+r[1]*c); } return [re,im]; }
  function formulaTransform(F,a,b,p){ var M=Math.max(48,panelsFor(p,b-a)),r1=gl(F,a,b,p,M),r2=gl(F,a,b,p,2*M); return {v:r2,err:Math.hypot(r2[0]-r1[0],r2[1]-r1[1])}; }
  /* Gaver–Stehfest */
  function fact(n){ var f=1; for(var i=2;i<=n;i++) f*=i; return f; }
  function stehfest(N){ var V=[],h=N/2,k,j; for(k=1;k<=N;k++){ var s=0; for(j=Math.floor((k+1)/2);j<=Math.min(k,h);j++) s+=Math.pow(j,h)*fact(2*j)/(fact(h-j)*fact(j)*fact(j-1)*fact(k-j)*fact(2*j-k)); V[k]=((k+h)%2?-1:1)*s; } return V; }
  var V10=stehfest(10),V12=stehfest(12);
  function invLap(F,t,V){ var N=V.length-1,a=Math.LN2/t,s=0,k; for(k=1;k<=N;k++) s+=V[k]*F(k*a); return a*s; }
  /* complex evaluator for F(s) (variable x) + fixed-Talbot inversion (Abate–Valkó) */
  var cm=function(a,b){return [a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];},cd=function(a,b){var d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];},
      cexp=function(a){var e=Math.exp(a[0]);return [e*Math.cos(a[1]),e*Math.sin(a[1])];},clog=function(a){return [Math.log(Math.hypot(a[0],a[1])),Math.atan2(a[1],a[0])];},
      csqrt=function(a){var r=Math.hypot(a[0],a[1]),re=Math.sqrt((r+a[0])/2),im=Math.sqrt((r-a[0])/2);return [re,a[1]<0?-im:im];};
  function cpow(a,b){ if(b[1]===0&&Math.abs(b[0])<=64&&b[0]===Math.round(b[0])){ var n=Math.abs(b[0]),r=[1,0],q=a; while(n){ if(n&1) r=cm(r,q); q=cm(q,q); n>>=1; } return b[0]<0?cd([1,0],r):r; } if(a[0]===0&&a[1]===0) return [0,0]; return cexp(cm(b,clog(a))); }
  function cev(n,sc,s){ var k;
    switch(n.k){ case 'n': return [n.v,0]; case 'p': return cev(n.a,sc,s); case 'u': k=cev(n.a,sc,s); return [-k[0],-k[1]];
      case 'v': if(n.n==='x') return s; if(n.n in sc) return [sc[n.n],0]; if(n.n in PE.CONST) return [PE.CONST[n.n],0]; throw new Error('Unknown name "'+n.n+'"');
      case 'b': var a=cev(n.l,sc,s),b=cev(n.r,sc,s); return n.o==='+'?[a[0]+b[0],a[1]+b[1]]:n.o==='-'?[a[0]-b[0],a[1]-b[1]]:n.o==='*'?cm(a,b):n.o==='/'?cd(a,b):cpow(a,b);
      case 'f': var A=n.a.map(function(q){return cev(q,sc,s);}),z=A[0],nm=n.n,i2=[0,1];
        if(nm==='exp') return cexp(z); if(nm==='ln'||nm==='log') return clog(z); if(nm==='sqrt') return csqrt(z);
        if(nm==='sin') return [Math.sin(z[0])*Math.cosh(z[1]),Math.cos(z[0])*Math.sinh(z[1])]; if(nm==='cos') return [Math.cos(z[0])*Math.cosh(z[1]),-Math.sin(z[0])*Math.sinh(z[1])];
        if(nm==='sinh') return [Math.sinh(z[0])*Math.cos(z[1]),Math.cosh(z[0])*Math.sin(z[1])]; if(nm==='cosh') return [Math.cosh(z[0])*Math.cos(z[1]),Math.sinh(z[0])*Math.sin(z[1])];
        if(nm==='tan'){ var S=cev({k:'f',n:'sin',a:[{k:'n',v:0}]},sc,s); return cd([Math.sin(z[0])*Math.cosh(z[1]),Math.cos(z[0])*Math.sinh(z[1])],[Math.cos(z[0])*Math.cosh(z[1]),-Math.sin(z[0])*Math.sinh(z[1])]); }
        if(nm==='tanh') return cd([Math.sinh(z[0])*Math.cos(z[1]),Math.cosh(z[0])*Math.sin(z[1])],[Math.cosh(z[0])*Math.cos(z[1]),Math.sinh(z[0])*Math.sin(z[1])]);
        throw new Error('function "'+nm+'" is not supported for complex s (use Gaver–Stehfest or rewrite).'); } throw new Error('unsupported expression'); }
  function talbot(Fc,t,M){ var r=2*M/(5*t),sum=0.5*Fc([r,0])[0]*Math.exp(r*t),k; for(k=1;k<M;k++){ var th=k*Math.PI/M,ct=Math.cos(th)/Math.sin(th),sg=th+(th*ct-1)*ct,sk=[r*th*ct,r*th],F=Fc(sk),e=cexp([sk[0]*t,sk[1]*t]),w=cm(cm(e,F),[1,sg]); sum+=w[0]; } return r/M*sum; }
  window.PSTransforms={dataTransform:dataTransform,formulaTransform:formulaTransform,invLaplace:function(F,t){ return {v:invLap(F,t,V12),chk:Math.abs(invLap(F,t,V12)-invLap(F,t,V10))}; },talbot:talbot,cev:cev};
  function grid(a,b,n,log){ var o=[],i; for(i=0;i<n;i++){ var u=n>1?i/(n-1):0; o.push(log&&a>0&&b>0?a*Math.pow(b/a,u):a+(b-a)*u); } return o; }
  var last={tr:'fourier',src:'data',curve:'spline',f:'exp(-t^2/2)',params:'',a:'-10',b:'10',g0:'0',g1:'10',gn:'200',log:false,sig:'0',unit:'omega',norm:'none',w:true};
  function open(){ var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),g=function(k){return last[k];},row='display:flex;gap:8px;flex-wrap:wrap;margin:5px 0;align-items:flex-end',
      inp=function(id,v,w){ return '<input class="num" id="'+id+'" style="width:'+(w||55)+'px" value="'+esc(v)+'">'; };
    showPrompt('Transforms Pro — Fourier, Laplace, inverse Laplace',
      '<div style="'+row+'"><label>Transform <select class="num" id="trT"><option value="fourier">Fourier  F(ω)=∫f e^{-iωt}dt</option><option value="laplace">Laplace  F(s)=∫f e^{-st}dt</option><option value="inv">Inverse Laplace (typed F(s))</option></select></label><label id="trSl">Input <select class="num" id="trS"><option value="data">worksheet curve</option><option value="formula">typed formula f(t)</option></select></label></div>'+
      '<div id="trD" style="'+row+'"><label>X(t) <select class="num" id="trX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y <select class="num" id="trY">'+H2.opts(yi0)+'</select></label><label>Curve <select class="num" id="trC"><option value="spline">cubic spline</option><option value="pchip">PCHIP</option><option value="akima">Akima</option></select></label></div>'+
      '<div id="trF" style="display:none"><label><span id="trFl">f(t) =</span> '+inp('trFx',g('f'),230)+'</label><div style="'+row+'"><label>params '+inp('trP',g('params'),90)+'</label><span id="trR"><label>t from '+inp('trA',g('a'))+'</label> <label>to '+inp('trB',g('b'))+'</label></span></div></div>'+
      '<div style="'+row+'"><label id="trGl">ω from</label>'+inp('trG0',g('g0'))+'<label>to</label>'+inp('trG1',g('g1'))+'<label>points</label>'+inp('trGn',g('gn'),50)+'<label><input type="checkbox" id="trLg"'+(g('log')?' checked':'')+'> log</label></div>'+
      '<div style="'+row+'"><label id="trSg">Laplace Im(s) = ω <input class="num" id="trIm" style="width:55px" value="'+esc(g('sig'))+'"></label><label id="trUl">Fourier variable <select class="num" id="trU"><option value="omega">ω (rad/unit)</option><option value="nu">ν (cycles/unit)</option></select></label><label id="trNl">Normalisation <select class="num" id="trN"><option value="none">none</option><option value="sqrt">1/√(2π)</option><option value="inv2pi">1/(2π)</option></select></label></div>'+
      '<div style="font-size:11px;color:#555">Worksheet curves are integrated through their interpolant (accuracy follows the sampling, O(h⁴)). Formula f(t) is evaluated exactly with an error estimate. Use <b>t</b> (or <b>s</b> for F(s)) as the variable.</div>'+
      '<label><input type="checkbox" id="trW"'+(g('w')?' checked':'')+'> write result columns</label>',
      function(){ try{ var T=$('trT').value,S=T==='inv'?'formula':$('trS').value,n=Math.min(5000,Math.max(2,parseInt($('trGn').value)||200)),g0=parseFloat($('trG0').value),g1=parseFloat($('trG1').value),lg=$('trLg').checked,im=parseFloat($('trIm').value)||0,
            unit=$('trU').value,norm=$('trN').value,i; if(!isFinite(g0)||!isFinite(g1)) throw new Error('grid limits must be numbers.'); if(lg&&(g0<=0||g1<=0)) throw new Error('log grid needs positive limits.');
          last=Object.assign({},last,{tr:T,src:S,curve:$('trC').value,f:$('trFx').value,params:$('trP').value,a:$('trA').value,b:$('trB').value,g0:$('trG0').value,g1:$('trG1').value,gn:$('trGn').value,log:lg,sig:$('trIm').value,unit:unit,norm:norm,w:$('trW').checked});
          var G=grid(g0,g1,n,lg),RE=[],IM=[],ER=[],info='',scope=PE.parseParams($('trP').value||''),nf=norm==='sqrt'?1/Math.sqrt(2*Math.PI):norm==='inv2pi'?1/(2*Math.PI):1;
          var pOf=function(v){ return T==='fourier'?[0,unit==='nu'?2*Math.PI*v:v]:[v,im]; };
          if(T==='inv'){ var src=String($('trFx').value).replace(/^\s*[A-Za-z]\s*\(\s*s\s*\)\s*=|^\s*F\s*=\s*/,'').replace(/\bs\b/g,'x'),ast=PE.parse(src),Fs=PE.compileAst(ast,scope),mx=0,bad=0,useT=true; Fs(1);
            var Fc=function(z){ return cev(ast,scope,z); }; try{ Fc([1,1]); }catch(e){ useT=false; }
            G.forEach(function(t){ if(t<=0) throw new Error('inverse Laplace needs t > 0.'); var r,c; if(useT){ r=talbot(Fc,t,32); c=Math.abs(r-talbot(Fc,t,24)); } else{ r=invLap(Fs,t,V12); c=Math.abs(r-invLap(Fs,t,V10)); } RE.push(r); IM.push(0); ER.push(c); if(c>1e-4*(1+Math.abs(r))) bad++; else mx=Math.max(mx,c); });
            info=(bad?bad+' point(s) unreliable (f has a jump / delay at or after t, or F(s) is not a valid Laplace transform there). ':'')+(useT?'fixed Talbot contour (M=32, complex F(s)); max |M32 − M24| = ':'Gaver–Stehfest (real s only; less accurate for oscillating f); max |N12 − N10| = ')+fm(mx)+' (accuracy indicator).'; }
          else if(S==='data'){ var p=H2.xy(+$('trY').value,+$('trX').value),idx=p.x.map(function(_,k){return k;}).sort(function(a,b){return p.x[a]-p.x[b];}),x=[],y=[];
            idx.forEach(function(k){ if(x.length&&p.x[k]===x[x.length-1]) return; x.push(p.x[k]); y.push(p.y[k]); }); if(x.length<4) throw new Error('need at least 4 points with distinct X.');
            var m=PC.slopesFor(x,y,$('trC').value); G.forEach(function(v){ var r=dataTransform(x,y,m,pOf(v)); RE.push(r[0]*nf); IM.push(r[1]*nf); });
            info='curve on ['+fm(x[0])+', '+fm(x[x.length-1])+'], '+x.length+' points'+(T==='laplace'?'; data end truncates the integral at t = '+fm(x[x.length-1])+'.':'.'); }
          else{ var s2=String($('trFx').value).replace(/^\s*f\s*\(\s*t\s*\)\s*=|^\s*y\s*=/,'').replace(/\bt\b/g,'x'),Ff=PE.compileAst(PE.parse(s2),scope),a=parseFloat($('trA').value),b=parseFloat($('trB').value),mx2=0; if(!(b>a)) throw new Error('"t to" must be larger than "t from".'); Ff(a);
            G.forEach(function(v){ var r=formulaTransform(Ff,a,b,pOf(v)); RE.push(r.v[0]*nf); IM.push(r.v[1]*nf); ER.push(r.err*nf); mx2=Math.max(mx2,r.err*nf); });
            info='formula on ['+fm(a)+', '+fm(b)+']; estimated max quadrature error '+fm(mx2)+'.'; if(T==='laplace'&&G[0]>0) info+=' Truncation bound at s='+fm(G[0])+': ≈ '+fm(Math.abs(Ff(b))*Math.exp(-G[0]*b)/G[0])+'.'; }
          var mag=RE.map(function(r,k){return Math.hypot(r,IM[k]);}),lab=T==='inv'?'t':T==='fourier'?(unit==='nu'?'ν':'ω'):'s';
          if($('trW').checked){ var cols=[[lab,G,'X'],T==='inv'?['f(t)',RE]:['Re F',RE]]; if(T!=='inv') cols.push(['Im F',IM],['|F|',mag],['phase (deg)',RE.map(function(r,k){return Math.atan2(IM[k],r)*180/Math.PI;})]); if(ER.length) cols.push(['est. error',ER]); H2.addCols(cols); }
          var top=0; mag.forEach(function(v,k){ if(v>mag[top]) top=k; });
          setTimeout(function(){ showPrompt('Transform result','<canvas id="trCv" width="340" height="200" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas><div style="font:12px Consolas,monospace;line-height:1.5;margin-top:6px">'+esc(info)+'<br>'+n+' values of '+lab+' from '+fm(G[0])+' to '+fm(G[n-1])+'<br>'+(T==='inv'?'f('+fm(G[0])+') = '+fm(RE[0]):'max |F| = '+fm(mag[top])+' at '+lab+' = '+fm(G[top])+'<br>F('+fm(G[0])+') = '+fm(RE[0])+(Math.abs(IM[0])>0?' '+(IM[0]<0?'− ':'+ ')+fm(Math.abs(IM[0]))+'i':''))+'</div>',function(){});
            setTimeout(function(){ var cv=$('trCv'); if(cv&&cv.getContext&&window.PSPlotLines) window.PSPlotLines(cv,G,T==='inv'?[RE]:[mag,RE],T==='inv'?['f(t)']:['|F|','Re F']); },30); },60);
          setStatus('Transform done: '+n+' points. '+info); }
        catch(e){ setStatus('Transforms: '+e.message); } });
    setTimeout(function(){ if(!$('trT')) return; $('trT').value=last.tr; $('trS').value=last.src; $('trC').value=last.curve; $('trU').value=last.unit; $('trN').value=last.norm;
      var t=function(){ var T=$('trT').value,inv=T==='inv',fo=inv||$('trS').value==='formula'; $('trSl').style.display=inv?'none':''; $('trD').style.display=fo?'none':'flex'; $('trF').style.display=fo?'':'none'; $('trR').style.display=inv?'none':'';
        $('trFl').textContent=inv?'F(s) =':'f(t) ='; $('trGl').textContent=T==='fourier'?'ω / ν from':T==='laplace'?'s (real) from':'t from'; $('trSg').style.display=T==='laplace'?'':'none'; $('trUl').style.display=T==='fourier'?'':'none'; $('trNl').style.display=T==='fourier'?'':'none';
        if(inv&&/exp\(-t/.test($('trFx').value)) $('trFx').value='1/(s^2+1)'; };
      $('trT').onchange=t; $('trS').onchange=t; t(); },0); }
  R.add('Transforms Pro (Fourier, Laplace, inverse Laplace)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',239,'Step 15/20 — Transforms Pro: continuous Fourier (ω or Hz, 3 normalisations) and Laplace (real/complex s) of worksheet curves via exact interpolant integration (12-pt Gauss–Legendre sub-panels, any frequency grid, uneven X) or typed formulas with error estimate and truncation bound; inverse Laplace by Talbot contour (≈1e-12) with Stehfest fallback and consistency check'); }catch(e){}
})();
;
/* ===== PlotStudio step 31 (plan 16/20): Derived-Data Statistics — descriptive, shape, robust, zero-crossing, extrema, trend and normality statistics of Y, dY/dX, d²Y/dX², cumulative ∫Y dx and curvature κ,
   computed on uneven X with accurate finite-difference stencils; X-weighted (integral) mean / RMS, Student-t confidence interval, Jarque–Bera, robust noise σ, histogram with normal overlay ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,R=window._psAnalysis; if(!H2||!PC||!R||!PC.derivative||!PC.cumCubic) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  var g=function(v){ return (typeof v==='number'&&isFinite(v))?String(+v.toPrecision(7)):(typeof v==='string'?v:'–'); };
  function putCols(defs){ snapshotState(); var mx=Math.max.apply(null,defs.map(function(d){return d[1].length;}));
    while(numRows<mx){ columns.forEach(function(c){c.values.push('');}); numRows++; }
    defs.forEach(function(d){ var idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:d[0],type:'Y',values:Array.from({length:numRows},function(_,i){return i<d[1].length?String(d[1][i]):'';})}); });
    renderSheet(); scheduleAutosave(); }
  var T975=[0,12.7062,4.3027,3.1824,2.7764,2.5706,2.4469,2.3646,2.3060,2.2622,2.2281,2.2010,2.1788,2.1604,2.1448,2.1315,2.1199,2.1098,2.1009,2.0930,2.0860,2.0796,2.0739,2.0687,2.0639,2.0595,2.0555,2.0518,2.0484,2.0452,2.0423];
  function tq(df){ if(df<1) return NaN; if(df<=30) return T975[df]; var z=1.959964,v=df; return z+(Math.pow(z,3)+z)/(4*v)+(5*Math.pow(z,5)+16*Math.pow(z,3)+3*z)/(96*v*v); }
  function quant(s,p){ var n=s.length,h=(n-1)*p,lo=Math.floor(h),hi=Math.ceil(h); return s[lo]+(h-lo)*(s[hi]-s[lo]); }
  function med(a){ var s=a.slice().sort(function(p,q){return p-q;}); return quant(s,0.5); }
  /* zero crossings located on the cubic interpolant of the series (bisection) */
  function zeros(x,v){ var out=[],i; for(i=0;i<x.length-1;i++){ var a=v[i],b=v[i+1]; if(a===0){ out.push(x[i]); continue; } if(a*b<0){ var lo=x[i],hi=x[i+1],fl=a,k; for(k=0;k<28;k++){ var m=(lo+hi)/2,fm=PC.valueAt(x,v,m); if(!isFinite(fm)){ fm=fl*(hi-lo)>0?0:0; } if(fm*fl<=0) hi=m; else{ lo=m; fl=fm; } } out.push((lo+hi)/2); } } if(v[x.length-1]===0) out.push(x[x.length-1]); return out; }
  function stats(x,v){ var n=v.length,i,s=0,mn=Infinity,mx=-Infinity,imn=0,imx=0; for(i=0;i<n;i++){ s+=v[i]; if(v[i]<mn){mn=v[i];imn=i;} if(v[i]>mx){mx=v[i];imx=i;} }
    var mean=s/n,m2=0,m3=0,m4=0,d; for(i=0;i<n;i++){ d=v[i]-mean; m2+=d*d; m3+=d*d*d; m4+=d*d*d*d; }
    var sd=n>1?Math.sqrt(m2/(n-1)):NaN,se=sd/Math.sqrt(n),p2=m2/n,skew=p2>0?(m3/n)/Math.pow(p2,1.5):NaN,ek=p2>0?(m4/n)/(p2*p2)-3:NaN,
        G1=n>2&&isFinite(skew)?skew*Math.sqrt(n*(n-1))/(n-2):NaN,G2=n>3&&isFinite(ek)?((n-1)/((n-2)*(n-3)))*((n+1)*ek+6):NaN,
        jb=isFinite(skew)?n/6*(skew*skew+ek*ek/4):NaN,s2=v.slice().sort(function(a,b){return a-b;}),q1=quant(s2,0.25),md=quant(s2,0.5),q3=quant(s2,0.75),iqr=q3-q1,
        mad=med(v.map(function(a){return Math.abs(a-md);})),rms=Math.sqrt(v.reduce(function(a,b){return a+b*b;},0)/n),
        lo=q1-1.5*iqr,hi=q3+1.5*iqr,out=v.filter(function(a){return a<lo||a>hi;}).length,tc=tq(n-1);
    var span=x[n-1]-x[0],cu=PC.cumCubic(x,v),wmean=span>0?cu[n-1]/span:NaN,sq=PC.cumCubic(x,v.map(function(a){return a*a;})),wrms=span>0?Math.sqrt(Math.max(0,sq[n-1]/span)):NaN;
    var tv=0,ext=0,pos=0,dd=[]; for(i=0;i<n;i++) if(v[i]>0) pos++; for(i=1;i<n;i++){ tv+=Math.abs(v[i]-v[i-1]); dd.push(v[i]-v[i-1]); }
    for(i=1;i<n-1;i++) if((v[i]-v[i-1])*(v[i+1]-v[i])<0) ext++;
    var mdd=dd.length?med(dd):0,noise=dd.length>1?med(dd.map(function(a){return Math.abs(a-mdd);}))/0.6745/Math.SQRT2:NaN;
    var mx_=0,mv=0,sxx=0,sxy=0,syy=0; for(i=0;i<n;i++){ mx_+=x[i]; } mx_/=n; mv=mean; for(i=0;i<n;i++){ sxx+=(x[i]-mx_)*(x[i]-mx_); sxy+=(x[i]-mx_)*(v[i]-mv); syy+=(v[i]-mv)*(v[i]-mv); }
    var sl=sxy/sxx,r=sxy/Math.sqrt(sxx*syy),sse=Math.max(0,syy-sl*sxy),sls=n>2?Math.sqrt(sse/(n-2)/sxx):NaN,ac=0; for(i=1;i<n;i++) ac+=(v[i]-mean)*(v[i-1]-mean); ac=m2>0?ac/m2:NaN;
    var z=zeros(x,v);
    return {n:n,mean:mean,sd:sd,se:se,ci:'['+g(mean-tc*se)+', '+g(mean+tc*se)+']',med:md,q1:q1,q3:q3,iqr:iqr,mad:mad,min:mn,xmin:x[imn],max:mx,xmax:x[imx],range:mx-mn,sum:s,rms:rms,wmean:wmean,wrms:wrms,
      skew:G1,kurt:G2,jb:jb,jbp:isFinite(jb)?Math.exp(-jb/2):NaN,out:out,fpos:pos/n,tv:tv,ext:ext,noise:noise,slope:sl,slopeSE:sls,r:r,ac1:ac,nz:z.length,z1:z[0],z2:z[1],z3:z[2]}; }
  var ROWS=[['n (points)','n'],['Mean','mean'],['Standard deviation','sd'],['Standard error','se'],['95% CI of mean (Student t)','ci'],['Median','med'],['Q1 (25%)','q1'],['Q3 (75%)','q3'],['IQR','iqr'],['MAD (median |dev|)','mad'],['Minimum','min'],['X at minimum','xmin'],['Maximum','max'],['X at maximum','xmax'],['Range','range'],['Sum','sum'],['RMS','rms'],
    ['X-weighted mean  (∫v dx)/(xₙ−x₁)','wmean'],['X-weighted RMS','wrms'],['Skewness (G1)','skew'],['Excess kurtosis (G2)','kurt'],['Jarque–Bera statistic','jb'],['Jarque–Bera p (normal?)','jbp'],['Outliers (Tukey 1.5·IQR)','out'],['Fraction of points > 0','fpos'],['Total variation Σ|Δv|','tv'],['Local extrema count','ext'],
    ['Robust noise σ (from Δv)','noise'],['Trend slope vs X','slope'],['Trend slope SE','slopeSE'],['Trend correlation r','r'],['Lag-1 autocorrelation','ac1'],['Zero crossings (count)','nz'],['Zero crossing 1 (X)','z1'],['Zero crossing 2 (X)','z2'],['Zero crossing 3 (X)','z3']];
  function series(x,y,kind,acc){ var d1,d2; switch(kind){ case 'y': return y.slice(); case 'd1': return PC.derivative(x,y,1,acc); case 'd2': return PC.derivative(x,y,2,acc);
    case 'int': return PC.cumCubic(x,y); case 'kap': d1=PC.derivative(x,y,1,acc); d2=PC.derivative(x,y,2,acc); return y.map(function(_,i){ return d2[i]/Math.pow(1+d1[i]*d1[i],1.5); }); } }
  var NAMES={y:'Y',d1:'dY/dX',d2:'d²Y/dX²',int:'∫Y dx (cumulative)',kap:'curvature κ'};
  function hist(cv,v){ var c=cv.getContext('2d'),W=cv.width,Hh=cv.height,n=v.length,s=v.slice().sort(function(a,b){return a-b;}),iq=quant(s,0.75)-quant(s,0.25),w=2*iq*Math.pow(n,-1/3),mn=s[0],mx=s[n-1],nb=w>0?Math.ceil((mx-mn)/w):Math.ceil(Math.log2(n)+1);
    nb=Math.max(5,Math.min(60,nb||10)); var bw=(mx-mn)/nb||1,cnt=new Array(nb).fill(0),i; v.forEach(function(a){ cnt[Math.min(nb-1,Math.floor((a-mn)/bw))]++; });
    var top=Math.max.apply(null,cnt),L=34,B=18,pw=W-L-6,ph=Hh-B-8; c.clearRect(0,0,W,Hh); c.fillStyle='#fff'; c.fillRect(0,0,W,Hh); c.strokeStyle='#888'; c.strokeRect(L,6,pw,ph);
    c.fillStyle='#9ec5e8'; c.strokeStyle='#1f77b4'; for(i=0;i<nb;i++){ var h=cnt[i]/top*ph; c.fillRect(L+i*pw/nb+1,6+ph-h,pw/nb-2,h); c.strokeRect(L+i*pw/nb+1,6+ph-h,pw/nb-2,h); }
    var m=v.reduce(function(a,b){return a+b;},0)/n,sd=Math.sqrt(v.reduce(function(a,b){return a+(b-m)*(b-m);},0)/(n-1)); if(sd>0){ c.strokeStyle='#d62728'; c.beginPath(); for(i=0;i<=120;i++){ var t=mn+(mx-mn)*i/120,pdf=Math.exp(-0.5*Math.pow((t-m)/sd,2))/(sd*Math.sqrt(2*Math.PI))*n*bw,px=L+pw*i/120,py=6+ph-pdf/top*ph; if(i)c.lineTo(px,py); else c.moveTo(px,py); } c.stroke(); }
    c.fillStyle='#222'; c.font='10px Arial'; c.fillText(g(mn),L,Hh-4); c.fillText(g(mx),W-44,Hh-4); c.fillText(String(top),4,16); }
  function open(){ var yi=Math.max(0,H2.cur()),xi=H2.xcol(yi),row='display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:5px 0';
    var ck=function(id,l,on){ return '<label><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'> '+l+'</label>'; };
    showPrompt('Statistics on derived data',
      '<div style="'+row+'"><label>Y <select class="num" id="dsY">'+H2.opts(yi)+'</select></label><label>X <select class="num" id="dsX">'+H2.opts(xi,true)+'</select></label></div>'+
      '<div style="'+row+'"><label>from X <input class="num" id="dsA" style="width:70px" placeholder="start"></label><label>to X <input class="num" id="dsB" style="width:70px" placeholder="end"></label><label>derivative accuracy <select class="num" id="dsAc"><option value="2">2nd order</option><option value="4" selected>4th order</option><option value="6">6th order</option></select></label></div>'+
      '<b>Series to analyse</b><div style="'+row+'">'+ck('dsy','Y',false)+ck('dsd1','dY/dX',true)+ck('dsd2','d²Y/dX²',true)+ck('dsint','∫Y dx',false)+ck('dskap','curvature κ',false)+'</div>'+
      '<div style="'+row+'">'+ck('dsW','write the statistics table to the worksheet',true)+ck('dsH','show histogram of the first series',true)+'</div>'+
      '<div style="font-size:11px;color:#555">Derivatives use general finite-difference stencils, so uneven X is handled exactly; the X-weighted mean/RMS integrate the cubic interpolant, so they do not depend on how densely a region was sampled.</div>',
      function(){ try{ var y=+$('dsY').value,xx=+$('dsX').value,p=H2.xy(y,xx),idx=p.x.map(function(_,k){return k;}).sort(function(a,b){return p.x[a]-p.x[b];}),x=[],v=[],i,a=parseFloat($('dsA').value),b=parseFloat($('dsB').value),acc=+$('dsAc').value;
          idx.forEach(function(k){ if(x.length&&p.x[k]===x[x.length-1]) return; x.push(p.x[k]); v.push(p.y[k]); }); if(x.length<8) throw new Error('need at least 8 points with distinct X.');
          var kinds=['y','d1','d2','int','kap'].filter(function(k){return $('ds'+k).checked;}); if(!kinds.length) throw new Error('tick at least one series.');
          var res=[],first=null; kinds.forEach(function(k){ var s=series(x,v,k,acc),X=[],S=[]; for(i=0;i<x.length;i++){ if(isFinite(s[i])&&(!isFinite(a)||x[i]>=a)&&(!isFinite(b)||x[i]<=b)){ X.push(x[i]); S.push(s[i]); } }
            if(X.length<8) throw new Error(NAMES[k]+': fewer than 8 finite points in the range.'); res.push({name:NAMES[k],st:stats(X,S)}); if(!first) first=S; });
          if($('dsW').checked){ var cols=[['Statistic',ROWS.map(function(r){return r[0];})]]; res.forEach(function(r){ cols.push([r.name+' ('+columns[y].name+')',ROWS.map(function(q){return g(r.st[q[1]]);})]); }); putCols(cols); }
          var html='<div style="max-height:260px;overflow:auto"><table style="border-collapse:collapse;font:12px Consolas,monospace"><tr><th style="text-align:left;border-bottom:1px solid #888">Statistic</th>'+res.map(function(r){return '<th style="border-bottom:1px solid #888;padding:0 6px">'+esc(r.name)+'</th>';}).join('')+'</tr>'+
            ROWS.map(function(q){ return '<tr><td style="padding-right:8px">'+esc(q[0])+'</td>'+res.map(function(r){return '<td style="text-align:right;padding:0 6px">'+esc(g(r.st[q[1]]))+'</td>';}).join('')+'</tr>'; }).join('')+'</table></div>'+($('dsH').checked?'<canvas id="dsCv" width="340" height="150" style="width:100%;max-width:340px;border:1px solid #bbb;margin-top:6px"></canvas><div style="font-size:11px">Histogram of '+esc(res[0].name)+' (Freedman–Diaconis bins) with the normal curve of equal mean and SD.</div>':'');
          setTimeout(function(){ showPrompt('Derived-data statistics',html,function(){}); setTimeout(function(){ var cv=$('dsCv'); if(cv&&cv.getContext) hist(cv,first); },30); },60);
          setStatus('Statistics computed for '+res.length+' derived series ('+res[0].st.n+' points).'); }
        catch(e){ setStatus('Derived statistics: '+e.message); } }); }
  window.PSDerivedStats={stats:stats,series:series,zeros:zeros,tq:tq};
  R.add('Statistics on derived data (dY/dX, d²Y/dX², ∫Y, curvature)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',240,'Step 16/20 — Statistics on derived data: 36 statistics (mean/SD/SE/Student-t CI, quartiles, MAD, X-weighted mean & RMS, skewness, kurtosis, Jarque–Bera, outliers, robust noise σ, trend slope, autocorrelation, zero crossings, extrema) of Y, dY/dX, d²Y/dX², cumulative ∫Y and curvature; histogram with normal overlay'); }catch(e){}
})();
;
/* ===== PlotStudio step 32 (plan 17/20): Batch Analysis — one click runs the whole calculus toolkit over many Y columns (tick any number, or all): area with error estimate, |area|, peak height / FWHM / centroid,
   extrema and inflection points (zero crossings of dY/dX and d²Y/dX² on the cubic interpolant), steepest slopes, trend line with SE, robust noise σ. Results go to a new "Batch" worksheet (one row per column)
   plus optional sheets of every dY/dX and cumulative ∫ column, processed column-by-column without freezing the page ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,DS=window.PSDerivedStats,R=window._psAnalysis; if(!H2||!PC||!DS||!PC.integrateReport) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  var g=function(v){ return (typeof v==='number'&&isFinite(v))?String(+v.toPrecision(8)):''; };
  function newSheet(name,defs){ /* defs [[name, string[], type?]] — real new worksheet, text allowed */
    addSheet(); var sh=sheets[activeSheetIdx]; sh.name=name.slice(0,24); columns.length=0; numRows=0;
    var mx=Math.max.apply(null,defs.map(function(d){return d[1].length;})); numRows=Math.max(mx,1);
    defs.forEach(function(d,j){ columns.push({name:colLetter(j%26)+(j>=26?Math.floor(j/26):''),longName:d[0],type:d[2]||'Y',values:Array.from({length:numRows},function(_,i){return i<d[1].length?String(d[1][i]):'';})}); });
    sh.columns=columns; sh.numRows=numRows; renderSheet(); renderSheetTabs(); scheduleAutosave(); }
  function prep(yi,xi){ var p=H2.xy(yi,xi),idx=p.x.map(function(_,k){return k;}).sort(function(a,b){return p.x[a]-p.x[b];}),x=[],v=[],rows=[];
    idx.forEach(function(k){ if(x.length&&p.x[k]===x[x.length-1]) return; x.push(p.x[k]); v.push(p.y[k]); rows.push(p.rows[k]); }); return {x:x,v:v,rows:rows}; }
  function extreme(x,s,wantMax){ var bi=-1,i; for(i=0;i<s.length;i++) if(isFinite(s[i])&&(bi<0||(wantMax?s[i]>s[bi]:s[i]<s[bi]))) bi=i; return bi<0?[NaN,NaN]:[s[bi],x[bi]]; }
  var HEAD=['Column','Points','X from','X to','Area','Area error ±','|Area|','Peak height','Peak X','FWHM','Centroid X','Max Y','X at max Y','Min Y','X at min Y','Mean Y (X-weighted)','Max dY/dX','X at max dY/dX','Min dY/dX','X at min dY/dX','Max |d²Y/dX²|','X at max |d²Y/dX²|','Extrema count','First extremum X','Inflection count','First inflection X','Trend slope','Trend slope ±SE','Trend intercept','Trend r','Noise σ (robust)'];
  function analyse(nm,P,acc,bl){ var x=P.x,v=P.v,n=x.length,d1=PC.derivative(x,v,1,acc),d2=PC.derivative(x,v,2,acc),r=PC.integrateReport(x,v,{method:'cubic',baseline:bl}),st=DS.stats(x,v),
      a1=extreme(x,d1,true),a2=extreme(x,d1,false),ad=extreme(x,d2.map(Math.abs),true),e1=DS.zeros(x,d1.map(function(q){return isFinite(q)?q:0;})),i1=DS.zeros(x,d2.map(function(q){return isFinite(q)?q:0;})),
      xm=x.reduce(function(a,b){return a+b;},0)/n,icp=st.mean-st.slope*xm;
    return {d1:d1,cells:[nm,n,x[0],x[n-1],r.area,r.err,r.absArea,r.height,r.pos,r.fwhm,r.centroid,st.max,st.xmax,st.min,st.xmin,st.wmean,a1[0],a1[1],a2[0],a2[1],ad[0],ad[1],e1.length,e1[0],i1.length,i1[0],st.slope,st.slopeSE,icp,st.r,st.noise]}; }
  function open(){ var cur=H2.cur(),ys=columns.map(function(c,i){return c.type==='Y'?i:-1;}).filter(function(i){return i>=0;});
    if(!ys.length) return setStatus('Add Y columns first.'); var row='display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:5px 0',xi0=H2.xcol(ys[0]);
    var list=ys.map(function(i){return '<label style="display:block"><input type="checkbox" class="btY" value="'+i+'" checked> '+esc(columns[i].name+' — '+(columns[i].longName||columns[i].name))+'</label>';}).join('');
    showPrompt('Batch analysis — many columns',
      '<b>Y columns</b> <label style="font-weight:normal"><input type="checkbox" id="btAll" checked> all</label><div style="max-height:130px;overflow:auto;border:1px solid #bbb;padding:4px;margin:4px 0 8px">'+list+'</div>'+
      '<div style="'+row+'"><label>X column <select class="num" id="btX">'+H2.opts(xi0,true)+'</select></label><label>derivative accuracy <select class="num" id="btAc"><option value="2">2nd order</option><option value="4" selected>4th order</option><option value="6">6th order</option></select></label>'+
      '<label>area baseline <select class="num" id="btBl"><option value="none" selected>none (to Y = 0)</option><option value="line">straight line</option><option value="min">lowest value</option></select></label></div>'+
      '<div style="'+row+'"><label><input type="checkbox" id="btD"> also make a sheet of all dY/dX columns</label><label><input type="checkbox" id="btI"> also make a sheet of all cumulative ∫ columns</label></div>'+
      '<div style="font-size:11px;color:#555">Columns that share the chosen X are analysed on their own valid rows, so ragged data is fine. Columns with fewer than 8 numeric points are skipped and listed.</div>',
      function(){ var picks=[].slice.call(document.querySelectorAll('.btY:checked')).map(function(e){return +e.value;}),xi=+$('btX').value,acc=+$('btAc').value,bl=$('btBl').value,wd=$('btD').checked,wi=$('btI').checked;
        if(!picks.length) return setStatus('Tick at least one Y column.');
        var table=[],dcols=[],icols=[],skipped=[],k=0,t0=Date.now(),rowsN=numRows,xsrc=xi>=0?columns[xi].values.slice():null;
        function step(){ var tEnd=Date.now()+25; while(k<picks.length&&Date.now()<tEnd){ var yi=picks[k++],nm=columns[yi].longName||columns[yi].name;
            try{ var P=prep(yi,xi); if(P.x.length<8){ skipped.push(nm+' (too few points)'); continue; } var A=analyse(nm,P,acc,bl); table.push(A.cells);
              if(wd){ var o=new Array(rowsN).fill(''); P.rows.forEach(function(r,i){ o[r]=g(A.d1[i]); }); dcols.push(['dY/dX('+nm+')',o]); }
              if(wi){ var cu=PC.cumulative(P.x,P.v,'cubic'),o2=new Array(rowsN).fill(''); P.rows.forEach(function(r,i){ o2[r]=g(cu[i]); }); icols.push(['∫'+nm+' dx',o2]); } }
            catch(e){ skipped.push(nm+' ('+e.message+')'); } }
          if(k<picks.length){ setStatus('Batch analysis: '+k+' / '+picks.length+' columns…'); setTimeout(step,0); return; }
          if(!table.length) return setStatus('Batch analysis: nothing to report. '+skipped.join('; '));
          var defs=HEAD.map(function(h,j){ return [h,table.map(function(r){ return j===0?r[j]:g(r[j]); }),j===0?'X':'Y']; });
          var xv=xsrc||Array.from({length:rowsN},function(_,i){return i+1;}),xn=xi>=0?(columns[xi].longName||columns[xi].name):'Row';
          if(wd&&dcols.length) newSheet('Batch dYdX',[[xn,xv,'X']].concat(dcols));
          if(wi&&icols.length) newSheet('Batch integral',[[xn,xv,'X']].concat(icols));
          newSheet('Batch',defs);
          setStatus('Batch analysis finished: '+table.length+' column(s) in '+((Date.now()-t0)/1000).toFixed(2)+' s → sheet "Batch"'+(skipped.length?'; skipped: '+skipped.join('; '):'.')); }
        setStatus('Batch analysis started…'); setTimeout(step,0); });
    setTimeout(function(){ var a=$('btAll'); if(a) a.onchange=function(){ [].forEach.call(document.querySelectorAll('.btY'),function(e){e.checked=a.checked;}); }; },0); }
  window.PSBatch={open:open,analyse:analyse,prep:prep};
  R.add('Batch analysis — many columns at once (area, peaks, extrema, slopes, trend)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',241,'Step 17/20 — Batch analysis: area ± error, |area|, peak height / FWHM / centroid, extrema and inflection points, steepest slopes, trend with SE and robust noise for every selected Y column in one pass, results on a new Batch worksheet (optional dY/dX and ∫ sheets), time-sliced so the page stays responsive'); }catch(e){}
})();
;
/* ===== PlotStudio step 33 (plan 18/20): Analysis Report — an Publication report for one curve: input summary and data-quality diagnostics (noise σ, SNR, spacing, derivative noise amplification and a method
   recommendation), integral (cubic ± error, trapezoid, Simpson, |area|, peak height / FWHM / centroid), derivative summary (steepest slopes, curvature, every extremum and inflection with its Y),
   derivative statistics and trend line. Output: a "Report" worksheet (Section | Item | Value | Note), a printable HTML report with embedded plots (download / copy as text) ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,DS=window.PSDerivedStats,B=window.PSBatch,R=window._psAnalysis; if(!H2||!PC||!DS||!B||!PC.integrateReport) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');};
  var g=function(v){ return (typeof v==='number')?(isFinite(v)?String(+v.toPrecision(8)):'–'):String(v); };
  var AMP={2:Math.SQRT1_2,4:Math.sqrt(130)/12,6:Math.sqrt(4214)/60};   /* σ_d ≈ AMP·σ/h : noise gain of the central 1st-derivative stencil */
  var D2G={2:Math.sqrt(6),4:Math.sqrt(1414)/12,6:3.458};   /* noise gain of the central 2nd-derivative stencil: σ(d²) ≈ D2G·σ/h² */
  function zig(v,thr){ var res=[],mode=0,cand=0,i,n=v.length; for(i=1;i<n;i++){ if(mode===0){ if(v[i]-v[cand]>=thr){mode=1;cand=i;} else if(v[cand]-v[i]>=thr){mode=-1;cand=i;} }
      else if(mode===1){ if(v[i]>v[cand]) cand=i; else if(v[cand]-v[i]>=thr){ res.push([cand,1]); mode=-1; cand=i; } } else{ if(v[i]<v[cand]) cand=i; else if(v[i]-v[cand]>=thr){ res.push([cand,-1]); mode=1; cand=i; } } } return res; }
  function snap(x,z,i){ var best=x[i],bd=Infinity,lo=x[Math.max(0,i-3)],hi=x[Math.min(x.length-1,i+3)]; z.forEach(function(t){ if(t>=lo&&t<=hi&&Math.abs(t-x[i])<bd){ bd=Math.abs(t-x[i]); best=t; } }); return best; }
  function newSheet(name,defs){ addSheet(); var sh=sheets[activeSheetIdx]; sh.name=name.slice(0,24); columns.length=0; var mx=Math.max.apply(null,defs.map(function(d){return d[1].length;})); numRows=Math.max(mx,1);
    defs.forEach(function(d,j){ columns.push({name:colLetter(j%26)+(j>=26?Math.floor(j/26):''),longName:d[0],type:'Y',values:Array.from({length:numRows},function(_,i){return i<d[1].length?String(d[1][i]):'';})}); });
    sh.columns=columns; sh.numRows=numRows; renderSheet(); renderSheetTabs(); scheduleAutosave(); }
  function build(nm,xn,P,acc,bl){ var x=P.x,v=P.v,n=x.length,rows=[],sec='',S=function(s){sec=s;},A=function(i,val,note){ rows.push([sec,i,typeof val==='number'?g(val):val,note||'']); };
    var d1=PC.derivative(x,v,1,acc),d2=PC.derivative(x,v,2,acc),rep=PC.integrateReport(x,v,{method:'cubic',baseline:bl}),st=DS.stats(x,v),sd=DS.stats(x,d1.map(function(q){return isFinite(q)?q:0;})),
        h=[],i; for(i=1;i<n;i++) h.push(x[i]-x[i-1]); var hs=h.slice().sort(function(a,b){return a-b;}),hm=hs[hs.length>>1],uni=(hs[hs.length-1]-hs[0])<=1e-9*Math.abs(hm)+1e-300;
    S('Input'); A('Y column',nm); A('X column',xn); A('Points used',n); A('X range',g(x[0])+' … '+g(x[n-1])); A('Y range',g(st.min)+' … '+g(st.max)); A('X spacing',uni?'uniform, h = '+g(hm):'non-uniform: min '+g(hs[0])+', median '+g(hm)+', max '+g(hs[hs.length-1]),uni?'':'general finite-difference stencils used');
    S('Data quality'); var snr=st.noise>0?(st.max-st.min)/st.noise:Infinity; A('Robust noise σ (from Δy)',st.noise,'MAD of first differences / (0.6745·√2)'); A('Signal-to-noise (range / σ)',isFinite(snr)?snr:'noise-free'); var sdn=AMP[acc]*st.noise/hm;
    A('Expected derivative noise σ(dY/dX)',sdn,'σ·gain/h, gain '+g(AMP[acc])+' for the '+acc+(acc===2?'nd':'th')+'-order stencil'); A('Observed σ of dY/dX',sd.sd);
    var sd2=D2G[acc]*st.noise/(hm*hm),mx2=window.PSMaxAbs(d2),smooth=snr<30||sd2>0.15*mx2;
    A('Expected d²Y/dX² noise',sd2,'σ·gain/h², gain '+g(D2G[acc])); A('Recommendation',smooth?'Noisy for 2nd derivatives (noise ≈ '+g(100*sd2/mx2)+'% of the peak |d²Y/dX²|): smooth first (Savitzky–Golay / spline derivative). Extrema and inflections below are noise-filtered.':'Clean enough for direct finite differences ('+acc+(acc===2?'nd':'th')+' order)');
    S('Integral'); A('Area (cubic rule)',rep.area,'± '+g(rep.err)+' (rule disagreement)'); A('Area (trapezoid)',rep.trapezoid); A('Area (Simpson)',rep.simpson); A('|Area| (absolute)',rep.absArea); A('Peak height',rep.height); A('Peak X',rep.pos); A('FWHM',rep.fwhm); A('Centroid X',rep.centroid); A('X-weighted mean Y',st.wmean);
    S('Derivative'); var mxS=-Infinity,mnS=Infinity,ix=0,im=0; d1.forEach(function(q,k){ if(isFinite(q)){ if(q>mxS){mxS=q;ix=k;} if(q<mnS){mnS=q;im=k;} } });
    A('Steepest rise dY/dX',mxS,'at X = '+g(x[ix])); A('Steepest fall dY/dX',mnS,'at X = '+g(x[im]));
    var z1=DS.zeros(x,d1.map(function(q){return isFinite(q)?q:0;})),z2=DS.zeros(x,d2.map(function(q){return isFinite(q)?q:0;})),d1f=d1.map(function(q){return isFinite(q)?q:0;}),
        zx=zig(v,Math.max(4*st.noise,1e-12*(st.max-st.min))),zi=zig(d1f,Math.max(4*sdn,1e-12*(window.PSMaxAbs(d1f)||1)));
    A('Extrema (significant)',zx.length,'swing ≥ 4σ between turning points; raw sign changes of dY/dX: '+z1.length+(z1.length>zx.length?' (noise-limited)':'')); zx.slice(0,12).forEach(function(q,k){ var t=snap(x,z1,q[0]); A('  '+(q[1]>0?'maximum ':'minimum ')+(k+1),'X = '+g(t)+',  Y = '+g(PC.valueAt(x,v,t))); });
    A('Inflections (significant)',zi.length,'slope swing ≥ 4σ(dY/dX); raw sign changes of d²Y/dX²: '+z2.length+(z2.length>zi.length?' (noise-limited)':'')); zi.slice(0,12).forEach(function(q,k){ var t=snap(x,z2,q[0]); A('  inflection '+(k+1),'X = '+g(t)+',  Y = '+g(PC.valueAt(x,v,t)),'slope '+g(PC.valueAt(x,d1,t))); });
    S('Statistics of dY/dX'); A('Mean',sd.mean); A('Standard deviation',sd.sd); A('Median',sd.med); A('Minimum / Maximum',g(sd.min)+' / '+g(sd.max)); A('Skewness / excess kurtosis',g(sd.skew)+' / '+g(sd.kurt)); A('Jarque–Bera p',sd.jbp,'small p ⇒ derivative is not normally distributed (expected for structured signals)');
    S('Trend of Y vs X'); A('Slope ± SE',g(st.slope)+' ± '+g(st.slopeSE)); A('Correlation r',st.r); A('Lag-1 autocorrelation of Y',st.ac1);
    S('Methods'); A('Derivative','central finite differences, '+acc+(acc===2?'nd':'th')+' order, one-sided at the ends, any X spacing'); A('Integral','piecewise cubic Hermite; error = max disagreement of cubic / Simpson / trapezoid'); A('Zero crossings','bisection on the cubic interpolant of the series');
    return rows; }
  function plotUrl(x,s,lab){ try{ if(!window.PSPlotLines) return ''; var cv=document.createElement('canvas'); cv.width=480; cv.height=220; var ok=s.map(function(q){return isFinite(q)?q:0;}); window.PSPlotLines(cv,x,[ok],[lab]); return cv.toDataURL('image/png'); }catch(e){ return ''; } }
  function html(title,rows,imgs){ var out='<h2 style="margin:0 0 4px">'+esc(title)+'</h2><div style="color:#666;font-size:12px;margin-bottom:8px">PlotStudio analysis report — '+esc(new Date().toLocaleString())+'</div><table style="border-collapse:collapse;font:12px Consolas,monospace;width:100%">',last='';
    rows.forEach(function(r){ if(r[0]!==last){ last=r[0]; out+='<tr><td colspan="3" style="background:#e8eef6;font:bold 12px Arial;padding:3px 6px;border-top:1px solid #99a">'+esc(r[0])+'</td></tr>'; }
      out+='<tr><td style="padding:1px 8px 1px 6px;white-space:pre">'+esc(r[1])+'</td><td style="padding:1px 8px"><b>'+esc(r[2])+'</b></td><td style="color:#666;padding:1px 4px">'+esc(r[3])+'</td></tr>'; });
    out+='</table>'; imgs.forEach(function(u){ if(u) out+='<img src="'+u+'" style="max-width:100%;border:1px solid #ccc;margin-top:6px">'; }); return out; }
  function open(){ var yi=Math.max(0,H2.cur()),xi=H2.xcol(yi),row='display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:5px 0';
    showPrompt('Analysis report',
      '<div style="'+row+'"><label>Y <select class="num" id="rpY">'+H2.opts(yi)+'</select></label><label>X <select class="num" id="rpX">'+H2.opts(xi,true)+'</select></label><label>derivative accuracy <select class="num" id="rpAc"><option value="2">2nd order</option><option value="4" selected>4th order</option><option value="6">6th order</option></select></label></div>'+
      '<div style="'+row+'"><label>from X <input class="num" id="rpA" style="width:70px" placeholder="start"></label><label>to X <input class="num" id="rpB" style="width:70px" placeholder="end"></label><label>area baseline <select class="num" id="rpBl"><option value="none">none</option><option value="line">straight line</option><option value="min">lowest value</option></select></label></div>'+
      '<div style="'+row+'"><label><input type="checkbox" id="rpW" checked> write a Report worksheet</label><label><input type="checkbox" id="rpP" checked> include plots in the HTML report</label></div>',
      function(){ try{ var y=+$('rpY').value,xx=+$('rpX').value,P=B.prep(y,xx),a=parseFloat($('rpA').value),b=parseFloat($('rpB').value),acc=+$('rpAc').value,bl=$('rpBl').value;
          if(isFinite(a)||isFinite(b)){ var X=[],V=[]; P.x.forEach(function(t,i){ if((!isFinite(a)||t>=a)&&(!isFinite(b)||t<=b)){ X.push(t); V.push(P.v[i]); } }); P={x:X,v:V,rows:[]}; }
          if(P.x.length<8) throw new Error('need at least 8 points with distinct X in the range.');
          var nm=columns[y].longName||columns[y].name,xn=xx>=0?(columns[xx].longName||columns[xx].name):'Row number',rows=build(nm,xn,P,acc,bl),title='Analysis report — '+nm;
          var imgs=[]; if($('rpP').checked){ imgs.push(plotUrl(P.x,P.v,nm)); imgs.push(plotUrl(P.x,PC.derivative(P.x,P.v,1,acc),'dY/dX')); }
          var body=html(title,rows,imgs),text=title+'\n'+rows.map(function(r){return r[0]+' | '+r[1].replace(/^ +/,'  ')+' | '+r[2]+(r[3]?' | '+r[3]:'');}).join('\n');
          if($('rpW').checked) newSheet('Report '+nm.slice(0,12),[['Section',rows.map(function(r){return r[0];})],['Item',rows.map(function(r){return r[1];})],['Value',rows.map(function(r){return r[2];})],['Note',rows.map(function(r){return r[3];})]]);
          var full='\x3C!doctype html><meta charset="utf-8"><title>'+esc(title)+'</title><body style="font-family:Arial;margin:20px;max-width:760px">'+body+'</body>',url=URL.createObjectURL(new Blob([full],{type:'text/html'}));
          window.PSReportLast={title:title,rows:rows,text:text,html:full};
          setTimeout(function(){ showPrompt(title,'<div style="max-height:300px;overflow:auto">'+body+'</div><div style="margin-top:6px"><a id="rpDl" href="'+url+'" download="PlotStudio_report.html">Download HTML report</a> &nbsp; <button class="btn" id="rpCp">Copy as text</button></div>',function(){}); setTimeout(function(){ var c=$('rpCp'); if(c) c.onclick=function(){ try{ navigator.clipboard.writeText(text).then(function(){setStatus('Report copied.');},function(){setStatus('Copy blocked by the browser.');}); }catch(e){ setStatus('Copy blocked by the browser.'); } }; },30); },60);
          setStatus('Report built: '+rows.length+' lines for '+nm+'.'); }
        catch(e){ setStatus('Report: '+e.message); } }); }
  window.PSReport={build:build,html:html,open:open};
  R.add('Analysis report (Publication: input, quality, integral, derivative, extrema)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',242,'Step 18/20 — Analysis report: input summary, data-quality diagnostics (noise σ, SNR, derivative noise gain, method recommendation), integral with error, steepest slopes, every extremum / inflection with Y, derivative statistics, trend; Report worksheet + downloadable HTML report with plots + copy as text'); }catch(e){}
})();
;
/* ===== PlotStudio step 34 (plan 19/20): Accuracy Self-Test — runs the numerical engines against problems with known exact answers (finite-difference derivatives of 3 orders on uniform and uneven grids with an observed
   convergence order, cubic / Simpson / trapezoid integration, adaptive quadrature incl. improper and singular integrals, spline / PCHIP / Akima interpolation, symbolic derivatives, continuous Fourier and Laplace
   transforms, fixed-Talbot inverse Laplace, ODE solver, convolution, statistics, zero finding) and shows achieved error vs tolerance, PASS / FAIL. A second panel checks YOUR curve for self-consistency
   (rule disagreement, derivative-order spread, half-sampling Richardson estimate) ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,PE=window.PSExpr,TR=window.PSTransforms,DS=window.PSDerivedStats,CV=window.PSConvPro,OD=window.PSODEPro,R=window._psAnalysis,B=window.PSBatch; if(!H2||!PC||!PE||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  var g=function(v){ return (typeof v==='number'&&isFinite(v))?(v===0?'0':(Math.abs(v)<1e-3||Math.abs(v)>=1e6?v.toExponential(3):String(+v.toPrecision(7)))):'–'; };
  function grid(a,b,n,jit){ var x=[],i,s=987654321; for(i=0;i<n;i++){ var t=a+(b-a)*i/(n-1); if(jit&&i>0&&i<n-1){ s=(s*1103515245+12345)%2147483648; t+=((s/2147483648)-0.5)*0.6*(b-a)/(n-1); } x.push(t); } return x; }
  function maxErr(a,f,from,to){ var m=0,i; for(i=from||0;i<a.length-(to||0);i++) m=Math.max(m,Math.abs(a[i]-f(i))); return m; }
  function T(name,exact,got,tol,note){ var e=Math.abs(got-exact); return {name:name,exact:exact,got:got,err:e,tol:tol,ok:isFinite(e)&&e<=tol,note:note||''}; }
  function tests(){ var out=[],x,y,i,sin=Math.sin,cos=Math.cos,pi=Math.PI;
    /* derivatives */
    [[false,'uniform'],[true,'uneven']].forEach(function(u){ x=grid(0,2,41,u[0]); y=x.map(sin);
      [[2,3e-3],[4,3e-5],[6,2e-7]].forEach(function(o){ var d=PC.derivative(x,y,1,o[0]); out.push(T('dY/dX of sin, '+o[0]+(o[0]===2?'nd':'th')+' order, '+u[1]+' grid (max error)',0,maxErr(d,function(k){return cos(x[k]);}),o[1]*(u[0]?4:1))); });
      var d2=PC.derivative(x,y,2,4); out.push(T('d²Y/dX² of sin, 4th order, '+u[1]+' grid (max error)',0,maxErr(d2,function(k){return -sin(x[k]);}),u[0]?4e-3:2e-4)); });
    (function(){ var e=function(n){ var xs=grid(0,2,n),ys=xs.map(sin),d=PC.derivative(xs,ys,1,4); return maxErr(d,function(k){return cos(xs[k]);},4,4); }; var p=Math.log(e(41)/e(81))/Math.LN2; out.push(T('observed convergence order of the 4th-order derivative (halve h)',4,p,0.7,'interior points')); })();
    /* integration */
    [[false,'uniform'],[true,'uneven']].forEach(function(u){ x=grid(0,pi,25,u[0]); y=x.map(sin); [['cumCubic','cubic',1e-5],['cumSimpson','Simpson',3e-4],['cumTrapezoid','trapezoid',3e-3]].forEach(function(m){ var c=PC[m[0]](x,y); out.push(T('∫₀^π sin x dx, '+m[1]+', '+u[1]+' grid',2,c[c.length-1],m[2]*(u[0]?3:1))); }); });
    if(PC.quad){ var q=PC.quad(function(t){return Math.exp(-t*t);},0,Infinity); out.push(T('∫₀^∞ e^(−x²) dx (improper)',Math.sqrt(pi)/2,q.value,1e-9)); q=PC.quad(function(t){return 1/(1+t*t);},-Infinity,Infinity); out.push(T('∫ 1/(1+x²) over (−∞,∞)',pi,q.value,1e-9));
      q=PC.quad(function(t){return Math.log(t);},0,1); out.push(T('∫₀¹ ln x dx (endpoint singularity)',-1,q.value,1e-6)); q=PC.quad(function(t){return Math.sin(1/t);},0.05,1); out.push(T('∫ sin(1/x) on [0.05, 1] (oscillatory)',0.5043,q.value,2e-3,'reference to 4 digits')); }
    /* interpolation */
    x=grid(0,3,16); y=x.map(sin); var xq=grid(0.1,2.9,60); [['spline',2e-4],['pchip',4e-3],['akima',4e-3]].forEach(function(m){ var v=PC.interpolate(x,y,xq,{method:m[0]}); out.push(T('interpolate sin, '+m[0]+' (max error, 16 points)',0,maxErr(v,function(k){return sin(xq[k]);}),m[1])); });
    /* symbolic */
    try{ var s1='x^3*sin(x)+exp(-x^2)',f1=PE.compileAst(PE.diff(s1,'x',1),{}),xv=0.7; out.push(T('symbolic d/dx of x³·sin x + e^(−x²) at x = 0.7',3*xv*xv*sin(xv)+Math.pow(xv,3)*cos(xv)-2*xv*Math.exp(-xv*xv),f1(xv),1e-12));
      var s2='ln(1+x^2)',f2=PE.compileAst(PE.diff(s2,'x',2),{}),x2=1.3; out.push(T('symbolic d²/dx² of ln(1+x²) at x = 1.3',2*(1-x2*x2)/Math.pow(1+x2*x2,2),f2(x2),1e-12));
      var s3='atan(x)/sqrt(1+x)',f3=PE.compileAst(PE.diff(s3,'x',1),{}),f0=PE.compileAst(PE.parse(s3),{}),x3=2.1,h=1e-5; out.push(T('symbolic vs central difference of atan(x)/√(1+x)',(f0(x3+h)-f0(x3-h))/(2*h),f3(x3),1e-8)); }catch(e){ out.push({name:'symbolic derivative engine',exact:0,got:NaN,err:NaN,tol:0,ok:false,note:e.message}); }
    /* transforms */
    if(TR){ var G=function(t){return Math.exp(-t*t/2);},r=TR.formulaTransform(G,-12,12,[0,1.5]); out.push(T('Fourier of e^(−t²/2) at ω = 1.5',Math.sqrt(2*pi)*Math.exp(-1.125),r.v[0],1e-10)); r=TR.formulaTransform(function(t){return Math.exp(-t);},0,40,[2,0]); out.push(T('Laplace of e^(−t) at s = 2',1/3,r.v[0],1e-10));
      x=grid(-8,8,161); y=x.map(G); var m=PC.slopesFor(x,y,'spline'),dt=TR.dataTransform(x,y,m,[0,1.0]); out.push(T('Fourier of sampled Gaussian (h = 0.1, spline) at ω = 1',Math.sqrt(2*pi)*Math.exp(-0.5),dt[0],2e-6));
      var ast=PE.parse('1/(x^2+1)'),Fc=function(z){return TR.cev(ast,{},z);}; out.push(T('inverse Laplace (Talbot) of 1/(s²+1) at t = 2',sin(2),TR.talbot(Fc,2,32),1e-9)); }
    /* ODE */
    if(OD&&OD.run){ try{ var o=OD.run({eq:'dy/dt = -y',ic:'y = 1',t0:0,t1:5,N:10,method:'dp45',rtol:1e-10,atol:1e-13,sub:1,maxSteps:200000,ev:'',inv:'',check:false}),Y=o.r.Y[o.r.Y.length-1][0]; out.push(T('ODE y′ = −y, y(5) vs e^(−5) (adaptive RK45)',Math.exp(-5),Y,1e-9));
        o=OD.run({eq:"y'' = -y",ic:"y = 0\ny' = 1",t0:0,t1:20,N:20,method:'dp45',rtol:1e-10,atol:1e-13,sub:1,maxSteps:400000,ev:'',inv:'',check:false}); out.push(T("ODE y″ = −y, y(20) vs sin 20",sin(20),o.r.Y[o.r.Y.length-1][0],1e-7)); }catch(e){ out.push({name:'ODE solver',exact:0,got:NaN,err:NaN,tol:0,ok:false,note:e.message}); } }
    /* FFT, statistics, zeros */
    if(CV&&CV.fft){ var N=64,re=new Float64Array(N),im=new Float64Array(N),k; for(k=0;k<N;k++) re[k]=cos(2*pi*3*k/N); CV.fft(re,im,false); out.push(T('FFT of cos(2π·3n/64): |X[3]| = N/2',32,Math.hypot(re[3],im[3]),1e-10)); CV.fft(re,im,true); var sc0=re[0]||1; out.push(T('FFT → inverse FFT round trip (max error, normalised)',0,maxErr(Array.prototype.slice.call(re),function(q){return cos(2*pi*3*q/N)*sc0;})/Math.abs(sc0),1e-12)); }
    if(DS){ var st=DS.stats([1,2,3,4,5,6,7,8],[2,4,4,4,5,5,7,9]); out.push(T('sample SD of [2,4,4,4,5,5,7,9]',Math.sqrt(32/7),st.sd,1e-12)); out.push(T('Student t, 95% two-sided, 10 df',2.2281,DS.tq(10),1e-4)); out.push(T('Student t, 95% two-sided, 60 df',2.0003,DS.tq(60),2e-4));
      x=grid(0,10,201); y=x.map(sin); var z=DS.zeros(x,y); out.push(T('zero crossings of sin on [0, 10] (count)',4,z.length,0)); out.push(T('second zero of sin = π',pi,z[1],1e-6)); }
    /* group tests and models; exact values from an independent statistics library */
    var M=window.PS_ADV; if(M){ var a=[4.1,5.2,6.3,5.8,4.9,6.1],b=[6.2,7.9,7.1,8.4,6.6,7.7],c=[5,9.8,3.1,8.8,2.2,10.4],G=[a,b,c],rows=a.map(function(v,i){return [v,b[i],c[i]];});
      out.push(T('Welch ANOVA F',7.436911210293938,M.welchAnova(G).F,1e-9)); out.push(T('Welch ANOVA p',0.01230998512624618,M.welchAnova(G).p,1e-7)); out.push(T('Kruskal–Wallis H',3.824561403508767,M.kruskal(G).H,1e-9)); out.push(T('Friedman χ²',13/3,M.friedman(rows).Q,1e-9)); if(window.psExact) out.push(T('Mann–Whitney exact p',2/462,psExact.mwu(1,6,6),1e-9));
      var L=[],su=[],gr=[],u=[-3,-1,0,1,3,5]; u.forEach(function(q,i){ [0,1,2.5].forEach(function(e,k){ L.push(10+q+e+0.4*sin(7*i+3*k)); su.push('s'+i); gr.push('g'+k); }); }); var wide=u.map(function(_,i){return L.slice(3*i,3*i+3);}); if(window.PS_BIOSTAT_PRO){ var lm=M.lmm(L,su,{name:'g',v:gr},[],false).terms[0]; out.push(T('mixed model F = repeated-measures ANOVA F (balanced data)',PS_BIOSTAT_PRO.rmAnovaPro(wide,['a','b','c']).F,lm.F,1e-3*lm.F)); }
      var xs=grid(0,9,10),ln=xs.map(function(v,i){return 2+3*v+(i===4?50:0.01*(i%2?1:-1));}); out.push(T('robust slope with one gross outlier (true 3)',3,M.robust(xs.map(function(v){return [1,v];}),ln,'bisquare').b[1],5e-3)); }
    return out; }
  function table(res){ var pass=res.filter(function(r){return r.ok;}).length;
    return '<div style="font:bold 13px Arial;margin-bottom:4px;color:'+(pass===res.length?'#176b2c':'#b00020')+'">'+pass+' / '+res.length+' checks passed</div><div style="max-height:250px;overflow:auto"><table style="border-collapse:collapse;font:11px Consolas,monospace;width:100%"><tr style="background:#e8eef6"><th style="text-align:left">Test</th><th>exact</th><th>result</th><th>|error|</th><th>tol</th><th></th></tr>'+
      res.map(function(r){ return '<tr style="border-top:1px solid #ddd"><td>'+esc(r.name)+(r.note?' <i style="color:#777">('+esc(r.note)+')</i>':'')+'</td><td style="text-align:right">'+g(r.exact)+'</td><td style="text-align:right">'+g(r.got)+'</td><td style="text-align:right">'+g(r.err)+'</td><td style="text-align:right">'+g(r.tol)+'</td><td style="font-weight:bold;color:'+(r.ok?'#176b2c':'#b00020')+'">'+(r.ok?'PASS':'FAIL')+'</td></tr>'; }).join('')+'</table></div>'; }
  function myCurve(yi,xi){ var P=B&&B.prep?B.prep(yi,xi):null; if(!P||P.x.length<12) return '<span style="color:#b00020">Need at least 12 numeric points with distinct X.</span>'; var x=P.x,v=P.v,n=x.length,i;
    var ct=PC.cumTrapezoid(x,v),cs=PC.cumSimpson(x,v),cc=PC.cumCubic(x,v),A=[ct[n-1],cs[n-1],cc[n-1]],sp=Math.max.apply(null,A)-Math.min.apply(null,A),sc=Math.abs(cc[n-1])||1;
    var d2=PC.derivative(x,v,1,2),d4=PC.derivative(x,v,1,4),d6=PC.derivative(x,v,1,6),rng=window.PSMaxAbs(d4)||1,s24=0,s46=0; for(i=0;i<n;i++){ s24=Math.max(s24,Math.abs(d2[i]-d4[i])); s46=Math.max(s46,Math.abs(d4[i]-d6[i])); }
    var xe=[],ve=[]; for(i=0;i<n;i+=2){ xe.push(x[i]); ve.push(v[i]); } var dc=PC.derivative(xe,ve,1,4),dr=0,k=0; for(i=0;i<n;i+=2,k++) dr=Math.max(dr,Math.abs(dc[k]-d4[i])); var a2=PC.cumCubic(xe,ve),richA=Math.abs(a2[a2.length-1]-cc[n-1])/15;
    var rows=[['Area: trapezoid / Simpson / cubic',g(A[0])+' / '+g(A[1])+' / '+g(A[2])],['Spread between the three rules',g(sp)+'  ('+g(100*sp/sc)+'% of area)'],['Richardson area error estimate (half sampling)',g(richA)+'  ('+g(100*richA/sc)+'%)'],
      ['max |dY/dX(2nd) − dY/dX(4th)|',g(s24)+'  ('+g(100*s24/rng)+'% of max slope)'],['max |dY/dX(4th) − dY/dX(6th)|',g(s46)+'  ('+g(100*s46/rng)+'% of max slope)'],['dY/dX half-sampling disagreement (coarse grid error)',g(dr)+'  ('+g(100*dr/rng)+'%)']];
    var verdict=s46/rng<0.01&&richA/sc<1e-3?'<b style="color:#176b2c">Well resolved</b>: derivative orders agree to <1% and the area is stable under half sampling.':'<b style="color:#b36b00">Under-resolved or noisy</b>: orders disagree or the area changes when points are dropped — sample more densely, or smooth before differentiating.';
    return '<table style="font:11px Consolas,monospace;border-collapse:collapse">'+rows.map(function(r){return '<tr><td style="padding-right:10px">'+esc(r[0])+'</td><td><b>'+esc(r[1])+'</b></td></tr>';}).join('')+'</table><div style="margin-top:4px;font-size:12px">'+verdict+'</div>'; }
  function open(){ var res=tests(),yi=Math.max(0,H2.cur()),xi=H2.xcol(yi);
    showPrompt('Accuracy self-test',table(res)+'<div style="margin-top:8px;border-top:1px solid #bbb;padding-top:6px"><b>Check my curve</b> &nbsp;<label>Y <select class="num" id="stY">'+H2.opts(yi)+'</select></label> <label>X <select class="num" id="stX">'+H2.opts(xi,true)+'</select></label> <button class="btn" id="stGo">Check</button><div id="stOut" style="margin-top:5px"></div></div>'+
      '<div style="margin-top:6px"><button class="btn" id="stSh">Write results to a worksheet</button></div>',function(){});
    setTimeout(function(){ var go=$('stGo'); if(go) go.onclick=function(){ $('stOut').innerHTML=myCurve(+$('stY').value,+$('stX').value); };
      var sh=$('stSh'); if(sh) sh.onclick=function(){ addSheet(); var s=sheets[activeSheetIdx]; s.name='Self-test'; columns.length=0; numRows=res.length; [['Test',function(r){return r.name;}],['Exact',function(r){return g(r.exact);}],['Result',function(r){return g(r.got);}],['|Error|',function(r){return g(r.err);}],['Tolerance',function(r){return g(r.tol);}],['Status',function(r){return r.ok?'PASS':'FAIL';}]].forEach(function(c,j){ columns.push({name:colLetter(j),longName:c[0],type:'Y',values:res.map(c[1])}); }); s.columns=columns; s.numRows=numRows; renderSheet(); renderSheetTabs(); scheduleAutosave(); setStatus('Self-test results written to sheet "Self-test".'); }; },30);
    var bad=res.filter(function(r){return !r.ok;}).length; setStatus('Self-test: '+(res.length-bad)+' / '+res.length+' checks passed'+(bad?' — '+bad+' FAILED, see the table.':'.')); }
  window.PSSelfTest={tests:tests,run:open,myCurve:myCurve};
  R.add('Accuracy self-test (exact-answer checks of every numerical engine)…',open,true);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',243,'Step 19/20 — Accuracy self-test: ~40 exact-answer checks (derivatives of 3 orders on uniform / uneven grids with observed convergence order, integration rules, improper & singular quadrature, interpolation, symbolic derivatives, Fourier / Laplace / inverse Laplace, ODE, FFT, statistics, zeros) with PASS / FAIL, plus a self-consistency check of your own curve'); }catch(e){}
})();
;
/* ===== PlotStudio step 35 (plan 20/20): final audit, speed and polish of the calculus / analysis suite (steps 16–19) =====
   • FIXED O(n²) hot spot: the robust-noise estimate recomputed a median inside a loop (7 s at 5 000 points → milliseconds at 400 000); used by Derived statistics, Batch analysis and Analysis report
   • FIXED stack-overflow risk: Math.max.apply(null, hugeArray) in the report and self-check replaced by a loop (PSMaxAbs), matching the large-data safety of step 184
   • All new dialogs are registered once in the Analysis menu; every callback is try/catch-guarded and reports problems in the status bar ===== */
(function(){
  window.PSMaxAbs=function(a){ var m=0,i,v; for(i=0;i<a.length;i++){ v=a[i]; if(v===v&&isFinite(v)){ v=v<0?-v:v; if(v>m) m=v; } } return m; };
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',244,'Step 20/20 — Final audit: removed an O(n²) median-in-a-loop (noise estimate, 7 s → ms at 5 000+ points), replaced large-array Math.max.apply calls with safe loops, re-verified 38 exact-answer checks, analysis dialogs and large-data timings (400 000 points)'); }catch(e){}
})();
;
try{if(window.PSX&&PSX.bump)PSX.bump('v136',245,'Install: new Windows .exe setup, Linux .deb package and single-file Linux .sh installer (plus the existing Windows .bat/.zip and macOS .app + .command); fixed the app version tag so installers recognise this build as newer, and the macOS builder now really asks for the file when the page is opened from disk');}catch(e){}
;
try{if(window.PSX&&PSX.bump)PSX.bump('v136',246,'Install: added a Windows .exe (32-bit) setup next to the 64-bit one - runs on 32-bit and 64-bit Windows, same upgrade-in-place, shortcuts and Installed-apps entry; 32-bit Windows is auto-detected and highlighted');}catch(e){}
