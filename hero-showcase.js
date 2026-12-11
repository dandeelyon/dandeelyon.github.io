(() => {
  const views = [
    {name:'Discover',title:'See where treatments overlap.', head:'Smoke Sensory / Pinot Noir', project:'24', lab:'smoke.html', link:'Explore Smoke Sensory', control:'Rotate view', initial:6,
      alt:'Shaded blue control and amber Geosorb dispersion ellipsoids overlap in the first three principal components.',
      caption:()=> 'Control (blue) and Geosorb at 60 g/hL (amber). The centroids mark treatment means inside their 95% dispersion surfaces. These components explain '+(100*heroResults.variance).toFixed(1)+'% of total variance.'},
    {name:'Predict',title:'Trace the turning point in sourness.', head:'Sensory modeling / SVR', project:'09', lab:'workbench.html', link:'Open the modeling workbench', control:'Fructose', initial:3,
      alt:'A fitted response surface curves into a trough across ethanol and tannin concentrations. Amber contours connect formulations with the same predicted sourness.',
      caption:i=>'A modern SVR fit to 36 thesis formulations predicts sourness at '+heroResults.states[1].values[i]+' fructose. Amber contours mark scores of 6.5 and 7.5 across ethanol and tannin.'},
    {name:'Optimize',title:'Turn account clusters into field visits.', head:'Territory intelligence / North America', project:'22', lab:'campaign.html', link:'Explore territory planning', control:'Territory', initial:3,
      alt:'A map of North America locates synthetic account clusters. A magnified regional view shows one field route. An amber path links the selected day’s stops and returns to base.',
      caption:i=>{const [day,n,km]=heroResults.routes[i];return 'Across 357 synthetic accounts, blue marks density clusters. The '+heroResults.states[2].values[i]+' route connects '+n+' visits over an estimated '+km+' km on field day '+day+'.';}},
    {name:'Decide',title:'See what a discount puts at risk.', head:'Synthetic Cellars / Earnings at risk', project:'45', lab:'decision.html', link:'Run Synthetic Cellars', control:'Wine club discount', initial:1,
      alt:'A fan of synthetic cumulative earnings paths starts at zero. An amber median runs through blue percentile bands over eighteen months.',
      caption:i=>{const [median,risk]=heroResults.finance[i];return 'The amber median reaches '+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(median)+' over 18 months. Across 256 synthetic futures, '+risk.toFixed(1)+'% finish at a loss. Blue spans the 5th to 95th percentiles.';}}
  ];
  const fig=document.querySelector('.editionHero'), tabs=fig.querySelector('.heroTabs'),panel=fig.querySelector('#hero-panel');
  const get=id=>fig.querySelector('#hero-'+id);
  const img=get('image'),input=get('input'),canvas=fig.querySelector('.heroCanvas');
  let active=0, revision=0, camera, cameraAngle=0;
  const values=views.map(v=>v.initial);
  function paint(i){
    values[active]=i;
    const view=views[active], value=heroResults.states[active].values[i],src='hero-art/'+view.name.toLowerCase()+'-'+i+'.webp';
    img.src=src;img.alt=view.alt+' '+view.control+' '+value+'.';
    input.value=i;input.setAttribute('aria-valuetext',value);get('output').value=value;
    get('readout').textContent=view.caption(i);
  }
  function select(index){
    revision++;active=index;
    const view=views[index];
    Array.from(tabs.children).forEach((b,i)=>{b.setAttribute('aria-selected',String(i===index));b.tabIndex=i===index?0:-1});
    panel.setAttribute('aria-labelledby','concept-'+index);panel.removeAttribute('aria-label');
    get('heading').textContent=view.head;get('title').textContent=view.title;get('label').textContent=view.control;
    get('case').href='project.html?id='+view.project;get('lab').href=view.lab;get('lab').textContent=view.link+' →';
    canvas.classList.remove('orbit-on');input.min=0;input.step=1;
    input.max=heroResults.states[index].values.length-1;
    paint(values[index]);if(index===0){input.min=-60;input.max=60;input.value=cameraAngle;if(camera)rotate(cameraAngle);}
    canvas.classList.toggle('is-turnable',index===0);
  }
  function switchView(i){
    if(i===active)return;
    select(i);
    const imagePath=img.src;
    img.decode().then(()=>{
      if(img.src===imagePath && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        canvas.animate([{opacity:.24},{opacity:1}],{duration:280,easing:'ease-out'});
    }).catch(()=>{});
  }
  views.forEach((v,i)=>{
    const b=document.createElement('button');b.type='button';b.id='concept-'+i;b.textContent=v.name+'.';
    b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);
    b.onclick=()=>switchView(i);
    b.onkeydown=e=>{
      const dest={ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4,Home:0,End:3}[e.key];
      if(dest!==undefined){e.preventDefault();switchView(dest);tabs.children[dest].focus();}
    };
    tabs.append(b);
  });
  tabs.hidden=false;fig.querySelector('.heroTools').hidden=false;
  function rotate(angle){
    cameraAngle=Math.max(-60,Math.min(60,angle));
    if(camera===undefined)camera=heroCamera(canvas);
    const step=Math.round((cameraAngle+60)/10);
    if(camera?.available()){
      camera.show(cameraAngle);
      img.alt=views[0].alt+' Camera angle '+cameraAngle+' degrees.';
    } else {
      input.step=10;paint(step);cameraAngle=step*10-60;
    }
    values[0]=step;input.value=cameraAngle;input.setAttribute('aria-valuetext',cameraAngle+' degrees');get('output').value=cameraAngle+'°';
  }
  input.oninput=()=>active===0?rotate(+input.value):paint(+input.value);
  input.onkeydown=e=>{
    if(active!==0 || !['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    if(camera===undefined)camera=heroCamera(canvas);
    const increment=camera?.available()?1:10;
    rotate(cameraAngle+(['ArrowLeft','ArrowDown'].includes(e.key)?-increment:increment));
  };
  let drag=null;
  canvas.onpointerdown=e=>{
    if(active!==0||!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,angle:cameraAngle,generation:revision};canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.generation!==revision||active!==0)return;
    const delta=Math.round(140*(e.clientX-drag.x)/canvas.clientWidth);
    rotate(drag.angle+delta);
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null};
  select(0);
})();
