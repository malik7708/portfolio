var dt=`#version 300 es
layout(location=0) in vec3 corner;
layout(location=1) in vec3 offset;
layout(location=2) in vec3 turn;
layout(location=3) in vec2 look; // x: brick red, y: shade
uniform mat4 view;
uniform vec3 halfSize;
out vec3 vLocal; out vec3 vWorld; out vec2 vLook; flat out mat3 vTurn;
mat3 rotation(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.)
       * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y)
       * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x);
}
void main() {
  vTurn = rotation(turn);
  vLocal = corner * halfSize;
  vWorld = vTurn * vLocal + offset;
  vLook = look;
  gl_Position = view * vec4(vWorld, 1.);
}`,xt=`#version 300 es
precision highp float;
in vec3 vLocal; in vec3 vWorld; in vec2 vLook; flat in mat3 vTurn;
uniform vec3 halfSize; uniform vec3 lamp; uniform vec2 wall; uniform float night; uniform float relief; uniform float reach;
uniform sampler2D heights;
out vec4 color;

// How much of the lamp is blocked on its way to this point.
float shade(vec3 p) {
  float tallest = halfSize.z + relief + .1;
  if (p.z > tallest - .3) return 0.;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float blocked = 0.;
  for (int i = 0; i < 9; i++) {
    float t = (float(i) + jitter) / 9.;
    float z = mix(p.z + .06, tallest, t);
    vec2 at = p.xy + (lamp.xy - p.xy) * (z - p.z) / (lamp.z - p.z);
    float top = halfSize.z + texture(heights, vec2(at.x / wall.x + .5, .5 - at.y / wall.y)).r * relief;
    blocked = max(blocked, smoothstep(0., .55, top - z) * (1. - t * .45));
  }
  return blocked;
}
void main() {
  // Rounded edges: the normal bends as it nears an edge of the box.
  vec3 inner = halfSize - .13;
  vec3 normal = normalize(vTurn * normalize(vLocal - clamp(vLocal, -inner, inner)));
  vec3 toLamp = lamp - vWorld;
  float far = length(toLamp);
  float facing = max(dot(normal, toLamp / far), 0.);
  float shadow = shade(vWorld);
  float lit = facing * (1. - shadow);

  vec3 paint = mix(vec3(.94, .945, .95), vec3(.76, .2, .1), vLook.x) * vLook.y;
  float deep = smoothstep(-2.6, .5, vWorld.z);
  // Day: soft light everywhere, the lamp adds shape. Night: only the lamp.
  float raised = smoothstep(halfSize.z + .4, halfSize.z + relief, vWorld.z);
  float day = (.63 + .1 * normal.y + .36 * sqrt(facing) * (1. - .8 * shadow) * mix(.9, 1., exp(-far / wall.x)) + .06 * raised) * mix(.8, 1., deep);
  float torch = lit * 1.7 * exp(-pow(far / reach, 2.) * .55) + .035 * deep;
  vec3 warm = mix(vec3(1.), vec3(1., .9, .76), night);
  color = vec4(paint * mix(min(day, 1.06), torch + vLook.x * .4, night) * warm, 1.);
}`,pt=[.965,.465,.75],O=8;function gt(){let a=[];for(let y=0;y<3;y+=1)for(let I of[-1,1]){let _=(t,p)=>{let u=[0,0,0];return u[y]=I,u[(y+1)%3]=t,u[(y+2)%3]=p,u},g=[_(-1,-1),_(1,-1),_(1,1),_(-1,1)];for(let t of I>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])a.push(...g[t])}return new Float32Array(a)}function vt(a){let y=a.createProgram();for(let[I,_]of[[a.VERTEX_SHADER,dt],[a.FRAGMENT_SHADER,xt]]){let g=a.createShader(I);if(a.shaderSource(g,_),a.compileShader(g),!a.getShaderParameter(g,a.COMPILE_STATUS))throw new Error(a.getShaderInfoLog(g));a.attachShader(y,g)}if(a.linkProgram(y),!a.getProgramParameter(y,a.LINK_STATUS))throw new Error(a.getProgramInfoLog(y)||"shader failed");return y}function Mt(a,y,I,_,g){let p=document.createElement("canvas");p.width=I*2*6,p.height=_*6;let u=p.getContext("2d",{willReadFrequently:!0});u.font=`500 200px ${y}`,u.textAlign="left",u.direction="ltr";let m=u.measureText(a),b=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,L=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent,f=Math.min(p.width*g.w/b,p.height*g.h/L);u.setTransform(f,0,0,f,p.width*g.x-b*f/2,p.height*g.y-L*f/2),u.fillText(a,m.actualBoundingBoxLeft,m.actualBoundingBoxAscent);let v=u.getImageData(0,0,p.width,p.height).data;return(P,d)=>{let c=0;for(let s=0;s<6;s+=1)for(let M=0;M<12;M+=1){let T=Math.round(P*6)+M,z=d*6+s;T>=0&&z>=0&&T<p.width&&z<p.height&&(c+=v[(z*p.width+T)*4+3])}return c/(510*6*6)}}var tt=3.4;function yt(a,{word:y,family:I,dark:_=!1,calm:g=!1}){let t=a.getContext("webgl2",{antialias:!0,alpha:!1,powerPreference:"high-performance"});if(!t)return null;let p=vt(t);t.useProgram(p);let u=Object.fromEntries(["view","halfSize","lamp","wall","night","relief","reach","heights"].map(e=>[e,t.getUniformLocation(p,e)]));t.uniform3fv(u.halfSize,pt),t.uniform1f(u.relief,tt),t.uniform1i(u.heights,0),t.enable(t.DEPTH_TEST),t.enable(t.CULL_FACE),t.bindTexture(t.TEXTURE_2D,t.createTexture());for(let[e,n]of[[t.TEXTURE_MIN_FILTER,t.LINEAR],[t.TEXTURE_MAG_FILTER,t.LINEAR],[t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE],[t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE]])t.texParameteri(t.TEXTURE_2D,e,n);t.pixelStorei(t.UNPACK_ALIGNMENT,1),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,gt(),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,3,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer());for(let[e,n,l]of[[1,3,0],[2,3,12],[3,2,24]])t.enableVertexAttribArray(e),t.vertexAttribPointer(e,n,t.FLOAT,!1,O*4,l),t.vertexAttribDivisor(e,1);let m=0,b=0,L=0,f=1,v=1,P=1,d,c,s,M,T,z,D,C,F,U,X,j,k={x:0,y:0,on:!1},A={x:0,y:0},w=_?1:0,W=w,K=0,H=!1,N=!0,Y=0,$=!1,G=1,q=16,J=0;function V(e,n=G){let l=Math.min(devicePixelRatio||1,1.75)*n;a.width=Math.round(e.width*l),a.height=Math.round(e.height*l),t.viewport(0,0,a.width,a.height)}function st(e){q+=(e-q)*.1,J+=1,!(J<15||q<30||G<.6)&&(G*=.75,J=0,q=16,V(a.getBoundingClientRect()))}function et(){let e=a.getBoundingClientRect();if(!e.width||!e.height)return;V(e);let n=e.width<700;b=n?28:Math.round(Math.min(72,Math.max(46,e.width/23))),f=b*2,v=f*e.height/e.width,L=Math.ceil(v)+1,P=v/2/Math.tan(.2),X=n?{x:.52,y:.36,w:.74,h:.5}:{x:.7,y:.46,w:.5,h:.76};let l=Mt(y,I,b,L,X);m=(b+1)*L,[d,c,s,M,T]=Array.from({length:5},()=>new Float32Array(m*3)),z=new Float32Array(m),D=new Float32Array(m),C=new Float32Array(m),F=new Float32Array(m*O),U=new Uint8Array(f*L);let r=Math.round(L*(n?.53:.5)),x=Math.round(b*(n?.16:.36)),o=0;for(let i=0;i<L;i+=1)for(let h=0;h<=b;h+=1,o+=1){let E=h*2-i%2,B=l(E,i);d[o*3]=E+1-f/2,d[o*3+1]=v/2-i-.5,d[o*3+2]=Math.min(1,Math.max(0,(B-.12)/.6))*tt;let R=i===r&&h===x;F[o*O+6]=R?1:0,F[o*O+7]=R?1:.985+Math.random()*.03,R&&(d[o*3+2]=.5,j=o*3)}if(c.set(d),!$&&!g)for(let i=0;i<m;i+=1)d[i*3+2]<=0||(c[i*3+2]=0,D[i]=.25+(.5-d[i*3]/f)*1.9+Math.random()*.12);if(!$){let i=ot();A.x=i.x,A.y=i.y}$=!0,S()}let ot=()=>({x:f*((-.34+K*1.1)*(1-w)+(X.x-.56+K*.5)*w),y:v*(.62*(1-w)+(.6-X.y)*w)});function ht(e){let n=!1;for(let l=0,r=0;l<m;l+=1,r+=3){if(D[l]>0){D[l]-=e,n=!0;continue}if(C[l]>0){if(C[l]-=e,n=!0,C[l]>0)continue;let o=(d[r+1]+v/2)/v;s[r]=(Math.random()-.5)*16,s[r+1]=Math.random()*12,s[r+2]=6+Math.random()*22;for(let i=r;i<r+3;i+=1)T[i]=(Math.random()-.5)*11;z[l]=2.1+o*1.5+Math.random()*.15}if(z[l]>0){z[l]-=e,n=!0,s[r+1]-=70*e;for(let o=r;o<r+3;o+=1)c[o]+=s[o]*e,M[o]+=T[o]*e;if(c[r+1]<-v*.5-12&&(c[r+1]=-v*.5-12,s[r]=s[r+1]=s[r+2]=0,c[r+2]=d[r+2],c[r]=d[r]),z[l]<=0)for(let o=r;o<r+3;o+=1)M[o]=((M[o]+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;continue}let x=0;for(let o=r;o<r+3;o+=1){let i=c[o]-d[o];i===0&&s[o]===0&&M[o]===0||(s[o]+=(-70*i-15*s[o])*e,c[o]+=s[o]*e,T[o]+=(-90*M[o]-16*T[o])*e,M[o]+=T[o]*e,x+=Math.abs(s[o])+Math.abs(T[o])+Math.abs(i)+Math.abs(M[o]))}if(x>.02)n=!0;else if(x>0)for(let o=r;o<r+3;o+=1)c[o]=d[o],s[o]=M[o]=T[o]=0}return n}function rt(){U.fill(0);for(let i=0,h=0,E=0;i<m;i+=1,h+=3,E+=O)if(F[E]=c[h],F[E+1]=c[h+1],F[E+2]=c[h+2],F[E+3]=M[h],F[E+4]=M[h+1],F[E+5]=M[h+2],d[h+2]>0&&z[i]<=0&&c[h+2]>0&&Math.abs(c[h+1]-d[h+1])<1.5){let B=Math.floor(i/(b+1)),R=i%(b+1)*2-B%2,ct=Math.min(255,c[h+2]/tt*255);R>=0&&(U[B*f+R]=ct),R+1<f&&(U[B*f+R+1]=ct)}t.texImage2D(t.TEXTURE_2D,0,t.R8,f,L,0,t.RED,t.UNSIGNED_BYTE,U),t.bufferData(t.ARRAY_BUFFER,F,t.DYNAMIC_DRAW);let e=1/Math.tan(.2),n=1,l=P*2,r=(l+n)/(n-l),x=2*l*n/(n-l);t.uniformMatrix4fv(u.view,!1,[e*v/f,0,0,0,0,e,0,0,0,0,r,-1,0,0,-r*P+x,P]),t.uniform3f(u.lamp,A.x,A.y,Math.min(Math.max(v,f*.5),f*.9)*(.24-w*.06)),t.uniform1f(u.reach,Math.max(f*.17,v*.17)),t.uniform2f(u.wall,f,L),t.uniform1f(u.night,w);let o=.72*(1-w)+.02;t.clearColor(o,o,o,1),t.clear(t.COLOR_BUFFER_BIT|t.DEPTH_BUFFER_BIT),t.drawArraysInstanced(t.TRIANGLES,0,36,m)}function nt(e){if(!N){H=!1;return}let n=Math.min(Math.max((e-Y)/1e3,.004),.12);st(Math.min(e-Y,100)),Y=e;let l=!1;for(let o=Math.ceil(n/.02),i=0;i<o;i+=1)l=ht(n/o);let r=k.on?{x:k.x-f*.16*(1-w),y:k.y+v*.3*(1-w)}:ot(),x=1-Math.exp(-n*5);if(A.x+=(r.x-A.x)*x,A.y+=(r.y-A.y)*x,Math.abs(r.x-A.x)+Math.abs(r.y-A.y)>.05&&(l=!0),w+=(W-w)*(1-Math.exp(-n*5)),Math.abs(W-w)>.002?l=!0:w=W,rt(),l){requestAnimationFrame(nt);return}H=!1,G<1&&(V(a.getBoundingClientRect(),1),rt())}function S(){H||!N||!m||(G<1&&V(a.getBoundingClientRect()),H=!0,Y=performance.now(),requestAnimationFrame(nt))}function ut(e,n){let l=Math.min(11,f*.13);for(let r=0,x=0;r<m;r+=1,x+=3){if(D[r]>0||C[r]>0)continue;let o=c[x]-e,i=c[x+1]-n,h=Math.hypot(o,i)||.01;if(h>l)continue;let E=1-h/l;if(Math.random()>.2+E*1.4)continue;let B=26*(.45+E*.8)*(.6+Math.random()*.8);s[x]=o/h*B*.7,s[x+1]=i/h*B*.7+8,s[x+2]=B*(.5+Math.random()*.9);for(let R=x;R<x+3;R+=1)T[R]=(Math.random()-.5)*14;z[r]=.5+E*.45+Math.random()*.3}S()}function mt(){for(let e=0,n=0;e<m;e+=1,n+=3)D[e]=0,C[e]=.02+Math.hypot(d[n]-d[j],d[n+1]-d[j+1])/f*.9+Math.random()*.08;return S(),new Promise(e=>setTimeout(e,5200))}let at=e=>{let n=a.getBoundingClientRect();return[((e.clientX-n.left)/n.width-.5)*f,(.5-(e.clientY-n.top)/n.height)*v]},it=a.closest(".hero");it.addEventListener("pointermove",e=>{e.pointerType!=="touch"&&([k.x,k.y]=at(e),k.on=!0,S())},{passive:!0}),it.addEventListener("pointerleave",()=>{k.on=!1,S()}),g||a.addEventListener("click",e=>{let n=at(e);A.x+=(n[0]-A.x)*.4,ut(...n)});let Q,Z=[a.clientWidth,a.clientHeight],lt=new ResizeObserver(()=>{let e=[a.clientWidth,a.clientHeight];e[0]===Z[0]&&Math.abs(e[1]-Z[1])<120||(Z=e,clearTimeout(Q),Q=setTimeout(et,120))});lt.observe(a);let ft=new IntersectionObserver(([e])=>{N=e.isIntersecting,N&&S()});return ft.observe(a),et(),{destroy(){N=!1,m=0,clearTimeout(Q),lt.disconnect(),ft.disconnect(),t.getExtension("WEBGL_lose_context")?.loseContext()},knockDown:mt,lights(e){W=e?0:1,g&&(w=W),S()},scroll(e){K=e,S()}}}export{yt as createWall};
