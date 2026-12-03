import { readFileSync } from 'node:fs';
const snapshot = JSON.parse(readFileSync(new URL('../../token-radar-01-kit-95/input/snapshot.json', import.meta.url)));
const peers = snapshot.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
const median = a => { const s = [...a].sort((x,y) => x-y), m = Math.floor(s.length/2); return s.length % 2 ? s[m] : (s[m-1]+s[m])/2; };
const years = p => p.listed_at === null ? 0 : Math.max(0, (Date.parse(snapshot.as_of+'T00:00:00Z')-Date.parse(p.listed_at+'T00:00:00Z'))/86400000)/365.25;
const features = (p, withGrowth = false) => [1, Math.log(p.tvl_usd), ...(withGrowth ? [Math.max(-60,Math.min(120,p.change_7d ?? 0))] : []), years(p), p.chains.length];
// OLS for numeric terms, followed by category mean residuals shrunk by n/(n+5).
function fit(data, withGrowth = false) {
  const d = withGrowth ? 5 : 4, a = Array.from({length:d},()=>Array(d+1).fill(0));
  for (const p of data) { const x=features(p,withGrowth), y=Math.log(p.mcap_usd); for(let i=0;i<d;i++) { for(let j=0;j<d;j++) a[i][j]+=x[i]*x[j]; a[i][d]+=x[i]*y; } }
  for(let i=0;i<d;i++) { let pivot=i; for(let j=i+1;j<d;j++) if(Math.abs(a[j][i])>Math.abs(a[pivot][i])) pivot=j; [a[i],a[pivot]]=[a[pivot],a[i]]; const t=a[i][i]; if(Math.abs(t)<1e-12) throw Error('Singular OLS'); for(let j=i;j<=d;j++) a[i][j]/=t; for(let k=0;k<d;k++) if(k!==i) { const v=a[k][i]; for(let j=i;j<=d;j++) a[k][j]-=v*a[i][j]; } }
  const coefficients=a.map(row=>row[d]), groups=new Map();
  for(const p of data) if(p.category !== null) { const residual=Math.log(p.mcap_usd)-features(p,withGrowth).reduce((v,x,i)=>v+x*coefficients[i],0); const g=groups.get(p.category) ?? []; g.push(residual); groups.set(p.category,g); }
  const categories=Object.fromEntries([...groups].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,g])=>[name,{count:g.length,offset:g.reduce((a,b)=>a+b,0)/(g.length+5)}]));
  return {coefficients,categories};
}
function predict(p,model,withGrowth = false) { return features(p,withGrowth).reduce((v,x,i)=>v+x*model.coefficients[i],0)+(model.categories[p.category]?.offset ?? 0); }
function v1(p,data) { const ratios=data.map(q=>q.mcap_usd/q.tvl_usd), category=data.filter(q=>q.category !== null && q.category===p.category).map(q=>q.mcap_usd/q.tvl_usd); const multiple=category.length>=4?median(category):median(ratios); const g=Math.max(-60,Math.min(120,p.change_7d ?? 0)), y=years(p); return Math.log(p.tvl_usd*multiple*(1+0.45*g/(40+Math.abs(g)))*(0.8+0.35*y/(y+1.5))*(1+0.04*Math.min(p.chains.length-1,5))); }
const fittedErrors=[], growthErrors=[], v1Errors=[];
for(let i=0;i<peers.length;i++) { const train=peers.filter((_,j)=>j!==i), actual=Math.log(peers[i].mcap_usd); fittedErrors.push(Math.abs(actual-predict(peers[i],fit(train)))); growthErrors.push(Math.abs(actual-predict(peers[i],fit(train,true),true))); v1Errors.push(Math.abs(actual-v1(peers[i],train))); }
console.log(JSON.stringify({ ...fit(peers), validation:{n_peers:peers.length,method:'leave-one-out',fitted_median_abs_log_error:median(fittedErrors),with_growth_median_abs_log_error:median(growthErrors),v1_median_abs_log_error:median(v1Errors)} },null,2));
