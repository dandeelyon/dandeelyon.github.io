(() => {
 const $=id=>document.getElementById(id),sections=['play','explore','learn','data','research','project'];
 function route(){
  const key=sections.includes(location.hash.slice(1))?location.hash.slice(1):'play';
  for(const id of sections){$(id).hidden=id!==key;const link=document.querySelector('.sections a[href="#'+id+'"]');if(id===key)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}
  if(key!=='play')FrontierGame.stop();
 }
 function save(name,type,content){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download='frontier-synthetic-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);$('downloadStatus').textContent='Prepared '+a.download;}
 function exportRows(name,header,values){save(name,'text/csv',[header,...values].map(r=>r.join(',')).join('\r\n')+'\r\n')}
 $('emergePreset').onclick=()=>{$('preset').value='emerge';$('preset').dispatchEvent(new Event('change'))};
 FrontierGame.init();FrontierBench.init();$('plan').onsubmit=e=>e.preventDefault();
 // Section links work as ordinary deep links. Keep the navigation in view when moving between panels.
 document.querySelectorAll('a[href^="#"]').forEach(a=>{if(sections.includes(a.hash.slice(1)))a.addEventListener('click',e=>{e.preventDefault();history.pushState(null,'',a.hash);route();document.querySelector('.sections').scrollIntoView({block:'nearest'})})});
 addEventListener('hashchange',route);addEventListener('popstate',route);route();
 $('csvField').onclick=()=>{
  const {frames,pair}=FrontierGame.get();const rows=[];for(const [history,xs] of [['original',frames],['reversed',pair]])for(const f of xs)rows.push([history,f.t,...f.count,f.shelter,...[1,2,3].map(i=>f.arrivals.find(e=>e.s===i)?.placed??0)]);
  exportRows('field.csv',['history','turn','drake_hatters','dycus_cheshires','white_rabbits','mean_shelter','admitted_drake_hatters','admitted_dycus_cheshires','admitted_white_rabbits'],rows);
 };
 $('csvLV').onclick=()=>{const {p,rows,other}=FrontierBench.get();const data=[];for(const [history,xs] of [['original',rows],['reversed',other]])for(const row of xs)data.push([history,row.t,row.stage,...row.x]);
  exportRows('lv.csv',['history','time','stage',...['drake_hatters','dycus_cheshires','white_rabbits'].slice(0,p.r.length)],data);};
 $('configFile').onclick=()=>{const {plan,mission}=FrontierGame.get();save('settings.json','application/json',JSON.stringify({version:'0.2',populationOrder:['Drake Hatters','Dycus Cheshires','White Rabbits'],synthetic:true,mission,field:{plan,width:FrontierField.W,height:FrontierField.H,end:FrontierField.end},lv:{parameters:FrontierBench.get().p,maxStep:.05},units:'Dimensionless model time and abundance. The field counts discrete individuals per turn.'},null,2))};
 $('validations').innerHTML=frontierValidation.map(r=>'<tr><td>'+r.name+'</td><td>'+r.result+'</td></tr>').join('');
})();
// Independent saddle-node normal form. Both branches consist of exact equilibria, μ=u².
(()=>{
 const input=document.getElementById('foldMu'),graph=document.getElementById('foldGraph');
 const X=m=>42+202*(m+1),Y=u=>103-78*u;
 function update(){
  const mu=+input.value;
  document.getElementById('foldValue').value=mu.toFixed(2);
  const branch=(sign,col,dash)=>{const points=Array.from({length:81},(_,i)=>{const u=i/80;return X(u*u)+','+Y(sign*u)}).join(' ');return '<polyline points="'+points+'" fill="none" stroke="'+col+'" stroke-width="3" '+dash+'/>'};
  const markers=mu<0?'':(mu===0?[0]:[-Math.sqrt(mu),Math.sqrt(mu)]).map(u=>'<circle cx="'+X(mu)+'" cy="'+Y(u)+'" r="4.5" fill="'+(u<0?'#8b6bb0':'#287972')+'"/>').join('');
  graph.innerHTML='<svg class="chart" role="img" aria-label="Equilibrium branches against the control parameter" viewBox="0 0 490 218"><path d="M42 15V190H458 M42 103H458" stroke="#adbcb5" fill="none"/>'+branch(1,'#287972','')+branch(-1,'#8b6bb0','stroke-dasharray="5 4"')+'<path d="M'+X(mu)+' 17V190" stroke="#a36a31"/>'+markers+'<g font-size="11" fill="#475960"><text x="9" y="21">u*</text><text x="39" y="208">−1</text><text x="240" y="208">0</text><text x="425" y="208">μ = 1</text></g></svg>';
  document.getElementById('foldText').textContent=mu>0?'Two equilibria. The positive branch at '+Math.sqrt(mu).toFixed(2)+' attracts and the negative branch at '+(-Math.sqrt(mu)).toFixed(2)+' repels. The slope of the growth function is −2u.':mu===0?'The branches meet at zero. The equilibrium attracts from above and repels from below. Linearization alone is inconclusive.':'There are no real equilibria. The local flow points toward decreasing u throughout this window.';
 }
 input.oninput=update;update();
 if(location.hash==='#learn' && new URLSearchParams(location.search).get('experiment')==='fold'){
  const panel=document.getElementById('fold');panel.open=true;
  requestAnimationFrame(()=>panel.scrollIntoView({block:'start'}));
 }
})();
