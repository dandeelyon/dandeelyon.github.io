// Orthographic ray intersections with the released score-space covariance quadrics.
function heroCamera(container) {
  const canvas=document.createElement('canvas'), gl=canvas.getContext('webgl2',{alpha:false,antialias:false});
  if(!gl)return null;
  const vertex=`#version 300 es
  void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
  const fragment=`#version 300 es
  precision highp float;
  uniform vec3 center[2]; uniform mat3 cov[2], invCov[2];
  uniform float angle; uniform vec2 resolution;
  out vec4 frag;
  void main(){
    float az=atan(-.57,.38)+radians(angle);
    vec3 eye=normalize(vec3(cos(az),sin(az),.73/length(vec2(.38,.57))));
    vec3 right=normalize(cross(eye,vec3(0,0,1))),up=cross(right,eye);
    vec2 low=vec2(1e5),high=-low;
    for(int i=0;i<2;i++){
      vec2 c=vec2(dot(center[i],right),dot(center[i],up));
      vec2 h=sqrt(vec2(dot(right,cov[i]*right),dot(up,cov[i]*up)));
      low=min(low,c-h);high=max(high,c+h);
    }
    vec2 px=gl_FragCoord.xy/resolution*vec2(1200,640);
    vec2 origin=(px-vec2(600,281.6))/41.5+.5*(low+high);
    vec3 ray=origin.x*right+origin.y*up;
    vec2 v=px-vec2(605,315);
    vec3 color=(vec3(7,17,33)+exp(-dot(v*v,1./vec2(470000,125000)))*vec3(5,13,22))/255.;
    float depths[4];vec4 surfaces[4];
    for(int i=0;i<2;i++){
      vec3 d=ray-center[i],w=invCov[i]*eye;
      float a=dot(eye,w),b=dot(d,w),disc=b*b-a*(dot(d,invCov[i]*d)-1.);
      for(int j=0;j<2;j++){
        int idx=2*i+j;float z=(-b+(2.*float(j)-1.)*sqrt(max(0.,disc)))/a;
        vec3 n=normalize(invCov[i]*(d+z*eye));
        float rim=pow(1.-min(1.,abs(dot(n,eye))),2.4);
        float l=max(0.,dot(n,normalize(-right*.47+up*.77+eye*.4)));
        float spec=pow(max(0.,dot(n,normalize(-right*.47+up*.77+eye*1.4))),18.);
        vec3 mat=i==0?vec3(45,166,255):vec3(255,172,79);
        float lat=(d+z*eye).z/sqrt(cov[i][2][2]);float strip=exp(-pow(abs(lat-.32)/.008,2.))+exp(-pow(abs(lat+.38)/.009,2.));
        depths[idx]=z; surfaces[idx]=vec4((mat*(.65+.66*l)+32.*rim+58.*spec)/255.,disc<0.?0.:min(.98,(.055+.15*l+.71*rim+.09*spec+.11*strip)*(j==1?1.:.67)));
      }
    }
    for(int pass=0;pass<4;pass++){
      int id=0;for(int i=1;i<4;i++)if(depths[i]<depths[id])id=i;
      color=mix(color,surfaces[id].rgb,surfaces[id].a);depths[id]=1e20;
    }
    for(int i=0;i<2;i++){
      vec2 meanPos=vec2(dot(center[i],right),dot(center[i],up));float d=41.5*distance(meanPos,origin);
      vec3 hue=i==0?vec3(45,166,255):vec3(255,172,79);
      color=mix(color,min(vec3(1),(hue*1.22+19.)/255.),clamp(exp(-d*d/160.)*.5+clamp(5.5-d,0.,1.),0.,1.));
    }
    frag=vec4(color,1);
  }`;
  const prog=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))return null;gl.attachShader(prog,s);
  }
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null;
  gl.useProgram(prog);
  const uniform=name=>gl.getUniformLocation(prog,name);
  heroSolids.forEach((s,i)=>{
    gl.uniform3fv(uniform('center['+i+']'),s.m);
    gl.uniformMatrix3fv(uniform('cov['+i+']'),false,s.S);gl.uniformMatrix3fv(uniform('invCov['+i+']'),false,s.A);
  });
  canvas.setAttribute('aria-hidden','true');canvas.className='heroOrbit';container.prepend(canvas);
  const axes=document.createElementNS('http://www.w3.org/2000/svg','svg');
  axes.setAttribute('viewBox','0 0 1200 640');axes.setAttribute('aria-hidden','true');axes.classList.add('heroAxes');container.append(axes);
  const uAngle=uniform('angle'),uSize=uniform('resolution');
  function show(degrees){
    const w=Math.min(1200,Math.max(1,Math.round(container.clientWidth*(window.devicePixelRatio||1))));
    const h=Math.round(w*640/1200);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
    gl.uniform1f(uAngle,degrees);gl.uniform2f(uSize,w,h);gl.drawArrays(gl.TRIANGLES,0,3);
    let a=Math.atan2(-.57,.38)+degrees*Math.PI/180,t=Math.atan2(.73,Math.hypot(.38,.57));
    const right=[Math.sin(a),-Math.cos(a),0],up=[-Math.cos(a)*Math.sin(t),-Math.sin(a)*Math.sin(t),Math.cos(t)];
    axes.innerHTML=right.map((x,i)=>`<line x1="95" y1="529" x2="${95+55*x}" y2="${529-55*up[i]}" stroke="#6996b7" stroke-width="2"/><text x="${95+78*x}" y="${529-78*up[i]}" dominant-baseline="central" text-anchor="middle" font-size="22" fill="#a8c0d5">${i+1}</text>`).join('');
    container.classList.add('orbit-on');
  }
  canvas.addEventListener('webglcontextlost',()=>container.classList.remove('orbit-on'));
  return {show,available:()=>!gl.isContextLost()};
}
