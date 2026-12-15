const FrontierBench=(()=>{
 const M=FrontierLV,$=id=>document.getElementById(id),names=['Drake Hatters','Dycus Cheshires','White Rabbits'],colors=['#aa651b','#397caf','#755c99'];
 let p=M.defaults(2),rows,other;
 const num=v=>Math.abs(v)<.005?'0':v.toFixed(2);
 function controls(){
  const n=p.r.length;
  const input=(id,val,min,max,step,label)=>'<input required aria-label="'+label+'" id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'">';
  $('popparams').innerHTML=p.r.map((r,i)=>'<tr><td>'+names[i]+'</td><td>'+input('r'+i,r,.05,1.5,.01,'Growth '+names[i])+'</td><td>'+input('K'+i,p.K[i],20,180,1,'Capacity '+names[i])+'</td><td>'+input('at'+i,p.events[i].t,0,28,.25,'Arrival '+names[i])+'</td><td>'+input('mass'+i,p.events[i].size,1,60,1,'Arrival size '+names[i])+'</td></tr>').join('');
  $('matrix').innerHTML='<thead><tr><th>Recipient ↓</th>'+names.slice(0,n).map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+p.A.map((row,i)=>'<tr><td>'+names[i]+'</td>'+row.map((a,j)=>'<td>'+(i===j?'1':input('a'+i+j,a,0,3,.05,names[j]+' effect on '+names[i]))+'</td>').join('')+'</tr>').join('')+'</tbody>';
 }
 function plot(id,phase,time){
  const w=phase?360:475,h=246,L=43,R=w-18,T=15,B=h-37;
  const max=Math.ceil(Math.max(...rows.flatMap(r=>r.x),...other.flatMap(r=>r.x),...p.K)/25)*25;
  const xmax=phase?max:p.end,xx=v=>L+v/xmax*(R-L),yy=v=>B-v/max*(B-T);
  const line=(x,y,z,v,c,more='')=>'<line x1="'+xx(x)+'" y1="'+yy(y)+'" x2="'+xx(z)+'" y2="'+yy(v)+'" stroke="'+c+'" '+more+'/>';
  const txt=(x,y,s,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="#526363" font-size="11">'+s+'</text>';
  let g='<defs><clipPath id="clip-'+id+'"><rect x="'+L+'" y="'+T+'" width="'+(R-L)+'" height="'+(B-T)+'"/></clipPath></defs>';
  for(let i=0;i<=4;i++){
   const v=max*i/4,x=xmax*i/4;g+=line(0,v,xmax,v,'#dbe0da')+txt(L-5,yy(v)+3,Math.round(v),'end')+txt(xx(x),B+15,Math.round(x));
  }
  g+=txt((L+R)/2,h-3,phase?'Drake Hatter abundance':'Model time')+'<text transform="translate(10 '+(B/2)+') rotate(-90)" text-anchor="middle" font-size="11" fill="#526363">'+(phase?'Dycus Cheshire abundance':'Abundance')+'</text><g clip-path="url(#clip-'+id+')">';
  function trace(a,i,c,dash){
   const pts=a.map(r=>(phase?xx(r.x[0]):xx(r.t)).toFixed(2)+','+yy(r.x[phase?1:i]).toFixed(2)).join(' ');
   return '<polyline points="'+pts+'" fill="none" stroke="'+c+'" stroke-width="2.3" '+(dash?'stroke-dasharray="5 4" opacity=".65"':'')+'/>';
  }
  if(phase&&p.r.length===2){
   const [a,b]=[p.A[0][1],p.A[1][0]];
   g+=a?line(0,p.K[0]/a,p.K[0],0,'#a27345','stroke-dasharray="2 4"'):line(p.K[0],0,p.K[0],max,'#a27345');
   g+=line(0,p.K[1],max,p.K[1]-b*max,'#5b9794','stroke-dasharray="2 4"');
   for(let i=1;i<9;i++)for(let j=1;j<9;j++){
    const x=max*i/9,y=max*j/9,[vx,vy]=M.derivative(p,[x,y]),norm=Math.hypot(vx,vy);
    if(norm<1e-8)continue;const dx=vx/norm*max*.028,dy=vy/norm*max*.028;
    g+=line(x,y,x+dx,y+dy,'#a5b6ad')+'<circle cx="'+xx(x+dx)+'" cy="'+yy(y+dy)+'" r="1.3" fill="#879b90"/>';
   }
  }
  if(phase){g+=trace(other,1,'#717184',true)+trace(rows,1,'#253e4c',false);}
  else{p.r.forEach((_,i)=>{g+=trace(other,i,colors[i],true)+trace(rows,i,colors[i],false)});g+=line(time,0,time,max,'#596969','stroke-dasharray="2 3"');}
  const now=rows.filter(r=>r.t<=time).at(-1);
  if(phase)g+='<circle cx="'+xx(now.x[0])+'" cy="'+yy(now.x[1])+'" r="4" fill="#182f38"/>';
  return '<svg class="chart" role="img" aria-label="'+(phase?'Phase path of the first two populations':'Abundance trajectories for both arrival histories')+'" viewBox="0 0 '+w+' '+h+'">'+g+'</g></svg>';
 }
 function display(){const time=+$('cursor').value;$('clock').textContent=time;
  $('timeplot').innerHTML=plot('traj',false,time);$('phaseplot').innerHTML=plot('phase',true,time);
  const at=xs=>xs.filter(v=>v.t<=time).at(-1).x;
  $('counts').innerHTML=at(rows).map((v,i)=>'<tr><td>'+names[i]+'</td><td>'+num(v)+'</td><td>'+num(at(other)[i])+'</td></tr>').join('');
 }
 function recompute(){
  rows=M.run(p);const times=p.events.map(e=>e.t),sum=Math.min(...times)+Math.max(...times);
  other=M.run({...p,events:p.events.map(e=>({...e,t:sum-e.t}))});
  const eq=M.equilibria(p);$('eq').innerHTML=eq.points.map(q=>'<tr><td>('+q.x.map(num).join(', ')+')</td><td>'+q.status+'</td></tr>').join('');
  $('singular').textContent=eq.singular.length?'Singular resident system detected. It can be inconsistent or admit a continuum of equilibria. Only isolated feasible solutions from nonsingular subsets appear above.':'Stability is local and includes the growth of absent populations.';
  $('phasecaption').textContent=p.r.length===2?'Dotted lines are zero-growth boundaries. Field marks point toward their dots. Instantaneous arrivals make jumps in the paths.':'Projection of the first two populations. White Rabbits change the direction of motion at the same projected point.';
  $('sensitivity').innerHTML=[.9,1,1.1].map(f=>{
   const q=structuredClone(p);q.A[0][1]*=f;const last=M.run(q).at(-1).x;
   return '<tr><td>'+num(q.A[0][1])+'</td><td>'+last.map(num).join(' / ')+'</td></tr>';
  }).join('');display();
 }
 function init(){
  $('preset').onchange=()=>{const preset=$('preset').value;p=M.defaults(preset==='multispecies'?3:2);
   if(preset==='emerge'){p.A=[[1,2.2],[2.2,1]];p.events[1].t=.75;}
   if(preset==='coexist'||preset==='multispecies')p.A=p.A.map((row,i)=>row.map((_,j)=>i===j?1:.45));
   if(preset==='exclusion')p.A=[[1,.6],[1.45,1]];controls();recompute();};
  $('lvForm').onsubmit=e=>{e.preventDefault();p.r.forEach((_,i)=>{
   p.r[i]=+$('r'+i).value;p.K[i]=+$('K'+i).value;p.events[i]={i,t:+$('at'+i).value,size:+$('mass'+i).value};
   p.A[i]=p.A[i].map((v,j)=>i===j?1:+$('a'+i+j).value);
  });recompute();$('applied').textContent='Settings applied.'};
  $('lvForm').oninput=()=>{$('applied').textContent='Apply to recompute.'};
  $('cursor').oninput=display;controls();recompute();
 }
 return {init,get:()=>({p:structuredClone(p),rows,other})};
})();
