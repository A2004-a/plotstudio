/* step 221: one safe HTML escaper for names/labels used in templates */window.psEsc=function(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')};
;
/* Resilient library loader: tries multiple CDNs per library so a single
   blocked/unreachable host (ad-blocker, firewall, outage) doesn't crash
   the app with "X is not defined". Chart.js is required for boot;
   PapaParse/XLSX are only needed on-demand (Import), so their failure
   is handled later, at the moment Import is actually clicked. */
(function(){
  const SOURCES = {
    chart: [
      'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
      'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
      'https://unpkg.com/chart.js@4.4.1/dist/chart.umd.min.js'
    ],
    papa: [
      'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js',
      'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js',
      'https://unpkg.com/papaparse@5.4.1/papaparse.min.js'
    ],
    xlsx: [
      'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
      'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
      'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js'
    ]
  };

  function loadWithFallback(urls){
    return new Promise((resolve, reject)=>{
      let i = 0;
      function tryNext(){
        if(i >= urls.length){ reject(new Error('All sources failed: '+urls.join(', '))); return; }
        const s = document.createElement('script');
        s.crossOrigin = 'anonymous';
        s.src = urls[i++];
        s.onload = ()=>resolve(s.src);
        s.onerror = tryNext;
        document.head.appendChild(s);
      }
      tryNext();
    });
  }

  function showFatalBanner(msg){
    const div = document.createElement('div');
    div.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#1c2530;color:#fff;'+
      'display:flex;align-items:center;justify-content:center;font-family:Segoe UI,Arial,sans-serif;padding:24px;text-align:center;';
    div.innerHTML = '<div style="max-width:520px;"><h2 style="margin:0 0 12px;">PlotStudio couldn\'t start</h2>'+
      '<p style="line-height:1.5;">'+msg+'</p>'+
      '<button onclick="location.reload()" style="margin-top:14px;padding:8px 16px;border-radius:6px;border:none;background:#0f5c8c;color:#fff;cursor:pointer;">Retry</button></div>';
    document.body.appendChild(div);
  }

  if(window.Chart){ window.__libsReady=Promise.resolve(true); window.__papaReady=Promise.resolve(); window.__xlsxReady=Promise.resolve(); return; }
  window.__libsReady = loadWithFallback(SOURCES.chart)
    .then(()=>{
      // Best-effort: don't block the app if these fail; import features will
      // detect and report it individually when actually used.
      window.__papaReady = loadWithFallback(SOURCES.papa).catch(()=>{ window.__papaFailed = true; });
      window.__xlsxReady = loadWithFallback(SOURCES.xlsx).catch(()=>{ window.__xlsxFailed = true; });
      return true;
    })
    .catch(()=>{
      showFatalBanner('The Chart.js graphing library failed to load from every source it tried (cdnjs, jsDelivr, unpkg). '+
        'This usually means an ad-blocker, browser extension, or network/firewall setting is blocking those domains, or you\'re offline. '+
        'Try disabling content-blocking extensions for this page, check your connection, then click Retry.');
      return false;
    });
})();
