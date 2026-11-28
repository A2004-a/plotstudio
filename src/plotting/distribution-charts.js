/* ===== step 108 (plan 5/20): Box Plot Pro — Tukey / min-max / 5-95% / mean±SD whiskers, outliers, mean marker, notches, data points, group-by category, vertical or horizontal ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf','#7f7f7f','#bcbd22'];
  window._psBoxPro=window._psBoxPro||null;
  const qn=(s,p)=>{ const i=(s.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return s[lo]+(s[hi]-s[lo])*(i-lo); };
  function stat(a,wt){
    const s=a.slice().sort((x,y)=>x-y), n=s.length, q1=qn(s,.25), med=qn(s,.5), q3=qn(s,.75), iqr=q3-q1, m=s.reduce((x,y)=>x+y,0)/n, sd=n>1?Math.sqrt(s.reduce((x,y)=>x+(y-m)**2,0)/(n-1)):0;
    let lo,hi;
    if(wt==='minmax'){ lo=s[0]; hi=s[n-1]; }
    else if(wt==='pct'){ lo=qn(s,.05); hi=qn(s,.95); }
    else if(wt==='sd'){ lo=m-sd; hi=m+sd; }
    else { const a1=q1-1.5*iqr, b1=q3+1.5*iqr; lo=s.find(v=>v>=a1); hi=s.slice().reverse().find(v=>v<=b1); }
    const out=wt==='minmax'?[]:s.filter(v=>v<lo||v>hi);
    return {n,q1,med,q3,iqr,mean:m,sd,lo,hi,out,min:s[0],max:s[n-1],notch:1.58*iqr/Math.sqrt(n),raw:s};
  }
  function build(o){
    const groups=[];
    if(o.mode==='group'){ const y=columns[o.y], g=columns[o.g], map={}, order=[];
      for(let r=0;r<numRows;r++){ const v=parseFloat(y.values[r]), k=String(g.values[r]).trim(); if(!isFinite(v)||k==='') continue; if(!map[k]){ map[k]=[]; order.push(k); } map[k].push(v); }
      order.forEach(k=>groups.push({name:k,vals:map[k]})); }
    else o.cols.forEach(ci=>{ const v=columns[ci].values.map(parseFloat).filter(isFinite); if(v.length) groups.push({name:columns[ci].longName||columns[ci].name,vals:v}); });
    return groups.filter(g=>g.vals.length).map(g=>Object.assign({name:g.name},stat(g.vals,o.whisker)));
  }
  let seed=7; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  function draw(c,o,S){
    const ia=c.options.indexAxis==='y'?c.scales.y:c.scales.x, va=c.options.indexAxis==='y'?c.scales.x:c.scales.y, horiz=c.options.indexAxis==='y', ctx=c.ctx;
    const cw=(horiz?ia.height:ia.width)/S.length, bw=cw*o.boxW, P=(v,cp)=>horiz?[va.getPixelForValue(v),cp]:[cp,va.getPixelForValue(v)];
    const L=(a,b)=>{ const p=P(a[0],a[1]),q=P(b[0],b[1]); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); };
    const T=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();;
    seed=7; ctx.save();
    S.forEach((s,i)=>{ const cp=ia.getPixelForValue(i), col=o.perBox?PAL[i%PAL.length]:o.color, h=bw/2, ink=T.ink;
      const pt=(v,d)=>P(v,cp+d); ctx.lineWidth=o.lw; ctx.strokeStyle=ink; ctx.setLineDash([]);
      ctx.beginPath(); const nt=o.notch?Math.min(s.notch,(s.q3-s.q1)/2*0.98):0, ns=h*0.5, pts=[];
      if(o.notch&&nt>0){ [[s.q1,-h],[s.q1,h],[s.med-nt,h],[s.med,ns],[s.med+nt,h],[s.q3,h],[s.q3,-h],[s.med+nt,-h],[s.med,-ns],[s.med-nt,-h]]; }
      const poly=(o.notch&&nt>0)?[[s.q1,-h],[s.q1,h],[s.med-nt,h],[s.med-nt,ns],[s.med,0],[s.med+nt,ns],[s.med+nt,h],[s.q3,h],[s.q3,-h],[s.med+nt,-h],[s.med+nt,-ns],[s.med,0],[s.med-nt,-ns],[s.med-nt,-h]]:[[s.q1,-h],[s.q1,h],[s.q3,h],[s.q3,-h]];
      poly.forEach((q,k)=>{ const p=pt(q[0],q[1]); k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]); }); ctx.closePath();
      ctx.globalAlpha=o.alpha; ctx.fillStyle=col; ctx.fill(); ctx.globalAlpha=1; ctx.stroke();
      ctx.beginPath(); L([s.med,cp-h*(o.notch?0.5:1)],[s.med,cp+h*(o.notch?0.5:1)]); ctx.lineWidth=o.lw*1.8; ctx.stroke(); ctx.lineWidth=o.lw;
      ctx.beginPath(); L([s.q3,cp],[s.hi,cp]); L([s.q1,cp],[s.lo,cp]); const cp2=h*0.5; L([s.hi,cp-cp2],[s.hi,cp+cp2]); L([s.lo,cp-cp2],[s.lo,cp+cp2]); ctx.stroke();
      if(o.points){ ctx.fillStyle=T.dark?'rgba(226,232,240,.45)':'rgba(0,0,0,.35)'; s.raw.forEach(v=>{ const p=pt(v,(rnd()-.5)*bw*.8); ctx.beginPath(); ctx.arc(p[0],p[1],2.2,0,6.2832); ctx.fill(); }); }
      else if(o.outliers){ ctx.strokeStyle=ink; ctx.fillStyle=T.paper; s.out.forEach(v=>{ const p=pt(v,0); ctx.beginPath(); ctx.arc(p[0],p[1],3.2,0,6.2832); ctx.fill(); ctx.stroke(); }); }
      if(o.mean){ const p=pt(s.mean,0), r=5; ctx.beginPath(); ctx.moveTo(p[0],p[1]-r); ctx.lineTo(p[0]+r,p[1]); ctx.lineTo(p[0],p[1]+r); ctx.lineTo(p[0]-r,p[1]); ctx.closePath(); ctx.fillStyle=T.paper; ctx.fill(); ctx.strokeStyle=ink; ctx.stroke(); }
      if(o.n){ ctx.fillStyle=T.dim; ctx.font='11px Arial,sans-serif'; ctx.textAlign='center'; const p=horiz?[va.right-4,cp]:[cp,va.top+11]; if(horiz){ ctx.textAlign='right'; ctx.textBaseline='middle'; } ctx.fillText('n='+s.n,p[0],p[1]); } });
    ctx.restore();
  }
  function plot(o){
    const S=build(o); if(!S.length) return setStatus('No numeric data for the box plot.');
    switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
    const cv=$('mainChart'), horiz=o.horiz, ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555';
    let lo=__psMin(S.map(s=>o.points||o.whisker==='minmax'?s.min:Math.min(s.lo,s.out.length?s.out[0]:s.lo))), hi=__psMax(S.map(s=>o.points||o.whisker==='minmax'?s.max:Math.max(s.hi,s.out.length?s.out[s.out.length-1]:s.hi)));
    if(o.mean){ lo=Math.min(lo,__psMin(S.map(s=>s.mean))); hi=Math.max(hi,__psMax(S.map(s=>s.mean))); }
    const pad=(hi-lo||1)*.08, vAx={min:lo-pad,max:hi+pad,title:{display:true,text:o.title||'Value',color:ink},ticks:{color:ink}};
    const iAx={ticks:{color:ink},grid:{display:false}};
    chart=new Chart(cv.getContext('2d'),{type:'bar',data:{labels:S.map(s=>s.name),datasets:[{label:'box',data:S.map(()=>null)}]},
      options:{indexAxis:horiz?'y':'x',responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{enabled:false}},scales:horiz?{x:vAx,y:iAx}:{x:iAx,y:vAx}},
      plugins:[{id:'psBoxProDraw',afterDatasetsDraw(c){ draw(c,o,S); }}]});
    window._psBoxPro=o; window._psBoxStats=S;
    const f=v=>(+Number(v).toPrecision(5)); setStatus('Box plot: '+S.map(s=>s.name+' median '+f(s.med)+' (n='+s.n+')').join('; ').slice(0,220));
  }
  R.add('Box Plot Pro…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]), cur=H2.cur(), last=window._psBoxPro||{};
    const checks=columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="bxC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type!=='X')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join('');
    const copt=columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>').join('');
    showPrompt('Box Plot Pro',
      '<label>Data <select class="num" id="bxMode"><option value="cols">One box per ticked column</option><option value="group">One box per category (group by column)</option></select></label>'+
      '<div style="max-height:110px;overflow:auto;border:1px solid #9fc4d6;padding:4px 6px;margin:6px 0">'+checks+'</div>'+
      '<div id="bxGrp" style="display:none"><label>Values <select class="num" id="bxY">'+copt+'</select></label> <label>Group by <select class="num" id="bxG">'+copt+'</select></label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Whiskers <select class="num" id="bxW"><option value="tukey">1.5 × IQR (Tukey)</option><option value="minmax">Min – Max</option><option value="pct">5th – 95th percentile</option><option value="sd">Mean ± SD</option></select></label>'+
      '<label>Orientation <select class="num" id="bxO"><option value="v">vertical</option><option value="h">horizontal</option></select></label></div>'+
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px"><label><input type="checkbox" id="bxOut" checked> outliers</label><label><input type="checkbox" id="bxMean" checked> mean ◇</label><label><input type="checkbox" id="bxNotch"> notches (95% CI of median)</label><label><input type="checkbox" id="bxPts"> all data points</label><label><input type="checkbox" id="bxN"> show n</label><label><input type="checkbox" id="bxPB" checked> color per box</label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Color <input type="color" id="bxK" value="#1f77b4"></label><label>Box width <input type="number" class="num" id="bxBW" value="0.5" min="0.1" max="0.95" step="0.05" style="width:60px"></label><label>Fill <input type="number" class="num" id="bxA" value="0.35" min="0" max="1" step="0.05" style="width:60px"></label><label>Line <input type="number" class="num" id="bxL" value="1.5" min="0.5" max="6" step="0.5" style="width:55px"></label><label>Axis title <input class="num" id="bxT" value="Value" style="width:110px"></label></div>',
      ()=>{ const mode=$('bxMode').value, cols=[].slice.call(document.querySelectorAll('.bxC')).filter(e=>e.checked).map(e=>+e.value);
        if(mode==='cols'&&!cols.length) return setStatus('Tick at least one column.');
        plot({mode,cols,y:+$('bxY').value,g:+$('bxG').value,whisker:$('bxW').value,horiz:$('bxO').value==='h',outliers:$('bxOut').checked,mean:$('bxMean').checked,notch:$('bxNotch').checked,points:$('bxPts').checked,n:$('bxN').checked,perBox:$('bxPB').checked,color:$('bxK').value,boxW:parseFloat($('bxBW').value)||.5,alpha:parseFloat($('bxA').value),lw:parseFloat($('bxL').value)||1.5,title:$('bxT').value}); });
    setTimeout(()=>{ const m=$('bxMode'); if(m) m.onchange=()=>{ $('bxGrp').style.display=m.value==='group'?'block':'none'; }; },30);
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Box Plot Pro…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label==='Box Plot Pro…'); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v69',108,'Box Plot Pro: Tukey / min-max / 5-95% / mean±SD whiskers, outliers, mean marker, notches, data points, group-by category, horizontal');
})();
;
/* ===== step 109 (plan 6/20): Histogram Pro — Sturges / Scott / Freedman–Diaconis / fixed width / fixed count bins, count · % · density axis, normal curve and KDE overlays, rug, stats box, bin table to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const qn=(s,p)=>{ const i=(s.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return s[lo]+(s[hi]-s[lo])*(i-lo); };
  function compute(v,o){
    const s=v.slice().sort((a,b)=>a-b), n=s.length, mn=s[0], mx=s[n-1], m=s.reduce((a,b)=>a+b,0)/n, sd=n>1?Math.sqrt(s.reduce((a,b)=>a+(b-m)**2,0)/(n-1)):0, iqr=qn(s,.75)-qn(s,.25), rng=(mx-mn)||1;
    let w; if(o.rule==='width') w=o.val; else if(o.rule==='count') w=rng/Math.max(1,Math.round(o.val));
    else if(o.rule==='scott') w=3.49*sd*Math.pow(n,-1/3); else if(o.rule==='fd') w=2*iqr*Math.pow(n,-1/3); else w=rng/Math.ceil(Math.log2(n)+1);
    if(!(w>0)||!isFinite(w)) w=rng/10; if(rng/w>400) w=rng/400;
    const st=(o.start!=null&&isFinite(o.start))?o.start:Math.floor(mn/w)*w, k=Math.max(1,Math.ceil((mx-st)/w+1e-12)), counts=new Array(k).fill(0);
    s.forEach(x=>{ let b=Math.floor((x-st)/w+1e-12); if(b>=k) b=k-1; if(b<0) return; counts[b]++; });
    const skew=sd>0?s.reduce((a,b)=>a+((b-m)/sd)**3,0)*n/((n-1)*(n-2)||1):0;
    return {s,n,mn,mx,m,sd,iqr,w,st,k,counts,skew};
  }
  function draw(c,o,H){
    const X=c.scales.x,Y=c.scales.y,ca=c.chartArea,ctx=c.ctx, f=o.axis==='count'?1:o.axis==='pct'?100/H.n:1/(H.n*H.w), gap=o.gap;
    ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
    for(let i=0;i<H.k;i++){ const x0=X.getPixelForValue(H.st+i*H.w)+gap/2, x1=X.getPixelForValue(H.st+(i+1)*H.w)-gap/2, y=Y.getPixelForValue(H.counts[i]*f), yb=Y.getPixelForValue(0);
      const _ht=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();; ctx.globalAlpha=o.alpha; ctx.fillStyle=o.color; ctx.fillRect(x0,y,Math.max(1,x1-x0),yb-y); ctx.globalAlpha=1; ctx.strokeStyle=_ht.ink; ctx.lineWidth=1; ctx.strokeRect(x0+.5,y+.5,Math.max(1,x1-x0)-1,yb-y); }
    const _ht=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();;
    const curve=(fn,col,lw,dash)=>{ ctx.beginPath(); ctx.strokeStyle=col; ctx.lineWidth=lw; ctx.setLineDash(dash||[]); const a=H.st-H.w, b=H.st+(H.k+1)*H.w; for(let i=0;i<=240;i++){ const x=a+(b-a)*i/240, y=fn(x)*H.n*H.w*f; const px=X.getPixelForValue(x), py=Y.getPixelForValue(y); i?ctx.lineTo(px,py):ctx.moveTo(px,py); } ctx.stroke(); ctx.setLineDash([]); };
    if(o.normal&&H.sd>0) curve(x=>Math.exp(-0.5*((x-H.m)/H.sd)**2)/(H.sd*2.5066283),'#d62728',2);
    if(o.kde&&H.sd>0){ const bw=0.9*Math.min(H.sd,H.iqr/1.34||H.sd)*Math.pow(H.n,-0.2); curve(x=>{ let t=0; for(let i=0;i<H.s.length;i++){ const u=(x-H.s[i])/bw; t+=Math.exp(-0.5*u*u); } return t/(H.n*bw*2.5066283); },'#2ca02c',2,[6,3]); }
    if(o.rug){ ctx.strokeStyle=_ht.dark?'rgba(226,232,240,.55)':'rgba(0,0,0,.5)'; ctx.lineWidth=1; ctx.beginPath(); const yb=ca.bottom; H.s.forEach(v=>{ const px=X.getPixelForValue(v); ctx.moveTo(px,yb); ctx.lineTo(px,yb-6); }); ctx.stroke(); }
    ctx.restore();
    if(o.stats){ const fm=v=>String(+Number(v).toPrecision(4)), L=['n = '+H.n,'mean = '+fm(H.m),'SD = '+fm(H.sd),'skew = '+fm(H.skew),'bin = '+fm(H.w)]; if(o.normal) L.push('— normal fit'); if(o.kde) L.push('-- KDE');
      ctx.save(); ctx.font='12px Arial,sans-serif'; const w=__psMax(L.map(t=>ctx.measureText(t).width))+14, h=L.length*16+8, x0=ca.right-w-6, y0=ca.top+6;
      ctx.fillStyle=_ht.cardBg; ctx.fillRect(x0,y0,w,h); ctx.strokeStyle=_ht.border; ctx.strokeRect(x0+.5,y0+.5,w,h); ctx.fillStyle=_ht.ink; ctx.textBaseline='middle'; L.forEach((t,i)=>ctx.fillText(t,x0+7,y0+14+i*16)); ctx.restore(); }
  }
  R.add('Histogram Pro…',()=>{
    const cur=H2.cur(); if(cur<0) return setStatus('Select the column to histogram first.');
    showPrompt('Histogram Pro',
      '<label>Column<br><select class="num" style="width:100%" id="hsC">'+H2.opts(cur)+'</select></label><br><br>'+
      '<label>Bins <select class="num" id="hsR"><option value="sturges">Sturges</option><option value="scott">Scott</option><option value="fd">Freedman–Diaconis</option><option value="count">Fixed number of bins</option><option value="width">Fixed bin width</option></select></label> <label>value <input class="num" id="hsV" style="width:70px" placeholder="count / width"></label> <label>start <input class="num" id="hsS" style="width:70px" placeholder="auto"></label><br><br>'+
      '<label>Y axis <select class="num" id="hsA"><option value="count">Count</option><option value="pct">Percent of data</option><option value="dens">Probability density</option></select></label><br><br>'+
      '<div style="display:flex;gap:12px;flex-wrap:wrap"><label><input type="checkbox" id="hsN" checked> normal curve</label><label><input type="checkbox" id="hsK"> KDE curve</label><label><input type="checkbox" id="hsRg"> rug</label><label><input type="checkbox" id="hsT" checked> stats box</label><label><input type="checkbox" id="hsW"> write bin table to worksheet</label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Color <input type="color" id="hsK1" value="#4c78a8"></label><label>Fill <input type="number" class="num" id="hsF" value="0.7" min="0.1" max="1" step="0.1" style="width:55px"></label><label>Gap px <input type="number" class="num" id="hsG" value="1" min="0" max="10" style="width:55px"></label></div>',
      ()=>{ const ci=+$('hsC').value, v=columns[ci].values.map(parseFloat).filter(isFinite); if(v.length<3) return setStatus('Need at least 3 numeric values.');
        const o={rule:$('hsR').value,val:parseFloat($('hsV').value),start:parseFloat($('hsS').value),axis:$('hsA').value,normal:$('hsN').checked,kde:$('hsK').checked,rug:$('hsRg').checked,stats:$('hsT').checked,color:$('hsK1').value,alpha:parseFloat($('hsF').value)||.7,gap:parseFloat($('hsG').value)||0};
        if((o.rule==='width'||o.rule==='count')&&!(o.val>0)) return setStatus('Type a positive bin '+(o.rule==='width'?'width':'count')+'.');
        const H=compute(v,o), f=o.axis==='count'?1:o.axis==='pct'?100/H.n:1/(H.n*H.w);
        if($('hsW').checked) H2.addCols([['Bin start',Array.from({length:H.k},(_,i)=>H.st+i*H.w)],['Bin center',Array.from({length:H.k},(_,i)=>H.st+(i+.5)*H.w)],['Count',H.counts],['Percent',H.counts.map(c=>c*100/H.n)]]);
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555', top=__psMax(H.counts)*f;
        let peak=top; if(o.normal&&H.sd>0) peak=Math.max(peak,H.n*H.w*f/(H.sd*2.5066283));
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'h',data:[],pointRadius:0}]},
          options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{enabled:false}},
            scales:{x:{type:'linear',min:H.st-H.w*(o.normal?1:0.3),max:H.st+(H.k+(o.normal?1:0.3))*H.w,title:{display:true,text:columns[ci].longName||columns[ci].name,color:ink},ticks:{color:ink}},
                    y:{min:0,max:peak*1.1,title:{display:true,text:o.axis==='count'?'Count':o.axis==='pct'?'Percent (%)':'Density',color:ink},ticks:{color:ink}}}},
          plugins:[{id:'psHistProDraw',afterDatasetsDraw(c){ draw(c,o,H); }}]});
        setStatus('Histogram: '+H.k+' bins of width '+(+H.w.toPrecision(4))+', n = '+H.n+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Histogram Pro…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label==='Histogram Pro…'); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v70',109,'Histogram Pro: Sturges/Scott/FD/fixed bins, count·%·density, normal and KDE overlays, rug, stats box, bin table');
})();
;
/* ===== step 110 (plan 7/20): Dot / Lollipop / Bar+Points Pro — bars with individual points, lollipop, strip/dot plot with mean ± SD/SEM/CI, bee-swarm or jitter, group-by category, horizontal ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf','#7f7f7f','#bcbd22'];
  function tq(df){ const z=1.959964; if(window.PSX&&PSX.stat&&typeof PSX.stat.qt==='function'){ try{ const v=PSX.stat.qt(0.975,df); if(isFinite(v)&&v>0) return v; }catch(_){} }
    return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df); }
  function groups(o){
    const out=[];
    if(o.mode==='group'){ const y=columns[o.y], g=columns[o.g], map={}, order=[]; for(let r=0;r<numRows;r++){ const v=parseFloat(y.values[r]), k=String(g.values[r]).trim(); if(!isFinite(v)||k==='') continue; if(!map[k]){ map[k]=[]; order.push(k); } map[k].push(v); } order.forEach(k=>out.push({name:k,v:map[k]})); }
    else o.cols.forEach(ci=>{ const v=columns[ci].values.map(parseFloat).filter(isFinite); if(v.length) out.push({name:columns[ci].longName||columns[ci].name,v}); });
    return out.map(g=>{ const n=g.v.length, m=g.v.reduce((a,b)=>a+b,0)/n, sd=n>1?Math.sqrt(g.v.reduce((a,b)=>a+(b-m)**2,0)/(n-1)):0;
      const e=o.err==='none'||n<2?0:o.err==='sd'?sd:o.err==='sem'?sd/Math.sqrt(n):tq(n-1)*sd/Math.sqrt(n); return {name:g.name,v:g.v,n,m,sd,e}; });
  }
  let seed=11; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  function draw(c,o,G){
    const horiz=c.options.indexAxis==='y', ia=horiz?c.scales.y:c.scales.x, va=horiz?c.scales.x:c.scales.y, ctx=c.ctx, cw=(horiz?ia.height:ia.width)/G.length, half=cw*o.w/2;
    const T=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();;
    const P=(v,cp)=>horiz?[va.getPixelForValue(v),cp]:[cp,va.getPixelForValue(v)], base=va.getPixelForValue(0>va.min?0:va.min); seed=11; ctx.save();
    G.forEach((g,i)=>{ const cp=ia.getPixelForValue(i), col=o.perGroup?PAL[i%PAL.length]:o.color, pm=P(g.m,cp), p0=P(0>va.min?0:va.min,cp);
      if(o.style==='bar'){ const a=P(0>va.min?0:va.min,cp-half), b=P(g.m,cp+half); ctx.globalAlpha=o.alpha; ctx.fillStyle=col; ctx.fillRect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])); ctx.globalAlpha=1; ctx.strokeStyle=T.ink; ctx.lineWidth=1.2; ctx.strokeRect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])); }
      else if(o.style==='lolli'){ ctx.strokeStyle=col; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(p0[0],p0[1]); ctx.lineTo(pm[0],pm[1]); ctx.stroke(); ctx.fillStyle=col; ctx.beginPath(); ctx.arc(pm[0],pm[1],o.r+3,0,6.2832); ctx.fill(); ctx.strokeStyle=T.ink; ctx.lineWidth=1; ctx.stroke(); }
      if(o.points){ const placed=[]; const order=g.v.slice().sort((a,b)=>a-b); ctx.fillStyle=o.style==='strip'?col:(T.dark?'rgba(226,232,240,.7)':'rgba(20,20,20,.65)'); ctx.strokeStyle=T.paper; ctx.lineWidth=.8;
        order.forEach(v=>{ const pv=P(v,cp), vp=horiz?pv[0]:pv[1]; let off=0;
          if(o.spread==='swarm'){ const d=o.r*2+1; for(let k=0;k<60;k++){ const t=Math.ceil(k/2)*d*(k%2?1:-1)*(k?1:0); let ok=true; for(let j=0;j<placed.length;j++){ const dx=t-placed[j][0], dy=vp-placed[j][1]; if(dx*dx+dy*dy<d*d){ ok=false; break; } } if(ok){ off=t; break; } } placed.push([off,vp]); if(Math.abs(off)>half) off=Math.sign(off)*half; }
          else off=(rnd()-.5)*half*1.4;
          const q=horiz?[pv[0],cp+off]:[cp+off,pv[1]]; ctx.beginPath(); ctx.arc(q[0],q[1],o.r,0,6.2832); ctx.fill(); ctx.stroke(); }); }
      if(g.e>0){ const a=P(g.m-g.e,cp), b=P(g.m+g.e,cp), cap=Math.min(half*.5,12); ctx.strokeStyle=T.ink; ctx.lineWidth=1.8; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]);
        if(horiz){ ctx.moveTo(a[0],a[1]-cap); ctx.lineTo(a[0],a[1]+cap); ctx.moveTo(b[0],b[1]-cap); ctx.lineTo(b[0],b[1]+cap); } else { ctx.moveTo(a[0]-cap,a[1]); ctx.lineTo(a[0]+cap,a[1]); ctx.moveTo(b[0]-cap,b[1]); ctx.lineTo(b[0]+cap,b[1]); } ctx.stroke(); }
      if(o.style==='strip'){ const a=P(g.m,cp-half*.8), b=P(g.m,cp+half*.8); ctx.strokeStyle=T.ink; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke(); }
      if(o.n){ ctx.fillStyle=T.dim; ctx.font='11px Arial,sans-serif'; ctx.textAlign=horiz?'right':'center'; ctx.textBaseline='middle'; const t=horiz?[va.right-4,cp]:[cp,va.top+10]; ctx.fillText('n='+g.n,t[0],t[1]); } });
    ctx.restore(); }
  function plot(o){
    const G=groups(o); if(!G.length) return setStatus('No numeric data.');
    switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
    const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555'; let lo=Infinity,hi=-Infinity;
    G.forEach(g=>{ lo=Math.min(lo,g.m-g.e,o.points?__psMin(g.v):g.m); hi=Math.max(hi,g.m+g.e,o.points?__psMax(g.v):g.m); });
    if(o.style!=='strip'){ lo=Math.min(lo,0); hi=Math.max(hi,0); } const pad=(hi-lo||1)*.08;
    const vAx={min:lo-(o.style!=='strip'&&lo===0?0:pad),max:hi+pad,title:{display:true,text:o.title||'Value',color:ink},ticks:{color:ink}}, iAx={ticks:{color:ink},grid:{display:false}};
    chart=new Chart($('mainChart').getContext('2d'),{type:'bar',data:{labels:G.map(g=>g.name),datasets:[{label:'d',data:G.map(()=>null)}]},
      options:{indexAxis:o.horiz?'y':'x',responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{enabled:false}},scales:o.horiz?{x:vAx,y:iAx}:{x:iAx,y:vAx}},
      plugins:[{id:'psDotProDraw',afterDatasetsDraw(c){ draw(c,o,G); }}]});
    const f=v=>+Number(v).toPrecision(4); setStatus(G.map(g=>g.name+': mean '+f(g.m)+(g.e?' ± '+f(g.e):'')+' (n='+g.n+')').join('; ').slice(0,230));
  }
  R.add('Dot / Lollipop / Bar+Points Pro…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]);
    const checks=columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="dpC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type!=='X')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join('');
    const copt=columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>').join('');
    showPrompt('Dot / Lollipop / Bar + Points',
      '<label>Data <select class="num" id="dpM"><option value="cols">One group per ticked column</option><option value="group">Group by category column</option></select></label>'+
      '<div style="max-height:100px;overflow:auto;border:1px solid #9fc4d6;padding:4px 6px;margin:6px 0">'+checks+'</div><div id="dpG" style="display:none"><label>Values <select class="num" id="dpY">'+copt+'</select></label> <label>Group by <select class="num" id="dpGc">'+copt+'</select></label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Style <select class="num" id="dpS"><option value="bar">Bar + points</option><option value="lolli">Lollipop</option><option value="strip">Dot / strip plot + mean</option></select></label>'+
      '<label>Error <select class="num" id="dpE"><option value="sd">SD</option><option value="sem">SEM</option><option value="ci">95% CI</option><option value="none">none</option></select></label>'+
      '<label>Spread <select class="num" id="dpSp"><option value="swarm">bee-swarm</option><option value="jitter">jitter</option></select></label><label>Orientation <select class="num" id="dpO"><option value="v">vertical</option><option value="h">horizontal</option></select></label></div>'+
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px"><label><input type="checkbox" id="dpP" checked> show points</label><label><input type="checkbox" id="dpN"> show n</label><label><input type="checkbox" id="dpPG" checked> color per group</label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Color <input type="color" id="dpK" value="#4c78a8"></label><label>Width <input type="number" class="num" id="dpW" value="0.6" min="0.1" max="0.95" step="0.05" style="width:60px"></label><label>Point size <input type="number" class="num" id="dpR" value="3.5" min="1" max="10" step="0.5" style="width:55px"></label><label>Axis title <input class="num" id="dpT" value="Value" style="width:100px"></label></div>',
      ()=>{ const mode=$('dpM').value, cols=[].slice.call(document.querySelectorAll('.dpC')).filter(e=>e.checked).map(e=>+e.value); if(mode==='cols'&&!cols.length) return setStatus('Tick at least one column.');
        plot({mode,cols,y:+$('dpY').value,g:+$('dpGc').value,style:$('dpS').value,err:$('dpE').value,spread:$('dpSp').value,horiz:$('dpO').value==='h',points:$('dpP').checked,n:$('dpN').checked,perGroup:$('dpPG').checked,color:$('dpK').value,w:parseFloat($('dpW').value)||.6,r:parseFloat($('dpR').value)||3.5,alpha:.55,title:$('dpT').value}); });
    setTimeout(()=>{ const m=$('dpM'); if(m) m.onchange=()=>{ $('dpG').style.display=m.value==='group'?'block':'none'; }; },30);
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Dot / Lollipop / Bar+Points…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label==='Dot / Lollipop / Bar+Points Pro…'); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v71',110,'Dot / Lollipop / Bar+Points Pro: individual points with bee-swarm or jitter, mean ± SD/SEM/CI, group-by category, horizontal');
})();
;
/* ===== step 111 (plan 8/20): Scatter with Marginal Plots — histogram and/or KDE on the top (X) and right (Y) margins, optional linear fit + r, aligned to the axes ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const qn=(s,p)=>{ const i=(s.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return s[lo]+(s[hi]-s[lo])*(i-lo); };
  function hist(vals,lo,hi,k){ const w=(hi-lo)/k, c=new Array(k).fill(0); vals.forEach(v=>{ let b=Math.floor((v-lo)/w); if(b>=k) b=k-1; if(b>=0) c[b]++; }); return c; }
  function kde(vals,lo,hi){ const n=vals.length, s=vals.slice().sort((a,b)=>a-b), m=s.reduce((a,b)=>a+b,0)/n, sd=Math.sqrt(s.reduce((a,b)=>a+(b-m)**2,0)/Math.max(1,n-1)), iqr=qn(s,.75)-qn(s,.25), bw=0.9*Math.min(sd,iqr/1.34||sd||1)*Math.pow(n,-0.2)||1, out=[];
    for(let i=0;i<=120;i++){ const x=lo+(hi-lo)*i/120; let t=0; for(let j=0;j<n;j++){ const u=(x-s[j])/bw; t+=Math.exp(-.5*u*u); } out.push([x,t/(n*bw*2.5066283)]); } return out; }
  function plugin(o,X,Y,fit){ return {id:'psMarginal',afterDatasetsDraw(c){
    const T=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();;
    const ca=c.chartArea, sx=c.scales.x, sy=c.scales.y, ctx=c.ctx, M=o.size, G=6; ctx.save();
    const color=o.color;
    /* top: X distribution */
    const hx=hist(X,sx.min,sx.max,o.bins), mx=__psMax(hx)||1, kx=(o.kind!=='hist')?kde(X,sx.min,sx.max):null, kmx=kx?__psMax(kx.map(p=>p[1])):1;
    if(o.kind!=='kde'){ ctx.fillStyle=color; ctx.globalAlpha=.55; hx.forEach((n,i)=>{ const x0=sx.getPixelForValue(sx.min+(sx.max-sx.min)*i/o.bins), x1=sx.getPixelForValue(sx.min+(sx.max-sx.min)*(i+1)/o.bins), h=n/mx*(M-4); ctx.fillRect(x0+.5,ca.top-G-h,Math.max(1,x1-x0-1),h); }); ctx.globalAlpha=1; }
    if(kx){ ctx.beginPath(); kx.forEach((p,i)=>{ const x=sx.getPixelForValue(p[0]), y=ca.top-G-p[1]/kmx*(M-4); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.strokeStyle=T.ink; ctx.lineWidth=1.6; ctx.stroke(); }
    /* right: Y distribution */
    const hy=hist(Y,sy.min,sy.max,o.bins), my=__psMax(hy)||1, ky=(o.kind!=='hist')?kde(Y,sy.min,sy.max):null, kmy=ky?__psMax(ky.map(p=>p[1])):1;
    if(o.kind!=='kde'){ ctx.fillStyle=color; ctx.globalAlpha=.55; hy.forEach((n,i)=>{ const yA=sy.getPixelForValue(sy.min+(sy.max-sy.min)*i/o.bins), yB=sy.getPixelForValue(sy.min+(sy.max-sy.min)*(i+1)/o.bins), h=n/my*(M-4); ctx.fillRect(ca.right+G,Math.min(yA,yB)+.5,h,Math.max(1,Math.abs(yA-yB)-1)); }); ctx.globalAlpha=1; }
    if(ky){ ctx.beginPath(); ky.forEach((p,i)=>{ const y=sy.getPixelForValue(p[0]), x=ca.right+G+p[1]/kmy*(M-4); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.strokeStyle=T.ink; ctx.lineWidth=1.6; ctx.stroke(); }
    if(fit){ ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip(); ctx.beginPath(); const a=sx.min,b=sx.max; ctx.moveTo(sx.getPixelForValue(a),sy.getPixelForValue(fit.a+fit.b*a)); ctx.lineTo(sx.getPixelForValue(b),sy.getPixelForValue(fit.a+fit.b*b)); ctx.strokeStyle='#d62728'; ctx.lineWidth=2; ctx.stroke(); }
    ctx.restore(); }}; }
  R.add('Scatter with Marginal Plots…',()=>{
    const cur=H2.cur(); if(cur<0) return setStatus('Select the Y column first.'); const xi=H2.xcol(cur);
    showPrompt('Scatter with Marginal Plots',
      '<label>Y column<br><select class="num" style="width:100%" id="mgY">'+H2.opts(cur)+'</select></label><br><br><label>X column<br><select class="num" style="width:100%" id="mgX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Marginals <select class="num" id="mgK"><option value="hist">histogram</option><option value="kde">density (KDE)</option><option value="both">histogram + density</option></select></label><label>Bins <input type="number" class="num" id="mgB" value="20" min="3" max="100" style="width:60px"></label><label>Margin size px <input type="number" class="num" id="mgS" value="70" min="30" max="200" style="width:65px"></label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Color <input type="color" id="mgC" value="#4c78a8"></label><label>Point size <input type="number" class="num" id="mgP" value="4" min="1" max="12" style="width:55px"></label><label><input type="checkbox" id="mgF" checked> linear fit + r</label></div>',
      ()=>{ const y=+$('mgY').value, x=+$('mgX').value, d=H2.xy(y,x); if(d.x.length<5) return setStatus('Need at least 5 numeric XY pairs.');
        const o={kind:$('mgK').value,bins:Math.max(3,parseInt($('mgB').value)||20),size:parseInt($('mgS').value)||70,color:$('mgC').value}, n=d.x.length, mxv=d.x.reduce((a,b)=>a+b,0)/n, myv=d.y.reduce((a,b)=>a+b,0)/n;
        let sxx=0,sxy=0,syy=0; for(let i=0;i<n;i++){ sxx+=(d.x[i]-mxv)**2; sxy+=(d.x[i]-mxv)*(d.y[i]-myv); syy+=(d.y[i]-myv)**2; }
        const fit=$('mgF').checked&&sxx>0?{b:sxy/sxx,a:myv-sxy/sxx*mxv,r:sxy/Math.sqrt(sxx*syy||1)}:null;
        const ext=a=>{ const lo=__psMin(a), hi=__psMax(a), p=(hi-lo||1)*.05; return [lo-p,hi+p]; }, ex=ext(d.x), ey=ext(d.y);
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555', M=o.size+10;
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'data',data:d.x.map((v,i)=>({x:v,y:d.y[i]})),backgroundColor:o.color+'AA',borderColor:o.color,pointRadius:parseFloat($('mgP').value)||4}]},
          options:{responsive:true,maintainAspectRatio:false,animation:false,layout:{padding:{top:M,right:M}},plugins:{legend:{display:false}},
            scales:{x:{type:'linear',min:ex[0],max:ex[1],title:{display:true,text:columns[x]?(columns[x].longName||columns[x].name):'Row',color:ink},ticks:{color:ink}},y:{min:ey[0],max:ey[1],title:{display:true,text:columns[y].longName||columns[y].name,color:ink},ticks:{color:ink}}}},
          plugins:[plugin(o,d.x,d.y,fit),{id:'psMarginalTxt',afterDatasetsDraw(c){ if(!fit) return; const T=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();; const ca=c.chartArea, ctx=c.ctx, t='y = '+(+fit.a.toPrecision(4))+' + '+(+fit.b.toPrecision(4))+'x   r = '+fit.r.toFixed(3)+'   n = '+n; ctx.save(); ctx.font='12px Arial,sans-serif'; ctx.fillStyle=T.cardBg; const w=ctx.measureText(t).width+12; ctx.fillRect(ca.left+6,ca.bottom-24,w,20); ctx.fillStyle=T.ink; ctx.textBaseline='middle'; ctx.fillText(t,ca.left+12,ca.bottom-14); ctx.restore(); }}]});
        setStatus('Scatter with marginal plots: n = '+n+(fit?', r = '+fit.r.toFixed(3):'')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Scatter with Marginal Plots…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label==='Scatter with Marginal Plots…'); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v72',111,'Scatter with Marginal Plots: histogram / KDE margins on X and Y aligned to the axes, linear fit with r');
})();
;
/* ===== step 112 (plan 9/20): Fit Bands Pro — linear / polynomial 2–4 / exponential / power fit with 90-95-99% confidence and prediction bands, parameter ± SE, R², RMSE, extrapolation, curve + bands to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  function zq(p){ const a=p<.5?p:1-p, t=Math.sqrt(-2*Math.log(a)), z=t-(2.515517+.802853*t+.010328*t*t)/(1+1.432788*t+.189269*t*t+.001308*t*t*t); return p<.5?-z:z; }
  function tq(p,df){ const z=zq(p), z3=z**3, z5=z**5, z7=z**7; return z+(z3+z)/(4*df)+(5*z5+16*z3+3*z)/(96*df*df)+(3*z7+19*z5+17*z3-15*z)/(384*df**3); }
  function inv(A){ const k=A.length, M=A.map((r,i)=>r.concat(Array.from({length:k},(_,j)=>i===j?1:0)));
    for(let c=0;c<k;c++){ let pv=c; for(let r=c+1;r<k;r++) if(Math.abs(M[r][c])>Math.abs(M[pv][c])) pv=r; if(Math.abs(M[pv][c])<1e-300) return null; [M[c],M[pv]]=[M[pv],M[c]]; const d=M[c][c]; for(let j=0;j<2*k;j++) M[c][j]/=d;
      for(let r=0;r<k;r++) if(r!==c){ const m=M[r][c]; for(let j=0;j<2*k;j++) M[r][j]-=m*M[c][j]; } } return M.map(r=>r.slice(k)); }
  function regress(x,y,deg){ const n=x.length, p=deg+1, xm=x.reduce((a,b)=>a+b,0)/n, xs=Math.sqrt(x.reduce((a,b)=>a+(b-xm)**2,0)/n)||1;
    const row=t=>{ const u=(t-xm)/xs, r=[]; for(let j=0;j<p;j++) r.push(u**j); return r; }, Xm=x.map(row);
    const A=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>Xm.reduce((s,r)=>s+r[i]*r[j],0))), Ai=inv(A); if(!Ai) return null;
    const b=Array.from({length:p},(_,i)=>Ai[i].reduce((s,v,j)=>s+v*Xm.reduce((q,r,k)=>q+r[j]*y[k],0),0));
    const res=y.map((v,i)=>v-Xm[i].reduce((s,r,j)=>s+r*b[j],0)), sse=res.reduce((a,b2)=>a+b2*b2,0), df=n-p; if(df<1) return null; const s2=sse/df;
    return {b,Ai,s2,df,sse,row,xm,xs,n,p}; }
  function predict(F,t){ const v=F.row(t), f=v.reduce((s,a,j)=>s+a*F.b[j],0); let q=0; for(let i=0;i<F.p;i++) for(let j=0;j<F.p;j++) q+=v[i]*F.Ai[i][j]*v[j]; return {f,m:Math.sqrt(F.s2*q),pr:Math.sqrt(F.s2*(1+q))}; }
  R.add('Fit Bands Pro (confidence + prediction)…',()=>{
    const cur=H2.cur(); if(cur<0) return setStatus('Select the Y column first.'); const xi=H2.xcol(cur);
    showPrompt('Fit Bands Pro',
      '<label>Y column<br><select class="num" style="width:100%" id="fbY">'+H2.opts(cur)+'</select></label><br><br><label>X column<br><select class="num" style="width:100%" id="fbX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Model <select class="num" id="fbM"><option value="1">Linear</option><option value="2">Quadratic</option><option value="3">Cubic</option><option value="4">Quartic</option><option value="exp">Exponential (y = a·e^(bx))</option><option value="pow">Power (y = a·x^b)</option></select></label>'+
      '<label>Level <select class="num" id="fbL"><option value="0.90">90%</option><option value="0.95" selected>95%</option><option value="0.99">99%</option></select></label><label>Extend range % <input type="number" class="num" id="fbE" value="0" min="0" max="100" style="width:55px"></label></div>'+
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px"><label><input type="checkbox" id="fbC" checked> confidence band (mean)</label><label><input type="checkbox" id="fbP" checked> prediction band (new obs.)</label><label><input type="checkbox" id="fbS" checked> stats box</label><label><input type="checkbox" id="fbW"> write curve + bands to worksheet</label></div>',
      ()=>{ const y=+$('fbY').value, x=+$('fbX').value, d=H2.xy(y,x), mode=$('fbM').value, lvl=parseFloat($('fbL').value);
        let xs=d.x.slice(), ys=d.y.slice(); const log=mode==='exp'||mode==='pow'; let deg=log?1:+mode;
        if(log){ const k=[]; for(let i=0;i<xs.length;i++){ if(ys[i]>0&&(mode==='exp'||xs[i]>0)) k.push(i); } xs=k.map(i=>d.x[i]); ys=k.map(i=>d.y[i]); }
        if(xs.length<deg+3) return setStatus('Not enough valid points for this model (need at least '+(deg+3)+').');
        const tx=mode==='pow'?xs.map(Math.log):xs, ty=log?ys.map(Math.log):ys, F=regress(tx,ty,deg); if(!F) return setStatus('The fit is singular — try a lower-order model.');
        const tc=tq(1-(1-lvl)/2,F.df), lo=__psMin(xs), hi=__psMax(xs), ext=(parseFloat($('fbE').value)||0)/100*(hi-lo), a=lo-ext, b=hi+ext, N=160, curve=[];
        for(let i=0;i<=N;i++){ const t=a+(b-a)*i/N; if(mode==='pow'&&t<=0) continue; const p=predict(F,mode==='pow'?Math.log(t):t), g=log?Math.exp:(v=>v);
          curve.push({x:t,f:g(p.f),cl:g(p.f-tc*p.m),ch:g(p.f+tc*p.m),pl:g(p.f-tc*p.pr),ph:g(p.f+tc*p.pr)}); }
        const ym=ty.reduce((s,v)=>s+v,0)/ty.length, sst=ty.reduce((s,v)=>s+(v-ym)**2,0), r2=1-F.sse/sst, ar2=1-(F.sse/F.df)/(sst/(ty.length-1)), rmse=Math.sqrt(F.sse/ty.length);
        if($('fbW').checked) H2.addCols([['Fit X',curve.map(c=>c.x)],['Fit Y',curve.map(c=>c.f)],['Conf low',curve.map(c=>c.cl)],['Conf high',curve.map(c=>c.ch)],['Pred low',curve.map(c=>c.pl)],['Pred high',curve.map(c=>c.ph)]]);
        const fm=v=>+Number(v).toPrecision(5), eq=[];
        if(deg===1||log){ /* parameters in original x for linear-type models */ const s=F.xs, m=F.xm, b1=F.b[1]/s, b0=F.b[0]-F.b[1]*m/s, se1=Math.sqrt(F.s2*F.Ai[1][1])/s;
          if(mode==='exp') eq.push('y = '+fm(Math.exp(b0))+'·exp('+fm(b1)+'·x)'); else if(mode==='pow') eq.push('y = '+fm(Math.exp(b0))+'·x^'+fm(b1)); else eq.push('y = '+fm(b0)+' + '+fm(b1)+'·x'); eq.push('slope/exponent SE = '+fm(se1)); }
        else eq.push('polynomial degree '+deg+' (fitted on centred, scaled x)');
        const T=[eq[0],'R² = '+r2.toFixed(4)+'  adj R² = '+ar2.toFixed(4),'RMSE = '+fm(rmse)+'  n = '+xs.length+'  df = '+F.df,(deg===1||log?eq[1]:''),Math.round(lvl*100)+'% bands'].filter(Boolean);
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555';
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'data',data:xs.map((v,i)=>({x:v,y:ys[i]})),backgroundColor:'#1f77b4',pointRadius:4},{label:'fit',type:'line',data:curve.map(c=>({x:c.x,y:c.f})),borderColor:'#d62728',borderWidth:2.5,pointRadius:0,fill:false}]},
          options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false}},scales:{x:{type:'linear',title:{display:true,text:columns[x]?(columns[x].longName||columns[x].name):'Row',color:ink},ticks:{color:ink}},y:{title:{display:true,text:columns[y].longName||columns[y].name,color:ink},ticks:{color:ink}}}},
          plugins:[{id:'psFitBands',beforeDatasetsDraw(c){ const X=c.scales.x,Y=c.scales.y,ca=c.chartArea,ctx=c.ctx; ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
              const band=(lk,hk,col,al)=>{ ctx.beginPath(); curve.forEach((p,i)=>{ const px=X.getPixelForValue(p.x), py=Y.getPixelForValue(p[hk]); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); for(let i=curve.length-1;i>=0;i--) ctx.lineTo(X.getPixelForValue(curve[i].x),Y.getPixelForValue(curve[i][lk])); ctx.closePath(); ctx.globalAlpha=al; ctx.fillStyle=col; ctx.fill(); ctx.globalAlpha=1; };
              if(window._psFbOpt.pr) band('pl','ph','#ff7f0e',.16); if(window._psFbOpt.cf) band('cl','ch','#2ca02c',.28); ctx.restore(); },
            afterDatasetsDraw(c){ if(!window._psFbOpt.st) return; const th=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',border:dk?'#475569':'#bbb',cardBg:dk?'rgba(26,32,42,.92)':'rgba(255,255,255,.9)'};})();; const ca=c.chartArea, ctx=c.ctx; ctx.save(); ctx.font='12px Arial,sans-serif'; const w=__psMax(T.map(t=>ctx.measureText(t).width))+14, h=T.length*16+8, x0=ca.left+8, y0=ca.top+8; ctx.fillStyle=th.cardBg; ctx.fillRect(x0,y0,w,h); ctx.strokeStyle=th.border; ctx.strokeRect(x0+.5,y0+.5,w,h); ctx.fillStyle=th.ink; ctx.textBaseline='middle'; T.forEach((t,i)=>ctx.fillText(t,x0+7,y0+14+i*16)); ctx.restore(); }}]});
        window._psFbOpt={cf:$('fbC').checked,pr:$('fbP').checked,st:$('fbS').checked};
        chart.update(); setStatus(T[0]+'  |  '+T[1]); });
  });
  window._psFbOpt=window._psFbOpt||{cf:true,pr:true,st:true};
  if(window.PSX&&PSX.bump) PSX.bump('v73',112,'Fit Bands Pro: linear/poly/exp/power fit with 90-99% confidence and prediction bands, extrapolation, parameter SE, R², curve to worksheet');
})();
