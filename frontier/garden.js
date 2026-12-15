// Original pixel silhouettes shared by the garden and the population key.
const LookingGlassGarden=(()=>{
 const patterns=[
  ['.....tttttt.....','....thhhhtt.....','....thhhhtt.....','....twwwwtt.....','..ttttttttttt...','.....ffef.......','.....ffff.......','....ahhhha..ww..','...aahbbhaa.wwt.','.....hhhh...tt..','.....t..t.......','....tt..tt......'],
  ['................','..b.....b.......','..bb...bb....bb.','..bbbbbbb....bw.','..bwbwbwb....bb.','...bwwwb....bw..','...bbbbb...bb...','....bwwbbbbb....','...bbbbbb.......','..bb...bb.......','..bw...bw.......','................'],
  ['...ww..ww.......','...wr..wr.......','...wr..wr.......','...ww..ww.......','....wwwww.......','...wwwewww......','....wwwww.......','....vvvvv.......','...vvrvvvg......','....vvvvgg......','....ww.ww.......','...www.www......']
 ];
 const palette={t:'#473244',h:'#d89741',a:'#f2bd72',w:'#efe5d5',f:'#f1c9a5',e:'#243344',b:'#579cd9',r:'#bc97be',v:'#987dce',g:'#f0c978'};
 const sprites=patterns.map(rows=>{
  const c=document.createElement('canvas');c.width=16;c.height=12;const d=c.getContext('2d');
  rows.forEach((r,y)=>[...r].forEach((p,x)=>{if(palette[p]){d.fillStyle=palette[p];d.fillRect(x,y,1,1)}}));return c;
 });
 const W=768,H=344;
 const scene=document.createElement('canvas');scene.width=W;scene.height=H;
 const p=scene.getContext('2d');
 function rect(x,y,w,h,c){p.fillStyle=c;p.fillRect(x,y,w,h)}
 function grove(x,y,k){
  rect(x-2,y-9,4,15,'#263c42');for(const [dx,dy,w,h] of [[-12,-14,24,7],[-8,-20,16,7],[-4,-24,8,6]])rect(x+dx*k,y+dy*k,w*k,h*k,'#294952');
 }
 const sky=p.createLinearGradient(0,0,0,150);sky.addColorStop(0,'#20314a');sky.addColorStop(.56,'#826982');sky.addColorStop(1,'#e7b88f');p.fillStyle=sky;p.fillRect(0,0,W,H);
 for(let i=0;i<48;i++)rect((i*191)%W,5+(i*53)%78,1+i%2,1,'#e9dccc');
 // A pocket-watch moon hangs over the garden.
 rect(584,18,26,32,'#e5bf82');rect(579,24,36,20,'#e5bf82');rect(582,23,30,23,'#f5db9e');
 rect(595,23,2,13,'#79697a');rect(597,34,8,2,'#79697a');rect(593,13,8,5,'#d6ac70');
 function ridge(y,col,off){for(let x=0;x<W;x+=3){let z=y+13*Math.sin(x*.015+off)+5*Math.sin(x*.032);rect(x,z|0,3,165-z,col)}}
 ridge(94,'#756981',1);ridge(117,'#465967',4);ridge(130,'#304b53',3);
 for(let i=0;i<58;i++)grove((i*149)%W,134+(i*5)%11,.65+i%3*.12);
 rect(0,143,W,H-143,'#283e40');
 // Decorative scenery is outside the lattice and does not affect the simulation.
 function mushroom(x,y,k){
  rect(x-1*k,y-5*k,2*k,6*k,'#d6c8ac');rect(x-5*k,y-7*k,10*k,3*k,'#b78385');rect(x-3*k,y-9*k,6*k,2*k,'#ba878e');rect(x-2*k,y-8*k,2*k,k,'#f0d5bd');
 }
 for(let i=0;i<20;i++)mushroom(6+(i*71)%W,312+(i*5)%24,1+(i%4===0));
 // A keyhole gate and a winding branch frame the distant garden.
 rect(40,108,18,32,'#263841');rect(37,106,24,5,'#42525a');rect(41,102,16,5,'#505867');
 rect(47,115,5,7,'#d9b88c');rect(48,120,3,11,'#d9b88c');
 for(let y=0;y<18;y++)for(let x=0;x<32;x++){
  const X=29+x*20+y*4,Y=150+y*9;
  rect(X,Y,20,9,(x+y)%2?'#486557':'#536f5e');rect(X+3,Y+6,2,1,'#6e856a');
 }
 function draw(canvas,frame){
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(scene,0,0);
  for(let i=0;i<frame.cells.length;i++){
   const id=frame.cells[i];if(!id)continue;const x=i%32,y=Math.floor(i/32),X=30+x*20+y*4+(i%3),Y=146+y*9;
   c.fillStyle='#304d46';c.fillRect(X+2,Y+10,12,2);c.drawImage(sprites[id-1],X,Y);
  }
 }
 return {draw,portraits:sprites.map(c=>c.toDataURL())};
})();
