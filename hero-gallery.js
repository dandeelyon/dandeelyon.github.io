(() => {
  const experiences = [
    ['Discover', 'Find structure in complexity.', 'Smoke Sensory · Principal component analysis', 'smoke.html', '24',
      'Pinot Noir in three PCA dimensions. Blue and amber 95% dispersion ellipsoids overlap around the distinct control and Geosorb 60 g/hL centroids.'],
    ['Predict', 'Model what comes next.', 'Sensory modeling · Support vector regression', 'workbench.html', '09',
      'A modern support vector fit to 36 thesis formulations. At 200 mg/L fructose, the predicted sourness surface curves into a trough as ethanol and tannin vary.'],
    ['Optimize', 'Find the better path.', 'Territory intelligence · Route optimization', 'campaign.html', '22',
      '117 synthetic accounts in Oregon, Washington and British Columbia. Colors identify density clusters. The amber route is the shortest modeled open visit sequence from the Willamette base through six selected accounts.'],
    ['Decide', 'Make uncertainty useful.', 'Synthetic Cellars · Median earnings $83,003', 'decision.html', '45',
      'Synthetic winery earnings over 18 months. Thin paths are individual futures. At a 44% wholesale discount, amber marks the monthly median of 256 trials, ending at $83,003.'],
    ['Emerge', 'History shapes the future.', 'Community assembly · Emergent behavior', 'frontier/', '53',
      'Two integrated trajectories descend a synthetic Lyapunov landscape toward opposite attracting states after reversed population arrivals.']
  ];
  const plate = document.querySelector('.portfolioPlate');
  const get = id => plate.querySelector('#plate-' + id);
  const nav = plate.querySelector('.plateNav');
  const art = get('img');
  let index = 0, animation;
  function show(i){
    if(i<0||i>=experiences.length)return;
    const changed=index!==i;index=i;
    const [name,title,sub,link,id,description]=experiences[i];
    Array.from(nav.children).forEach((b,n)=>{b.tabIndex=n===i?0:-1;b.setAttribute('aria-selected',String(n===i));});
    get('panel').setAttribute('aria-labelledby','plate-tab-'+i);get('panel').removeAttribute('aria-label');
    get('count').textContent='0'+(i+1)+' / 0'+experiences.length;get('link').textContent=title;get('link').href=link;
    get('source').textContent=sub;get('source').href='project.html?id='+id;
    art.src='hero-plates/'+name.toLowerCase()+'.webp';art.alt=description;
    if(changed && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      animation?.cancel();animation=plate.querySelector('.plateArt').animate([{opacity:.5},{opacity:1}],{duration:180,easing:'ease-out'});
    }
  }
  experiences.forEach(([name],i)=>{
    const btn=document.createElement('button');btn.type='button';btn.id='plate-tab-'+i;btn.setAttribute('role','tab');
    btn.setAttribute('aria-controls','plate-panel');btn.textContent=name;
    btn.onclick=()=>show(i);
    btn.onkeydown=e=>{const j={ArrowLeft:(i+experiences.length-1)%experiences.length,ArrowRight:(i+1)%experiences.length,Home:0,End:experiences.length-1}[e.key];if(j!==undefined){e.preventDefault();show(j);nav.children[j].focus();}};
    nav.append(btn);
  });
  nav.hidden=false;
  const view=new URLSearchParams(location.search).get('view');
  show(Math.max(0,experiences.findIndex(([name])=>name.toLowerCase()===view)));
})();
