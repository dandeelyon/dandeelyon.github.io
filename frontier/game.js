const FrontierGame=(()=>{
 const F=FrontierField,names=['Drake Hatters','Dycus Cheshires','White Rabbits'],colors=['#f1b761','#77b5ee','#b6a1dc'];
 const missions=[
 ['Down the Rabbit Hole','Grow at least 300 Drake Hatters from the opening party.',1,(a)=>a.count[0]>=300],
 ['The Mad Tea Party','Bring both crews. Finish with one absent and at least 300 residents.',2,a=>a.count.slice(0,2).includes(0)&&Math.max(...a.count)>=300],
 ['A Garden of Possibilities','Finish with at least 140 residents of each of the two crews.',2,a=>a.count.slice(0,2).every(x=>x>=140)],
 ['The Cheshire Effect','Make each crew hold at least 70% of occupied sites when it arrives first. Compare both histories.',2,(a,b,p)=>share(a,p.order[0])>=.7&&share(b,p.order.at(-1))>=.7],
 ['A Curious Encounter','Give the second crew at least four turns of delay and finish with 40 or more of its members.',2,(a,b,p)=>p.delay>=4&&a.count[p.order[1]-1]>=40],
 ['The Queen’s Gambit','Enable trail shelter. Raise mean shelter above 0.25 and retain at least 20 Dycus Cheshires.',2,(a,b,p)=>p.engineering&&a.shelter>.25&&a.count[1]>=20],
 ['Through the Looking Glass','Introduce all three crews. Establish at least ten of each and make a reversal change the largest crew.',3,(a,b)=>a.count.every(x=>x>=10)&&winner(a)!==winner(b)],
 ['The Two Wonderlands','With three arrivals, produce different dominant crews across the paired maps. Each must hold 75% on its map.',3,(a,b)=>winner(a)!==winner(b)&&share(a,winner(a))>=.75&&share(b,winner(b))>=.75]
 ];
 function share(frame,id){return frame.count[id-1]/Math.max(1,frame.count.reduce((a,b)=>a+b,0))}
 const winner=a=>a.count.indexOf(Math.max(...a.count))+1;
 const $=id=>document.getElementById(id);
 let plan=F.defaultPlan(),mission=3,frames,pair,tick=0,reverse=false,timer=0;
 function stop(){clearInterval(timer);timer=0;$('run').textContent=tick===F.end?'Replay season':'Run season'}
 function config(){
  const n=missions[mission][2];plan.order=$('order').value.split('').map(Number).slice(0,n);
  plan.sizes=names.map((_,i)=>+$('party'+i).value);plan.delay=+$('lag').value;plan.pressure=+$('contact').value;
  plan.habitat=+$('weather').value;plan.engineering=$('shelter').checked;plan.builder=+$('builder').value;$('builder').disabled=!plan.engineering;plan.seed=+$('seed').value;
 }
 function reset(){
  config();tick=0;stop();reverse=false;
  frames=F.run(plan);pair=F.run({...plan,order:[...plan.order].reverse()});draw();
 }
 function setMission(){
  mission=+$('mission').value;const [name,goal,n]=missions[mission];$('order').innerHTML=(n===1?['1']:n===2?['12','21']:['123','132','213','231','312','321']).map(s=>'<option value="'+s+'">'+[...s].map(i=>names[i-1]).join(' → ')+'</option>').join('');
  $('prediction').innerHTML='<option value="">Watch without a prediction</option>'+names.slice(0,n).map((s,i)=>'<option value="'+(i+1)+'">'+s+' finish largest</option>').join('');
  $('builder').innerHTML=names.slice(0,n).map((s,i)=>'<option value="'+(i+1)+'">'+s+'</option>').join('');
  $('missionName').textContent=name;$('goal').textContent=goal;
  names.forEach((s,i)=>$('party'+i).parentElement.hidden=i>=n);
  $('lag').disabled=n===1;$('compare').disabled=n===1;
  reset();
 }
 function field(frame){
  const cv=$('fieldCanvas'),c=cv.getContext('2d');c.imageSmoothingEnabled=false;
  LookingGlassGarden.draw(cv,frame);
  cv.setAttribute('aria-label','Looking-Glass Garden at turn '+tick+'. '+frame.count.map((v,i)=>names[i]+' '+v).join(', '));
 }
 function draw(){
  const active=(reverse?pair:frames)[tick],n=missions[mission][2];
  field(active);$('turn').textContent='Turn '+tick+' / '+F.end;$('scrub').value=tick;
  $('crewcounts').innerHTML=names.slice(0,n).map((s,i)=>'<span style="--tint:'+colors[i]+'">'+'<img alt="" src="'+LookingGlassGarden.portraits[i]+'">'+s+' <b>'+active.count[i]+'</b></span>').join('');
  $('compare').textContent=reverse?'View original history':'View reversed history';$('history').textContent=reverse?'Reversed arrivals':'Original arrivals';
  const a=frames[tick],b=pair[tick];
  const arrivals=(reverse?pair:frames).slice(0,tick+1).flatMap(f=>f.arrivals.map(e=>'T'+f.t+' · '+names[e.s-1]+' '+e.placed+'/'+e.requested));
  $('log').textContent=arrivals.join('   /   ')+' admitted. Mean shelter '+active.shelter.toFixed(2)+'.';
  $('pairStats').innerHTML=names.slice(0,n).map((s,i)=>'<tr><td>'+s+'</td><td>'+a.count[i]+'</td><td>'+b.count[i]+'</td></tr>').join('');
  $('result').textContent=tick===F.end?(missions[mission][3](a,b,plan)?'Mission achieved. ':'Objective missed. ')+(n>1?'Compare the paired counts, then change one decision and replay.':'Change the founding party and compare growth.'):'Season in progress. The objective is evaluated at turn 64.';
  $('prediction').disabled=tick>0;$('nextMission').hidden=true;
  if(tick===F.end){
   const top=Math.max(...a.count),leaders=a.count.map((v,i)=>v===top?names[i]:null).filter(Boolean);
   $('result').textContent+=' Original field: '+leaders.join(' and ')+' at '+top+' residents.';
   if($('prediction').value)$('result').textContent+=a.count[+$('prediction').value-1]===top?' Your prediction matched.':' Your prediction differed from the endpoint.';
   $('nextMission').hidden=mission===missions.length-1||!missions[mission][3](a,b,plan);
   stop();
  }
 }
 function init(){
  $('mission').innerHTML=missions.map((m,i)=>'<option value="'+i+'">'+(i+1)+'. '+m[0]+'</option>').join('');$('mission').value=3;
  $('mission').onchange=setMission;$('plan').onchange=reset;
  $('run').onclick=()=>{if(timer){stop();return}if(tick===F.end)tick=0;draw();$('run').textContent='Pause';timer=setInterval(()=>{tick++;draw()},145)};
  $('step').onclick=()=>{stop();tick=Math.min(F.end,tick+1);draw()};
  $('restart').onclick=reset;$('compare').onclick=()=>{reverse=!reverse;draw()};$('scrub').oninput=()=>{stop();tick=+$('scrub').value;draw()};
  $('nextMission').onclick=()=>{$('mission').value=mission+1;setMission()};
  setMission();
 }
 return {init,stop,get:()=>({plan:structuredClone(plan),frames,pair,mission:missions[mission][0]}),missions};
})();
