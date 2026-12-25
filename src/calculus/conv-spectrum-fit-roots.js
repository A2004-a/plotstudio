/* ===== PlotStudio step 26 (plan 11/20): Convolution Pro — FFT convolution with a kernel library (Gaussian, Lorentzian, pseudo-Voigt, one-sided exponential, box, triangle,
   formula k(x), worksheet column), four edge modes, non-uniform X resampled with PCHIP; deconvolution by automatic Wiener, constant-K Wiener/Tikhonov,
   curvature-regularised Tikhonov, Richardson–Lucy (non-negative); re-convolution residual check; normalised cross-/auto-correlation with lag in X units,
   parabolic peak lag and ±1.96/√n bounds ===== */
(function(){
  var H2=window._psHelpers,PE=window.PSExpr,B=window.PSBaseline,R=window._psAnalysis; if(!H2||!B||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return '–'; var a=Math.abs(v); return (a>=1e7||(a<1e-4&&a>0))?v.toExponential(5):String(+v.toPrecision(8)); };
  /* ---------- FFT (radix-2, in place) ---------- */
  var tabs={}; function twid(n){ if(tabs[n]) return tabs[n]; var c=new Float64Array(n/2),s=new Float64Array(n/2); for(var k=0;k<n/2;k++){ c[k]=Math.cos(2*Math.PI*k/n); s[k]=Math.sin(2*Math.PI*k/n); } return tabs[n]={c:c,s:s}; }
  function fft(re,im,inv){ var n=re.length,i,j=0,t,len,k; for(i=0;i<n-1;i++){ if(i<j){ t=re[i];re[i]=re[j];re[j]=t; t=im[i];im[i]=im[j];im[j]=t; } var m=n>>1; while(m>=1&&j&m){ j^=m; m>>=1; } j|=m; }
    var W=twid(n),sg=inv?1:-1; for(len=2;len<=n;len<<=1){ var half=len>>1,step=n/len; for(i=0;i<n;i+=len) for(k=0;k<half;k++){ var wr=W.c[k*step],wi=sg*W.s[k*step],a=i+k,b=a+half,xr=re[b]*wr-im[b]*wi,xi=re[b]*wi+im[b]*wr; re[b]=re[a]-xr; im[b]=im[a]-xi; re[a]+=xr; im[a]+=xi; } }
    if(inv) for(i=0;i<n;i++){ re[i]/=n; im[i]/=n; } }
  function pow2(n){ var m=1; while(m<n) m<<=1; return m; }
  /* ---------- kernels ---------- */
  function buildKernel(o,dx,n){ var t=o.kernel,f1=o.f1,f2=o.f2,hw,v=[],j,c,x;
    var cap=function(h){ return Math.max(1,Math.min(h,Math.floor((n-1)/2))); };
    if(t==='gauss'||t==='lorentz'||t==='voigt'){ var fw=t==='voigt'?Math.max(f1,f2):f1; if(!(f1>0)) throw new Error('Width must be positive.'); if(f1<1.5*dx&&t!=='voigt') throw new Error('Kernel FWHM ('+fm(f1)+') must be at least 1.5 × the X spacing ('+fm(dx)+').');
      hw=cap(Math.ceil((t==='gauss'?3.2:t==='lorentz'?15:10)*fw/dx)); c=hw;
      var tc=function(fG,fL){ var f=Math.pow(Math.pow(fG,5)+2.69269*Math.pow(fG,4)*fL+2.42843*Math.pow(fG,3)*fL*fL+4.47163*fG*fG*Math.pow(fL,3)+0.07842*fG*Math.pow(fL,4)+Math.pow(fL,5),.2),q=fL/f,eta=1.36603*q-0.47719*q*q+0.11116*q*q*q; return {f:f,eta:eta}; };
      var vp=t==='voigt'?tc(f1,f2):null;
      for(j=-hw;j<=hw;j++){ x=j*dx; if(t==='gauss'){ var sg=f1/2.35482; v.push(Math.exp(-0.5*x*x/(sg*sg))); } else if(t==='lorentz'){ var g=f1/2; v.push(1/(1+x*x/(g*g))); } else { var sg2=vp.f/2.35482,g2=vp.f/2; v.push(vp.eta/(1+x*x/(g2*g2))+(1-vp.eta)*Math.exp(-0.5*x*x/(sg2*sg2))); } } }
    else if(t==='exp'){ if(!(f1>0)) throw new Error('τ must be positive.'); hw=cap(Math.ceil(10*f1/dx)); c=0; for(j=0;j<=hw;j++) v.push(Math.exp(-j*dx/f1)); }
    else if(t==='box'||t==='tri'){ var m=Math.max(1,Math.round(f1/dx)); if(!(f1>0)) throw new Error('Width must be positive.'); m=Math.min(m,n-1); if(t==='box'){ for(j=0;j<m;j++) v.push(1); c=Math.floor(m/2); } else { hw=Math.max(1,Math.round(f1/2/dx)); c=hw; for(j=-hw;j<=hw;j++) v.push(1-Math.abs(j)/(hw+1)); } }
    else if(t==='formula'){ if(!PE) throw new Error('Formula engine missing.'); var fn=PE.compile(o.formula,{}); hw=cap(Math.ceil(f1/dx)); c=hw; for(j=-hw;j<=hw;j++){ var q2=fn(j*dx); if(!isFinite(q2)) throw new Error('k(x) is not finite at x = '+fm(j*dx)); v.push(q2); } }
    else if(t==='column'){ if(!o.kcol||o.kcol.length<3) throw new Error('Kernel column needs at least 3 numbers.'); v=o.kcol.slice(); if(v.length>n/2) throw new Error('Kernel column is longer than half the data.'); var mx=0; for(j=1;j<v.length;j++) if(v[j]>v[mx]) mx=j; c=mx; }
    var s=0; for(j=0;j<v.length;j++) s+=v[j]; if(o.normalize&&Math.abs(s)>1e-300) v=v.map(function(q){return q/s;}); return {v:v,c:c}; }
  /* ---------- padding + circular transforms ---------- */
  function padded(y,pad,mode,M){ var n=y.length,a=new Float64Array(M),i; for(i=0;i<n;i++) a[pad+i]=y[i];
    for(i=1;i<=pad;i++){ var l,r; if(mode==='zero'){ l=0;r=0; } else if(mode==='edge'){ l=y[0];r=y[n-1]; } else if(mode==='periodic'){ l=y[((n-i)%n+n)%n]; r=y[(i-1)%n]; } else { l=y[Math.min(n-1,i)]; r=y[Math.max(0,n-1-i)]; }
      a[pad-i]=l; a[pad+n-1+i]=r; } return a; }
  function kernelSpectrum(K,M){ var re=new Float64Array(M),im=new Float64Array(M),j; for(j=0;j<K.v.length;j++){ var idx=((j-K.c)%M+M)%M; re[idx]+=K.v[j]; } fft(re,im,false); return {re:re,im:im}; }
  function convolveU(y,K,mode){ var n=y.length,pad=Math.max(K.c,K.v.length-1-K.c)+2,M=pow2(n+2*pad),a=padded(y,pad,mode,M),im=new Float64Array(M),Hs=kernelSpectrum(K,M),i; fft(a,im,false);
    for(i=0;i<M;i++){ var r=a[i]*Hs.re[i]-im[i]*Hs.im[i]; im[i]=a[i]*Hs.im[i]+im[i]*Hs.re[i]; a[i]=r; } fft(a,im,true); var out=new Array(n); for(i=0;i<n;i++) out[i]=a[pad+i]; return out; }
  function deconvU(y,K,o){ var n=y.length,pad=Math.max(K.c,K.v.length-1-K.c)*2+8,M=pow2(n+2*pad),i,mn=Infinity; pad=Math.min(pad,Math.floor((M-n)/2));
    if(o.method==='rl'){ for(i=0;i<n;i++) mn=Math.min(mn,y[i]); var yp=y.map(function(v){return v-mn+1e-9*(1+Math.abs(mn));}), u=yp.slice(), Kt={v:K.v.slice().reverse(),c:K.v.length-1-K.c}, it,ch=1;
      for(it=0;it<o.iter&&ch>1e-9;it++){ var cv=convolveU(u,K,'edge'),rat=yp.map(function(v,k){return v/Math.max(cv[k],1e-300);}), corr=convolveU(rat,Kt,'edge'); ch=0; var nrm=0; for(i=0;i<n;i++){ var nu=u[i]*corr[i]; ch+=Math.abs(nu-u[i]); nrm+=Math.abs(u[i]); u[i]=nu; } ch/=(nrm||1); }
      return {x:u.map(function(v){return v+mn;}),info:'Richardson–Lucy, '+it+' iterations'}; }
    var a=padded(y,pad,'mirror',M),im=new Float64Array(M),Hs=kernelSpectrum(K,M); fft(a,im,false); var info='';
    var Pn=0,cnt=0; for(i=Math.floor(M*0.375);i<Math.floor(M*0.5);i++){ Pn+=a[i]*a[i]+im[i]*im[i]; cnt++; } Pn/=(cnt||1); if(o.method==='wiener') info='automatic Wiener, spectral-subtraction gain (noise power '+fm(Pn/M)+' per bin)';
    for(i=0;i<M;i++){ var hr=Hs.re[i],hi=Hs.im[i],h2=hr*hr+hi*hi,d,yr=a[i],yi=im[i],y2=yr*yr+yi*yi;
      if(o.method==='wiener'){ var wv=Math.max(0,1-Pn/(y2||1e-300)); d=h2/(wv||1e-12); } else if(o.method==='const'){ d=h2+Math.pow(10,o.logK); } else { var w=2-2*Math.cos(2*Math.PI*i/M); d=h2+Math.pow(10,o.logK)*w*w; }
      a[i]=(yr*hr+yi*hi)/d; im[i]=(yi*hr-yr*hi)/d; }
    if(o.method==='const') info='Wiener/Tikhonov, K = 10^'+o.logK; if(o.method==='tik') info='Tikhonov (curvature), λ = 10^'+o.logK;
    fft(a,im,true); var out=new Array(n); for(i=0;i<n;i++) out[i]=a[pad+i]; return {x:out,info:info}; }
  /* ---------- grid handling ---------- */
  function uniform(x){ var n=x.length,d=(x[n-1]-x[0])/(n-1),mx=0; for(var i=1;i<n;i++) mx=Math.max(mx,Math.abs(x[i]-x[i-1]-d)); return mx<=1e-3*Math.abs(d); }
  function toGrid(x,y){ var n=x.length; if(uniform(x)) return {x:x,y:y,dx:(x[n-1]-x[0])/(n-1),res:false}; var f=B.pchip(x,y),xu=[],yu=[]; for(var i=0;i<n;i++){ var t=x[0]+(x[n-1]-x[0])*i/(n-1); xu.push(t); yu.push(f(t)); } return {x:xu,y:yu,dx:(x[n-1]-x[0])/(n-1),res:true}; }
  function fromGrid(g,x,out){ if(!g.res) return out; var f=B.pchip(g.x,out); return x.map(function(t){return f(Math.min(Math.max(t,g.x[0]),g.x[g.x.length-1]));}); }
  function rms(a){ var s=0; for(var i=0;i<a.length;i++) s+=a[i]*a[i]; return Math.sqrt(s/a.length); }
  function convolve(x,y,o){ var g=toGrid(x,y),K=buildKernel(o,g.dx,x.length),out=convolveU(g.y,K,o.edge); return {y:fromGrid(g,x,out),K:K,dx:g.dx,resampled:g.res}; }
  function deconvolve(x,y,o){ var g=toGrid(x,y),K=buildKernel(Object.assign({},o,{normalize:true}),g.dx,x.length),r=deconvU(g.y,K,o),back=convolveU(r.x,K,'edge'),res=g.y.map(function(v,i){return v-back[i];});
    return {y:fromGrid(g,x,r.x),info:r.info,resid:rms(res)/(rms(g.y)||1),residAbs:rms(res),K:K,dx:g.dx,resampled:g.res}; }
  function xcorr(x,a,b,unbiased){ var g1=toGrid(x,a),g2=toGrid(x,b),n=x.length,i,ma=0,mb=0; for(i=0;i<n;i++){ ma+=g1.y[i]; mb+=g2.y[i]; } ma/=n; mb/=n; var sa=0,sb=0; for(i=0;i<n;i++){ sa+=Math.pow(g1.y[i]-ma,2); sb+=Math.pow(g2.y[i]-mb,2); } sa=Math.sqrt(sa/n); sb=Math.sqrt(sb/n); if(!(sa>0&&sb>0)) throw new Error('A column is constant — correlation is undefined.');
    var M=pow2(2*n),ar=new Float64Array(M),ai=new Float64Array(M),br=new Float64Array(M),bi=new Float64Array(M); for(i=0;i<n;i++){ ar[i]=g1.y[i]-ma; br[i]=g2.y[i]-mb; } fft(ar,ai,false); fft(br,bi,false);
    for(i=0;i<M;i++){ var r=ar[i]*br[i]+ai[i]*bi[i], q=ar[i]*bi[i]-ai[i]*br[i]; ar[i]=r; ai[i]=-q; } /* conj(A)*B then inverse gives sum a(t) b(t+L) */
    for(i=0;i<M;i++){ ai[i]=-ai[i]; } fft(ar,ai,true); var maxLag=Math.floor(n/2),lags=[],r2=[]; /* index L>=0 holds lag L, M-L holds -L */
    for(var L=-maxLag;L<=maxLag;L++){ var v=ar[(L+M)%M]/(unbiased?(n-Math.abs(L)):n)/(sa*sb); lags.push(L*g1.dx); r2.push(v); }
    var k=0; for(i=1;i<r2.length;i++) if(Math.abs(r2[i])>Math.abs(r2[k])) k=i; var pk=lags[k],pr=r2[k]; if(k>0&&k<r2.length-1){ var d1=r2[k]-r2[k-1],d2=r2[k+1]-r2[k],den=(d2-d1); if(den!==0){ var sh=-(d1+d2)/2/den; if(Math.abs(sh)<1){ pk=lags[k]+sh*g1.dx; pr=r2[k]-0.125*Math.pow(d1+d2,2)/den; } } }
    return {lag:lags,r:r2,peakLag:pk,peakR:pr,bound:1.96/Math.sqrt(n),n:n}; }
  window.PSConvPro={convolve:convolve,deconvolve:deconvolve,xcorr:xcorr,fft:fft};
  /* ---------- dialog ---------- */
  var last={op:'conv',kernel:'gauss',f1:'',f2:'',formula:'exp(-x^2/2)',edge:'edge',method:'wiener',logK:'-3',iter:'200',unb:false,w:true};
  function colData(xi,yi){ var p=H2.xy(yi,xi); if(p.x.length<16) throw new Error('Need at least 16 numeric points.'); var idx=p.x.map(function(_,i){return i;}).sort(function(a,b){return p.x[a]-p.x[b];}); return {x:idx.map(function(i){return p.x[i];}),y:idx.map(function(i){return p.y[i];}),rows:idx.map(function(i){return p.rows[i];})}; }
  function open(){
    var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),g=function(k){return last[k];}, inp=function(id,v,w){return '<input class="num" id="'+id+'" style="width:'+(w||55)+'px" value="'+esc(v)+'">';}, row='display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:4px 0';
    var xs=[]; try{ if(xi0>=0) columns[xi0].values.forEach(function(v){ v=parseFloat(v); if(isFinite(v)) xs.push(v); }); }catch(e){} var span=xs.length>1?(Math.max.apply(null,xs)-Math.min.apply(null,xs)):100, def=g('f1')!==''?g('f1'):String(+(span/50).toPrecision(3));
    showPrompt('Convolution / Deconvolution / Correlation',
      '<div style="'+row+'"><label>Operation <select class="num" id="cvO"><option value="conv">Convolve with a kernel</option><option value="deconv">Deconvolve (remove a kernel)</option><option value="xc">Cross- / auto-correlation</option></select></label></div>'+
      '<div style="'+row+'"><label>X <select class="num" id="cvX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y <select class="num" id="cvY">'+H2.opts(yi0)+'</select></label><label id="cvY2L">Y2 <select class="num" id="cvY2">'+H2.opts(yi0)+'</select></label></div>'+
      '<div id="cvK"><div style="'+row+'"><label>Kernel <select class="num" id="cvKt"><option value="gauss">Gaussian (FWHM)</option><option value="lorentz">Lorentzian (FWHM)</option><option value="voigt">pseudo-Voigt (FWHM Gauss, FWHM Lorentz)</option><option value="exp">one-sided exponential (τ)</option><option value="box">box (width)</option><option value="tri">triangle (width)</option><option value="formula">formula k(x)</option><option value="column">worksheet column</option></select></label></div>'+
      '<div style="'+row+'"><label>width / FWHM / τ '+inp('cvF1',def,70)+'</label><label>2nd width '+inp('cvF2',g('f2'),60)+'</label><label>kernel column <select class="num" id="cvKc">'+H2.opts(Math.min(columns.length-1,Math.max(0,yi0)))+'</select></label></div>'+
      '<label>k(x) = '+inp('cvFo',g('formula'),170)+' <span style="font-size:11px;color:#555">(half-width = first width field, X units)</span></label>'+
      '<div style="'+row+'"><label>Edges <select class="num" id="cvE"><option value="edge">repeat edge value</option><option value="mirror">mirror</option><option value="zero">zeros</option><option value="periodic">periodic</option></select></label></div></div>'+
      '<div id="cvD" style="display:none"><div style="'+row+'"><label>Method <select class="num" id="cvM"><option value="wiener">Wiener — automatic noise</option><option value="const">Wiener / Tikhonov — constant K</option><option value="tik">Tikhonov — curvature (smooth result)</option><option value="rl">Richardson–Lucy (non-negative)</option></select></label><label>log10 K or λ '+inp('cvLK',g('logK'),45)+'</label><label>RL iterations '+inp('cvIt',g('iter'),45)+'</label></div></div>'+
      '<div id="cvC" style="display:none"><label><input type="checkbox" id="cvU"'+(g('unb')?' checked':'')+'> unbiased estimate (divide by n−|lag|)</label></div>'+
      '<div style="'+row+'"><label><input type="checkbox" id="cvW"'+(g('w')?' checked':'')+'> write result to the worksheet</label></div>',
      function(){ try{ var op=$('cvO').value,xi=+$('cvX').value,yi=+$('cvY').value,d=colData(xi,yi),o={kernel:$('cvKt').value,f1:parseFloat($('cvF1').value),f2:parseFloat($('cvF2').value),formula:$('cvFo').value,edge:$('cvE').value,normalize:true,method:$('cvM').value,logK:parseFloat($('cvLK').value),iter:Math.max(1,Math.min(2000,Math.round(+$('cvIt').value||200)))};
          last=Object.assign({},last,{op:op,kernel:o.kernel,f1:$('cvF1').value,f2:$('cvF2').value,formula:o.formula,edge:o.edge,method:o.method,logK:$('cvLK').value,iter:$('cvIt').value,unb:$('cvU').checked,w:$('cvW').checked});
          if(o.kernel==='column'){ var kc=[]; columns[+$('cvKc').value].values.forEach(function(v){ v=parseFloat(v); if(isFinite(v)) kc.push(v); }); o.kcol=kc; }
          var outCols=[],msg,plotSeries,labels,xp;
          if(op==='conv'){ var r=convolve(d.x,d.y,o); var oc=new Array(numRows).fill(''); d.rows.forEach(function(rw,k){ oc[rw]=r.y[k]; }); outCols.push(['Conv('+columns[yi].name+')',oc]); msg='Convolved with '+o.kernel+' kernel ('+r.K.v.length+' points'+(r.resampled?', X resampled evenly':'')+').'; plotSeries=[d.y,r.y]; labels=['data','convolved']; xp=d.x; }
          else if(op==='deconv'){ var q=deconvolve(d.x,d.y,o),oc2=new Array(numRows).fill(''); d.rows.forEach(function(rw,k){ oc2[rw]=q.y[k]; }); outCols.push(['Deconv('+columns[yi].name+')',oc2]); msg='Deconvolved: '+q.info+'. Re-convolution residual '+fm(100*q.resid)+' % of signal RMS.'; plotSeries=[d.y,q.y]; labels=['data','deconvolved']; xp=d.x; }
          else{ var y2=+$('cvY2').value,d2=colData(xi,y2),set={},xa=[],a=[],b=[],map={}; d2.rows.forEach(function(rw,k){ map[rw]=d2.y[k]; }); d.rows.forEach(function(rw,k){ if(map[rw]!==undefined){ xa.push(d.x[k]); a.push(d.y[k]); b.push(map[rw]); } }); if(xa.length<16) throw new Error('The two columns need at least 16 shared numeric rows.');
            var c=xcorr(xa,a,b,$('cvU').checked); outCols.push(['Lag',c.lag,'X'],['Correlation',c.r]); msg=(y2===yi?'Autocorrelation':'Cross-correlation')+': peak |r| = '+fm(Math.abs(c.peakR))+' at lag '+fm(c.peakLag)+' (positive lag: '+columns[y2].name+' is delayed relative to '+columns[yi].name+'); white-noise 95% bound ±'+fm(c.bound)+'.'; plotSeries=[c.r]; labels=['r(lag)']; xp=c.lag; }
          if($('cvW').checked) H2.addCols(outCols);
          setTimeout(function(){ showPrompt('Result','<canvas id="cvCv" width="340" height="210" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas><div style="font:12px Consolas,monospace;margin-top:4px">'+esc(msg)+'</div>',function(){});
            setTimeout(function(){ var cv=$('cvCv'); if(cv&&cv.getContext&&window.PSPlotLines) window.PSPlotLines(cv,xp,plotSeries.length===1?[plotSeries[0],plotSeries[0],plotSeries[0]]:[plotSeries[0],plotSeries[1],plotSeries[1]],plotSeries.length===1?[labels[0],'','']:[labels[0],labels[1],'']); },20); },0);
          setStatus(msg); }
        catch(e){ setStatus('Convolution: '+e.message); } });
    setTimeout(function(){ if(!$('cvO')) return; $('cvO').value=last.op; $('cvKt').value=last.kernel; $('cvE').value=last.edge; $('cvM').value=last.method; var t=function(){ var o=$('cvO').value; $('cvK').style.display=o==='xc'?'none':''; $('cvD').style.display=o==='deconv'?'':'none'; $('cvC').style.display=o==='xc'?'':'none'; $('cvY2L').style.display=o==='xc'?'':'none'; }; $('cvO').onchange=t; t(); },0);
  }
  R.add('Convolution, Deconvolution & Correlation (FFT)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',235,'Step 11/20 — Convolution Pro: FFT convolution with Gaussian / Lorentzian / pseudo-Voigt / exponential / box / triangle / formula / column kernels, four edge modes; deconvolution by automatic Wiener, constant-K, curvature Tikhonov and Richardson–Lucy with re-convolution check; cross- and auto-correlation with lag in X units and significance bound'); }catch(e){}
})();
;
/* ===== PlotStudio step 27 (plan 12/20): Spectrum Pro — 10 window functions with coherent gain / ENBW, uniform resampling (PCHIP) of uneven X,
   mean/linear detrend, zero padding, Welch averaging (50 % overlap), amplitude-corrected spectrum (sine of amplitude A reads A), one-sided PSD,
   phase, dB, peak table with log-parabolic frequency/amplitude interpolation, window-property report ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,CP=window.PSConvPro,R=window._psAnalysis; if(!H2||!PC||!CP||!PC.interpolate||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return '–'; var a=Math.abs(v); return (a>=1e7||(a<1e-4&&a>0))?v.toExponential(5):String(+v.toPrecision(8)); };
  function I0(x){ var s=1,t=1,k; for(k=1;k<60;k++){ t*=(x/(2*k))*(x/(2*k)); s+=t; if(t<1e-17*s) break; } return s; }
  /* periodic (DFT-even) windows — the correct form for spectral analysis */
  var WIN={rect:'Rectangular (none)',hann:'Hann',hamming:'Hamming',blackman:'Blackman',bh4:'Blackman–Harris 4-term',flat:'Flat-top (amplitude accurate)',kaiser:'Kaiser (β)',gauss:'Gaussian (σ)',tukey:'Tukey (α)',bartlett:'Bartlett (triangle)'};
  function win(type,N,p){ var w=new Float64Array(N),n,c=function(m){return Math.cos(2*Math.PI*m*n/N);};
    for(n=0;n<N;n++){ var r=2*n/N-1;
      switch(type){
        case 'hann': w[n]=0.5-0.5*c(1); break;
        case 'hamming': w[n]=0.54-0.46*c(1); break;
        case 'blackman': w[n]=0.42-0.5*c(1)+0.08*c(2); break;
        case 'bh4': w[n]=0.35875-0.48829*c(1)+0.14128*c(2)-0.01168*c(3); break;
        case 'flat': w[n]=0.21557895-0.41663158*c(1)+0.277263158*c(2)-0.083578947*c(3)+0.006947368*c(4); break;
        case 'kaiser': w[n]=I0(p*Math.sqrt(Math.max(0,1-r*r)))/I0(p); break;
        case 'gauss': w[n]=Math.exp(-0.5*Math.pow(r/p,2)); break;
        case 'bartlett': w[n]=1-Math.abs(r); break;
        case 'tukey': { var a=Math.min(1,Math.max(0,p)); w[n]=(a<=0||Math.abs(r)<=1-a)?1:0.5*(1+Math.cos(Math.PI*(Math.abs(r)-(1-a))/a)); break; }
        default: w[n]=1; } }
    return w; }
  function wprops(w){ var s1=0,s2=0,i,N=w.length; for(i=0;i<N;i++){ s1+=w[i]; s2+=w[i]*w[i]; } return {cg:s1/N,s1:s1,s2:s2,enbw:N*s2/(s1*s1)}; }
  function uniformize(x,y){ var n=x.length,dx=(x[n-1]-x[0])/(n-1),uni=true,i; for(i=1;i<n;i++) if(Math.abs((x[i]-x[i-1])-dx)>1e-6*Math.abs(dx)){ uni=false; break; }
    if(uni) return {y:y,dx:dx,resampled:false}; var xq=[]; for(i=0;i<n;i++) xq.push(x[0]+dx*i); return {y:PC.interpolate(x,y,xq,{method:'pchip',extrap:'nearest'}),dx:dx,resampled:true}; }
  function detrend(a,mode){ var n=a.length,i,out=new Float64Array(n); if(mode==='none'){ for(i=0;i<n;i++) out[i]=a[i]; return out; }
    var sx=0,sy=0,sxx=0,sxy=0; for(i=0;i<n;i++){ sx+=i; sy+=a[i]; sxx+=i*i; sxy+=i*a[i]; }
    var m=sy/n,b=0; if(mode==='linear'){ var d=n*sxx-sx*sx; b=d?(n*sxy-sx*sy)/d:0; m=(sy-b*sx)/n; }
    for(i=0;i<n;i++) out[i]=a[i]-(m+b*i); return out; }
  function pow2(n){ var m=1; while(m<n) m<<=1; return m; }
  /* core: returns frequency, amplitude, psd, phase (K=1 only) */
  function spectrum(y,dx,o){ var n=y.length,K=Math.max(1,o.segments|0),L=K===1?n:Math.floor(2*n/(K+1)),hop=K===1?0:Math.floor((n-L)/(K-1)),
      M=pow2(Math.max(L,Math.round(L*(o.pad||1)))),w=win(o.win,L,o.param),wp=wprops(w),half=M/2,acc=new Float64Array(half+1),re,im,s,i,k,ph=new Float64Array(half+1),used=0;
    for(s=0;s<K;s++){ var seg=detrend(Array.prototype.slice.call(y,s*hop,s*hop+L),o.detrend); re=new Float64Array(M); im=new Float64Array(M);
      for(i=0;i<L;i++) re[i]=seg[i]*w[i]; CP.fft(re,im,false); used++;
      for(k=0;k<=half;k++){ acc[k]+=re[k]*re[k]+im[k]*im[k]; if(K===1) ph[k]=Math.atan2(im[k],re[k])*180/Math.PI; } }
    var f=[],A=[],P=[],dB=[],df=1/(M*dx),fs=1/dx;
    for(k=0;k<=half;k++){ var p2=acc[k]/used, edge=(k===0||k===half), amp=Math.sqrt(p2)*(edge?1:2)/wp.s1;
      f.push(k*df); A.push(amp); P.push((edge?1:2)*p2/(fs*wp.s2)); dB.push(20*Math.log10(Math.max(amp,1e-300))); }
    return {f:f,A:A,P:P,dB:dB,ph:K===1?Array.prototype.slice.call(ph):null,df:df,fs:fs,L:L,M:M,K:K,wp:wp}; }
  function peaks(f,A,df,minFrac,maxN){ var amax=0,i; for(i=0;i<A.length;i++) if(A[i]>amax) amax=A[i]; var out=[];
    for(i=1;i<A.length-1;i++) if(A[i]>A[i-1]&&A[i]>=A[i+1]&&A[i]>=minFrac*amax){ var a=Math.log(Math.max(A[i-1],1e-300)),b=Math.log(Math.max(A[i],1e-300)),c=Math.log(Math.max(A[i+1],1e-300)),den=a-2*b+c,d=den<0?0.5*(a-c)/den:0;
      d=Math.max(-0.5,Math.min(0.5,d)); out.push({f:(i+d)*df,a:Math.exp(b-0.25*(a-c)*d)}); }
    out.sort(function(p,q){return q.a-p.a;}); return out.slice(0,maxN); }
  window.PSSpec={win:win,wprops:wprops,spectrum:spectrum,peaks:peaks,names:WIN};
  var last={win:'hann',param:'8',detrend:'mean',seg:'1',pad:'4',view:'amp',pk:'0.05',w:true};
  function open(){ var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),g=function(k){return last[k];},
      sel=function(id,opts,cur){ return '<select class="num" id="'+id+'">'+opts.map(function(o){return '<option value="'+o[0]+'"'+(String(o[0])===String(cur)?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select>'; },
      row='display:flex;gap:8px;flex-wrap:wrap;margin:5px 0;align-items:flex-end';
    showPrompt('Spectrum Pro — FFT amplitude, PSD, windows',
      '<div style="'+row+'"><label>X <select class="num" id="spX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y <select class="num" id="spY">'+H2.opts(yi0)+'</select></label></div>'+
      '<div style="'+row+'"><label>Window '+sel('spW',Object.keys(WIN).map(function(k){return [k,WIN[k]];}),g('win'))+'</label><label>β / σ / α <input class="num" id="spP" style="width:50px" value="'+esc(g('param'))+'"></label></div>'+
      '<div style="'+row+'"><label>Detrend '+sel('spD',[['none','none'],['mean','remove mean'],['linear','remove linear trend']],g('detrend'))+'</label><label>Welch segments <input class="num" id="spK" style="width:45px" value="'+esc(g('seg'))+'"></label><label>Zero-pad × '+sel('spZ',[[1,'1'],[2,'2'],[4,'4'],[8,'8']],g('pad'))+'</label></div>'+
      '<div style="'+row+'"><label>Plot '+sel('spV',[['amp','Amplitude'],['db','Amplitude (dB)'],['psd','PSD (units²/Hz)']],g('view'))+'</label><label>Peak threshold (× max) <input class="num" id="spT" style="width:50px" value="'+esc(g('pk'))+'"></label></div>'+
      '<div style="font-size:11px;color:#555">Welch segments = 1 uses the whole record (phase available). Uneven X is resampled with PCHIP. A sine of amplitude A reads A at its peak (coherent-gain corrected).</div>'+
      '<label><input type="checkbox" id="spWr"'+(g('w')?' checked':'')+'> write Frequency / Amplitude / dB / PSD / Phase columns</label>',
      function(){ try{ var xi=+$('spX').value,yi=+$('spY').value,p=H2.xy(yi,xi),idx=p.x.map(function(_,i){return i;}).sort(function(a,b){return p.x[a]-p.x[b];}),x=[],y=[],i;
          for(i=0;i<idx.length;i++){ var xv=p.x[idx[i]]; if(x.length&&xv===x[x.length-1]) continue; x.push(xv); y.push(p.y[idx[i]]); }
          if(x.length<16) throw new Error('need at least 16 numeric points with distinct X.');
          var o={win:$('spW').value,param:parseFloat($('spP').value),detrend:$('spD').value,segments:parseInt($('spK').value)||1,pad:+$('spZ').value}; if(!isFinite(o.param)) o.param=o.win==='gauss'?0.4:o.win==='tukey'?0.5:8;
          if(o.win==='gauss'&&o.param<=0) throw new Error('σ must be > 0.');
          if(o.segments>1&&Math.floor(2*x.length/(o.segments+1))<16) throw new Error('too many segments for this record length.');
          last=Object.assign({},last,{win:o.win,param:$('spP').value,detrend:o.detrend,seg:String(o.segments),pad:String(o.pad),view:$('spV').value,pk:$('spT').value,w:$('spWr').checked});
          var u=uniformize(x,y),S=spectrum(u.y,u.dx,o),pk=peaks(S.f,S.A,S.df,Math.max(1e-6,parseFloat($('spT').value)||0.05),6),view=$('spV').value;
          if($('spWr').checked){ var defs=[['Frequency',S.f,'X'],['Amplitude('+columns[yi].name+')',S.A],['Amp dB',S.dB],['PSD',S.P]]; if(S.ph) defs.push(['Phase (deg)',S.ph]); H2.addCols(defs); }
          var ys=view==='amp'?S.A:view==='psd'?S.P:S.dB.map(function(v){return Math.max(v,S.dB.reduce(function(m,q){return Math.max(m,q);},-Infinity)-140);});
          var tr=pk.map(function(q,j){ return '<tr><td>'+(j+1)+'</td><td>'+fm(q.f)+'</td><td>'+fm(q.a)+'</td></tr>'; }).join('')||'<tr><td colspan="3">no peaks above threshold</td></tr>';
          setTimeout(function(){ showPrompt('Spectrum result','<canvas id="spCv" width="340" height="210" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas>'+
            '<div style="font:12px Consolas,monospace;line-height:1.5;margin-top:6px">window '+esc(WIN[o.win])+': coherent gain '+fm(S.wp.cg)+', ENBW '+fm(S.wp.enbw)+' bins<br>record '+S.L+' pts × '+S.K+' segment(s), FFT '+S.M+', Δf = '+fm(S.df)+', Nyquist '+fm(S.fs/2)+(u.resampled?'<br>uneven X resampled (PCHIP)':'')+'</div>'+
            '<table style="border-collapse:collapse;font:12px Consolas,monospace;margin-top:6px" border="1" cellpadding="3"><tr><th>#</th><th>frequency</th><th>amplitude</th></tr>'+tr+'</table>',function(){});
            setTimeout(function(){ var cv=$('spCv'); if(cv&&cv.getContext&&window.PSPlotLines) window.PSPlotLines(cv,S.f,[ys],[view==='amp'?'amplitude':view==='psd'?'PSD':'dB']); },30); },60);
          setStatus('Spectrum: '+WIN[o.win]+' window, '+S.K+' segment(s), Δf '+fm(S.df)+(pk.length?'; strongest peak at '+fm(pk[0].f)+' (amplitude '+fm(pk[0].a)+').':'.')); }
        catch(e){ setStatus('Spectrum Pro: '+e.message); } });
    setTimeout(function(){ if($('spY')) $('spY').value=yi0; },0); }
  R.add('Spectrum Pro (windows, Welch, PSD, peaks)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',236,'Step 12/20 — Spectrum Pro: 10 periodic windows with coherent-gain/ENBW report, PCHIP resampling of uneven X, detrend, zero-padding, Welch averaging, amplitude-correct spectrum, one-sided PSD, phase, dB, log-parabolic peak table'); }catch(e){}
})();
;
/* ===== PlotStudio step 28 (plan 13/20): Fit Pro — fit ANY typed formula with an EXACT (symbolic) Jacobian from PSExpr.diff, Nielsen-damped Levenberg–Marquardt with
   optional multi-start, weights (none, 1/y², 1/|y|, σ column, weight column), covariance from (JᵀWJ)⁻¹, Student-t confidence intervals and p-values, correlation matrix,
   χ²red, R², adj. R², AICc, Durbin–Watson, Jacobian self-check against central differences, fit / residual / confidence-band columns ===== */
