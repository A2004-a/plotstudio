/* ===== step 174 (plan 1/20): Power Spectral Density (Welch) — windows, overlap, detrend, density/spectrum, dB, log axes ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const u=i+k,v=u+len/2,xr=re[v]*cr-im[v]*ci,xi=re[v]*ci+im[v]*cr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}}
 function win(type,n){const w=new Array(n);for(let i=0;i<n;i++){const c=Math.cos(2*Math.PI*i/n);w[i]=type==='hann'?.5-.5*c:type==='hamming'?.54-.46*c:type==='blackman'?.42-.5*c+.08*Math.cos(4*Math.PI*i/n):1}return w}
 function detrend(s,m){const n=s.length;if(m==='none')return s;let mx=(n-1)/2,my=s.reduce((a,v)=>a+v,0)/n;if(m==='mean')return s.map(v=>v-my);let sxx=0,sxy=0;for(let i=0;i<n;i++){sxx+=(i-mx)**2;sxy+=(i-mx)*(s[i]-my)}const b=sxx?sxy/sxx:0;return s.map((v,i)=>v-my-b*(i-mx))}
  function toUniformGrid(pr){
  const pts = pr.x.map((xv, i) => ({ x: xv, y: pr.y[i] })).filter(p => isFinite(p.x) && isFinite(p.y)).sort((a, b) => a.x - b.x);
  const ux = [], uy = [];
  for(let i = 0; i < pts.length; i++){ if(!ux.length || pts[i].x > ux[ux.length - 1]){ ux.push(pts[i].x); uy.push(pts[i].y); } }
  const n = ux.length;
  if(n < 4) return null;
  const span = ux[n - 1] - ux[0]; if(!(span > 0)) return null;
  const dx = span / (n - 1);
  let uni = true;
  for(let i = 1; i < n; i++) if(Math.abs((ux[i] - ux[i - 1]) - dx) > 0.02 * dx){ uni = false; break; }
  if(uni) return { y: uy, fs: 1 / dx };
  // Linear uniform interpolation for irregular timestamps
  const yUni = new Array(n); let j = 0;
  for(let i = 0; i < n; i++){
    const tx = ux[0] + i * dx;
    while(j < n - 2 && ux[j + 1] < tx) j++;
    const w = (tx - ux[j]) / Math.max(1e-18, ux[j + 1] - ux[j]);
    yUni[i] = uy[j] + Math.max(0, Math.min(1, w)) * (uy[j + 1] - uy[j]);
  }
  return { y: yUni, fs: 1 / dx };
}
function welch(x,fs,nper,ovl,wt,dt,scal){const n=x.length;let N=1;while(N*2<=Math.min(nper,n))N*=2;const step=Math.max(1,Math.round(N*(1-ovl))),w=win(wt,N),U=w.reduce((a,v)=>a+v*v,0),S1=w.reduce((a,v)=>a+v,0);
  const H=N/2+1,Pw=new Array(H).fill(0);let K=0;
  for(let s=0;s+N<=n;s+=step){const seg=detrend(x.slice(s,s+N),dt),re=seg.map((v,i)=>v*w[i]),im=new Array(N).fill(0);fft(re,im);
   for(let k=0;k<H;k++){let p=re[k]*re[k]+im[k]*im[k];p=scal==='density'?p/(fs*U):p/(S1*S1);if(k>0&&k<N/2)p*=2;Pw[k]+=p}K++}
  if(!K)return null;for(let k=0;k<H;k++)Pw[k]/=K;const df=fs/N,f=Pw.map((_,k)=>k*df);
  return{f,p:Pw,N,K,df,enbw:fs*U/(S1*S1),fs}}
 P.fft=fft;P.welch=welch;P.sigWindow=win;
 function dialog(){
  if(columns.length<1)return setStatus('Needs a numeric signal column.');
  showPrompt('Power Spectral Density (Welch)',
   '<label>Signal (Y)<br><select id="psS" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br>'
   +'<label>Time / X column (sets the sample rate)<br><select id="psX" style="width:100%"><option value="-1">Manual sample rate…</option>'+P.opts(0)+'</select></label><br><br>'
   +'<label>Manual sample rate fs (Hz) <input id="psFs" type="number" value="1" step="any" style="width:90px"></label><br><br>'
   +'<label>Segment length <select id="psN"><option>64</option><option>128</option><option selected>256</option><option>512</option><option>1024</option><option>2048</option><option>4096</option></select></label> '
   +'<label>Overlap <select id="psO"><option value="0">0%</option><option value="0.5" selected>50%</option><option value="0.75">75%</option></select></label><br><br>'
   +'<label>Window <select id="psW"><option value="hann">Hann</option><option value="hamming">Hamming</option><option value="blackman">Blackman</option><option value="rect">Rectangular</option></select></label> '
   +'<label>Detrend <select id="psD"><option value="mean">Mean</option><option value="linear">Linear</option><option value="none">None</option></select></label><br><br>'
   +'<label>Scaling <select id="psC"><option value="density">Density (units²/Hz)</option><option value="spectrum">Spectrum (units²)</option></select></label><br><br>'
   +'<label><input type="checkbox" id="psB"> Show in dB (10·log10)</label> &nbsp; <label><input type="checkbox" id="psL"> Log frequency axis</label><br>'
   +'<label><input type="checkbox" id="psY"> Log power axis</label> &nbsp; <label><input type="checkbox" id="psWr"> Write result to worksheet</label>',
   ()=>{
    const si=+psS.value,xi=+psX.value;let sig=[],fs=+psFs.value;if(xi>=0){const pr=P.xyPairs?P.xyPairs(columns[xi],columns[si]):null;if(pr){const u=toUniformGrid(pr);if(!u)return setStatus('X column is not increasing.');sig=u.y;fs=u.fs}else{sig=P.num(columns[si]).filter(isFinite)}}else{sig=P.num(columns[si]).filter(isFinite)}
    if(!(fs>0))return setStatus('Sample rate must be positive.');if(sig.length<16)return setStatus('Need at least 16 numeric samples.');
    const R=welch(sig,fs,+psN.value,+psO.value,psW.value,psD.value,psC.value);if(!R)return setStatus('Signal shorter than one segment — pick a smaller segment length.');
    const db=psB.checked,lf=psL.checked,ly=psY.checked&&!db,fm=P.f;
    let pk=1;for(let k=2;k<R.p.length;k++)if(R.p[k]>R.p[pk])pk=k;
    const tot=R.p.reduce((a,v)=>a+v,0)*(psC.value==='density'?R.df:1),srt=R.p.slice(1).sort((a,b)=>a-b),med=srt[srt.length>>1];
    const yv=v=>db?10*Math.log10(Math.max(v,1e-300)):v,nm=columns[si].longName||columns[si].name;
    if(psWr.checked){P.addCol('PSD freq (Hz)',R.f,'X');P.addCol('PSD '+nm+(db?' (dB)':''),R.p.map(yv))}
    const data=R.p.map((v,k)=>({x:R.f[k],y:yv(v)})).filter(d=>!(lf&&d.x<=0)&&!(ly&&!(d.y>0)));
    setTimeout(()=>{
     const note='<b>fs</b> '+fm(R.fs,5)+' Hz &nbsp;|&nbsp; <b>segment</b> '+R.N+' pts × '+R.K+' averaged &nbsp;|&nbsp; <b>Δf</b> '+fm(R.df,4)+' Hz &nbsp;|&nbsp; <b>ENBW</b> '+fm(R.enbw,4)+' Hz<br><b>Peak</b> at '+fm(R.f[pk],5)+' Hz ('+fm(R.p[pk],4)+(psC.value==='density'?' /Hz':'')+') &nbsp;|&nbsp; <b>total power</b> '+fm(tot,5)+' &nbsp;|&nbsp; <b>median level</b> '+fm(med,4)+'. Welch averaging reduces variance by about the number of segments.';
     P.chart('Power spectral density — '+nm,note,{type:'scatter',data:{datasets:[{label:'PSD',data,showLine:true,borderColor:'#3b6fb6',backgroundColor:'#3b6fb620',pointRadius:0,borderWidth:1.5,fill:false},
       {label:'Peak',data:[{x:R.f[pk],y:yv(R.p[pk])}],backgroundColor:'#d62828',borderColor:'#d62828',pointRadius:5,showLine:false}]},
      options:{scales:{x:{type:lf?'logarithmic':'linear',title:{display:true,text:'Frequency (Hz)'}},y:{type:ly?'logarithmic':'linear',title:{display:true,text:db?'dB':(psC.value==='density'?'Power / Hz':'Power')}}}}});
     setStatus('PSD: peak at '+fm(R.f[pk],4)+' Hz, '+R.K+' segments averaged.')},30)})}
 P.addAfter('aFFT','aPSD','〰 Power Spectral Density (Welch)…',dialog);
 const b=document.getElementById('aPSD');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.psd174=dialog;
 try{P.bump('v96',174,'Power Spectral Density (Welch): Hann/Hamming/Blackman/rect windows, segment length, overlap, detrend, density or spectrum scaling, dB and log axes, peak, total power and ENBW; reusable FFT')}catch(e){}
}catch(e){console.error('step174',e)}})();
;
/* ===== step 175 (plan 2/20): Spectrogram (short-time Fourier transform) + reusable heat-map canvas ===== */
(function(){try{
 const P=window.PSX; if(!P||!P.fft) return;
 const nice=(a,b,n)=>{const r=b-a||1,st=Math.pow(10,Math.floor(Math.log10(r/n))),e=r/n/st,s=(e>=5?10:e>=2?5:e>=1?2:1)*st,o=[];for(let v=Math.ceil(a/s)*s;v<=b+s*1e-9;v+=s)o.push(+v.toPrecision(10));return o};
 P.heatCanvas=(title,note,Z,x0,x1,y0,y1,xl,yl,cm,zl,yLog)=>{
  showPrompt(title,'<canvas id="psxHm" width="660" height="360" style="max-width:84vw;width:660px"></canvas>'+(note?'<div class="small" style="margin-top:6px">'+note+'</div>':''),()=>{});
  setTimeout(()=>{const cv=document.getElementById('psxHm');if(!cv)return;const g=cv.getContext('2d'),W=cv.width,H=cv.height,L=62,R=78,T=12,B=44,pw=W-L-R,ph=H-T-B,ink=getComputedStyle(document.body).color||'#222';
   let lo=Infinity,hi=-Infinity;for(const r of Z)for(const v of r)if(isFinite(v)){if(v<lo)lo=v;if(v>hi)hi=v}if(!(hi>lo)){lo=0;hi=1}
   const nr=Z.length,nc=Z[0].length,cw=pw/nc,rh=ph/nr;
   for(let i=0;i<nr;i++)for(let j=0;j<nc;j++){const v=Z[i][j];if(!isFinite(v))continue;const c=P.cmap(cm||'Viridis',(v-lo)/(hi-lo));g.fillStyle='rgb('+c[0]+','+c[1]+','+c[2]+')';g.fillRect(L+j*cw,T+ph-(i+1)*rh,Math.ceil(cw)+.5,Math.ceil(rh)+.5)}
   g.strokeStyle=ink;g.fillStyle=ink;g.font='11px sans-serif';g.lineWidth=1;g.strokeRect(L,T,pw,ph);
   nice(x0,x1,6).forEach(v=>{const x=L+(v-x0)/(x1-x0)*pw;g.beginPath();g.moveTo(x,T+ph);g.lineTo(x,T+ph+4);g.stroke();g.textAlign='center';g.fillText(P.f(v,4),x,T+ph+16)});
   if(yLog&&y0>0&&y1>y0){const l0=Math.log(y0),l1=Math.log(y1),e0=Math.floor(Math.log10(y0)),e1=Math.ceil(Math.log10(y1)),lt=[];for(let e=e0;e<=e1;e++)for(const m of[1,2,5]){const v=m*Math.pow(10,e);if(v>=y0*.999&&v<=y1*1.001)lt.push(+v.toPrecision(8))}const ys2=lt.length>=3?lt:Array.from({length:5},(_,k)=>y0*Math.pow(y1/y0,k/4));ys2.forEach(v=>{const y=T+ph-(Math.log(v)-l0)/(l1-l0)*ph;g.beginPath();g.moveTo(L-4,y);g.lineTo(L,y);g.stroke();g.textAlign='right';g.fillText(P.f(v,4),L-6,y+4)})}else nice(y0,y1,6).forEach(v=>{const y=T+ph-(v-y0)/(y1-y0)*ph;g.beginPath();g.moveTo(L-4,y);g.lineTo(L,y);g.stroke();g.textAlign='right';g.fillText(P.f(v,4),L-6,y+4)});
   g.textAlign='center';g.fillText(xl,L+pw/2,H-6);g.save();g.translate(13,T+ph/2);g.rotate(-Math.PI/2);g.fillText(yl,0,0);g.restore();
   for(let k=0;k<ph;k++){const c=P.cmap(cm||'Viridis',1-k/ph);g.fillStyle='rgb('+c[0]+','+c[1]+','+c[2]+')';g.fillRect(W-R+16,T+k,12,1.5)}
   g.fillStyle=ink;g.strokeRect(W-R+16,T,12,ph);g.textAlign='left';nice(lo,hi,5).forEach(v=>{const y=T+ph-(v-lo)/(hi-lo)*ph;g.fillText(P.f(v,3),W-R+31,y+4)});
   if(zl){g.save();g.translate(W-8,T+ph/2);g.rotate(Math.PI/2);g.textAlign='center';g.fillText(zl,0,0);g.restore()}},40)};
 function stft(x,fs,N,ovl,wt){const step=Math.max(1,Math.round(N*(1-ovl))),w=P.sigWindow(wt,N),U=w.reduce((a,v)=>a+v*v,0),H=N/2+1,cols=[],ts=[];
  for(let s=0;s+N<=x.length;s+=step){const seg=x.slice(s,s+N),m=seg.reduce((a,v)=>a+v,0)/N,re=seg.map((v,i)=>(v-m)*w[i]),im=new Array(N).fill(0);P.fft(re,im);
   const c=new Array(H);for(let k=0;k<H;k++){let p=(re[k]*re[k]+im[k]*im[k])/(fs*U);if(k>0&&k<N/2)p*=2;c[k]=p}cols.push(c);ts.push((s+N/2)/fs)}
  return{cols,ts,H,df:fs/N}}
 P.stft=stft;
 function dialog(){
  if(columns.length<1)return setStatus('Needs a numeric signal column.');
  showPrompt('Spectrogram (short-time Fourier transform)',
   '<label>Signal (Y)<br><select id="spS" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br>'
   +'<label>Time / X column<br><select id="spX" style="width:100%"><option value="-1">Manual sample rate…</option>'+P.opts(0)+'</select></label> '
   +'<label>fs (Hz) <input id="spFs" type="number" value="1" step="any" style="width:80px"></label><br><br>'
   +'<label>Window length <select id="spN"><option>64</option><option>128</option><option selected>256</option><option>512</option><option>1024</option><option>2048</option></select></label> '
   +'<label>Overlap <select id="spO"><option value="0.5">50%</option><option value="0.75" selected>75%</option><option value="0.9">90%</option></select></label><br><br>'
   +'<label>Window <select id="spW"><option value="hann">Hann</option><option value="hamming">Hamming</option><option value="blackman">Blackman</option><option value="rect">Rectangular</option></select></label> '
   +'<label>Colour map <select id="spC"><option>Viridis</option><option>Plasma</option><option>Inferno</option><option>Turbo</option><option>Magma</option></select></label><br><br>'
   +'<label>Dynamic range <select id="spD"><option value="40">40 dB</option><option value="60" selected>60 dB</option><option value="80">80 dB</option><option value="100">100 dB</option></select></label> '
   +'<label>Max frequency (Hz, 0 = Nyquist) <input id="spM" type="number" value="0" step="any" style="width:80px"></label>',
   ()=>{
    const xi=+spX.value;let sig=[],fs=+spFs.value;if(xi>=0&&P.xyPairs){const pr=P.xyPairs(columns[xi],columns[+spS.value]);const pts=pr.x.map((xv,i)=>({x:xv,y:pr.y[i]})).filter(p=>isFinite(p.x)&&isFinite(p.y)).sort((a,b)=>a.x-b.x);if(pts.length>=4&&pts[pts.length-1].x>pts[0].x){const span=pts[pts.length-1].x-pts[0].x,nU=pts.length,dx=span/(nU-1);let j=0;for(let i=0;i<nU;i++){const tx=pts[0].x+i*dx;while(j<nU-2&&pts[j+1].x<tx)j++;const w=(tx-pts[j].x)/Math.max(1e-18,pts[j+1].x-pts[j].x);sig.push(pts[j].y+Math.max(0,Math.min(1,w))*(pts[j+1].y-pts[j].y))}fs=1/dx}else return setStatus('X column is not increasing.');}else{sig=P.num(columns[+spS.value]).filter(isFinite)}
    if(!(fs>0))return setStatus('Sample rate must be positive.');
    let N=+spN.value;while(N>sig.length)N>>=1;if(N<16)return setStatus('Need at least 16 numeric samples.');
    const R=stft(sig,fs,N,+spO.value,spW.value);if(R.cols.length<1)return setStatus('Signal shorter than one window.');
    const fmax=+spM.value>0?Math.min(+spM.value,fs/2):fs/2,kmax=Math.min(R.H-1,Math.max(2,Math.round(fmax/R.df)));
    let top=-Infinity;for(const c of R.cols)for(let k=1;k<=kmax;k++){const v=10*Math.log10(Math.max(c[k],1e-300));if(v>top)top=v}
    const Z=[];for(let k=0;k<=kmax;k++)Z.push(R.cols.map(c=>Math.max(10*Math.log10(Math.max(c[k],1e-300)),top-(+spD.value))));
    const nm=columns[+spS.value].longName||columns[+spS.value].name;
    setTimeout(()=>{P.heatCanvas('Spectrogram — '+nm,'<b>fs</b> '+P.f(fs,5)+' Hz &nbsp;|&nbsp; <b>window</b> '+N+' pts ('+P.f(N/fs,4)+' s) &nbsp;|&nbsp; <b>frames</b> '+R.cols.length+' &nbsp;|&nbsp; <b>Δf</b> '+P.f(R.df,4)+' Hz &nbsp;|&nbsp; <b>range</b> '+spD.value+' dB below the maximum ('+P.f(top,4)+' dB). Longer windows sharpen frequency but blur time.',Z,R.ts[0],R.ts[R.ts.length-1]||1,0,kmax*R.df,'Time (s)','Frequency (Hz)',spC.value,'dB')},30);
    setStatus('Spectrogram: '+R.cols.length+' frames × '+(kmax+1)+' frequency bins.')})}
 P.addAfter('aPSD','aSpec','🌈 Spectrogram (STFT)…',dialog);
 const b=document.getElementById('aSpec');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.spec175=dialog;
 try{P.bump('v97',175,'Spectrogram (STFT): time-frequency heat map with window/overlap/colour-map/dynamic-range controls, colour bar and axes; reusable heat-map canvas for later tools')}catch(e){}
}catch(e){console.error('step175',e)}})();
;
/* ===== step 176 (plan 3/20): Autocorrelation (ACF), partial autocorrelation (PACF) and cross-correlation (CCF) with 95% bounds and Ljung–Box ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 function acf(x,L){const n=x.length,m=mean(x),d=x.map(v=>v-m),c0=d.reduce((s,v)=>s+v*v,0),r=[1];for(let k=1;k<=L;k++){let s=0;for(let t=0;t+k<n;t++)s+=d[t]*d[t+k];r.push(c0>0?s/c0:0)}return r}
 function pacf(r,L){const out=[1];let phi=[];for(let k=1;k<=L;k++){let num=r[k],den=1;for(let j=0;j<phi.length;j++){num-=phi[j]*r[k-1-j];den-=phi[j]*r[j+1]}const a=den?num/den:0,nw=phi.map((p,j)=>p-a*phi[phi.length-1-j]);nw.push(a);phi=nw;out.push(a)}return out}
 function ccf(x,y,L){const n=Math.min(x.length,y.length),mx=mean(x.slice(0,n)),my=mean(y.slice(0,n)),sx=Math.sqrt(x.slice(0,n).reduce((s,v)=>s+(v-mx)**2,0)),sy=Math.sqrt(y.slice(0,n).reduce((s,v)=>s+(v-my)**2,0)),out=[];
  for(let k=-L;k<=L;k++){let s=0;for(let t=0;t<n;t++){const u=t+k;if(u>=0&&u<n)s+=(x[t]-mx)*(y[u]-my)}out.push({lag:k,r:sx&&sy?s/(sx*sy):0})}return out}
 P.acf=acf;P.pacf=pacf;P.ccf=ccf;
 function dialog(){
  if(columns.length<1)return setStatus('Needs a numeric column.');
  showPrompt('Autocorrelation / Cross-correlation',
   '<label>Series A<br><select id="acA" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br>'
   +'<label>Series B (for cross-correlation)<br><select id="acB" style="width:100%"><option value="-1">— none: autocorrelation —</option>'+P.opts(99)+'</select></label><br><br>'
   +'<label>Plot <select id="acT"><option value="acf">ACF</option><option value="pacf">PACF (autocorrelation only)</option></select></label> '
   +'<label>Max lag <input id="acL" type="number" value="40" min="2" max="500" style="width:70px"></label><br><br>'
   +'<label><input type="checkbox" id="acW"> Write lags and coefficients to the worksheet</label>',
   ()=>{
    const A=P.num(columns[+acA.value]).filter(v=>isFinite(v)),bi=+acB.value,n=A.length;if(n<8)return setStatus('Need at least 8 numeric values.');
    const L=Math.max(2,Math.min(+acL.value||40,Math.floor(n/2)-1,500)),fm=P.f,nm=columns[+acA.value].longName||columns[+acA.value].name;let lags,vals,title,note,bound=1.96/Math.sqrt(n);
    if(bi>=0){const B=P.num(columns[bi]).filter(v=>isFinite(v)),N2=Math.min(n,B.length);if(N2<8)return setStatus('Series B needs at least 8 numeric values.');bound=1.96/Math.sqrt(N2);
     const C=ccf(A.slice(0,N2),B.slice(0,N2),Math.min(L,N2-2));lags=C.map(o=>o.lag);vals=C.map(o=>o.r);let bi2=0;vals.forEach((v,i)=>{if(Math.abs(v)>Math.abs(vals[bi2]))bi2=i});
     const nb=columns[bi].longName||columns[bi].name;title='Cross-correlation — '+nm+' vs '+nb;note='Strongest correlation r = '+fm(vals[bi2],4)+' at lag '+lags[bi2]+(lags[bi2]>0?' (B lags A by '+lags[bi2]+' samples)':lags[bi2]<0?' (A lags B by '+(-lags[bi2])+' samples)':' (in phase)')+'. Dashed lines: approximate 95% bounds ±'+fm(bound,3)+' under no correlation.'}
    else{const r=acf(A,L);let v=r;if(acT.value==='pacf'){v=pacf(r,L)}lags=v.map((_,k)=>k);vals=v;title=(acT.value==='pacf'?'Partial autocorrelation — ':'Autocorrelation — ')+nm;
     let Q=0;for(let k=1;k<=L;k++)Q+=r[k]*r[k]/(n-k);Q*=n*(n+2);let p='';try{if(P.gammaQ)p=' (p = '+fm(P.gammaQ(L/2,Q/2),3)+')'}catch(e){}
     let sig=0;for(let k=1;k<vals.length;k++)if(Math.abs(vals[k])>bound)sig++;
     note='n = '+n+'; '+sig+' of '+L+' lags outside the 95% bounds ±'+fm(bound,3)+'. Ljung–Box Q('+L+') = '+fm(Q,4)+p+(p?' — a small p-value means the series is not white noise.':'.')}
    if(acW.checked){P.addCol('Lag',lags,'X');P.addCol(bi>=0?'CCF':(acT.value==='pacf'?'PACF':'ACF'),vals)}
    setTimeout(()=>{P.chart(title,note,{type:'bar',data:{labels:lags,datasets:[
      {type:'bar',label:'r',data:vals,backgroundColor:vals.map(v=>Math.abs(v)>bound?'#d62828':'#3b6fb6'),barPercentage:.25,categoryPercentage:1},
      {type:'line',label:'+95%',data:lags.map(()=>bound),borderColor:'#666',borderDash:[6,4],pointRadius:0,borderWidth:1,fill:false},
      {type:'line',label:'−95%',data:lags.map(()=>-bound),borderColor:'#666',borderDash:[6,4],pointRadius:0,borderWidth:1,fill:false}]},
      options:{scales:{x:{title:{display:true,text:'Lag'}},y:{min:-1,max:1,title:{display:true,text:'Correlation'}}},plugins:{legend:{display:false}}}});
     setStatus(title+' computed.')},30)})}
 P.addAfter('aSpec','aACF','↔ Autocorrelation / Cross-correlation…',dialog);
 const b=document.getElementById('aACF');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.acf176=dialog;
 try{P.bump('v98',176,'Autocorrelation (ACF), partial autocorrelation (PACF, Durbin–Levinson) and cross-correlation with 95% bounds, Ljung–Box test and lag-of-maximum report')}catch(e){}
}catch(e){console.error('step176',e)}})();
;
/* ===== step 177 (plan 4/20): Convolution, Wiener deconvolution and Hilbert transform (envelope, phase, instantaneous frequency) ===== */
(function(){try{
 const P=window.PSX; if(!P||!P.fft) return;
 const pow2=n=>{let N=1;while(N<n)N<<=1;return N};
 function ifft(re,im){const N=re.length,a=re.slice(),b=im.map(v=>-v);P.fft(a,b);return{re:a.map(v=>v/N),im:b.map(v=>-v/N)}}
 function conv(x,h){const n=x.length+h.length-1,N=pow2(n),a=x.concat(new Array(N-x.length).fill(0)),b=h.concat(new Array(N-h.length).fill(0)),ai=new Array(N).fill(0),bi=new Array(N).fill(0);P.fft(a,ai);P.fft(b,bi);
  const cr=a.map((v,i)=>v*b[i]-ai[i]*bi[i]),ci=a.map((v,i)=>v*bi[i]+ai[i]*b[i]);return ifft(cr,ci).re.slice(0,n)}
 function deconv(y,h,lam){const N=pow2(y.length+h.length),a=y.concat(new Array(N-y.length).fill(0)),b=h.concat(new Array(N-h.length).fill(0)),ai=new Array(N).fill(0),bi=new Array(N).fill(0);P.fft(a,ai);P.fft(b,bi);
  let mx=0;for(let i=0;i<N;i++)mx=Math.max(mx,bi[i]*bi[i]+b[i]*b[i]);const eps=lam*mx||1e-12,cr=[],ci=[];
  for(let i=0;i<N;i++){const d=b[i]*b[i]+bi[i]*bi[i]+eps;cr.push((a[i]*b[i]+ai[i]*bi[i])/d);ci.push((ai[i]*b[i]-a[i]*bi[i])/d)}return ifft(cr,ci).re.slice(0,y.length)}
 function hilbert(x){const n=x.length,N=pow2(n),re=x.concat(new Array(N-n).fill(0)),im=new Array(N).fill(0);P.fft(re,im);
  for(let k=1;k<N/2;k++){re[k]*=2;im[k]*=2}for(let k=N/2+1;k<N;k++){re[k]=0;im[k]=0}const r=ifft(re,im);return{re:r.re.slice(0,n),im:r.im.slice(0,n)}}
 P.conv=conv;P.deconv=deconv;P.hilbert=hilbert;
 function dialog(){
  if(columns.length<1)return setStatus('Needs a numeric column.');
  showPrompt('Convolution / Deconvolution / Hilbert',
   '<label>Operation <select id="cvM"><option value="conv">Convolve A ∗ B</option><option value="deconv">Deconvolve A ÷ B (Wiener)</option><option value="hil">Hilbert envelope &amp; instantaneous frequency of A</option></select></label><br><br>'
   +'<label>Signal A<br><select id="cvA" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br>'
   +'<label>Kernel B (convolve / deconvolve)<br><select id="cvB" style="width:100%">'+P.opts(Math.min(2,columns.length-1))+'</select></label><br><br>'
   +'<label>Regularisation λ for deconvolution <input id="cvL" type="number" value="0.001" step="any" style="width:80px"></label> <span class="small">(larger = smoother, less noise)</span><br><br>'
   +'<label>Sample rate fs for Hilbert (Hz) <input id="cvF" type="number" value="1" step="any" style="width:80px"></label><br><br>'
   +'<label><input type="checkbox" id="cvN"> Normalise kernel B to unit area first</label> &nbsp; <label><input type="checkbox" id="cvW" checked> Write result to worksheet</label>',
   ()=>{
    const A=P.num(columns[+cvA.value]).filter(v=>isFinite(v)),op=cvM.value,fm=P.f,nm=columns[+cvA.value].longName||columns[+cvA.value].name;if(A.length<4)return setStatus('Signal A needs at least 4 numeric values.');
    const xy=a=>a.map((v,i)=>({x:i,y:v}));
    if(op==='hil'){const H=hilbert(A.map(v=>v-A.reduce((s,q)=>s+q,0)/A.length)),env=H.re.map((v,i)=>Math.hypot(v,H.im[i])),ph=[];let prev=0,off=0;
     H.re.forEach((v,i)=>{const p=Math.atan2(H.im[i],v);if(i&&p-prev<-Math.PI)off+=2*Math.PI;else if(i&&p-prev>Math.PI)off-=2*Math.PI;prev=p;ph.push(p+off)});
     const fs=+cvF.value>0?+cvF.value:1,inst=ph.map((p,i)=>i?(p-ph[i-1])*fs/(2*Math.PI):0);inst[0]=inst[1]||0;
     if(cvW.checked){P.addCol('Envelope',env);P.addCol('Phase (rad)',ph);P.addCol('Inst. frequency',inst)}
     const mi=inst.slice(2,-2).sort((a,b)=>a-b),med=mi.length?(mi[(mi.length-1)>>1]+mi[mi.length>>1])/2:0;
     setTimeout(()=>P.chart('Hilbert envelope — '+nm,'Median instantaneous frequency ≈ '+fm(med,5)+' (units of fs). Envelope = |analytic signal|; phase is unwrapped. Edge samples are less reliable.',{type:'scatter',data:{datasets:[
      {label:'Signal',data:xy(A),showLine:true,borderColor:'#3b6fb6',pointRadius:0,borderWidth:1,fill:false},
      {label:'Envelope',data:xy(env),showLine:true,borderColor:'#d62828',pointRadius:0,borderWidth:1.8,fill:false},
      {label:'−Envelope',data:xy(env.map(v=>-v)),showLine:true,borderColor:'#d62828',borderDash:[5,4],pointRadius:0,borderWidth:1,fill:false}]},options:{scales:{x:{type:'linear',title:{display:true,text:'Sample'}}}}}),30);
     return setStatus('Hilbert envelope computed ('+A.length+' samples).')}
    let B=P.num(columns[+cvB.value]).filter(v=>isFinite(v));if(B.length<2)return setStatus('Kernel B needs at least 2 numeric values.');
    if(cvN.checked){const s=B.reduce((a,v)=>a+v,0);if(s)B=B.map(v=>v/s)}
    const out=op==='conv'?conv(A,B):deconv(A,B,Math.max(+cvL.value||0,1e-12)),lab=op==='conv'?'A ∗ B':'A ÷ B';
    if(cvW.checked)P.addCol(op==='conv'?'Convolution':'Deconvolution',out);
    setTimeout(()=>P.chart((op==='conv'?'Convolution — ':'Deconvolution — ')+nm,op==='conv'?'Full linear convolution, length '+out.length+' = '+A.length+' + '+B.length+' − 1 (computed with the FFT).':'Wiener-regularised inverse filter, λ = '+fm(+cvL.value,3)+'. Reduce λ for sharper but noisier results.',{type:'scatter',data:{datasets:[
      {label:'A',data:xy(A),showLine:true,borderColor:'#999',pointRadius:0,borderWidth:1,fill:false},
      {label:'B (kernel)',data:xy(B),showLine:true,borderColor:'#2a9d8f',pointRadius:0,borderWidth:1,fill:false},
      {label:lab,data:xy(out),showLine:true,borderColor:'#d62828',pointRadius:0,borderWidth:1.8,fill:false}]},options:{scales:{x:{type:'linear',title:{display:true,text:'Sample'}}}}}),30);
    setStatus((op==='conv'?'Convolution':'Deconvolution')+' done ('+out.length+' points).')})}
 P.addAfter('aACF','aConv','⊛ Convolution / Deconvolution / Hilbert…',dialog);
 const b=document.getElementById('aConv');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.conv177=dialog;
 try{P.bump('v99',177,'Convolution (FFT), Wiener-regularised deconvolution and Hilbert transform: envelope, unwrapped phase and instantaneous frequency')}catch(e){}
}catch(e){console.error('step177',e)}})();
;
/* ===== step 178 (plan 5/20): Wavelet analysis — continuous wavelet scalogram (Morlet / Mexican hat / Paul) and Haar/Daubechies-4 denoising ===== */
(function(){try{
 const P=window.PSX; if(!P||!P.fft||!P.heatCanvas) return;
 const pow2=n=>{let N=1;while(N<n)N<<=1;return N};
 function cwt(x,fs,f0,f1,nf,kind,w0){const n=x.length,N=pow2(2*n),m=x.reduce((a,v)=>a+v,0)/n,re=x.map(v=>v-m).concat(new Array(N-n).fill(0)),im=new Array(N).fill(0);P.fft(re,im);
  const freqs=[],Z=[];for(let i=0;i<nf;i++)freqs.push(f0*Math.pow(f1/f0,nf>1?i/(nf-1):0));
  for(const f of freqs){const s=kind==='morlet'?w0/(2*Math.PI*f):kind==='mexh'?Math.sqrt(2.5)/(Math.PI*f):(2*4+1)/(4*Math.PI*f),rr=new Array(N),ii=new Array(N),sNorm=Math.sqrt(Math.max(1e-12,s*fs));
   for(let k=0;k<N;k++){const kk=k<=N/2?k:k-N,w=2*Math.PI*kk*fs/N;let psi=0;
    if(kind==='morlet'){psi=w>0?Math.exp(-0.5*(s*w-w0)**2):0}else if(kind==='mexh'){const u=s*w;psi=u*u*Math.exp(-u*u/2)}else{psi=w>0?Math.pow(s*w,4)*Math.exp(-s*w):0}
    psi*=sNorm;
    rr[k]=re[k]*psi;ii[k]=im[k]*psi}
   for(let k=0;k<N;k++)ii[k]=-ii[k];P.fft(rr,ii);const row=new Array(n);for(let t=0;t<n;t++){const a=rr[t]/N,b=-ii[t]/N;row[t]=a*a+b*b}Z.push(row)}
  return{freqs,Z}}
 function haar(x){const n=x.length>>1,a=[],d=[];for(let i=0;i<n;i++){a.push((x[2*i]+x[2*i+1])/Math.SQRT2);d.push((x[2*i]-x[2*i+1])/Math.SQRT2)}return[a,d]}
 function ihaar(a,d){const o=[];for(let i=0;i<a.length;i++){o.push((a[i]+d[i])/Math.SQRT2,(a[i]-d[i])/Math.SQRT2)}return o}
 const S3=Math.sqrt(3),H4=[(1+S3),(3+S3),(3-S3),(1-S3)].map(v=>v/(4*Math.SQRT2)),G4=[H4[3],-H4[2],H4[1],-H4[0]];
 function d4(x){const n=x.length,h=n>>1,a=[],d=[];for(let i=0;i<h;i++){let s=0,t=0;for(let k=0;k<4;k++){const v=x[(2*i+k)%n];s+=H4[k]*v;t+=G4[k]*v}a.push(s);d.push(t)}return[a,d]}
 function id4(a,d){const h=a.length,n=2*h,o=new Array(n).fill(0);for(let i=0;i<h;i++)for(let k=0;k<4;k++){const j=(2*i+k)%n;o[j]+=H4[k]*a[i]+G4[k]*d[i]}return o}
 function denoise(x,kind,levels,mode){let n=x.length,block=1<<levels,N=Math.ceil(n/block)*block;const pad=new Array(N);for(let i=0;i<N;i++){let idx=i<n?i:(2*n-2-i);if(idx<0)idx=-idx;pad[i]=x[Math.max(0,Math.min(n-1,idx))]}const F=kind==='haar'?haar:d4,I=kind==='haar'?ihaar:id4,det=[];let a=pad;
  for(let l=0;l<levels;l++){const r=F(a);det.push(r[1]);a=r[0]}
  const d1=det[0].map(Math.abs).sort((p,q)=>p-q),sig=(d1[(d1.length-1)>>1]+d1[d1.length>>1])/2/0.6745,thr=sig*Math.sqrt(2*Math.log(N));
  det.forEach((d,l)=>{for(let i=0;i<d.length;i++){const v=d[i],av=Math.abs(v);d[i]=mode==='hard'?(av>thr?v:0):(av>thr?Math.sign(v)*(av-thr):0)}});
  for(let l=levels-1;l>=0;l--)a=I(a,det[l]);return{y:a.slice(0,n),thr,sig}}
 P.cwt=cwt;P.waveDenoise=denoise;
 function dialog(){
  if(columns.length<1)return setStatus('Needs a numeric signal column.');
  showPrompt('Wavelet analysis',
   '<label>Operation <select id="wvM"><option value="cwt">Scalogram (continuous wavelet transform)</option><option value="den">Wavelet denoising (universal threshold)</option></select></label><br><br>'
   +'<label>Signal (Y)<br><select id="wvS" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br>'
   +'<label>Time / X column<br><select id="wvX" style="width:100%"><option value="-1">Manual sample rate…</option>'+P.opts(0)+'</select></label> <label>fs (Hz) <input id="wvF" type="number" value="1" step="any" style="width:80px"></label><br><br>'
   +'<b>Scalogram:</b> <label>Wavelet <select id="wvK"><option value="morlet">Morlet (ω₀=6)</option><option value="mexh">Mexican hat</option><option value="paul">Paul (m=4)</option></select></label> <label>Bins <input id="wvB" type="number" value="64" min="8" max="160" style="width:60px"></label><br>'
   +'<label>Min freq (Hz, 0 = auto) <input id="wvL" type="number" value="0" step="any" style="width:80px"></label> <label>Max freq (0 = auto) <input id="wvH" type="number" value="0" step="any" style="width:80px"></label> <label>Colour <select id="wvC"><option>Viridis</option><option>Plasma</option><option>Inferno</option><option>Turbo</option></select></label><br><br>'
   +'<b>Denoising:</b> <label>Wavelet <select id="wvW"><option value="d4">Daubechies-4</option><option value="haar">Haar</option></select></label> <label>Levels <input id="wvV" type="number" value="4" min="1" max="8" style="width:50px"></label> <label>Threshold <select id="wvT"><option value="soft">Soft</option><option value="hard">Hard</option></select></label><br><br>'
   +'<label><input type="checkbox" id="wvR"> Write denoised signal to the worksheet</label>',
   ()=>{
    const xi=+wvX.value;let sig=[],fs=+wvF.value;if(xi>=0&&P.xyPairs){const pr=P.xyPairs(columns[xi],columns[+wvS.value]);const pts=pr.x.map((xv,i)=>({x:xv,y:pr.y[i]})).filter(p=>isFinite(p.x)&&isFinite(p.y)).sort((a,b)=>a.x-b.x);if(pts.length>=4&&pts[pts.length-1].x>pts[0].x){const span=pts[pts.length-1].x-pts[0].x,nU=pts.length,dx=span/(nU-1);let j=0;for(let i=0;i<nU;i++){const tx=pts[0].x+i*dx;while(j<nU-2&&pts[j+1].x<tx)j++;const w=(tx-pts[j].x)/Math.max(1e-18,pts[j+1].x-pts[j].x);sig.push(pts[j].y+Math.max(0,Math.min(1,w))*(pts[j+1].y-pts[j].y))}fs=1/dx}else return setStatus('X column is not increasing.');}else{sig=P.num(columns[+wvS.value]).filter(isFinite)}
    if(sig.length<32)return setStatus('Need at least 32 numeric samples.');
    if(!(fs>0))return setStatus('Sample rate must be positive.');
    const nm=columns[+wvS.value].longName||columns[+wvS.value].name,fm=P.f;
    if(wvM.value==='den'){const R=denoise(sig,wvW.value,Math.max(1,Math.min(8,+wvV.value||4)),wvT.value),rm=Math.sqrt(sig.reduce((a,v,i)=>a+(v-R.y[i])**2,0)/sig.length);
     if(wvR.checked)P.addCol('Denoised '+nm,R.y);
     return setTimeout(()=>{P.chart('Wavelet denoising — '+nm,'Estimated noise σ ≈ '+fm(R.sig,4)+' (median absolute detail / 0.6745); universal threshold = '+fm(R.thr,4)+'. RMS removed = '+fm(rm,4)+'.',{type:'scatter',data:{datasets:[
      {label:'Original',data:sig.map((v,i)=>({x:i/fs,y:v})),showLine:true,borderColor:'#bbb',pointRadius:0,borderWidth:1,fill:false},
      {label:'Denoised',data:R.y.map((v,i)=>({x:i/fs,y:v})),showLine:true,borderColor:'#d62828',pointRadius:0,borderWidth:1.6,fill:false}]},options:{scales:{x:{type:'linear',title:{display:true,text:'Time (s)'}}}}});setStatus('Wavelet denoising done.')},30)}
    const nf=Math.max(8,Math.min(160,+wvB.value||64)),f1=+wvH.value>0?Math.min(+wvH.value,fs/2):fs/2.2,f0=+wvL.value>0?+wvL.value:Math.max(4*fs/sig.length,f1/200);
    if(!(f1>f0))return setStatus('Max frequency must exceed min frequency.');
    const maxN=2048,step=Math.ceil(sig.length/maxN),xs=step>1?Array.from({length:Math.floor(sig.length/step)},(_,bi)=>{let s=0;for(let q=0;q<step;q++)s+=sig[bi*step+q];return s/step}):sig,fs2=fs/step,R=cwt(xs,fs2,f0,Math.min(f1,fs2/2.2),nf,wvK.value,6),db=R.Z.map(r=>r.map(v=>10*Math.log10(Math.max(v,1e-300))));
    let top=-Infinity;db.forEach(r=>r.forEach(v=>{if(v>top)top=v}));const Zc=db.map(r=>r.map(v=>Math.max(v,top-60)));
    setTimeout(()=>{P.heatCanvas('Wavelet scalogram — '+nm,'<b>Wavelet</b> '+wvK.value+' &nbsp;|&nbsp; <b>fs</b> '+fm(fs2,5)+' Hz'+(step>1?' (signal decimated ×'+step+')':'')+' &nbsp;|&nbsp; <b>frequency</b> '+fm(R.freqs[0],4)+'–'+fm(R.freqs[nf-1],4)+' Hz (log spaced) &nbsp;|&nbsp; 60 dB range. Edge effects (cone of influence) affect the first and last few cycles at low frequency.',Zc,0,(xs.length-1)/fs2,R.freqs[0],R.freqs[nf-1],'Time (s)','Frequency (Hz)',wvC.value,'dB',true)},30);
    setStatus('Scalogram: '+nf+' frequency bins × '+xs.length+' samples.')})}
 P.addAfter('aConv','aWave','🌊 Wavelet scalogram / denoise…',dialog);
 const b=document.getElementById('aWave');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.wave178=dialog;
 try{P.bump('v100',178,'Wavelet analysis: continuous wavelet scalogram (Morlet, Mexican hat, Paul; log-spaced frequencies) and Haar / Daubechies-4 denoising with universal soft/hard thresholding')}catch(e){}
}catch(e){console.error('step178',e)}})();
;
/* ===== step 179 (plan 6/20): ODE solver — adaptive Dormand–Prince RK45 for systems of equations, parameters, examples, time series / phase plane ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const EX={osc:{n:'Damped oscillator',eq:"x' = v\nv' = -w^2*x - c*v\nw = 2\nc = 0.2",ic:'x=1, v=0',t1:30},
  lv:{n:'Lotka–Volterra predator–prey',eq:"x' = a*x - b*x*y\ny' = -c*y + d*x*y\na = 1.1\nb = 0.4\nc = 0.4\nd = 0.1",ic:'x=10, y=5',t1:60},
  lor:{n:'Lorenz attractor',eq:"x' = s*(y - x)\ny' = x*(r - z) - y\nz' = x*y - b*z\ns = 10\nr = 28\nb = 8/3",ic:'x=1, y=1, z=1',t1:40},
  sir:{n:'SIR epidemic',eq:"S' = -beta*S*I/N\nI' = beta*S*I/N - gamma*I\nR' = gamma*I\nbeta = 0.4\ngamma = 0.1\nN = 1000",ic:'S=990, I=10, R=0',t1:160},
  dec:{n:'Radioactive decay chain',eq:"A' = -k1*A\nB' = k1*A - k2*B\nC' = k2*B\nk1 = 0.5\nk2 = 0.1",ic:'A=100, B=0, C=0',t1:40}};
 const OK=/^[\w\s+\-*\/().,^<>=!&|?:]+$/;
 function parse(txt,ics){const vars=[],ex=[],par={};
  txt.split('\n').map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).forEach(l=>{let m=l.match(/^(?:d\s*)?([A-Za-z_]\w*)\s*(?:'|\/dt)\s*=\s*(.+)$/);
   if(m){if(!OK.test(m[2]))throw new Error('Unsupported characters in: '+l);vars.push(m[1]);ex.push(m[2].replace(/\^/g,'**'));return}
   m=l.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);if(m){if(!OK.test(m[2]))throw new Error('Unsupported characters in: '+l);par[m[1]]=m[2].replace(/\^/g,'**');return}
   throw new Error('Cannot read line: '+l)});
  if(!vars.length)throw new Error("Write equations like  x' = expression");
  const y0=vars.map(()=>NaN);ics.split(/[,;\n]/).forEach(s=>{const m=s.trim().match(/^([A-Za-z_]\w*)\s*(?:\(0\))?\s*=\s*(.+)$/);if(m){const i=vars.indexOf(m[1]);if(i>=0)y0[i]=m[2]}});
  const pv=Object.keys(par),p={};
  try{pv.forEach(k=>{p[k]=window.__psSafeCompile(par[k],pv)(p)})}catch(e){throw new Error('Parameter error: '+e.message)}
  const cv=y0.map((v,i)=>{if(v!==v)throw new Error('Missing initial value for '+vars[i]);return window.__psSafeCompile(v,pv)(p)});
  const compiledEx=ex.map(e=>window.__psSafeCompile(e,['t',...vars,...pv]));
  const f=(t,Y,pm)=>{const env=Object.create(null);env.t=t;vars.forEach((v,i)=>{env[v]=Y[i]});pv.forEach(k=>{env[k]=pm[k]});return compiledEx.map(fn=>fn(env))};
  return{vars,f,p,y0:cv}}
 function rk45(f,p,t0,t1,y0,tol,maxSteps){const n=y0.length,c=[0,1/5,3/10,4/5,8/9,1,1],A=[[],[1/5],[3/40,9/40],[44/45,-56/15,32/9],[19372/6561,-25360/2187,64448/6561,-212/729],[9017/3168,-355/33,46732/5247,49/176,-5103/18656],[35/384,0,500/1113,125/192,-2187/6784,11/84]],
   b5=[35/384,0,500/1113,125/192,-2187/6784,11/84,0],b4=[5179/57600,0,7571/16695,393/640,-92097/339200,187/2100,1/40];
  let t=t0,y=y0.slice(),h=(t1-t0)/100,T=[t],Y=[y.slice()],steps=0,rej=0;const dir=Math.sign(t1-t0)||1;
  while((t1-t)*dir>1e-14*Math.abs(t1)&&steps<maxSteps){if((t+h-t1)*dir>0)h=t1-t;const k=[f(t,y,p)];
   for(let s=1;s<7;s++){const yy=y.map((v,i)=>{let a=v;for(let j=0;j<s&&j<A[s].length;j++)a+=h*A[s][j]*k[j][i];return a});k.push(f(t+c[s]*h,yy,p))}
   let err=0;const yn=y.map((v,i)=>{let a=v,e=0;for(let j=0;j<7;j++){a+=h*(j<6?b5[j]:0)*k[j][i];e+=h*(b5[j]-b4[j])*k[j][i]}const sc=tol*(1+Math.max(Math.abs(v),Math.abs(a)));err=Math.max(err,Math.abs(e)/sc);return a});
   if(!isFinite(err))throw new Error('Solution blew up (NaN/∞) — check the equations or shorten the time span');
   if(err<=1){t+=h;y=yn;T.push(t);Y.push(y.slice());steps++}else rej++;h*=Math.min(5,Math.max(.2,.9*Math.pow(err||1e-10,-.2)));if(Math.abs(h)<1e-14*Math.max(1,Math.abs(t)))throw new Error('Step size underflow — the system may be too stiff')}
  return{T,Y,steps,rej,done:(t1-t)*dir<=1e-9*Math.max(1,Math.abs(t1))}}
 P.rk45=rk45;P.odeParse=parse;
 function resample(T,Y,N){const o=[],n=T.length;let j=0;for(let i=0;i<N;i++){const t=T[0]+(T[n-1]-T[0])*i/(N-1);while(j<n-2&&T[j+1]<t)j++;const w=T[j+1]>T[j]?(t-T[j])/(T[j+1]-T[j]):0;o.push(Y[j].map((v,q)=>v+w*(Y[Math.min(j+1,n-1)][q]-v)))}return o}
 function dialog(){
  const e0=EX.osc;
  showPrompt('ODE solver (Runge–Kutta 4/5)',
   '<label>Example <select id="odX">'+Object.keys(EX).map(k=>'<option value="'+k+'">'+EX[k].n+'</option>').join('')+'</select></label><br><br>'
   +'<label>Equations (one per line: <code>x\' = expression</code>; other lines like <code>k = 2</code> are constants)<br><textarea id="odE" rows="7" style="width:100%;font-family:monospace">'+e0.eq+'</textarea></label><br>'
   +'<label>Initial values <input id="odI" style="width:60%" value="'+e0.ic+'"></label><br><br>'
   +'<label>t start <input id="odA" type="number" value="0" step="any" style="width:70px"></label> <label>t end <input id="odB" type="number" value="'+e0.t1+'" step="any" style="width:70px"></label> <label>Tolerance <select id="odT"><option value="1e-4">1e-4</option><option value="1e-6" selected>1e-6</option><option value="1e-8">1e-8</option></select></label><br><br>'
   +'<label>Output points <input id="odN" type="number" value="500" min="10" max="20000" style="width:70px"></label> <label>Plot <select id="odP"><option value="ts">Time series</option><option value="ph">Phase plane (first two variables)</option></select></label><br><br>'
   +'<label><input type="checkbox" id="odW" checked> Write t and the solution to the worksheet</label>',
   ()=>{
    try{const R=parse(odE.value,odI.value),t0=+odA.value,t1=+odB.value;if(!(t1!==t0))return setStatus('End time must differ from start time.');
     const S=rk45(R.f,R.p,t0,t1,R.y0,+odT.value,200000),N=Math.max(10,Math.min(20000,+odN.value||500)),U=resample(S.T,S.Y,N),ts=U.map((_,i)=>t0+(t1-t0)*i/(N-1));
     if(odW.checked){P.addCol('t',ts,'X');R.vars.forEach((v,i)=>P.addCol(v,U.map(r=>r[i])))}
     const col=['#3b6fb6','#d62828','#2a9d8f','#e9a800','#8a4fb3','#555'],ph=odP.value==='ph'&&R.vars.length>1;
     const ds=ph?[{label:R.vars[1]+' vs '+R.vars[0],data:U.map(r=>({x:r[0],y:r[1]})),showLine:true,borderColor:col[0],pointRadius:0,borderWidth:1.3,fill:false}]
      :R.vars.map((v,i)=>({label:v,data:U.map((r,q)=>({x:ts[q],y:r[i]})),showLine:true,borderColor:col[i%6],pointRadius:0,borderWidth:1.6,fill:false}));
     const note='Dormand–Prince RK45: '+S.steps+' accepted steps, '+S.rej+' rejected, tolerance '+odT.value+(S.done?'':' — <b style="color:#c0392b">stopped before reaching t end (step limit)</b>')+'. Final: '+R.vars.map((v,i)=>v+' = '+P.f(U[N-1][i],5)).join(', ')+'.';
     setTimeout(()=>P.chart('ODE solution',note,{type:'scatter',data:{datasets:ds},options:{scales:{x:{type:'linear',title:{display:true,text:ph?R.vars[0]:'t'}},y:{title:{display:true,text:ph?R.vars[1]:''}}}}}),30);
     setStatus('ODE solved with '+S.steps+' adaptive steps.')}
    catch(e){setStatus('ODE solver: '+e.message)}})
  setTimeout(()=>{const s=document.getElementById('odX');if(s)s.onchange=()=>{const e=EX[s.value];odE.value=e.eq;odI.value=e.ic;odB.value=e.t1;odA.value=0}},50)}
 P.addAfter('aWave','aODE','∂ ODE Solver (Runge–Kutta)…',dialog);
 const b=document.getElementById('aODE');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.ode179=dialog;
 try{P.bump('v101',179,'ODE solver: adaptive Dormand–Prince RK45 for systems of equations with constants, five built-in examples (oscillator, Lotka–Volterra, Lorenz, SIR, decay chain), time-series or phase-plane plot, worksheet output')}catch(e){}
}catch(e){console.error('step179',e)}})();
