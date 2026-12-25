/* ===== pro step 68 (8/20): Hexbin density plot — X vs first ticked Y, hexagonal binning, linear/log colour scale, colour bar, count labels ===== */
(function(){
 const K=window.PSK;if(!K)return;const $=id=>document.getElementById(id);
 const RAMPS={viridis:['#440154','#3b528b','#21908d','#5dc863','#fde725'],magma:['#000004','#51127c','#b73779','#fc8961','#fcfdbf'],heat:['#fff5eb','#fdae6b','#e6550d','#a63603','#3f0d00'],blues:['#f7fbff','#9ecae1','#4292c6','#08519c','#08306b']};
 K.ramp=(name,t)=>{const r=RAMPS[name]||RAMPS.viridis,x=Math.max(0,Math.min(.9999,t))*(r.length-1),i=Math.floor(x),f=x-i,h=c=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)),a=h(r[i]),b=h(r[i+1]);return'rgb('+a.map((v,k)=>Math.round(v+(b[k]-v)*f)).join(',')+')'};
 K.rampNames=Object.keys(RAMPS);
 K.reg('hexbin','Hexbin Density (X vs Y)',function(){
  const g=K.begin('hexbin'),S=K.S.hexbin,{xi,yis}=K.sel();if(!g.ctx)return;if(xi<0||!columns[xi]||!yis.length)return K.empty(g,'Hexbin needs an X column and one ticked Y column.');
  const xv=K.num(xi),yv=K.num(yis[0]),pts=[];for(let r=0;r<numRows;r++)if(isFinite(xv[r])&&isFinite(yv[r]))pts.push([xv[r],yv[r]]);if(pts.length<3)return K.empty(g,'Hexbin needs at least 3 numeric (X, Y) pairs.');
  const ex=K.ext(pts.map(p=>p[0]),.03),ey=K.ext(pts.map(p=>p[1]),.03),fr=K.frame(g,{xr:ex,yr:ey,xl:K.lab('xAxisLabelInput',K.name(xi)),yl:K.lab('yAxisLabelInput',K.name(yis[0])),title:'Hexbin density',mg:{right:70},noGrid:true});if(!fr)return;
  const nb=Math.max(4,Math.min(80,S.bins|0)),sz=fr.pw/(nb*1.7320508),cells=new Map();
  pts.forEach(p=>{const px=fr.X(p[0])-fr.mg.left,py=fr.Y(p[1])-fr.mg.top,q=(px*1.7320508/3-py/3)/sz,r=(2/3*py)/sz;let x=q,z=r,y=-x-z,rx=Math.round(x),ry=Math.round(y),rz=Math.round(z);const dx=Math.abs(rx-x),dy=Math.abs(ry-y),dz=Math.abs(rz-z);if(dx>dy&&dx>dz)rx=-ry-rz;else if(dy>dz)ry=-rx-rz;else rz=-rx-ry;const k=rx+','+rz,c=cells.get(k);c?c.n++:cells.set(k,{q:rx,r:rz,n:1})});
  const cs=[...cells.values()],mx=(typeof __psMax==='function'?__psMax(cs.map(c=>c.n)):Math.max.apply(null,cs.map(c=>c.n))),mn=S.minc|0,ctx=g.ctx,t=v=>S.log?Math.log(v)/Math.log(Math.max(2,mx)):(v-1)/Math.max(1,mx-1);
  ctx.save();ctx.beginPath();ctx.rect(fr.mg.left,fr.mg.top,fr.pw,fr.ph);ctx.clip();
  cs.forEach(c=>{if(c.n<mn)return;const cx=fr.mg.left+sz*1.7320508*(c.q+c.r/2),cy=fr.mg.top+sz*1.5*c.r;ctx.beginPath();for(let k=0;k<6;k++){const a=Math.PI/180*(60*k-30);ctx.lineTo(cx+sz*Math.cos(a),cy+sz*Math.sin(a))}ctx.closePath();ctx.fillStyle=K.ramp(S.ramp,t(c.n));ctx.fill();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.stroke();
   if(S.lab&&sz>11){ctx.fillStyle=t(c.n)>.55&&S.ramp!=='heat'&&S.ramp!=='blues'?'#111':'#fff';ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(c.n,cx,cy)}
   g.c._hits.push({x:cx,y:cy,r:sz*.9,html:'<b>'+c.n+' point'+(c.n>1?'s':'')+'</b><br>X ≈ '+K.fmt(ex[0]+(cx-fr.mg.left)/fr.pw*(ex[1]-ex[0]))+'<br>Y ≈ '+K.fmt(ey[0]+(1-(cy-fr.mg.top)/fr.ph)*(ey[1]-ey[0]))})});ctx.restore();
  const bx=fr.mg.left+fr.pw+14,bh=Math.min(180,fr.ph);if(typeof window.psDrawColorbar==='function'){window.psDrawColorbar(ctx,{x:bx,y:fr.mg.top,w:14,h:bh,lo:1,hi:mx,sampleFn:v=>K.ramp(S.ramp,S.log?Math.log(Math.max(1,1+v*(mx-1)))/Math.log(Math.max(2,mx)):v),ink:g.ink,dim:g.dim,title:'count'+(S.log?' (log)':''),fmtFn:v=>String(Math.round(v))})}else{for(let i=0;i<bh;i++){ctx.fillStyle=K.ramp(S.ramp,1-i/bh);ctx.fillRect(bx,fr.mg.top+i,14,1.5)}ctx.strokeStyle=g.ink;ctx.strokeRect(bx+.5,fr.mg.top+.5,14,bh);}
  setStatus('Hexbin: '+pts.length+' points in '+cs.length+' hexagons, densest cell = '+mx+' points');
 },{bins:18,ramp:'viridis',log:false,lab:false,minc:1},[{k:'bins',l:'Hexagons across the plot (4–80)',t:'num'},{k:'ramp',l:'Colour ramp',t:'sel',o:Object.keys(RAMPS)},{k:'log',l:'Logarithmic colour scale',t:'chk'},{k:'lab',l:'Print counts inside hexagons',t:'chk'},{k:'minc',l:'Hide hexagons with fewer than N points',t:'num'}]);
})();
;
/* ===== pro step 69 (9/20): Parallel coordinates — each row is a polyline across the X column + ticked Y columns, per-axis min–max scaling, colour by category column or by value ===== */
(function(){
 const K=window.PSK;if(!K||!K.ramp)return;const $=id=>document.getElementById(id);
 K.reg('parallel','Parallel Coordinates (multivariate rows)',function(){
  const g=K.begin('parallel'),S=K.S.parallel,{xi,yis}=K.sel();if(!g.ctx)return;let axes=(S.incx&&xi>=0&&columns[xi]?[xi]:[]).concat(yis).filter((v,i,a)=>a.indexOf(v)===i);
  const nums=axes.map(K.num);axes=axes.filter((c,i)=>nums[i].filter(isFinite).length>1);const cols=axes.map(K.num);if(axes.length<2)return K.empty(g,'Parallel coordinates needs ≥2 numeric columns (tick Y columns; X is included by default).');
  const mm=cols.map(a=>{const e=K.ext(a,0);return e||[0,1]}),n=axes.length,labels=axes.map(K.name),fr=K.frame(g,{xr:[-.35,n-.65],yr:[0,1],xcats:labels,title:'Parallel coordinates',mg:{left:30,top:48,bottom:58},noGrid:true,yl:''});if(!fr)return;
  const ctx=g.ctx,cat=S.cat>=0&&columns[S.cat]?columns[S.cat].values.map(v=>String(v??'').trim()):null,keys=cat?[...new Set(cat.filter(Boolean))]:[],rows=[];
  for(let r=0;r<numRows;r++){const ys=cols.map((a,i)=>(a[r]-mm[i][0])/(mm[i][1]-mm[i][0]||1));if(ys.every(isFinite))rows.push({r,ys})}
  if(!rows.length)return K.empty(g,'No row has numeric values in every axis column.');
  const ci=S.cat>=0?0:0;ctx.lineWidth=+S.lw||1.2;ctx.globalAlpha=Math.max(.12,Math.min(.9,S.alpha));
  rows.forEach(q=>{const col=cat?K.pal(keys.indexOf(cat[q.r])):K.ramp('viridis',q.ys[0]);ctx.strokeStyle=col;ctx.beginPath();q.ys.forEach((y,i)=>i?ctx.lineTo(fr.X(i),fr.Y(y)):ctx.moveTo(fr.X(i),fr.Y(y)));ctx.stroke()});
  ctx.globalAlpha=1;ctx.lineWidth=1;ctx.strokeStyle=g.ink;ctx.fillStyle=g.ink;ctx.font='10px sans-serif';
  axes.forEach((c,i)=>{const x=fr.X(i);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,fr.Y(0));ctx.lineTo(x,fr.Y(1));ctx.stroke();ctx.lineWidth=1;ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillText(K.fmt(mm[i][1]),x,fr.Y(1)-3);ctx.textBaseline='top';ctx.fillText(K.fmt(mm[i][0]),x,fr.Y(0)+24);
   rows.forEach(q=>{if(rows.length<=150)g.c._hits.push({x,y:fr.Y(q.ys[i]),r:5,html:'<b>Row '+(q.r+1)+'</b><br>'+labels[i]+' = '+K.fmt(cols[i][q.r])})})});
  if(cat)K.legend(g,fr,keys.slice(0,10).map((k,i)=>({l:k,c:K.pal(i)})));setStatus('Parallel coordinates: '+rows.length+' rows × '+n+' axes'+(cat?', coloured by '+K.name(S.cat):', coloured by first axis'));
 },{incx:true,cat:-1,alpha:.55,lw:1.4},[{k:'incx',l:'Include the X column as the first axis',t:'chk'},{k:'cat',l:'Colour-by column index (0 = A, 1 = B …; −1 = colour by first axis)',t:'num'},{k:'alpha',l:'Line opacity (0.12–0.9)',t:'num'},{k:'lw',l:'Line width',t:'num'}]);
})();
;
/* ===== pro step 70 (10/20): Treemap — squarified tiles; labels from X column, sizes from first ticked Y (duplicate labels summed), colour by category or value ===== */
(function(){
 const K=window.PSK;if(!K||!K.ramp)return;const $=id=>document.getElementById(id);
 function squarify(items,x,y,w,h){const out=[],tot=items.reduce((s,i)=>s+i.v,0);if(!tot)return out;let rest=items.map(i=>({...i,a:i.v/tot*w*h}));
  const worst=(row,side)=>{const s=row.reduce((t,i)=>t+i.a,0),areas=row.map(i=>i.a),mx=(typeof __psMax==='function'?__psMax(areas):Math.max.apply(null,areas)),mn=(typeof __psMin==='function'?__psMin(areas):Math.min.apply(null,areas));return Math.max(side*side*mx/(s*s),s*s/(side*side*mn))};
  while(rest.length){const side=Math.min(w,h);let row=[rest[0]],k=1;while(k<rest.length&&worst(row.concat(rest[k]),side)<=worst(row,side)){row.push(rest[k]);k++}
   const s=row.reduce((t,i)=>t+i.a,0);if(w>=h){const rw=s/h;let yy=y;row.forEach(i=>{const hh=i.a/rw;out.push({...i,x,y:yy,w:rw,h:hh});yy+=hh});x+=rw;w-=rw}else{const rh=s/w;let xx=x;row.forEach(i=>{const ww=i.a/rh;out.push({...i,x:xx,y,w:ww,h:rh});xx+=ww});y+=rh;h-=rh}rest=rest.slice(row.length)}return out}
 K.reg('treemap','Treemap (area = value)',function(){
  const g=K.begin('treemap'),S=K.S.treemap,{xi,yis}=K.sel();if(!g.ctx)return;if(!yis.length)return K.empty(g,'Treemap needs labels in the X column and one ticked Y column of positive sizes.');
  const xVals=(xi>=0&&columns[xi]&&Array.isArray(columns[xi].values))?columns[xi].values:null;
  const v=K.num(yis[0]),m=new Map();let bad=0;for(let r=0;r<numRows;r++){const l=(xVals?String(xVals[r]??'').trim():'')||String(r+1);if(!(v[r]>0)){if(isFinite(v[r]))bad++;continue}m.set(l,(m.get(l)||0)+v[r])}
  let items=[...m.entries()].map(([l,v])=>({l,v})).sort((a,b)=>b.v-a.v).slice(0,Math.max(3,S.max|0));if(items.length<2)return K.empty(g,'Treemap needs at least 2 positive values.');
  const total=items.reduce((s,i)=>s+i.v,0),mg=14,top=34,tiles=squarify(items,mg,top,g.W-2*mg,g.H-top-mg),ctx=g.ctx,mx=items[0].v,mn=items[items.length-1].v;
  ctx.fillStyle=g.ink;ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('Treemap of '+K.name(yis[0])+' by '+K.name(xi),g.W/2,20);
  tiles.forEach((t,i)=>{const col=S.byval?K.ramp(S.ramp,(t.v-mn)/(mx-mn||1)):K.pal(i);ctx.fillStyle=col;ctx.fillRect(t.x,t.y,t.w,t.h);ctx.strokeStyle=g.paper||(K.inkSet?K.inkSet().paper:'#fff');ctx.lineWidth=2;ctx.strokeRect(t.x,t.y,t.w,t.h);
   if(t.w>46&&t.h>26){const light=S.byval&&(t.v-mn)/(mx-mn||1)>.6&&S.ramp!=='heat'&&S.ramp!=='blues';ctx.fillStyle=light?'#111':'#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText(t.l.slice(0,Math.floor(t.w/7)),t.x+6,t.y+6);if(t.h>44){ctx.font='11px sans-serif';(s=>{if(ctx.measureText(s).width>t.w-10)s=K.fmt(t.v);if(ctx.measureText(s).width<=t.w-10)ctx.fillText(s,t.x+6,t.y+22)})(K.fmt(+t.v.toPrecision(5))+(S.pct?'  ('+(t.v/total*100).toFixed(1)+'%)':''))}}
   g.c._hits.push({x0:t.x,x1:t.x+t.w,y0:t.y,y1:t.y+t.h,html:'<b>'+t.l+'</b><br>'+K.fmt(t.v)+' ('+(t.v/total*100).toFixed(1)+'% of total)'})});
  ctx.lineWidth=1;setStatus('Treemap: '+items.length+' tiles, total '+K.fmt(total)+(bad?' ('+bad+' non-positive values ignored)':''));
 },{max:40,byval:false,ramp:'viridis',pct:true},[{k:'max',l:'Maximum tiles (largest first)',t:'num'},{k:'byval',l:'Colour by value instead of by category',t:'chk'},{k:'ramp',l:'Colour ramp (when colouring by value)',t:'sel',o:['viridis','magma','heat','blues']},{k:'pct',l:'Show % of total in tiles',t:'chk'}]);
})();
;
/* Shared non-blocking PlotKit notification & inline validation helpers */
(function(){
  if(window._pkUi) return;
  function notify(t,m){ try{ window.setStatus&&window.setStatus(m); }catch(_){} if(typeof window.showNotice==='function') window.showNotice(t,m); else if(window.PS80&&PS80.dialog) PS80.dialog(t,'<p style="margin:4px 0">'+String(m).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</p>',[['OK',null]]); }
  function err(b,m){ let e=b&&b.querySelector('.pk-err-box'); if(!e&&b){ e=document.createElement('div'); e.className='pk-err-box'; e.style.cssText='margin-top:8px;padding:6px 9px;border-radius:4px;border:1px solid rgba(220,38,38,0.55);border-left:3px solid #dc2626;background:rgba(220,38,38,0.12);color:inherit;font-size:12px;'; b.appendChild(e); } if(e){ e.textContent=m; e.style.display='block'; } try{ window.setStatus&&window.setStatus(m); }catch(_){} }
  window._pkUi={notify,err};
})();
/* ===== step 73: Sankey diagram — flows between categories from three worksheet columns (Source, Target, Value); automatic column layout, link ordering to reduce crossings, SVG / PNG export ===== */
(function(){
  if(window.__pk73) return; window.__pk73=true;
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const PAL=['#4e79a7','#f28e2b','#e15759','#76b7b2','#59a14f','#edc948','#b07aa1','#ff9da7','#9c755f','#bab0ac'];
  /* links: [{s:'A',t:'B',v:3}] -> layout {nodes,links,w,h}. Cycles are broken by dropping back-edges; duplicate pairs are summed. */
  function layout(raw,o){
    o=Object.assign({w:760,h:420,nw:14,pad:10,ml:10,mr:120,mt:8,mb:8},o||{});
    const idx=new Map(), nodes=[]; const node=n=>{ if(!idx.has(n)){ idx.set(n,nodes.length); nodes.push({name:n,out:[],inn:[],vin:0,vout:0,depth:0}); } return nodes[idx.get(n)]; };
    const sum=new Map();
    raw.forEach(l=>{ const v=+l.v; if(!(v>0)||!isFinite(v)||l.s===''||l.t===''||l.s===l.t) return; const k=l.s+'\u0000'+l.t; sum.set(k,(sum.get(k)||0)+v); });
    let links=[]; sum.forEach((v,k)=>{ const [s,t]=k.split('\u0000'); links.push({s:node(s),t:node(t),v}); });
    /* break cycles: DFS back-edges are removed */
    const adj=nodes.map(()=>[]); links.forEach((l,i)=>adj[idx.get(l.s.name)].push(i));
    const st=new Array(nodes.length).fill(0), drop=new Set();
    const dfs=u=>{ st[u]=1; for(const i of adj[u]){ const v=idx.get(links[i].t.name); if(st[v]===1) drop.add(i); else if(st[v]===0) dfs(v); } st[u]=2; };
    for(let u=0;u<nodes.length;u++) if(st[u]===0) dfs(u);
    const dropped=drop.size; links=links.filter((_,i)=>!drop.has(i));
    links.forEach(l=>{ l.s.out.push(l); l.t.inn.push(l); l.s.vout+=l.v; l.t.vin+=l.v; });
    for(let it=0;it<nodes.length+1;it++){ let ch=false; links.forEach(l=>{ if(l.t.depth<l.s.depth+1){ l.t.depth=l.s.depth+1; ch=true; } }); if(!ch) break; }
    let maxD=0; nodes.forEach(n=>{ if(n.depth>maxD) maxD=n.depth; });
    nodes.forEach(n=>{ if(!n.out.length&&n.inn.length) n.depth=maxD; });
    const ncol=maxD+1, cols=Array.from({length:ncol},()=>[]); nodes.forEach(n=>{ n.value=Math.max(n.vin,n.vout); cols[n.depth].push(n); });
    cols.forEach(c=>c.sort((a,b)=>b.value-a.value));
    const colW=ncol>1?(o.w-o.ml-o.mr-o.nw)/(ncol-1):0; nodes.forEach(n=>{ n.x=o.ml+n.depth*colW; });
    const avail=o.h-o.mt-o.mb; let ky=Infinity;
    cols.forEach(c=>{ if(!c.length) return; const tot=c.reduce((s,n)=>s+n.value,0); ky=Math.min(ky,Math.max(1e-9,(avail-o.pad*(c.length-1)))/tot); });
    if(!isFinite(ky)) ky=1;
    nodes.forEach(n=>{ n.h=n.value*ky; });
    const stack=c=>{ const tot=c.reduce((s,n)=>s+n.h,0)+o.pad*(c.length-1); let y=o.mt+(avail-tot)/2; c.forEach(n=>{ n.y=y; y+=n.h+o.pad; }); };
    cols.forEach(stack);
    const centre=n=>n.y+n.h/2;
    for(let it=0;it<8;it++){
      for(let c=1;c<ncol;c++){ cols[c].forEach(n=>{ n.b=n.inn.length?n.inn.reduce((s,l)=>s+centre(l.s)*l.v,0)/n.vin:centre(n); }); cols[c].sort((a,b)=>a.b-b.b); stack(cols[c]); }
      for(let c=ncol-2;c>=0;c--){ cols[c].forEach(n=>{ n.b=n.out.length?n.out.reduce((s,l)=>s+centre(l.t)*l.v,0)/n.vout:centre(n); }); cols[c].sort((a,b)=>a.b-b.b); stack(cols[c]); }
    }
    nodes.forEach(n=>{ let off=0; n.out.sort((a,b)=>a.t.y-b.t.y).forEach(l=>{ l.w=l.v*ky; l.sy=n.y+off+l.w/2; off+=l.w; }); });
    nodes.forEach(n=>{ let off=0; n.inn.sort((a,b)=>a.s.y-b.s.y).forEach(l=>{ l.ty=n.y+off+l.w/2; off+=l.w; }); });
    nodes.forEach((n,i)=>{ n.color=PAL[i%PAL.length]; });
    return {nodes,links,w:o.w,h:o.h,nw:o.nw,ky,dropped,ncol};
  }
  const _th = d => d ? {bg:'#181e27',ink:'#e2e8f0',halo:'#181e27'} : {bg:'#fff',ink:'#222',halo:'#fff'};
  function svg(L,o){
    o=Object.assign({title:'',font:12,dark:false},o||{}); const f=n=>Math.round(n*100)/100, T=_th(o.dark);
    let p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+L.w+' '+L.h+'" width="'+L.w+'" height="'+L.h+'" font-family="Arial,Helvetica,sans-serif" font-size="'+o.font+'">','<rect width="100%" height="100%" fill="'+T.bg+'"/>'];
    L.links.forEach(l=>{ const x0=l.s.x+L.nw, x1=l.t.x, xm=(x0+x1)/2; p.push('<path d="M'+f(x0)+','+f(l.sy)+' C'+f(xm)+','+f(l.sy)+' '+f(xm)+','+f(l.ty)+' '+f(x1)+','+f(l.ty)+'" fill="none" stroke="'+l.s.color+'" stroke-opacity="0.45" stroke-width="'+f(Math.max(l.w,0.5))+'"><title>'+esc(l.s.name)+' → '+esc(l.t.name)+': '+l.v+'</title></path>'); });
    L.nodes.forEach(n=>{ p.push('<rect x="'+f(n.x)+'" y="'+f(n.y)+'" width="'+L.nw+'" height="'+f(Math.max(n.h,0.8))+'" fill="'+n.color+'"><title>'+esc(n.name)+': '+n.value+'</title></rect>');
      p.push('<text x="'+f(n.x+L.nw+5)+'" y="'+f(n.y+n.h/2)+'" dy="0.35em" fill="'+T.ink+'" stroke="'+T.halo+'" stroke-width="3" paint-order="stroke" stroke-linejoin="round">'+esc(n.name)+'</text>'); });
    if(o.title) p.push('<text x="'+f(L.w/2)+'" y="14" text-anchor="middle" font-weight="bold" fill="'+T.ink+'">'+esc(o.title)+'</text>');
    p.push('</svg>'); return p.join('');
  }
  window.psSankey={layout,svg};
  function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); }
  // Uses shared window._pkUi helpers defined above


  function open(){
    const PS=window.PS80, cols=window.columns||[];
    if(!PS||!PS.dialog) return; if(cols.length<3){ window._pkUi.notify('Sankey Diagram','Sankey needs a worksheet with three columns: Source, Target and Value.'); return; }
    const opts=sel=>cols.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name||('Col '+(i+1)))+'</option>').join('');
    PS.dialog('Sankey Diagram',
      '<label>Source column (from)<br><select id="sk73s" style="width:100%">'+opts(0)+'</select></label><br><br>'+
      '<label>Target column (to)<br><select id="sk73t" style="width:100%">'+opts(1)+'</select></label><br><br>'+
      '<label>Value column (flow size)<br><select id="sk73v" style="width:100%">'+opts(2)+'</select></label><br><br>'+
      '<label>Title (optional)<br><input id="sk73T" style="width:100%"></label>'+
      '<p style="font-size:12px;opacity:.8">One row per flow. Repeated Source→Target pairs are added together; empty, zero, negative and self-loop rows are skipped; circular flows are broken automatically.</p>',
      [['Draw',b=>{
        const q=s=>b.querySelector(s), si=+q('#sk73s').value, ti=+q('#sk73t').value, vi=+q('#sk73v').value, rows=[], n=window.numRows||0;
        for(let i=0;i<n;i++){ const s=String(cols[si].values[i]==null?'':cols[si].values[i]).trim(), t=String(cols[ti].values[i]==null?'':cols[ti].values[i]).trim(); const raw=String(cols[vi].values[i]==null?'':cols[vi].values[i]).trim(); const v=Number(raw.replace(/,/g,'')); rows.push({s,t,v}); }
        const L=layout(rows);
        if(!L.links.length){ window._pkUi.err(b,'No valid flows found. Check that Value holds positive numbers and Source/Target are filled.'); return false; }
        const colCounts=Array.from({length:L.ncol},(_,c)=>L.nodes.filter(x=>x.depth===c).length), maxCol=typeof __psMax==='function'?__psMax(colCounts):Math.max.apply(null,colCounts);
        const L2=layout(rows,{h:Math.max(320,Math.min(1000,maxCol*34+60))}), ttlVal=q('#sk73T').value, dkNow=document.documentElement.dataset.theme==='dark'||document.body.getAttribute('data-theme')==='dark';
        const makeS=(dk)=>svg(L2,{title:ttlVal,dark:!!dk}), S=makeS(false), Sp=makeS(dkNow);
        PS.dialog('Sankey — '+L2.nodes.length+' nodes, '+L2.links.length+' flows'+(L2.dropped?' ('+L2.dropped+' circular flow(s) skipped)':''),
          '<div style="overflow:auto;max-height:60vh;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:6px">'+Sp+'</div>',
          [['📌 Dock to Graph',()=>{ if(window.PSK&&PSK.dockSvg) PSK.dockSvg('sankey',ttlVal||'Sankey Diagram',({dark})=>makeS(dark)); }],
           ['Download SVG',()=>{ download('sankey.svg',new Blob([S],{type:'image/svg+xml'})); return false; }],
           ['Download PNG',()=>{ try{ const img=new Image(), sc=2; img.onload=()=>{ const c=document.createElement('canvas'); c.width=L2.w*sc; c.height=L2.h*sc; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); c.toBlob(bl=>download('sankey.png',bl)); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S); }catch(e){ window._pkUi.notify('PNG Export','PNG export failed — use Download SVG.'); } return false; }],
           ['Close',null]]);
        return false; }],['Cancel',null]]);
  }
  const reg=window._psAnalysis; if(reg&&reg.add) reg.add('Sankey Diagram (flows)…',open);
})();
;
/* ===== step 74: Chord diagram — relationships between categories from Source / Target / Value columns; ring segments sized by total flow, ribbons coloured by source; SVG / PNG export ===== */
(function(){
  if(window.__pk74) return; window.__pk74=true;
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const PAL=['#4e79a7','#f28e2b','#e15759','#76b7b2','#59a14f','#edc948','#b07aa1','#ff9da7','#9c755f','#bab0ac'];
  const TAU=Math.PI*2;
  function layout(raw,o){
    o=Object.assign({size:640,gap:0.04,thick:18,margin:110},o||{});
    const idx=new Map(), nodes=[]; const node=n=>{ if(!idx.has(n)){ idx.set(n,nodes.length); nodes.push({name:n,total:0,subs:[]}); } return nodes[idx.get(n)]; };
    const sum=new Map();
    raw.forEach(l=>{ const v=+l.v; if(!(v>0)||!isFinite(v)||l.s===''||l.t===''||l.s===l.t) return; const k=l.s+'\u0000'+l.t; sum.set(k,(sum.get(k)||0)+v); });
    const links=[]; sum.forEach((v,k)=>{ const [s,t]=k.split('\u0000'); const a=node(s), b=node(t); links.push({s:a,t:b,v}); a.total+=v; b.total+=v; });
    const n=nodes.length; if(!n) return {nodes,links,size:o.size};
    nodes.sort((a,b)=>b.total-a.total); nodes.forEach((x,i)=>{ x.i=i; x.color=PAL[i%PAL.length]; });
    const tot=nodes.reduce((s,x)=>s+x.total,0), gap=Math.min(o.gap,TAU/(4*n)), k=(TAU-gap*n)/tot;
    let a=-Math.PI/2+gap/2; nodes.forEach(x=>{ x.a0=a; x.a1=a+x.total*k; x.cur=x.a0; a=x.a1+gap; });
    links.sort((p,q)=>p.s.i-q.s.i||p.t.i-q.t.i);
    links.forEach(l=>{ l.sa0=l.s.cur; l.sa1=l.s.cur+l.v*k; l.s.cur=l.sa1; });
    links.forEach(l=>{ l.ta0=l.t.cur; l.ta1=l.t.cur+l.v*k; l.t.cur=l.ta1; });
    const R=o.size/2-o.margin;
    return {nodes,links,size:o.size,R,r:R-o.thick,k,thick:o.thick,margin:o.margin};
  }
  function svg(L,o){
    o=Object.assign({title:'',font:12,dark:false},o||{}); const f=v=>Math.round(v*100)/100, C=L.size/2, bg=o.dark?'#181e27':'#fff', ink=o.dark?'#e2e8f0':'#222';
    const P=(a,r)=>f(C+r*Math.cos(a))+','+f(C+r*Math.sin(a));
    let p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+L.size+' '+L.size+'" width="'+L.size+'" height="'+L.size+'" font-family="Arial,Helvetica,sans-serif" font-size="'+o.font+'">','<rect width="100%" height="100%" fill="'+bg+'"/>'];
    L.links.forEach(l=>{ const r=L.r, la=(l.sa1-l.sa0)>Math.PI?1:0, lb=(l.ta1-l.ta0)>Math.PI?1:0;
      p.push('<path d="M'+P(l.sa0,r)+' A'+f(r)+','+f(r)+' 0 '+la+' 1 '+P(l.sa1,r)+' Q'+f(C)+','+f(C)+' '+P(l.ta0,r)+' A'+f(r)+','+f(r)+' 0 '+lb+' 1 '+P(l.ta1,r)+' Q'+f(C)+','+f(C)+' '+P(l.sa0,r)+'Z" fill="'+l.s.color+'" fill-opacity="0.52" stroke="'+l.s.color+'" stroke-opacity="0.82" stroke-width="0.5"><title>'+esc(l.s.name)+' → '+esc(l.t.name)+': '+l.v+'</title></path>'); });
    L.nodes.forEach(x=>{ const la=(x.a1-x.a0)>Math.PI?1:0;
      p.push('<path d="M'+P(x.a0,L.R)+' A'+f(L.R)+','+f(L.R)+' 0 '+la+' 1 '+P(x.a1,L.R)+' L'+P(x.a1,L.r)+' A'+f(L.r)+','+f(L.r)+' 0 '+la+' 0 '+P(x.a0,L.r)+'Z" fill="'+x.color+'"><title>'+esc(x.name)+': '+x.total+'</title></path>');
      const m=(x.a0+x.a1)/2, right=Math.cos(m)>=0, tx=C+(L.R+8)*Math.cos(m), ty=C+(L.R+8)*Math.sin(m);
      p.push('<text x="'+f(tx)+'" y="'+f(ty)+'" dy="0.35em" text-anchor="'+(right?'start':'end')+'" fill="'+ink+'">'+esc(x.name)+'</text>'); });
    if(o.title) p.push('<text x="'+f(L.size/2)+'" y="16" text-anchor="middle" font-weight="bold" fill="'+ink+'">'+esc(o.title)+'</text>');
    p.push('</svg>'); return p.join('');
  }
  window.psChord={layout,svg};
  function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); }
  function open(){
    const PS=window.PS80, cols=window.columns||[];
    if(!PS||!PS.dialog) return; if(cols.length<3){ (window._pkUi?window._pkUi.notify:console.warn)('Chord Diagram','Chord diagram needs a worksheet with three columns: Source, Target and Value.'); return; }
    const opts=sel=>cols.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name||('Col '+(i+1)))+'</option>').join('');
    PS.dialog('Chord Diagram',
      '<label>Source column (from)<br><select id="ch74s" style="width:100%">'+opts(0)+'</select></label><br><br>'+
      '<label>Target column (to)<br><select id="ch74t" style="width:100%">'+opts(1)+'</select></label><br><br>'+
      '<label>Value column (strength)<br><select id="ch74v" style="width:100%">'+opts(2)+'</select></label><br><br>'+
      '<label>Title (optional)<br><input id="ch74T" style="width:100%"></label>'+
      '<p style="font-size:12px;opacity:.8">One row per relationship. Repeated Source→Target pairs are added together; empty, zero, negative and self-loop rows are skipped. Each ribbon is coloured by its source.</p>',
      [['Draw',b=>{
        const q=s=>b.querySelector(s), si=+q('#ch74s').value, ti=+q('#ch74t').value, vi=+q('#ch74v').value, rows=[], n=window.numRows||0, cell=(c,i)=>String(c.values[i]==null?'':c.values[i]).trim();
        for(let i=0;i<n;i++) rows.push({s:cell(cols[si],i),t:cell(cols[ti],i),v:Number(cell(cols[vi],i).replace(/,/g,''))});
        const L=layout(rows); if(!L.links.length){ window._pkUi&&window._pkUi.err(b,'No valid relationships found. Check that Value holds positive numbers and Source/Target are filled.'); return false; }
        const ttlVal=q('#ch74T').value, dkNow=document.body.getAttribute('data-theme')==='dark';
        const makeS=(dk)=>svg(L,{title:ttlVal,dark:!!dk}), S=makeS(false), Sp=makeS(dkNow);
        PS.dialog('Chord — '+L.nodes.length+' groups, '+L.links.length+' ribbons','<div style="overflow:auto;max-height:60vh;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:6px">'+Sp+'</div>',
          [['📌 Dock to Graph',()=>{ if(window.PSK&&PSK.dockSvg) PSK.dockSvg('chord',ttlVal||'Chord Diagram',({dark})=>makeS(dark)); }],
           ['Download SVG',()=>{ download('chord.svg',new Blob([S],{type:'image/svg+xml'})); return false; }],
           ['Download PNG',()=>{ try{ const img=new Image(), sc=2; img.onload=()=>{ const c=document.createElement('canvas'); c.width=L.size*sc; c.height=L.size*sc; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); c.toBlob(bl=>download('chord.png',bl)); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S); }catch(e){ window._pkUi&&window._pkUi.notify('PNG Export','PNG export failed — use Download SVG.'); } return false; }],
           ['Close',null]]);
        return false; }],['Cancel',null]]);
  }
  const reg=window._psAnalysis; if(reg&&reg.add) reg.add('Chord Diagram…',open);
})();
;
/* ===== step 75: Slope chart — compare two values (before / after) for many categories; lines coloured by increase / decrease, labels spread so they never overlap; SVG / PNG export ===== */
(function(){
  if(window.__pk75) return; window.__pk75=true;
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const fmt=v=>{ const a=Math.abs(v); return (a!==0&&(a>=1e6||a<1e-3))?v.toExponential(2):String(Math.round(v*1e4)/1e4); };
  /* push label positions apart so neighbours are at least `min` apart, keep order, stay inside [lo,hi] */
  function spread(ys,min,lo,hi){
    const o=ys.map((y,i)=>i).sort((a,b)=>ys[a]-ys[b]), p=o.map(i=>ys[i]); const n=p.length;
    if(n*min>hi-lo) { const st=n>1?(hi-lo)/(n-1):0; o.forEach((i,k)=>{ p[k]=lo+st*k; }); }
    else {
      for(let it=0;it<50;it++){ let moved=false;
        for(let k=1;k<n;k++){ const d=p[k]-p[k-1]; if(d<min-1e-9){ const s=(min-d)/2; p[k-1]-=s; p[k]+=s; moved=true; } }
        if(p[0]<lo){ p[0]=lo; moved=true; } if(p[n-1]>hi){ p[n-1]=hi; moved=true; }
        if(!moved) break; }
      for(let k=1;k<n;k++) if(p[k]<p[k-1]+min) p[k]=p[k-1]+min;
      if(p[n-1]>hi){ p[n-1]=hi; for(let k=n-2;k>=0;k--) if(p[k]>p[k+1]-min) p[k]=p[k+1]-min; }
    }
    const out=new Array(n); o.forEach((i,k)=>{ out[i]=p[k]; }); return out;
  }
  function layout(rows,o){
    o=Object.assign({w:640,xl:210,xr:430,top:64,bottom:28,minGap:15},o||{});
    const d=rows.filter(r=>r.name!==''&&isFinite(r.a)&&isFinite(r.b)); if(!d.length) return {items:[],w:o.w,h:o.w/2};
    const h=Math.max(360,o.top+o.bottom+d.length*o.minGap*1.6);
    let lo=Infinity,hi=-Infinity; d.forEach(r=>{ lo=Math.min(lo,r.a,r.b); hi=Math.max(hi,r.a,r.b); }); const span=(hi-lo)||1;
    const Y=v=>o.top+(1-(v-lo)/span)*(h-o.top-o.bottom);
    const items=d.map(r=>({name:r.name,a:r.a,b:r.b,ya:Y(r.a),yb:Y(r.b)}));
    const la=spread(items.map(i=>i.ya),o.minGap,o.top,h-o.bottom), lb=spread(items.map(i=>i.yb),o.minGap,o.top,h-o.bottom);
    items.forEach((it,i)=>{ it.la=la[i]; it.lb=lb[i]; it.dir=it.b>it.a?1:it.b<it.a?-1:0; });
    return {items,w:o.w,h,xl:o.xl,xr:o.xr,top:o.top};
  }
  function svg(L,o){
    o=Object.assign({title:'',left:'Before',right:'After',font:12,dark:false},o||{}); const f=v=>Math.round(v*100)/100, COL=o.dark?{1:'#4ade80','-1':'#f87171','0':'#94a3b8'}:{1:'#2e7d32','-1':'#c62828','0':'#757575'}, bg=o.dark?'#181e27':'#fff', ink=o.dark?'#e2e8f0':'#222', ax=o.dark?'#475569':'#bbb';
    const p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+L.w+' '+L.h+'" width="'+L.w+'" height="'+L.h+'" font-family="Arial,Helvetica,sans-serif" font-size="'+o.font+'">','<rect width="100%" height="100%" fill="'+bg+'"/>'];
    if(o.title) p.push('<text x="'+f(L.w/2)+'" y="18" text-anchor="middle" font-weight="bold" font-size="'+(o.font+2)+'" fill="'+ink+'">'+esc(o.title)+'</text>');
    p.push('<text x="'+L.xl+'" y="'+(L.top-22)+'" text-anchor="middle" font-weight="bold" fill="'+ink+'">'+esc(o.left)+'</text><text x="'+L.xr+'" y="'+(L.top-22)+'" text-anchor="middle" font-weight="bold" fill="'+ink+'">'+esc(o.right)+'</text>');
    p.push('<line x1="'+L.xl+'" y1="'+(L.top-10)+'" x2="'+L.xl+'" y2="'+(L.h-20)+'" stroke="'+ax+'"/><line x1="'+L.xr+'" y1="'+(L.top-10)+'" x2="'+L.xr+'" y2="'+(L.h-20)+'" stroke="'+ax+'"/>');
    (L.items||[]).forEach(it=>{ const c=COL[it.dir];
      p.push('<line x1="'+L.xl+'" y1="'+f(it.ya)+'" x2="'+L.xr+'" y2="'+f(it.yb)+'" stroke="'+c+'" stroke-width="1.8"><title>'+esc(it.name)+': '+fmt(it.a)+' → '+fmt(it.b)+'</title></line>');
      p.push('<circle cx="'+L.xl+'" cy="'+f(it.ya)+'" r="3.2" fill="'+c+'"/><circle cx="'+L.xr+'" cy="'+f(it.yb)+'" r="3.2" fill="'+c+'"/>');
      p.push('<text x="'+(L.xl-9)+'" y="'+f(it.la)+'" dy="0.35em" text-anchor="end" fill="'+ink+'">'+esc(it.name)+'  '+fmt(it.a)+'</text>');
      p.push('<text x="'+(L.xr+9)+'" y="'+f(it.lb)+'" dy="0.35em" fill="'+ink+'">'+fmt(it.b)+'  '+esc(it.name)+'</text>'); });
    p.push('</svg>'); return p.join('');
  }
  window.psSlope={layout,svg,spread};
  function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); }
  function open(){
    const PS=window.PS80, cols=window.columns||[];
    if(!PS||!PS.dialog) return; if(cols.length<3){ (window._pkUi?window._pkUi.notify:console.warn)('Slope Chart','Slope chart needs a worksheet with three columns: Label, Before value and After value.'); return; }
    const opts=sel=>cols.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name||('Col '+(i+1)))+'</option>').join('');
    PS.dialog('Slope Chart',
      '<label>Label column (categories)<br><select id="sl75n" style="width:100%">'+opts(0)+'</select></label><br><br>'+
      '<label>Left column (before)<br><select id="sl75a" style="width:100%">'+opts(1)+'</select></label><br><br>'+
      '<label>Right column (after)<br><select id="sl75b" style="width:100%">'+opts(2)+'</select></label><br><br>'+
      '<label>Title (optional)<br><input id="sl75T" style="width:100%"></label>'+
      '<p style="font-size:12px;opacity:.8">Green = increase, red = decrease, grey = unchanged. Rows with a blank label or a non-numeric value are skipped. Column names become the two headings.</p>',
      [['Draw',b=>{
        const q=s=>b.querySelector(s), ni=+q('#sl75n').value, ai=+q('#sl75a').value, bi=+q('#sl75b').value, n=window.numRows||0, rows=[];
        const cell=(c,i)=>String(c.values[i]==null?'':c.values[i]).trim(), num=(c,i)=>{ const t=cell(c,i); return t===''?NaN:Number(t.replace(/,/g,'')); };
        for(let i=0;i<n;i++) rows.push({name:cell(cols[ni],i),a:num(cols[ai],i),b:num(cols[bi],i)});
        const L=layout(rows); if(!L.items.length){ window._pkUi&&window._pkUi.err(b,'No valid rows. Each row needs a label and two numbers.'); return false; }
        const ttlVal=q('#sl75T').value, lNm=cols[ai].name||'Before', rNm=cols[bi].name||'After', dkNow=document.body.getAttribute('data-theme')==='dark';
        const makeS=(dk)=>svg(L,{title:ttlVal,left:lNm,right:rNm,dark:!!dk}), S=makeS(false), Sp=makeS(dkNow);
        PS.dialog('Slope chart — '+L.items.length+' categories','<div style="overflow:auto;max-height:60vh;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:6px">'+Sp+'</div>',
          [['📌 Dock to Graph',()=>{ if(window.PSK&&PSK.dockSvg) PSK.dockSvg('slope',ttlVal||'Slope Chart',({dark})=>makeS(dark)); }],
           ['Download SVG',()=>{ download('slope-chart.svg',new Blob([S],{type:'image/svg+xml'})); return false; }],
           ['Download PNG',()=>{ try{ const img=new Image(), sc=2; img.onload=()=>{ const c=document.createElement('canvas'); c.width=L.w*sc; c.height=L.h*sc; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); c.toBlob(bl=>download('slope-chart.png',bl)); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S); }catch(e){ window._pkUi&&window._pkUi.notify('PNG Export','PNG export failed — use Download SVG.'); } return false; }],
           ['Close',null]]);
        return false; }],['Cancel',null]]);
  }
  const reg=window._psAnalysis; if(reg&&reg.add) reg.add('Slope Chart (before / after)…',open);
})();
;
/* ===== step 76: Vector field (quiver) plot — arrows from X, Y position columns with U, V components; auto arrow length, colour by magnitude with a legend bar, nice axes; SVG / PNG export ===== */
(function(){
  if(window.__ps76) return; window.__ps76=true;
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const fmt=v=>{ if(v===0) return '0'; const a=Math.abs(v); return (a>=1e6||a<1e-3)?v.toExponential(1):String(Math.round(v*1e6)/1e6); };
  function niceTicks(lo,hi,n){ n=n||6; const span=(hi-lo)||1, raw=span/n, mag=Math.pow(10,Math.floor(Math.log10(raw))), r=raw/mag, step=(r<1.5?1:r<3?2:r<7?5:10)*mag, t=[]; for(let v=Math.ceil(lo/step-1e-9)*step;v<=hi+step*1e-9;v+=step) t.push(Math.round(v/step)*step); return t; }
  /* hue ramp for magnitude 0..1 (blue -> cyan -> green -> orange -> red) */
  function ramp(t){ t=Math.min(1,Math.max(0,t)); const h=240-240*t; return 'hsl('+Math.round(h)+',80%,45%)'; }
  function layout(rows,o){
    o=Object.assign({w:640,h:520,ml:64,mr:90,mt:44,mb:52,scale:1},o||{});
    const d=rows.filter(r=>[r.x,r.y,r.u,r.v].every(isFinite)); if(!d.length) return {arrows:[],w:o.w,h:o.h};
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,mmax=0;
    d.forEach(r=>{ x0=Math.min(x0,r.x); x1=Math.max(x1,r.x); y0=Math.min(y0,r.y); y1=Math.max(y1,r.y); mmax=Math.max(mmax,Math.hypot(r.u,r.v)); });
    const px=(x1-x0)||1, py=(y1-y0)||1, padx=px*0.06, pady=py*0.06; x0-=padx; x1+=padx; y0-=pady; y1+=pady;
    const W=o.w-o.ml-o.mr, H=o.h-o.mt-o.mb, X=v=>o.ml+(v-x0)/(x1-x0)*W, Y=v=>o.mt+(1-(v-y0)/(y1-y0))*H;
    const spacing=Math.sqrt(W*H/d.length), s=mmax>0?(spacing*0.9*o.scale)/mmax:0;
    const arrows=d.map(r=>{ const m=Math.hypot(r.u,r.v), ax=X(r.x), ay=Y(r.y), dx=r.u*s, dy=-r.v*s; return {x:r.x,y:r.y,u:r.u,v:r.v,m,ax,ay,bx:ax+dx,by:ay+dy,t:mmax>0?m/mmax:0}; });
    return {arrows,w:o.w,h:o.h,ml:o.ml,mt:o.mt,W,H,x0,x1,y0,y1,mmax,X,Y,mr:o.mr};
  }
  function svg(L,o){
    o=Object.assign({title:'',xl:'x',yl:'y',color:true,font:12,dark:false},o||{}); const f=v=>Math.round(v*100)/100;
    const bg=o.dark?'#181e27':'#fff', face=o.dark?'#1e2631':'#fff', ink=o.dark?'#e2e8f0':'#222', ax=o.dark?'#64748b':'#444', gr=o.dark?'#334155':'#e6e6e6', mono=o.dark?'#60a5fa':'#1f4e79';
    const p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+L.w+' '+L.h+'" width="'+L.w+'" height="'+L.h+'" font-family="Arial,Helvetica,sans-serif" font-size="'+o.font+'">','<rect width="100%" height="100%" fill="'+bg+'"/>'];
    if(!L.arrows.length){ p.push('</svg>'); return p.join(''); }
    p.push('<rect x="'+L.ml+'" y="'+L.mt+'" width="'+f(L.W)+'" height="'+f(L.H)+'" fill="'+face+'" stroke="'+ax+'"/>');
    niceTicks(L.x0,L.x1).forEach(t=>{ const x=f(L.X(t)); if(x<L.ml-0.5||x>L.ml+L.W+0.5) return; p.push('<line x1="'+x+'" y1="'+L.mt+'" x2="'+x+'" y2="'+f(L.mt+L.H)+'" stroke="'+gr+'"/><line x1="'+x+'" y1="'+f(L.mt+L.H)+'" x2="'+x+'" y2="'+f(L.mt+L.H+5)+'" stroke="'+ax+'"/><text x="'+x+'" y="'+f(L.mt+L.H+18)+'" text-anchor="middle" fill="'+ink+'">'+fmt(t)+'</text>'); });
    niceTicks(L.y0,L.y1).forEach(t=>{ const y=f(L.Y(t)); if(y<L.mt-0.5||y>L.mt+L.H+0.5) return; p.push('<line x1="'+L.ml+'" y1="'+y+'" x2="'+f(L.ml+L.W)+'" y2="'+y+'" stroke="'+gr+'"/><line x1="'+(L.ml-5)+'" y1="'+y+'" x2="'+L.ml+'" y2="'+y+'" stroke="'+ax+'"/><text x="'+(L.ml-8)+'" y="'+y+'" dy="0.35em" text-anchor="end" fill="'+ink+'">'+fmt(t)+'</text>'); });
    p.push('<clipPath id="q76c"><rect x="'+L.ml+'" y="'+L.mt+'" width="'+f(L.W)+'" height="'+f(L.H)+'"/></clipPath><g clip-path="url(#q76c)">');
    L.arrows.forEach(a=>{ const c=o.color?ramp(a.t):mono, len=Math.hypot(a.bx-a.ax,a.by-a.ay), tip='<title>('+fmt(a.x)+', '+fmt(a.y)+')  u='+fmt(a.u)+', v='+fmt(a.v)+'  |v|='+fmt(a.m)+'</title>';
      if(len<0.5){ p.push('<circle cx="'+f(a.ax)+'" cy="'+f(a.ay)+'" r="1.6" fill="'+c+'">'+tip+'</circle>'); return; }
      const hl=Math.min(9,Math.max(3,len*0.35)), ang=Math.atan2(a.by-a.ay,a.bx-a.ax), hw=0.42;
      const hx1=a.bx-hl*Math.cos(ang-hw), hy1=a.by-hl*Math.sin(ang-hw), hx2=a.bx-hl*Math.cos(ang+hw), hy2=a.by-hl*Math.sin(ang+hw), bx=a.bx-hl*0.6*Math.cos(ang), by=a.by-hl*0.6*Math.sin(ang);
      p.push('<g stroke="'+c+'" fill="'+c+'">'+tip+'<line x1="'+f(a.ax)+'" y1="'+f(a.ay)+'" x2="'+f(bx)+'" y2="'+f(by)+'" stroke-width="1.5"/><polygon points="'+f(a.bx)+','+f(a.by)+' '+f(hx1)+','+f(hy1)+' '+f(hx2)+','+f(hy2)+'" stroke-width="0.5"/></g>'); });
    p.push('</g>');
    if(o.color){ const bx=L.ml+L.W+22, by=L.mt, bh=Math.min(200,L.H); p.push('<defs><linearGradient id="q76g" x1="0" y1="1" x2="0" y2="0">'+[0,0.25,0.5,0.75,1].map(t=>'<stop offset="'+t*100+'%" stop-color="'+ramp(t)+'"/>').join('')+'</linearGradient></defs><rect x="'+bx+'" y="'+by+'" width="14" height="'+bh+'" fill="url(#q76g)" stroke="'+ax+'"/><text x="'+(bx+20)+'" y="'+(by+4)+'" fill="'+ink+'">'+fmt(L.mmax)+'</text><text x="'+(bx+20)+'" y="'+f(by+bh/2+4)+'" fill="'+ink+'">'+fmt(L.mmax*0.5)+'</text><text x="'+(bx+20)+'" y="'+(by+bh)+'" fill="'+ink+'">0</text><text x="'+bx+'" y="'+(by-8)+'" fill="'+ink+'">|v|</text>'); }
    if(o.title) p.push('<text x="'+f(L.ml+L.W/2)+'" y="24" text-anchor="middle" font-weight="bold" font-size="'+(o.font+2)+'" fill="'+ink+'">'+esc(o.title)+'</text>');
    p.push('<text x="'+f(L.ml+L.W/2)+'" y="'+(L.h-10)+'" text-anchor="middle" fill="'+ink+'">'+esc(o.xl)+'</text><text transform="translate(16,'+f(L.mt+L.H/2)+') rotate(-90)" text-anchor="middle" fill="'+ink+'">'+esc(o.yl)+'</text>');
    p.push('</svg>'); return p.join('');
  }
  window.psQuiver={layout,svg,niceTicks};
  function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); }
  function open(){
    const PS=window.PS80, cols=window.columns||[];
    if(!PS||!PS.dialog) return; if(cols.length<4){ (window._pkUi?window._pkUi.notify:console.warn)('Vector Field','A vector field needs four columns: X, Y, U (x-component) and V (y-component).'); return; }
    const opts=sel=>cols.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name||('Col '+(i+1)))+'</option>').join('');
    PS.dialog('Vector Field (Quiver)',
      '<div style="display:flex;gap:8px"><label style="flex:1">X position<br><select id="qv76x" style="width:100%">'+opts(0)+'</select></label><label style="flex:1">Y position<br><select id="qv76y" style="width:100%">'+opts(1)+'</select></label></div><br>'+
      '<div style="display:flex;gap:8px"><label style="flex:1">U (x-component)<br><select id="qv76u" style="width:100%">'+opts(2)+'</select></label><label style="flex:1">V (y-component)<br><select id="qv76v" style="width:100%">'+opts(3)+'</select></label></div><br>'+
      '<label>Title (optional)<br><input id="qv76T" style="width:100%"></label><br><br>'+
      '<label><input type="checkbox" id="qv76c" checked> Colour arrows by magnitude</label><br><br>'+
      '<label>Arrow length multiplier <input id="qv76s" value="1" style="width:60px"></label>'+
      '<p style="font-size:12px;opacity:.8">Arrow length is chosen automatically so the longest arrow is about one grid spacing; use the multiplier (e.g. 0.5 or 2) to shorten or lengthen. Rows with a non-numeric value are skipped.</p>',
      [['Draw',b=>{
        const q=s=>b.querySelector(s), ix=+q('#qv76x').value, iy=+q('#qv76y').value, iu=+q('#qv76u').value, iv=+q('#qv76v').value, n=window.numRows||0, rows=[];
        const num=(c,i)=>{ const t=String(c.values[i]==null?'':c.values[i]).trim(); return t===''?NaN:Number(t.replace(/,/g,'')); };
        for(let i=0;i<n;i++) rows.push({x:num(cols[ix],i),y:num(cols[iy],i),u:num(cols[iu],i),v:num(cols[iv],i)});
        let sc=parseFloat(q('#qv76s').value); if(!(sc>0)) sc=1;
        const L=layout(rows,{scale:sc}); if(!L.arrows.length){ window._pkUi&&window._pkUi.err(b,'No valid rows. Each row needs numeric X, Y, U and V.'); return false; }
        const ttlVal=q('#qv76T').value, xl=cols[ix].name||'x', yl=cols[iy].name||'y', useCol=q('#qv76c').checked, dkNow=document.body.getAttribute('data-theme')==='dark';
        const makeS=(dk)=>svg(L,{title:ttlVal,xl,yl,color:useCol,dark:!!dk}), S=makeS(false), Sp=makeS(dkNow);
        PS.dialog('Vector field — '+L.arrows.length+' arrows','<div style="overflow:auto;max-height:60vh;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:6px">'+Sp+'</div>',
          [['📌 Dock to Graph',()=>{ if(window.PSK&&PSK.dockSvg) PSK.dockSvg('quiver',ttlVal||'Vector Field (Quiver)',({dark})=>makeS(dark)); }],
           ['Download SVG',()=>{ download('vector-field.svg',new Blob([S],{type:'image/svg+xml'})); return false; }],
           ['Download PNG',()=>{ try{ const img=new Image(), k=2; img.onload=()=>{ const c=document.createElement('canvas'); c.width=L.w*k; c.height=L.h*k; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); c.toBlob(bl=>download('vector-field.png',bl)); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S); }catch(e){ window._pkUi&&window._pkUi.notify('PNG Export','PNG export failed — use Download SVG.'); } return false; }],
           ['Close',null]]);
        return false; }],['Cancel',null]]);
  }
  const reg=window._psAnalysis; if(reg&&reg.add) reg.add('Vector Field (quiver)…',open);
})();
;
/* ===== step 77: Bode plot — magnitude (dB) and phase (°) vs frequency on a log axis from a frequency-response table; -3 dB point, gain/phase crossovers, gain & phase margin; SVG / PNG export ===== */
(function(){
  if(window.__ps77) return; window.__ps77=true;
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const fmt=v=>{ if(v===0) return '0'; const a=Math.abs(v); return (a>=1e6||a<1e-3)?v.toExponential(2):String(Math.round(v*1e4)/1e4); };
  function niceTicks(lo,hi,n){ n=n||5; const span=(hi-lo)||1, raw=span/n, mag=Math.pow(10,Math.floor(Math.log10(raw))), r=raw/mag, step=(r<1.5?1:r<3?2:r<7?5:10)*mag, t=[]; for(let v=Math.ceil(lo/step-1e-9)*step;v<=hi+step*1e-9;v+=step) t.push(Math.round(v/step)*step); return t; }
  /* first crossing of `level` by y(f): returns frequency (log-interpolated) and index of the segment */
  function cross(fs,ys,level){ for(let i=0;i<fs.length-1;i++){ const a=ys[i]-level, b=ys[i+1]-level; if(a===0) return {f:fs[i],i,t:0}; if(a*b<0){ const t=a/(a-b), lf=Math.log10(fs[i])+t*(Math.log10(fs[i+1])-Math.log10(fs[i])); return {f:Math.pow(10,lf),i,t}; } } return null; }
  const at=(ys,c)=>ys[c.i]+c.t*(ys[c.i+1]-ys[c.i]);
  /* rows: {f,a,b}. mode 'magphase' (a = magnitude [dB or linear], b = phase [deg]) or 'reim' (a = real, b = imaginary). */
  function layout(rows,o){
    o=Object.assign({mode:'magphase',unit:'db',unwrap:true,w:640,h:580},o||{});
    const d=rows.filter(r=>isFinite(r.f)&&r.f>0&&isFinite(r.a)&&isFinite(r.b)).sort((p,q)=>p.f-q.f);
    const f=[],mag=[],ph=[];
    d.forEach(r=>{ let m,p; if(o.mode==='reim'){ m=20*Math.log10(Math.hypot(r.a,r.b)||1e-300); p=Math.atan2(r.b,r.a)*180/Math.PI; } else { m=o.unit==='lin'?20*Math.log10(Math.abs(r.a)||1e-300):r.a; p=r.b; }
      if(f.length&&r.f===f[f.length-1]) return; f.push(r.f); mag.push(m); ph.push(p); });
    if(f.length<2) return {n:f.length,w:o.w,h:o.h};
    if(o.unwrap||o.mode==='reim') for(let i=1;i<ph.length;i++){ let dd=ph[i]-ph[i-1]; if(o.mode==='reim'||o.unwrap){ while(dd>180){ ph[i]-=360; dd-=360; } while(dd<-180){ ph[i]+=360; dd+=360; } } }
    const M={};
    const c3=cross(f,mag,mag[0]-3); if(c3) M.f3=c3.f;
    const gc=cross(f,mag,0); if(gc){ M.fg=gc.f; M.phAtG=at(ph,gc); M.pm=180+M.phAtG; }
    const pc=cross(f,ph,-180); if(pc){ M.fp=pc.f; M.magAtP=at(mag,pc); M.gm=-M.magAtP; }
    return {n:f.length,f,mag,ph,M,w:o.w,h:o.h};
  }
  function fmtDecSvg(e){ return (e>=-2&&e<=3)?fmt(Math.pow(10,e)):'10<tspan dy="-3.5" font-size="72%">'+e+'</tspan>'; }
  function svg(L,o){
    o=Object.assign({title:'',font:12,dark:false},o||{}); const fx=v=>Math.round(v*100)/100;
    const bg=o.dark?'#181e27':'#fff', face=o.dark?'#1e2631':'#fff', ink=o.dark?'#e2e8f0':'#222', sub=o.dark?'#94a3b8':'#444', ax=o.dark?'#64748b':'#444', gr=o.dark?'#334155':'#e3e3e3';
    const p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+L.w+' '+L.h+'" width="'+L.w+'" height="'+L.h+'" font-family="Arial,Helvetica,sans-serif" font-size="'+o.font+'">','<rect width="100%" height="100%" fill="'+bg+'"/>'];
    if(!(L.n>=2)){ p.push('</svg>'); return p.join(''); }
    const ml=72,mr=26,W=L.w-ml-mr, lo=Math.log10(L.f[0]), hi=Math.log10(L.f[L.n-1]), sp=(hi-lo)||1;
    const X=v=>ml+(Math.log10(v)-lo)/sp*W;
    const topM=50, gapM=50, botM=48, avail=Math.max(220, L.h-topM-gapM-botM), h1=Math.round(avail*0.51), h2=avail-h1;
    const panels=[{y0:topM,h:h1,vals:L.mag,label:'Magnitude (dB)',ref:0,col:o.dark?'#60a5fa':'#1f4e79'},{y0:topM+h1+gapM,h:h2,vals:L.ph,label:'Phase (°)',ref:-180,col:o.dark?'#f87171':'#b23a48'}];
    if(o.title) p.push('<text x="'+fx(ml+W/2)+'" y="20" text-anchor="middle" font-weight="bold" font-size="'+(o.font+2)+'" fill="'+ink+'">'+esc(o.title)+'</text>');
    const M=L.M, info=[]; if(M.f3!==undefined) info.push('−3 dB at '+fmt(M.f3)); if(M.fg!==undefined) info.push('gain crossover '+fmt(M.fg)+' → phase margin '+fmt(M.pm)+'°'); if(M.fp!==undefined) info.push('phase crossover '+fmt(M.fp)+' → gain margin '+fmt(M.gm)+' dB');
    if(info.length) p.push('<text x="'+ml+'" y="38" fill="'+sub+'" font-size="'+(o.font-1)+'">'+esc(info.join('   |   '))+'</text>');
    const decs=[]; for(let e=Math.ceil(lo-1e-9);e<=hi+1e-9;e++) decs.push(e);
    const decStride=Math.max(1,Math.ceil(decs.length*38/W));
    panels.forEach((P,k)=>{
      let a=Infinity,b=-Infinity; P.vals.forEach(v=>{ if(v<a) a=v; if(v>b) b=v; }); const pad=((b-a)||1)*0.08; a-=pad; b+=pad;
      const Y=v=>P.y0+(1-(v-a)/(b-a))*P.h;
      p.push('<rect x="'+ml+'" y="'+P.y0+'" width="'+fx(W)+'" height="'+P.h+'" fill="'+face+'" stroke="'+ax+'"/>');
      decs.forEach((e,di)=>{ const x=fx(X(Math.pow(10,e))); p.push('<line x1="'+x+'" y1="'+P.y0+'" x2="'+x+'" y2="'+(P.y0+P.h)+'" stroke="'+gr+'"/>'); if(k===1&&di%decStride===0) p.push('<text x="'+x+'" y="'+(P.y0+P.h+16)+'" text-anchor="middle" fill="'+ink+'">'+fmtDecSvg(e)+'</text>'); });
      niceTicks(a,b).forEach(t=>{ const y=fx(Y(t)); if(y<P.y0||y>P.y0+P.h) return; p.push('<line x1="'+ml+'" y1="'+y+'" x2="'+fx(ml+W)+'" y2="'+y+'" stroke="'+gr+'"/><text x="'+(ml-6)+'" y="'+y+'" dy="0.35em" text-anchor="end" fill="'+ink+'">'+fmt(t)+'</text>'); });
      if(P.ref>=a&&P.ref<=b) p.push('<line x1="'+ml+'" y1="'+fx(Y(P.ref))+'" x2="'+fx(ml+W)+'" y2="'+fx(Y(P.ref))+'" stroke="'+sub+'" stroke-dasharray="5 4"/>');
      [[M.f3,'#2e7d32'],[M.fg,'#e08a00'],[M.fp,'#7b3fa0']].forEach(([fv,c])=>{ if(fv===undefined) return; const x=fx(X(fv)); p.push('<line x1="'+x+'" y1="'+P.y0+'" x2="'+x+'" y2="'+(P.y0+P.h)+'" stroke="'+c+'" stroke-dasharray="3 3"/>'); });
      p.push('<polyline fill="none" stroke="'+P.col+'" stroke-width="1.8" points="'+L.f.map((v,i)=>fx(X(v))+','+fx(Y(P.vals[i]))).join(' ')+'"/>');
      p.push('<text transform="translate(16,'+fx(P.y0+P.h/2)+') rotate(-90)" text-anchor="middle" fill="'+ink+'">'+P.label+'</text>');
    });
    p.push('<text x="'+fx(ml+W/2)+'" y="'+(L.h-12)+'" text-anchor="middle" fill="'+ink+'">Frequency</text></svg>'); return p.join('');
  }
  window.psBode={layout,svg,cross};
  function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); }
  function open(){
    const PS=window.PS80, cols=window.columns||[];
    if(!PS||!PS.dialog) return; if(cols.length<3){ (window._pkUi?window._pkUi.notify:console.warn)('Bode Plot','A Bode plot needs three columns: Frequency plus Magnitude/Phase (or Real/Imaginary).'); return; }
    const opts=sel=>cols.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name||('Col '+(i+1)))+'</option>').join('');
    PS.dialog('Bode Plot',
      '<label>Frequency column (must be > 0)<br><select id="bd77f" style="width:100%">'+opts(0)+'</select></label><br><br>'+
      '<label>Data format<br><select id="bd77m" style="width:100%"><option value="magphase">Magnitude + Phase (°)</option><option value="reim">Real + Imaginary</option></select></label><br><br>'+
      '<div style="display:flex;gap:8px"><label style="flex:1">Column 2 (magnitude / real)<br><select id="bd77a" style="width:100%">'+opts(1)+'</select></label><label style="flex:1">Column 3 (phase / imaginary)<br><select id="bd77b" style="width:100%">'+opts(2)+'</select></label></div><br>'+
      '<label>Magnitude unit (Magnitude + Phase only)<br><select id="bd77u" style="width:100%"><option value="db">Already in dB</option><option value="lin">Linear gain (convert to dB)</option></select></label><br><br>'+
      '<label><input type="checkbox" id="bd77w" checked> Unwrap phase (remove ±360° jumps)</label><br><br>'+
      '<label>Title (optional)<br><input id="bd77T" style="width:100%"></label>'+
      '<p style="font-size:12px;opacity:.8">Reports the −3 dB frequency (relative to the lowest-frequency gain), the 0 dB gain crossover with phase margin, and the −180° phase crossover with gain margin, when they occur inside your data range.</p>',
      [['Draw',b=>{
        const q=s=>b.querySelector(s), fi=+q('#bd77f').value, ai=+q('#bd77a').value, bi=+q('#bd77b').value, n=window.numRows||0, rows=[];
        const num=(c,i)=>{ const t=String(c.values[i]==null?'':c.values[i]).trim(); return t===''?NaN:Number(t.replace(/,/g,'')); };
        for(let i=0;i<n;i++) rows.push({f:num(cols[fi],i),a:num(cols[ai],i),b:num(cols[bi],i)});
        const L=layout(rows,{mode:q('#bd77m').value,unit:q('#bd77u').value,unwrap:q('#bd77w').checked});
        if(!(L.n>=2)){ window._pkUi&&window._pkUi.err(b,'Need at least 2 valid rows with frequency > 0 and numeric values.'); return false; }
        const ttlVal=q('#bd77T').value, dkNow=document.body.getAttribute('data-theme')==='dark';
        const makeS=(dk)=>svg(L,{title:ttlVal,dark:!!dk}), S=makeS(false), Sp=makeS(dkNow);
        PS.dialog('Bode plot — '+L.n+' points','<div style="overflow:auto;max-height:60vh;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:6px">'+Sp+'</div>',
          [['📌 Dock to Graph',()=>{ if(window.PSK&&PSK.dockSvg) PSK.dockSvg('bode',ttlVal||'Bode Plot',({dark})=>makeS(dark)); }],
           ['Download SVG',()=>{ download('bode-plot.svg',new Blob([S],{type:'image/svg+xml'})); return false; }],
           ['Download PNG',()=>{ try{ const img=new Image(), k=2; img.onload=()=>{ const c=document.createElement('canvas'); c.width=L.w*k; c.height=L.h*k; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); c.toBlob(bl=>download('bode-plot.png',bl)); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S); }catch(e){ window._pkUi&&window._pkUi.notify('PNG Export','PNG export failed — use Download SVG.'); } return false; }],
           ['Close',null]]);
        return false; }],['Cancel',null]]);
  }
  const reg=window._psAnalysis; if(reg&&reg.add) reg.add('Bode Plot (frequency response)…',open);
})();
;
/* ===== step 78: Smith chart — impedance (R + jX with reference Z0), reflection coefficient (real/imag or magnitude/angle) or S11 (dB/angle) plotted on a Smith chart with constant-R and constant-X grid; start/end markers, best-match point, VSWR and return loss; SVG / PNG export ===== */
(function(){
  if(window.__ps78) return; window.__ps78=true;
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const fmt=v=>{ if(v===0) return '0'; const a=Math.abs(v); return (a>=1e6||a<1e-3)?v.toExponential(2):String(Math.round(v*1e3)/1e3); };
  const D2R=Math.PI/180;
  /* reflection coefficient from one row; modes: 'z' (a=R, b=X, needs z0), 'ri' (a=Re, b=Im), 'ma' (a=|G|, b=angle°), 'db' (a=|G| in dB, b=angle°) */
  function gamma(a,b,mode,z0){
    if(mode==='z'){ const zr=a/z0, zx=b/z0, nr=zr-1, ni=zx, dr=zr+1, di=zx, d=dr*dr+di*di; if(!(d>1e-300)) return null; return {re:(nr*dr+ni*di)/d, im:(ni*dr-nr*di)/d}; }
    if(mode==='ri') return {re:a,im:b};
    const m=mode==='db'?Math.pow(10,a/20):a; return {re:m*Math.cos(b*D2R),im:m*Math.sin(b*D2R)};
  }
  function layout(rows,o){
    o=Object.assign({mode:'z',z0:50,size:660},o||{}); if(!(o.z0>0)) o.z0=50;
    const pts=[]; rows.forEach(r=>{ if(!isFinite(r.a)||!isFinite(r.b)) return; const g=gamma(r.a,r.b,o.mode,o.z0); if(!g||!isFinite(g.re)||!isFinite(g.im)) return; pts.push({f:r.f,re:g.re,im:g.im,mag:Math.hypot(g.re,g.im)}); });
    if(!pts.length) return {pts,size:o.size,n:0};
    let best=0,maxMag=0; pts.forEach((p,i)=>{ if(p.mag<pts[best].mag) best=i; if(p.mag>maxMag) maxMag=p.mag; });
    const b=pts[best], vswr=b.mag<1?(1+b.mag)/(1-b.mag):Infinity, rl=b.mag>0?-20*Math.log10(b.mag):Infinity;
    return {pts,n:pts.length,size:o.size,best,vswr,rl,maxMag,over:pts.filter(p=>p.mag>1+1e-9).length,mode:o.mode,z0:o.z0,view:Math.max(1,maxMag)*1.06};
  }
  function svg(L,o){
    o=Object.assign({title:'',font:12,freqLabel:'f',dark:false},o||{}); const S=L.size, C=S/2, R=C-62, f=v=>Math.round(v*100)/100;
    const bg=o.dark?'#181e27':'#fff', face=o.dark?'#1e2631':'#fff', ink=o.dark?'#e2e8f0':'#222', sub=o.dark?'#94a3b8':'#444', ring=o.dark?'#cbd5e1':'#333', grid=o.dark?'#475569':'#9aa7b5', lbl=o.dark?'#94a3b8':'#5b6b7b', trace=o.dark?'#60a5fa':'#1f4e79';
    const sc=R/(L.view||1.06), X=g=>C+g*sc, Y=g=>C-g*sc, U=sc; /* unit circle radius in px = sc */
    const p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+S+' '+S+'" width="'+S+'" height="'+S+'" font-family="Arial,Helvetica,sans-serif" font-size="'+o.font+'">','<rect width="100%" height="100%" fill="'+bg+'"/>'];
    if(o.title) p.push('<text x="'+C+'" y="22" text-anchor="middle" font-weight="bold" font-size="'+(o.font+2)+'" fill="'+ink+'">'+esc(o.title)+'</text>');
    p.push('<defs><clipPath id="sm78"><circle cx="'+C+'" cy="'+C+'" r="'+f(U)+'"/></clipPath></defs>');
    p.push('<circle cx="'+C+'" cy="'+C+'" r="'+f(U)+'" fill="'+face+'" stroke="'+ring+'" stroke-width="1.5"/>');
    const RS=[0.2,0.5,1,2,5], XS=[0.2,0.5,1,2,5];
    p.push('<g clip-path="url(#sm78)" fill="none" stroke="'+grid+'" stroke-width="0.9">');
    RS.forEach(r=>{ p.push('<circle cx="'+f(X(r/(1+r)))+'" cy="'+C+'" r="'+f(U/(1+r))+'"/>'); });
    XS.forEach(x=>{ [1,-1].forEach(sg=>{ p.push('<circle cx="'+f(X(1))+'" cy="'+f(C-sg*U/x)+'" r="'+f(U/x)+'"/>'); }); });
    p.push('<line x1="'+f(C-U)+'" y1="'+C+'" x2="'+f(C+U)+'" y2="'+C+'" stroke="'+grid+'"/></g>');
    RS.concat([0]).forEach(r=>{ const g=(r-1)/(r+1); if(r===0) return; p.push('<text x="'+f(X(g)+2)+'" y="'+(C-3)+'" font-size="'+(o.font-3)+'" fill="'+lbl+'">'+fmt(r)+'</text>'); });
    XS.forEach(x=>{ [1,-1].forEach(sg=>{ const gx=(x*x-1)/(x*x+1), gy=sg*2*x/(x*x+1), px=X(gx)*1.0, py=Y(gy), ang=Math.atan2(-(py-C),(px-C)), lx=C+(U+10)*Math.cos(ang), ly=C-(U+10)*Math.sin(ang); p.push('<text x="'+f(lx)+'" y="'+f(ly)+'" dy="0.35em" text-anchor="'+(Math.cos(ang)>=0?'start':'end')+'" font-size="'+(o.font-3)+'" fill="'+lbl+'">'+(sg>0?'+':'−')+'j'+fmt(x)+'</text>'); }); });
    if(L.n){
      p.push('<polyline fill="none" stroke="'+trace+'" stroke-width="1.8" points="'+L.pts.map(q=>f(X(q.re))+','+f(Y(q.im))).join(' ')+'"/>');
      L.pts.forEach((q,i)=>{ if(L.n<=300||i%Math.ceil(L.n/300)===0) p.push('<circle cx="'+f(X(q.re))+'" cy="'+f(Y(q.im))+'" r="2.2" fill="'+trace+'"><title>'+(isFinite(q.f)?esc(o.freqLabel)+' = '+fmt(q.f)+'  ':'')+'Γ = '+fmt(q.re)+(q.im<0?' − j':' + j')+fmt(Math.abs(q.im))+'  |Γ| = '+fmt(q.mag)+'</title></circle>'); });
      const a=L.pts[0], e=L.pts[L.n-1], bm=L.pts[L.best];
      p.push('<circle cx="'+f(X(bm.re))+'" cy="'+f(Y(bm.im))+'" r="7" fill="none" stroke="#e08a00" stroke-width="2"/>');
      p.push('<circle cx="'+f(X(a.re))+'" cy="'+f(Y(a.im))+'" r="4.5" fill="#2e7d32"/><circle cx="'+f(X(e.re))+'" cy="'+f(Y(e.im))+'" r="4.5" fill="#c62828"/>');
      const lab=(q,t,c,dy)=>'<text x="'+f(X(q.re)+8)+'" y="'+f(Y(q.im)+dy)+'" fill="'+c+'" font-weight="bold" font-size="'+(o.font-1)+'">'+esc(t)+'</text>';
      p.push(lab(a,'start'+(isFinite(a.f)?' ('+fmt(a.f)+')':''),o.dark?'#4ade80':'#2e7d32',-8)); if(L.n>1) p.push(lab(e,'end'+(isFinite(e.f)?' ('+fmt(e.f)+')':''),o.dark?'#f87171':'#c62828',16));
      const info=['best match: |Γ| = '+fmt(bm.mag)+(isFinite(bm.f)?' at '+fmt(bm.f):''),'VSWR = '+(isFinite(L.vswr)?fmt(L.vswr):'∞'),'return loss = '+(isFinite(L.rl)?fmt(L.rl)+' dB':'∞ dB')];
      p.push('<text x="'+C+'" y="'+(S-14)+'" text-anchor="middle" fill="'+sub+'" font-size="'+(o.font-1)+'">'+esc(info.join('    |    ')+(L.over?'    |    ⚠ '+L.over+' point(s) with |Γ| > 1 (active)':''))+'</text>');
    }
    p.push('</svg>'); return p.join('');
  }
  window.psSmith={layout,svg,gamma};
  function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); }
  function open(){
    const PS=window.PS80, cols=window.columns||[];
    if(!PS||!PS.dialog) return; if(cols.length<2){ (window._pkUi?window._pkUi.notify:console.warn)('Smith Chart','A Smith chart needs at least two columns, for example R and X, or Real and Imaginary.'); return; }
    const opts=(sel,none)=>(none?'<option value="-1">(none)</option>':'')+cols.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name||('Col '+(i+1)))+'</option>').join('');
    PS.dialog('Smith Chart',
      '<label>Data format<br><select id="sm78m" style="width:100%"><option value="z">Impedance: R + jX (Ω)</option><option value="ri">Reflection coefficient: Real + Imaginary</option><option value="ma">Reflection coefficient: Magnitude + Angle (°)</option><option value="db">S11: Magnitude (dB) + Angle (°)</option></select></label><br><br>'+
      '<div style="display:flex;gap:8px"><label style="flex:1">Column 1 (R / Real / |Γ|)<br><select id="sm78a" style="width:100%">'+opts(0)+'</select></label><label style="flex:1">Column 2 (X / Imag / angle)<br><select id="sm78b" style="width:100%">'+opts(1)+'</select></label></div><br>'+
      '<div style="display:flex;gap:8px"><label style="flex:1">Frequency column (optional)<br><select id="sm78f" style="width:100%">'+opts(-1,true)+'</select></label><label style="flex:1">Reference Z0 (Ω, impedance only)<br><input id="sm78z" value="50" style="width:100%"></label></div><br>'+
      '<label>Title (optional)<br><input id="sm78T" style="width:100%"></label>'+
      '<p style="font-size:12px;opacity:.8">Impedance is normalised by Z0 and converted to Γ = (z−1)/(z+1). Green = first row, red = last row, orange ring = best match (smallest |Γ|). Rows with non-numeric values are skipped. If any |Γ| &gt; 1 the chart is scaled to fit them and you get a warning.</p>',
      [['Draw',b=>{
        const q=s=>b.querySelector(s), ai=+q('#sm78a').value, bi=+q('#sm78b').value, fi=+q('#sm78f').value, mode=q('#sm78m').value, z0=parseFloat(q('#sm78z').value), n=window.numRows||0, rows=[];
        const num=(c,i)=>{ const t=String(c.values[i]==null?'':c.values[i]).trim(); return t===''?NaN:Number(t.replace(/,/g,'')); };
        for(let i=0;i<n;i++) rows.push({f:fi>=0?num(cols[fi],i):NaN,a:num(cols[ai],i),b:num(cols[bi],i)});
        if(mode==='z'&&!(z0>0)){ window._pkUi&&window._pkUi.err(b,'Reference Z0 must be a positive number (for example 50).'); return false; }
        const L=layout(rows,{mode,z0}); if(!L.n){ window._pkUi&&window._pkUi.err(b,'No valid rows. Each row needs two numeric values.'); return false; }
        const ttlVal=q('#sm78T').value, fl=fi>=0?(cols[fi].name||'f'):'f', dkNow=document.body.getAttribute('data-theme')==='dark';
        const makeS=(dk)=>svg(L,{title:ttlVal,freqLabel:fl,dark:!!dk}), S=makeS(false), Sp=makeS(dkNow);
        PS.dialog('Smith chart — '+L.n+' points','<div style="overflow:auto;max-height:62vh;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:6px">'+Sp+'</div>',
          [['📌 Dock to Graph',()=>{ if(window.PSK&&PSK.dockSvg) PSK.dockSvg('smith',ttlVal||'Smith Chart',({dark})=>makeS(dark)); }],
           ['Download SVG',()=>{ download('smith-chart.svg',new Blob([S],{type:'image/svg+xml'})); return false; }],
           ['Download PNG',()=>{ try{ const img=new Image(), k=2; img.onload=()=>{ const c=document.createElement('canvas'); c.width=L.size*k; c.height=L.size*k; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); c.toBlob(bl=>download('smith-chart.png',bl)); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S); }catch(e){ window._pkUi&&window._pkUi.notify('PNG Export','PNG export failed — use Download SVG.'); } return false; }],
           ['Close',null]]);
        return false; }],['Cancel',null]]);
  }
  const reg=window._psAnalysis; if(reg&&reg.add) reg.add('Smith Chart (impedance / reflection)…',open);
})();