(function(){
  var H2=window._psHelpers,PE=window.PSExpr,R=window._psAnalysis; if(!H2||!PE||!PE.diff||!PE.compileAst||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return '–'; var a=Math.abs(v); return (a>=1e7||(a<1e-4&&a>0))?v.toExponential(5):String(+v.toPrecision(8)); };
  /* ---------- Student-t: CDF via regularised incomplete beta, quantile by bisection ---------- */
  function lg(x){ var c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5],y=x,t=x+5.5,s=1.000000000190015,j; t-=(x+0.5)*Math.log(t); for(j=0;j<6;j++) s+=c[j]/++y; return -t+Math.log(2.5066282746310005*s/x); }
  function bcf(a,b,x){ var m,m2,aa,c=1,d=1-(a+b)*x/(a+1),h,del; if(Math.abs(d)<1e-300) d=1e-300; d=1/d; h=d;
    for(m=1;m<=300;m++){ m2=2*m; aa=m*(b-m)*x/((a-1+m2)*(a+m2)); d=1+aa*d; if(Math.abs(d)<1e-300) d=1e-300; c=1+aa/c; if(Math.abs(c)<1e-300) c=1e-300; d=1/d; h*=d*c;
      aa=-(a+m)*(a+b+m)*x/((a+m2)*(a+1+m2)); d=1+aa*d; if(Math.abs(d)<1e-300) d=1e-300; c=1+aa/c; if(Math.abs(c)<1e-300) c=1e-300; d=1/d; del=d*c; h*=del; if(Math.abs(del-1)<1e-15) break; } return h; }
  function betai(a,b,x){ if(x<=0) return 0; if(x>=1) return 1; var bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x)); return x<(a+1)/(a+b+2)?bt*bcf(a,b,x)/a:1-bt*bcf(b,a,1-x)/b; }
  function tcdf(t,v){ var p=0.5*betai(v/2,0.5,v/(v+t*t)); return t>0?1-p:p; }
  function tinv(p,v){ var lo=0,hi=1e4,i; for(i=0;i<200;i++){ var m=(lo+hi)/2; if(tcdf(m,v)<p) lo=m; else hi=m; } return (lo+hi)/2; }
  /* ---------- linear algebra ---------- */
  function inv(A){ var n=A.length,M=A.map(function(r,i){ var q=r.slice(); for(var j=0;j<n;j++) q.push(i===j?1:0); return q; }),i,j,k;
    for(i=0;i<n;i++){ var pv=i; for(k=i+1;k<n;k++) if(Math.abs(M[k][i])>Math.abs(M[pv][i])) pv=k; if(Math.abs(M[pv][i])<1e-300) return null; var t=M[i]; M[i]=M[pv]; M[pv]=t; var d=M[i][i]; for(j=0;j<2*n;j++) M[i][j]/=d;
      for(k=0;k<n;k++) if(k!==i){ var f=M[k][i]; if(f) for(j=0;j<2*n;j++) M[k][j]-=f*M[i][j]; } }
    return M.map(function(r){ return r.slice(n); }); }
  /* ---------- model ---------- */
  function build(src,names){ var s=String(src).replace(/^\s*y\s*=\s*/,''), ast=PE.parse(s), vars=PE.variables(ast).filter(function(v){return v!=='x';});
    var pn=names&&names.length?names:vars; vars.forEach(function(v){ if(pn.indexOf(v)<0) pn.push(v); });
    var sc={}; pn.forEach(function(p){ sc[p]=1; }); var f=PE.compileAst(ast,sc); f(0,sc);
    var dj=pn.map(function(p){ var da=PE.diff(ast,p,1); return {ast:da,f:PE.compileAst(da,sc),txt:PE.format(da)}; });
    function val(x,p){ var e={}; pn.forEach(function(n,i){ e[n]=p[i]; }); return f(x,e); }
    function jac(x,p){ var e={}; pn.forEach(function(n,i){ e[n]=p[i]; }); return dj.map(function(d){ return d.f(x,e); }); }
    return {names:pn,val:val,jac:jac,deriv:dj.map(function(d){return d.txt;}),src:s}; }
  function numJ(M,x,p){ return p.map(function(pi,j){ var h=Math.max(1e-6*Math.abs(pi),1e-9),a=p.slice(),b=p.slice(); a[j]+=h; b[j]-=h; return (M.val(x,a)-M.val(x,b))/(2*h); }); }
  function cost(M,x,y,w,p){ var s=0,i; for(i=0;i<x.length;i++){ var r=y[i]-M.val(x[i],p); s+=w[i]*r*r; } return isFinite(s)?s:Infinity; }
  function lm(M,x,y,w,p0,maxIt){ var n=p0.length,m=x.length,p=p0.slice(),c=cost(M,x,y,w,p),lam=1e-3,nu=2,it,i,j,k,conv=false;
    if(!isFinite(c)) throw new Error('model gives non-finite values at the starting parameters.');
    for(it=0;it<maxIt;it++){ var A=[],g=new Array(n).fill(0); for(i=0;i<n;i++) A.push(new Array(n).fill(0));
      for(k=0;k<m;k++){ var J=M.jac(x[k],p),r=y[k]-M.val(x[k],p); for(i=0;i<n;i++){ g[i]+=w[k]*J[i]*r; for(j=0;j<n;j++) A[i][j]+=w[k]*J[i]*J[j]; } }
      var dmax=0; for(i=0;i<n;i++) dmax=Math.max(dmax,A[i][i]); if(it===0) lam=1e-3*(dmax||1); var accepted=false,tries=0;
      while(!accepted&&tries++<40){ var B=A.map(function(r,a){ var q=r.slice(); q[a]+=lam*(A[a][a]||dmax||1); return q; }),Bi=inv(B);
        if(!Bi){ lam*=nu; nu*=2; continue; } var d=Bi.map(function(r){ return r.reduce(function(s,v,q){return s+v*g[q];},0); }),pn=p.map(function(v,q){return v+d[q];}),cn=cost(M,x,y,w,pn);
        if(cn<c){ var rel=Math.abs(c-cn)/(c||1),step=0; for(i=0;i<n;i++) step=Math.max(step,Math.abs(d[i])/(Math.abs(p[i])+1e-12));
          var pred=d.reduce(function(s,v,q){return s+v*(lam*(A[q][q]||dmax||1)*v+g[q]);},0),rho=pred>0?(c-cn)/pred:1; lam*=Math.max(1/3,1-Math.pow(2*rho-1,3)); nu=2; p=pn; c=cn; accepted=true; if(rel<1e-15||step<1e-13) conv=true; }
        else{ lam*=nu; nu*=2; } }
      if(!accepted||conv){ conv=true; break; } }
    return {p:p,cost:c,it:it,conv:conv}; }
  function fit(src,x,y,w,start,o){ o=o||{}; var M=build(src,o.names),n=M.names.length,m=x.length; if(m<=n) throw new Error('need more points ('+m+') than parameters ('+n+').');
    var p0=M.names.map(function(nm){ return start[nm]!==undefined?start[nm]:1; }),best=lm(M,x,y,w,p0,o.maxIt||500),seed=12345,rnd=function(){ seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; },s;
    for(s=0;s<(o.multi||0);s++){ var ps=p0.map(function(v){ var f=Math.exp((rnd()*2-1)*Math.log(8)); return (v===0?(rnd()*2-1):v*f)*(rnd()<0.25?-1:1); }); try{ var r=lm(M,x,y,w,ps,o.maxIt||500); if(r.cost<best.cost) best=r; }catch(e){} }
    var p=best.p,dof=m-n,i,j,k,A=[],res=[],sw=0,swy=0,sst=0,sse=0,yb;
    for(i=0;i<n;i++) A.push(new Array(n).fill(0));
    for(k=0;k<m;k++){ var J=M.jac(x[k],p); for(i=0;i<n;i++) for(j=0;j<n;j++) A[i][j]+=w[k]*J[i]*J[j]; sw+=w[k]; swy+=w[k]*y[k]; res.push(y[k]-M.val(x[k],p)); }
    yb=swy/sw; for(k=0;k<m;k++){ sst+=w[k]*Math.pow(y[k]-yb,2); sse+=w[k]*res[k]*res[k]; }
    var chi2=sse,s2=o.absSigma?1:chi2/dof,Ai=inv(A),cov=Ai?Ai.map(function(r){return r.map(function(v){return v*s2;});}):null,se=cov?cov.map(function(r,i){return r[i]>0?Math.sqrt(r[i]):NaN;}):p.map(function(){return NaN;});
    var tq=tinv(1-(1-(o.level||0.95))/2,Math.max(1,dof)),rows=p.map(function(v,i){ var t=v/se[i]; return {name:M.names[i],v:v,se:se[i],lo:v-tq*se[i],hi:v+tq*se[i],t:t,p:isFinite(t)?2*(1-tcdf(Math.abs(t),Math.max(1,dof))):NaN}; });
    var corr=cov?cov.map(function(r,i){return r.map(function(v,j){return v/(se[i]*se[j]);});}):null,dw=0,ss=0; for(k=0;k<m;k++){ ss+=res[k]*res[k]; if(k) dw+=Math.pow(res[k]-res[k-1],2); }
    var fitv=x.map(function(xx){return M.val(xx,p);}),band=null;
    if(cov){ band=x.map(function(xx){ var g=M.jac(xx,p),q=0,a,b; for(a=0;a<n;a++) for(b=0;b<n;b++) q+=g[a]*cov[a][b]*g[b]; return Math.sqrt(Math.max(0,q)); }); }
    var jerr=0; for(k=0;k<m;k++){ var ja=M.jac(x[k],p),jn=numJ(M,x[k],p); for(i=0;i<n;i++) jerr=Math.max(jerr,Math.abs(ja[i]-jn[i])/(Math.abs(ja[i])+Math.abs(jn[i])+1e-12)); }
    var aicc=m*Math.log(Math.max(sse/m,1e-300))+2*n+(m-n-1>0?2*n*(n+1)/(m-n-1):0);
    return {M:M,rows:rows,p:p,cov:cov,corr:corr,se:se,chi2:chi2,chi2red:chi2/dof,dof:dof,r2:1-sse/sst,adjr2:1-(sse/dof)/(sst/(m-1)),rmse:Math.sqrt(sse/m),aicc:aicc,dw:ss?dw/ss:NaN,res:res,fit:fitv,band:band,tq:tq,s2:s2,jerr:jerr,it:best.it,conv:best.conv}; }
  window.PSFitPro={fit:fit,tinv:tinv,tcdf:tcdf,build:build};
  var last={x:null,model:'a*exp(-x/b)+c',start:'a=1, b=1, c=0',wt:'none',multi:'6',level:'0.95',abs:false,w:true};
  function open(){ var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),g=function(k){return last[k];},
      row='display:flex;gap:8px;flex-wrap:wrap;margin:5px 0;align-items:flex-end';
    showPrompt('Fit Pro — any formula, exact Jacobian, accurate errors',
      '<div style="'+row+'"><label>X <select class="num" id="fpX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y <select class="num" id="fpY">'+H2.opts(yi0)+'</select></label></div>'+
      '<label>y = f(x) <input class="num" id="fpM" style="width:100%" value="'+esc(g('model'))+'"></label>'+
      '<label>Start values <input class="num" id="fpS" style="width:100%" value="'+esc(g('start'))+'"></label>'+
      '<div style="'+row+'"><label>Weights <select class="num" id="fpW"><option value="none">none</option><option value="y2">1/y² (relative)</option><option value="y1">1/|y|</option><option value="sig">σ column (abs. error)</option><option value="wc">weight column</option></select></label><label>column <select class="num" id="fpC">'+H2.opts(Math.min(columns.length-1,yi0+1))+'</select></label></div>'+
      '<div style="'+row+'"><label>Multi-start runs <input class="num" id="fpR" style="width:45px" value="'+esc(g('multi'))+'"></label><label>Confidence <input class="num" id="fpL" style="width:50px" value="'+esc(g('level'))+'"></label><label><input type="checkbox" id="fpA"'+(g('abs')?' checked':'')+'> σ are absolute (no rescale)</label></div>'+
      '<div style="font-size:11px;color:#555">Parameters are detected automatically (every name except x). Derivatives ∂f/∂p are computed symbolically, so J is exact; errors use s²(JᵀWJ)⁻¹ and Student-t.</div>'+
      '<label><input type="checkbox" id="fpWr"'+(g('w')?' checked':'')+'> write Fit, Residual, CI-band columns</label>',
      function(){ try{ var xi=+$('fpX').value,yi=+$('fpY').value,wm=$('fpW').value,wc=+$('fpC').value,p=H2.xy(yi,xi),x=[],y=[],w=[],rows=[],i;
          for(i=0;i<p.x.length;i++){ var wi=1,ok=true; if(wm==='y2') wi=1/Math.max(p.y[i]*p.y[i],1e-300); else if(wm==='y1') wi=1/Math.max(Math.abs(p.y[i]),1e-300);
            else if(wm==='sig'||wm==='wc'){ var cv=parseFloat(columns[wc].values[p.rows[i]]); if(!isFinite(cv)||cv<=0) ok=false; else wi=wm==='sig'?1/(cv*cv):cv; } if(ok){ x.push(p.x[i]); y.push(p.y[i]); w.push(wi); rows.push(p.rows[i]); } }
          var start=PE.parseParams($('fpS').value||''),lvl=parseFloat($('fpL').value); if(!(lvl>0&&lvl<1)) throw new Error('confidence must be between 0 and 1.');
          last=Object.assign({},last,{model:$('fpM').value,start:$('fpS').value,multi:$('fpR').value,level:$('fpL').value,abs:$('fpA').checked,w:$('fpWr').checked});
          var F=fit($('fpM').value,x,y,w,start,{multi:Math.max(0,parseInt($('fpR').value)||0),level:lvl,absSigma:$('fpA').checked&&(wm==='sig')});
          if($('fpWr').checked){ var cols=[['Fit',F.fit],['Residual',F.res]],mk=function(v){ var o=new Array(numRows).fill(''); rows.forEach(function(r,k){ o[r]=v[k]; }); return o; };
            cols=[['Fit('+columns[yi].name+')',mk(F.fit)],['Residual',mk(F.res)]]; if(F.band){ cols.push(['Conf lo',mk(F.fit.map(function(v,k){return v-F.tq*F.band[k];}))],['Conf hi',mk(F.fit.map(function(v,k){return v+F.tq*F.band[k];}))]); } H2.addCols(cols); }
          var tr=F.rows.map(function(r){ return '<tr><td>'+esc(r.name)+'</td><td>'+fm(r.v)+'</td><td>'+fm(r.se)+'</td><td>'+fm(r.lo)+'</td><td>'+fm(r.hi)+'</td><td>'+fm(r.p)+'</td></tr>'; }).join('');
          var lost=F.rows.some(function(r){return !isFinite(r.se);}); var ct=lost?'<div style="margin-top:6px;color:#b36b00"><b>These data cannot pin down every parameter of this formula</b>, so some errors are blank. Try fewer parameters or better start values.</div>':F.corr&&F.rows.length<=5?'<div style="margin-top:6px">correlation: '+F.corr.map(function(r){return '['+r.map(function(v){return v.toFixed(3);}).join(', ')+']';}).join(' ')+'</div>':'';
          var order=x.map(function(_,i){return i;}).sort(function(a,b){return x[a]-x[b];});
          setTimeout(function(){ showPrompt('Fit Pro result','<canvas id="fpCv" width="340" height="200" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas>'+
            '<table style="border-collapse:collapse;font:12px Consolas,monospace;margin-top:6px" border="1" cellpadding="3"><tr><th>param</th><th>value</th><th>± SE</th><th>'+Math.round(lvl*100)+'% low</th><th>high</th><th>p</th></tr>'+tr+'</table>'+
            '<div style="font:12px Consolas,monospace;line-height:1.5;margin-top:6px">R² '+fm(F.r2)+' · adj R² '+fm(F.adjr2)+' · RMSE '+fm(F.rmse)+'<br>χ²red '+fm(F.chi2red)+' · dof '+F.dof+' · AICc '+fm(F.aicc)+' · Durbin–Watson '+fm(F.dw)+'<br>iterations '+F.it+(F.conv?' (converged)':' (max reached)')+' · Jacobian check vs central differences: max rel. diff '+fm(F.jerr)+'<br>∂f/∂'+esc(F.M.names[0])+' = '+esc(F.M.deriv[0])+ct+'</div>',function(){});
            setTimeout(function(){ var cv=$('fpCv'); if(cv&&cv.getContext&&window.PSPlotLines) window.PSPlotLines(cv,order.map(function(i){return x[i];}),[order.map(function(i){return y[i];}),order.map(function(i){return F.fit[i];})],['data','fit']); },30); },60);
          setStatus('Fit Pro: '+F.rows.map(function(r){ return r.name+' = '+fm(r.v)+' ± '+fm(r.se); }).join(', ')+' · R² '+fm(F.r2)+' · χ²red '+fm(F.chi2red)); }
        catch(e){ setStatus('Fit Pro: '+e.message); } });
    setTimeout(function(){ if($('fpW')) $('fpW').value=last.wt; },0); }
  R.add('Fit Pro (any formula, exact Jacobian)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',237,'Step 13/20 — Fit Pro: any typed formula fitted with a symbolic (exact) Jacobian, damped Levenberg–Marquardt + multi-start, 5 weighting modes, Student-t confidence intervals and p-values, correlation matrix, χ²red / R² / AICc / Durbin–Watson, confidence band columns, Jacobian self-check'); }catch(e){}
})();
;
/* ===== PlotStudio step 29 (plan 14/20): Roots, Extrema & Inflections — DATA mode: the curve is a C² cubic spline / PCHIP / Akima Hermite piecewise cubic, so level crossings
   (cubic), maxima/minima (roots of the quadratic f′) and inflection points (root of the linear f″) are found EXACTLY per interval, no scanning error;
   FORMULA mode: f(x) with symbolic f′, f″, f‴, dense scan + Illinois/bisection refinement to machine precision, tangent (double) roots found from critical points,
   max/min classified by f″, inflections by sign change of f″; marked graph and worksheet columns ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,PE=window.PSExpr,R=window._psAnalysis; if(!H2||!PC||!PE||!PC.slopesFor||!PE.diff||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return '–'; var a=Math.abs(v); return (a>=1e7||(a<1e-4&&a>0))?v.toExponential(6):String(+v.toPrecision(10)); };
  function quad(a2,a1,a0){ /* a0 + a1 u + a2 u² */ var sc=Math.max(Math.abs(a2),Math.abs(a1),Math.abs(a0)); if(sc===0) return [];
    if(Math.abs(a2)<1e-14*sc){ return Math.abs(a1)<1e-14*sc?[]:[-a0/a1]; } var D=a1*a1-4*a2*a0; if(D<0) return []; var s=Math.sqrt(D),q=-0.5*(a1+(a1>=0?s:-s)),r=[q/a2]; if(q!==0) r.push(a0/q); else r.push(r[0]); return r.sort(function(a,b){return a-b;}); }
  function cubicRoots(c,h){ var ev=function(u){ return ((c[3]*u+c[2])*u+c[1])*u+c[0]; },br=[0],out=[],i;
    quad(3*c[3],2*c[2],c[1]).forEach(function(u){ if(u>0&&u<h) br.push(u); }); br.push(h);
    for(i=0;i<br.length-1;i++){ var p=br[i],q=br[i+1],fp=ev(p),fq=ev(q); if(fp===0) out.push(p); else if(fp*fq<0){ var lo=p,hi=q,flo=fp,k; for(k=0;k<120;k++){ var m=(lo+hi)/2,fmv=ev(m); if(fmv===0){ lo=hi=m; break; } if(flo*fmv<0) hi=m; else{ lo=m; flo=fmv; } } out.push((lo+hi)/2); } }
    if(ev(h)===0) out.push(h); return out; }
  function dedupe(a,tol){ a.sort(function(p,q){return p.x-q.x;}); var o=[]; a.forEach(function(v){ if(!o.length||Math.abs(v.x-o[o.length-1].x)>tol) o.push(v); }); return o; }
  /* ---------- DATA mode ---------- */
  function analyseData(x,y,o){ var n=x.length,m=PC.slopesFor(x,y,o.method),res={roots:[],max:[],min:[],infl:[]},span=x[n-1]-x[0],tol=1e-9*span,i,mS=o.infl?(o.method==='spline'?m:PC.slopesFor(x,y,'spline')):null;
    function val(i,u){ var h=x[i+1]-x[i],s=(y[i+1]-y[i])/h,c2=(3*s-2*m[i]-m[i+1])/h,c3=(m[i]+m[i+1]-2*s)/(h*h); return {f:y[i]+u*(m[i]+u*(c2+u*c3)),d2:2*c2+6*c3*u,c2:c2,c3:c3}; }
    for(i=0;i<n-1;i++){ var h=x[i+1]-x[i],s=(y[i+1]-y[i])/h,c2=(3*s-2*m[i]-m[i+1])/h,c3=(m[i]+m[i+1]-2*s)/(h*h),e=1e-12*h;
      if(o.roots) cubicRoots([y[i]-o.level,m[i],c2,c3],h).forEach(function(u){ res.roots.push({x:x[i]+u,y:o.level}); });
      if(o.ext) quad(3*c3,2*c2,m[i]).forEach(function(u){ if(u>=-e&&u<=h+e){ u=Math.min(h,Math.max(0,u)); var v=val(i,u); if(Math.abs(v.d2)<1e-12*(Math.abs(c2)+Math.abs(c3)*h+1e-300)) return; (v.d2<0?res.max:res.min).push({x:x[i]+u,y:v.f}); } });
      if(o.infl&&mS){ var h2=h,s2=(y[i+1]-y[i])/h2,d2=(3*s2-2*mS[i]-mS[i+1])/h2,d3=(mS[i]+mS[i+1]-2*s2)/(h2*h2); if(d3!==0){ var u=-d2/(3*d3); if(u>=-e&&u<=h2+e){ u=Math.min(h2,Math.max(0,u)); if(x[i]+u>x[0]+tol&&x[i]+u<x[n-1]-tol) res.infl.push({x:x[i]+u,y:y[i]+u*(mS[i]+u*(d2+u*d3))}); } } } }
    ['roots','max','min','infl'].forEach(function(k){ res[k]=dedupe(res[k],tol); });
    /* global range extremes at the sample ends are not stationary points — report them separately */
    res.curve=function(xq){ var j=0; while(j<n-2&&xq>x[j+1]) j++; return val(j,xq-x[j]).f; }; return res; }
  /* ---------- FORMULA mode ---------- */
  function illinois(f,a,b,fa,fb){ var side=0,k,c=a,fc; for(k=0;k<300;k++){ c=(a*fb-b*fa)/(fb-fa); if(!isFinite(c)||c<=Math.min(a,b)||c>=Math.max(a,b)) c=(a+b)/2; fc=f(c); if(fc===0||Math.abs(b-a)<4e-16*Math.max(1,Math.abs(c))) return c;
      if(fc*fb>0){ b=c; fb=fc; if(side===-1) fa/=2; side=-1; } else{ a=c; fa=fc; if(side===1) fb/=2; side=1; } if(k%8===7){ var mm=(a+b)/2,fmm=f(mm); if(fmm*fa<0){ b=mm; fb=fmm; } else if(fmm*fb<0){ a=mm; fa=fmm; } else return mm; } } return c; }
  function zeros(f,a,b,N){ var xs=[],fs=[],i,out=[]; for(i=0;i<=N;i++){ var t=a+(b-a)*i/N; xs.push(t); fs.push(f(t)); }
    for(i=0;i<N;i++){ var f0=fs[i],f1=fs[i+1]; if(!isFinite(f0)||!isFinite(f1)) continue; if(f0===0) out.push(xs[i]); else if(f0*f1<0) out.push(illinois(f,xs[i],xs[i+1],f0,f1)); }
    if(isFinite(fs[N])&&fs[N]===0) out.push(xs[N]); return out; }
  function analyseFormula(src,scope,a,b,level,N,want){ var s=String(src).replace(/^\s*y\s*=\s*/,''),ast=PE.parse(s),F=PE.compileAst(ast,scope),
      F1=PE.compileAst(PE.diff(ast,'x',1),scope),F2=PE.compileAst(PE.diff(ast,'x',2),scope),F3=PE.compileAst(PE.diff(ast,'x',3),scope),res={roots:[],max:[],min:[],infl:[]},span=b-a,tol=1e-9*Math.max(span,1e-300);
    F(a); var g=function(x){return F(x)-level;},crit=zeros(F1,a,b,N),scale=0,i; for(i=0;i<=200;i++) scale=Math.max(scale,Math.abs(F(a+span*i/200)-level));
    if(want.roots){ var r=zeros(g,a,b,N); crit.forEach(function(c){ if(Math.abs(g(c))<=1e-9*(scale||1)&&F2(c)!==0||Math.abs(g(c))<=1e-12*(scale||1)) r.push(c); }); r.forEach(function(x){ res.roots.push({x:x,y:F(x)}); }); }
    if(want.ext) crit.forEach(function(c){ var d2=F2(c); if(Math.abs(d2)>1e-9*(scale||1)/Math.max(span*span,1e-300)||false){ (d2<0?res.max:res.min).push({x:c,y:F(c)}); } else{ var e=span*1e-4,l=F1(c-e),r2=F1(c+e); if(l>0&&r2<0) res.max.push({x:c,y:F(c)}); else if(l<0&&r2>0) res.min.push({x:c,y:F(c)}); } });
    if(want.infl) zeros(F2,a,b,N).forEach(function(c){ var e=span*1e-5,l=F2(c-e),r2=F2(c+e); if(l*r2<0||Math.abs(F3(c))>1e-9) res.infl.push({x:c,y:F(c)}); });
    ['roots','max','min','infl'].forEach(function(k){ res[k]=dedupe(res[k],tol); }); res.curve=F; res.d=[PE.format(PE.diff(ast,'x',1)),PE.format(PE.diff(ast,'x',2))]; return res; }
  window.PSRoots={analyseData:analyseData,analyseFormula:analyseFormula,cubicRoots:cubicRoots};
  /* ---------- graph with markers ---------- */
  function draw(cv,xs,ys,res){ var W=cv.width,H=cv.height,c=cv.getContext('2d'),L=46,Rr=8,T=8,B=20,i,x0=xs[0],x1=xs[xs.length-1],y0=Infinity,y1=-Infinity;
    ys.forEach(function(v){ if(isFinite(v)){ y0=Math.min(y0,v); y1=Math.max(y1,v); } }); if(y1===y0){ y1+=1; y0-=1; } var pd=(y1-y0)*0.06; y0-=pd; y1+=pd;
    var sx=function(v){return L+(v-x0)/(x1-x0||1)*(W-L-Rr);},sy=function(v){return H-B-(v-y0)/(y1-y0)*(H-T-B);};
    var _rtDk=document.documentElement.dataset.theme==='dark'; c.fillStyle=_rtDk?'#181e27':'#fff'; c.fillRect(0,0,W,H); c.strokeStyle=_rtDk?'#2a3444':'#ddd'; c.fillStyle=_rtDk?'#cbd5e1':'#444'; c.font='10px sans-serif';
    for(i=0;i<=4;i++){ var gy=T+(H-T-B)*i/4,gx=L+(W-L-Rr)*i/4; c.beginPath(); c.moveTo(L,gy); c.lineTo(W-Rr,gy); c.stroke(); c.fillText(fm(y1-(y1-y0)*i/4).slice(0,8),1,gy+3); c.fillText(fm(x0+(x1-x0)*i/4).slice(0,7),gx-12,H-6); }
    if(y0<0&&y1>0){ c.strokeStyle=_rtDk?'#64748b':'#999'; c.beginPath(); c.moveTo(L,sy(0)); c.lineTo(W-Rr,sy(0)); c.stroke(); }
    c.strokeStyle=_rtDk?'#60a5fa':'#3b6fb6'; c.lineWidth=1.6; c.beginPath(); xs.forEach(function(v,j){ if(!isFinite(ys[j])){ return; } if(j===0||!isFinite(ys[j-1])) c.moveTo(sx(v),sy(ys[j])); else c.lineTo(sx(v),sy(ys[j])); }); c.stroke();
    [['roots','#2a9d8f'],['max','#d62828'],['min','#6a4c93'],['infl','#e9a100']].forEach(function(k){ c.fillStyle=k[1]; res[k[0]].forEach(function(p){ if(p.y>=y0&&p.y<=y1){ c.beginPath(); c.arc(sx(p.x),sy(p.y),4,0,6.2832); c.fill(); } }); }); }
  var last={mode:'data',method:'spline',level:'0',f:'x^3-3*x',params:'',a:'-3',b:'3',N:'4000',roots:true,ext:true,infl:true,w:true};
  function open(){ var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),g=function(k){return last[k];},row='display:flex;gap:8px;flex-wrap:wrap;margin:5px 0;align-items:flex-end',
      ck=function(id,l,v){ return '<label><input type="checkbox" id="'+id+'"'+(v?' checked':'')+'> '+l+'</label>'; };
    showPrompt('Roots, Extrema & Inflection Points',
      '<div style="'+row+'"><label>Analyse <select class="num" id="rtM"><option value="data">worksheet curve (X, Y)</option><option value="formula">typed formula f(x)</option></select></label><label>level y = <input class="num" id="rtL" style="width:60px" value="'+esc(g('level'))+'"></label></div>'+
      '<div id="rtD"><div style="'+row+'"><label>X <select class="num" id="rtX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y <select class="num" id="rtY">'+H2.opts(yi0)+'</select></label><label>Curve <select class="num" id="rtC"><option value="spline">cubic spline (C²)</option><option value="pchip">PCHIP (no overshoot)</option><option value="akima">Akima</option></select></label></div></div>'+
      '<div id="rtF" style="display:none"><label>f(x) = <input class="num" id="rtFx" style="width:100%" value="'+esc(g('f'))+'"></label><div style="'+row+'"><label>params <input class="num" id="rtP" style="width:90px" value="'+esc(g('params'))+'" placeholder="a=2, b=1"></label><label>from <input class="num" id="rtA" style="width:55px" value="'+esc(g('a'))+'"></label><label>to <input class="num" id="rtB" style="width:55px" value="'+esc(g('b'))+'"></label><label>scan pts <input class="num" id="rtN" style="width:55px" value="'+esc(g('N'))+'"></label></div></div>'+
      '<div style="'+row+'">'+ck('rtR','roots / level crossings',g('roots'))+ck('rtE','maxima & minima',g('ext'))+ck('rtI','inflection points',g('infl'))+'</div>'+
      '<div style="font-size:11px;color:#555">Data mode solves the curve pieces exactly (inflections always use the C² spline) (cubic / quadratic / linear equations). Formula mode uses symbolic f′, f″ and refines every bracket to machine precision.</div>'+ck('rtW','write result columns to the worksheet',g('w')),
      function(){ try{ var mode=$('rtM').value,want={roots:$('rtR').checked,ext:$('rtE').checked,infl:$('rtI').checked},level=parseFloat($('rtL').value)||0,res,xs,ys,i;
          last=Object.assign({},last,{mode:mode,method:$('rtC').value,level:$('rtL').value,f:$('rtFx').value,params:$('rtP').value,a:$('rtA').value,b:$('rtB').value,N:$('rtN').value,roots:want.roots,ext:want.ext,infl:want.infl,w:$('rtW').checked});
          if(mode==='data'){ var p=H2.xy(+$('rtY').value,+$('rtX').value),idx=p.x.map(function(_,i){return i;}).sort(function(a,b){return p.x[a]-p.x[b];}),x=[],y=[];
            idx.forEach(function(k){ if(x.length&&p.x[k]===x[x.length-1]) return; x.push(p.x[k]); y.push(p.y[k]); }); if(x.length<4) throw new Error('need at least 4 points with distinct X.');
            res=analyseData(x,y,{method:$('rtC').value,level:level,roots:want.roots,ext:want.ext,infl:want.infl}); xs=[]; ys=[]; for(i=0;i<=300;i++){ var t=x[0]+(x[x.length-1]-x[0])*i/300; xs.push(t); ys.push(res.curve(t)); } }
          else{ var a=parseFloat($('rtA').value),b=parseFloat($('rtB').value),N=Math.min(200000,Math.max(100,parseInt($('rtN').value)||4000)); if(!(b>a)) throw new Error('"to" must be larger than "from".');
            res=analyseFormula($('rtFx').value,PE.parseParams($('rtP').value),a,b,level,N,want); xs=[]; ys=[]; for(i=0;i<=400;i++){ var t2=a+(b-a)*i/400; xs.push(t2); ys.push(res.curve(t2)); } }
          if($('rtW').checked){ var cols=[]; if(want.roots) cols.push(['Root x',res.roots.map(function(q){return q.x;})]); if(want.ext) cols.push(['Max x',res.max.map(function(q){return q.x;})],['Max y',res.max.map(function(q){return q.y;})],['Min x',res.min.map(function(q){return q.x;})],['Min y',res.min.map(function(q){return q.y;})]);
            if(want.infl) cols.push(['Inflection x',res.infl.map(function(q){return q.x;})],['Inflection y',res.infl.map(function(q){return q.y;})]); if(cols.length) H2.addCols(cols); }
          var tb=function(name,col,a){ return a.map(function(q){ return '<tr><td style="color:'+col+'">'+name+'</td><td>'+fm(q.x)+'</td><td>'+fm(q.y)+'</td></tr>'; }).join(''); },
              rows=tb('root','#2a9d8f',res.roots)+tb('max','#d62828',res.max)+tb('min','#6a4c93',res.min)+tb('inflection','#e9a100',res.infl);
          setTimeout(function(){ showPrompt('Roots, extrema & inflections','<canvas id="rtCv" width="340" height="210" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas>'+
            '<div style="max-height:170px;overflow:auto;margin-top:6px"><table style="border-collapse:collapse;font:12px Consolas,monospace" border="1" cellpadding="3"><tr><th>type</th><th>x</th><th>y</th></tr>'+(rows||'<tr><td colspan="3">nothing found in this range</td></tr>')+'</table></div>'+
            (res.d?'<div style="font:11px Consolas,monospace;margin-top:5px">f′ = '+esc(res.d[0])+'<br>f″ = '+esc(res.d[1])+'</div>':''),function(){});
            setTimeout(function(){ var cv=$('rtCv'); if(cv&&cv.getContext) draw(cv,xs,ys,res); },30); },60);
          setStatus('Found '+res.roots.length+' root(s), '+res.max.length+' maximum/maxima, '+res.min.length+' minimum/minima, '+res.infl.length+' inflection point(s).'); }
        catch(e){ setStatus('Roots & extrema: '+e.message); } });
    setTimeout(function(){ if(!$('rtM')) return; $('rtM').value=last.mode; $('rtC').value=last.method; var t=function(){ var f=$('rtM').value==='formula'; $('rtD').style.display=f?'none':''; $('rtF').style.display=f?'':'none'; }; $('rtM').onchange=t; t(); },0); }
  R.add('Roots, Extrema & Inflection Points…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',238,'Step 14/20 — Roots, Extrema & Inflections: exact per-interval cubic/quadratic/linear solutions on spline / PCHIP / Akima data curves, symbolic-derivative formula mode with machine-precision refinement, tangent roots, max/min classification, marked graph, worksheet columns'); }catch(e){}
})();
