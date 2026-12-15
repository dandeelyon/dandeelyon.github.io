/* Individuals occupy one site. Synchronous stochastic transitions use periodic boundaries. */
const FrontierField=(()=>{
  const W=32,H=18,end=64,n=W*H;
  function generator(seed){let v=seed>>>0;return ()=>{v=(Math.imul(1664525,v)+1013904223)>>>0;return (v+.5)/4294967296}}
  const neighbors=Array.from({length:n},(_,i)=>{
    const x=i%W,y=Math.floor(i/W);
    return [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].map(([a,b])=>((y+b+H)%H)*W+(x+a+W)%W);
  });
  const defaultPlan=()=>({order:[1,2],delay:10,sizes:[24,24,24],pressure:1.5,habitat:1,engineering:false,seed:17});
  function run(plan){
    const rand=generator(plan.seed);
    let cells=new Uint8Array(n),shelter=new Float32Array(n);
    const frames=[];
    for(let t=0;t<=end;t++){
      if(t){
        const next=cells.slice(),env=new Float32Array(n);
        for(let i=0;i<n;i++){
          let peer=0,rival=0,trail=0;
          for(const j of neighbors[i]){if(cells[j]===(plan.builder??1))trail++;if(cells[j]){if(cells[i]===cells[j])peer++;else rival++;}}
          env[i]=plan.engineering?Math.min(1,.92*shelter[i]+.08*trail/8):0;
          // Fixed draws per site keep the random stream aligned across paired histories.
          const a=rand(),b=rand(),c=rand(),d=rand();
          if(cells[i]){
            const death=.018+plan.pressure*.30*rival/8+.032*peer/8;
            if(a<death)next[i]=0;
          }else{
            const donor=c<.08?Math.floor(d*n):neighbors[i][Math.floor(d*8)];
            const species=cells[donor];
            if(species){
              const rivals=neighbors[i].reduce((s,j)=>s+Number(cells[j]!==0&&cells[j]!==species),0);
              const chance=.66*plan.habitat*(1+.5*shelter[i])/(1+plan.pressure*rivals/2);
              if(b<Math.min(.96,chance))next[i]=species;
            }
          }
        }
        cells=next;shelter=env;
      }
      const arrivals=[];
      // Shuffle vacancy list once per arrival time; simultaneous crews alternate placements.
      const due=plan.order.filter((_,k)=>k*plan.delay===t).sort((a,b)=>a-b);
      if(due.length){
        const arrivalRand=generator(plan.seed+7919*(t+1));
        const empty=Array.from(cells.keys()).filter(i=>!cells[i]);
        for(let j=empty.length-1;j>0;j--){const k=Math.floor(arrivalRand()*(j+1));[empty[j],empty[k]]=[empty[k],empty[j]]}
        const placed=due.map(()=>0);
        for(let k=0;k<Math.max(...due.map(s=>plan.sizes[s-1]));k++)
          due.forEach((s,j)=>{if(empty.length&&k<plan.sizes[s-1]){cells[empty.pop()]=s;placed[j]++}});
        due.forEach((s,j)=>arrivals.push({s,requested:plan.sizes[s-1],placed:placed[j]}));
      }
      const count=[0,0,0];for(const v of cells)if(v)count[v-1]++;
      frames.push({t,cells:cells.slice(),count,shelter:shelter.reduce((s,v)=>s+v,0)/n,arrivals});
    }
    return frames;
  }
  return {W,H,end,defaultPlan,run};
})();
if(typeof module!=='undefined')module.exports=FrontierField;
