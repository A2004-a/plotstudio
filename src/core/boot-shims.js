/* layout choice is applied before first paint */(function(){var m='modern';try{m=localStorage.getItem('ps_ui')||m}catch(e){}document.documentElement.dataset.ui=m})();
;
/* step 1 perf: background polling timers sleep while the tab is hidden */(function(){var si=window.setInterval;window.setInterval=function(fn,ms){var a=[].slice.call(arguments,2);if(typeof fn!=='function')return si.apply(window,arguments);return si.apply(window,[function(){if(document.hidden&&ms<60000)return;return fn.apply(this,arguments)},ms].concat(a))}})();
;
/* step 4 perf: DOM watchers. Observers that watch a whole subtree (sheet, menus, page) used to run their callback on every
   single DOM change (every scroll/redraw of the worksheet). Now the first change runs at once, and a burst of changes is merged into
   ONE call at most every 120 ms with all records kept, so nothing is lost. Observers on a single node are untouched. */
(function(){var Native=window.MutationObserver;if(!Native||Native.__ps4)return;var GAP=120;
function PSMO(cb){var self=this,pending=[],timer=0,last=0,deep=false;
 function flush(){timer=0;last=performance.now();var r=pending;pending=[];if(r.length){try{cb.call(self,r,self)}catch(e){try{console.error(e)}catch(_){}}}}
 var o=new Native(function(recs){if(!deep){cb.call(self,recs,self);return}
  for(var i=0;i<recs.length;i++)pending.push(recs[i]);
  if(!timer){var w=GAP-(performance.now()-last);if(w<=0)flush();else timer=setTimeout(flush,w)}});
 this.observe=function(t,opt){if(opt&&opt.subtree)deep=true;return o.observe(t,opt)};
 this.disconnect=function(){clearTimeout(timer);timer=0;pending=[];o.disconnect()};
 this.takeRecords=function(){var r=pending.concat(o.takeRecords());pending=[];return r};}
PSMO.__ps4=true;window.MutationObserver=PSMO;})();
;
/* sandbox-safe service worker accessor */window.__sw=function(){try{return navigator.serviceWorker||null}catch(e){return null}};
;
  if (/^https?:$/i.test(window.location.protocol) && !/^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i.test(window.location.hostname) && navigator.onLine !== false) {
    const gtagScript = document.createElement('script');
    gtagScript.async = true;
    gtagScript.src = "https://www.googletagmanager.com/gtag/js?id=G-6NC6C0T02C";
    document.head.appendChild(gtagScript);
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-6NC6C0T02C');
  }
