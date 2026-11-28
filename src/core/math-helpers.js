/* step 184: spread-safe min/max — Math.max(...bigArray) throws "Maximum call stack size exceeded" above ~120 000 values */
function __psMax(a){let m=-Infinity;for(let i=0;i<a.length;i++){const v=+a[i];if(v!==v)return NaN;if(v>m)m=v}return m}
function __psMin(a){let m=Infinity;for(let i=0;i<a.length;i++){const v=+a[i];if(v!==v)return NaN;if(v<m)m=v}return m}
window.__psMax=__psMax;window.__psMin=__psMin;
