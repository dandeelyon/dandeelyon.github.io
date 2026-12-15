/* Dimensionless competitive LV. Integrate continuous segments, then apply additive arrivals. */
const FrontierLV = (() => {
  const defaults = n => ({
    r: Array(n).fill(.65), K: Array(n).fill(100),
    A: Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:1.4)),
    events: Array.from({length:n},(_,i)=>({i,t:4*i,size:12})), end:40
  });
  const dot=(a,b)=>a.reduce((s,x,j)=>s+x*b[j],0);
  function derivative(p,x){
    return x.map((v,i)=>p.r[i]*v*(1-dot(p.A[i],x)/p.K[i]));
  }
  function advance(p,x,h){
    const shift=(v,s)=>x.map((a,i)=>a+s*v[i]);
    const a=derivative(p,x),b=derivative(p,shift(a,h/2)),c=derivative(p,shift(b,h/2)),d=derivative(p,shift(c,h));
    return x.map((v,i)=>v+h*(a[i]+2*b[i]+2*c[i]+d[i])/6);
  }
  function run(p,h=.05){
    if(!(h>0&&Number.isFinite(h)))throw Error('Positive integration step required');
    const rows=[],x0=p.r.map(()=>0),events=p.events.slice().sort((a,b)=>a.t-b.t);
    let x=x0,t=0,next=0;
    const targets=[...new Set([0,p.end,...events.map(e=>e.t),...Array.from({length:Math.floor(p.end*4)},(_,j)=>(j+1)/4)])].sort((a,b)=>a-b);
    for(const target of targets){
      while(t<target-1e-10){// Resolve rapid decline when a small-capacity population faces large competitors.
        const fastest=Math.max(...x.map((_,i)=>p.r[i]*(1+dot(p.A[i],x)/p.K[i])));
        const dt=Math.min(h,target-t,.8/fastest);
        x=advance(p,x,dt);t+=dt}
      t=target;
      if(events[next]?.t===t){
        rows.push({t,x:[...x],stage:'before'});
        while(events[next]?.t===t){const e=events[next++];x[e.i]+=e.size;}
      }
      rows.push({t,x:[...x],stage:'state'});
    }
    return rows;
  }
  function solve(M,y){
    const a=M.map((row,i)=>[...row,y[i]]),n=a.length;
    for(let k=0;k<n;k++){
      let p=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
      if(Math.abs(a[p][k])<1e-9)return null;
      [a[k],a[p]]=[a[p],a[k]];
      const v=a[k][k];a[k]=a[k].map(x=>x/v);
      for(let i=0;i<n;i++)if(i!==k){const v=a[i][k];a[i]=a[i].map((x,j)=>x-v*a[k][j])}
    }
    return a.map(row=>row[n]);
  }
  // Resident eigenvalues via the characteristic polynomial; missing populations have scalar invasion rates.
  function equilibria(p){
    const points=[],singular=[],n=p.r.length,tol=1e-8;
    for(let mask=0;mask<2**n;mask++){
      const ids=p.r.map((_,i)=>i).filter(i=>mask&(1<<i));
      const v=solve(ids.map(i=>ids.map(j=>p.A[i][j])),ids.map(i=>p.K[i]));
      if(!v){singular.push(ids);continue} if(v.some(x=>x<=tol))continue;
      const x=p.r.map((_,i)=>ids.includes(i)?v[ids.indexOf(i)]:0);
      const J=ids.map(i=>ids.map(j=>-p.r[i]*x[i]*p.A[i][j]/p.K[i]));
      const checks=p.r.flatMap((r,i)=>ids.includes(i)?[]:[-r*(1-dot(p.A[i],x)/p.K[i])]);
      if(ids.length)checks.push(-J.reduce((s,row,i)=>s+row[i],0));
      if(ids.length>=2){
        let minor=0;for(let i=0;i<J.length;i++)for(let j=i+1;j<J.length;j++)minor+=J[i][i]*J[j][j]-J[i][j]*J[j][i];
        checks.push(minor);
        if(ids.length===3){
          const [a,b,c]=J,det=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]);
          checks.push(-det,-(a[0]+b[1]+c[2])*minor+det);
        }
      }
      const status=checks.some(a=>a < -tol)?'Unstable':checks.every(a=>a>tol)?'Attracting':'Marginal';
      points.push({x,status});
    }
    return {points,singular};
  }
  return {defaults,derivative,run,equilibria};
})();
if(typeof module!=='undefined')module.exports=FrontierLV;
