// A catcher's mitt the way its wearer sees it: from behind, on the left hand.
// x to the right, y up, z towards the eye, in metres. The pocket is at 0,0,0.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {PI,sin,cos,min,max,exp,abs,sqrt}=Math;
const deg=PI/180;
const clamp=(v,a=0,b=1)=>max(a,min(b,v));
const ease=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
const turn=a=>Math.atan2(sin(a),cos(a));
const hill=(a,at,wide)=>exp(-((turn(a-at)/wide)**2));

// A piece of leather. `at(u,v)` gives [x,y,z,light]. A round one closes in u.
function sheet(nu,nv,at,round=false){
  const pos=[],col=[],index=[];
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const [x,y,z,light=1]=at(i/nu,j/nv);
    pos.push(x,y,z);col.push(light,light,light);
    if(i&&j){const d=j*(nu+1)+i,b=d-nu-1;index.push(b-1,d-1,b,b,d-1,d)}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(index);
  g.computeVertexNormals();
  if(round){
    const n=g.attributes.normal,a=new T.Vector3(),b=new T.Vector3();
    for(let j=0;j<=nv;j++){
      const p=j*(nu+1),q=p+nu;
      a.fromBufferAttribute(n,p).add(b.fromBufferAttribute(n,q)).normalize();
      n.setXYZ(p,a.x,a.y,a.z);n.setXYZ(q,a.x,a.y,a.z);
    }
  }
  return g;
}
// A padded tube along a line. `size(v)` gives its half width and half height.
function roll(points,size,{sides=14,steps=14,light=()=>1}={}){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const frames=[],up=new T.Vector3(0,0,1);
  for(let j=0;j<=steps;j++){
    const at=curve.getPoint(j/steps),along=curve.getTangent(j/steps),side=along.clone().cross(up).normalize();
    frames.push([at,side,side.clone().cross(along).normalize(),size(j/steps)]);
  }
  return sheet(sides,steps,(u,v)=>{
    const [p,s,n,[w,h]]=frames[Math.round(v*steps)],a=2*PI*u,x=cos(a)*w,y=sin(a)*h;
    return [p.x+s.x*x+n.x*y,p.y+s.y*x+n.y*y,p.z+s.z*x+n.z*y,light(sin(a),v)];
  },true);
}

// How far the edge is from the middle, by angle, and how thick its padding.
const WEB=40*deg;
const edge=a=>.142+.006*hill(a,112*deg,.8)-.013*hill(a,-90*deg,.62)+.004*hill(a,WEB,.3)-.004*hill(a,69*deg,.07)-.004*hill(a,11*deg,.07);
const pad=a=>mix(.0085,.0225,ease(abs(turn(a-WEB))/deg,16,26));

// `colors`: leather, dark, light, laces, patch. `leather` is the material.
// `print`: the shop's own, if this mitt has one.
export function catchersMitt({colors:[hide,dark,light,lace,patch],leather,print}){
  const parts=new Map(),deep=new T.Color(dark).multiplyScalar(.36);
  const add=(g,color,material=leather)=>{
    const c=new T.Color(color),tone=g.attributes.color,p=g.attributes.position;
    for(let i=0;i<tone.count;i++)tone.setXYZ(i,tone.getX(i)*c.r,tone.getY(i)*c.g,tone.getZ(i)*c.b);
    const uv=new Float32Array(p.count*2),rest=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){uv.set([p.getX(i),p.getY(i)],i*2);rest.set([p.getX(i),p.getY(i)+.035,p.getZ(i)],i*3)}
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    g.setAttribute('rest',new T.BufferAttribute(rest,3));
    if(!parts.has(material))parts.set(material,[]);
    parts.get(material).push(g);
  };
  const skin=g=>add(g,print?'#fff':hide,print||leather);
  const cord=(r,color,...points)=>add(roll(points,v=>{const k=r*mix(.3,1,ease(min(v,1-v),0,.14));return [k,k]},
    {sides:7,steps:points.length*4,light:(up)=>mix(.62,1,ease(up,-.4,.6))}),color);

  // The palm behind everything, with its thick rolled edge.
  skin(sheet(96,24,(u,v)=>{
    const a=2*PI*u,R=edge(a),r=pad(a),inner=R-1.96*r;
    if(v<.4){const t=v/.4;return [cos(a)*inner*t,sin(a)*inner*t,.010+.006*(1-t*t),mix(.8,.45,ease(t,.72,1))]}
    const f=mix(164,-96,(v-.4)/.6)*deg,q=R-r+r*cos(f);
    return [cos(a)*q,sin(a)*q,.002+r*sin(f),mix(.45,1,ease(sin(f),.15,.75))*(f<0?.85:1)];
  },true));
  // Four stalls for the fingers and one for the thumb.
  const stall=(from,to,w,h,seed)=>skin(roll([[...from,.018],[mix(from[0],to[0],.5)*1.04,mix(from[1],to[1],.5),.022],[...to,.015]],v=>{
    const k=v<.74?mix(.74,1,ease(v,0,.6)):sqrt(clamp(1-((v-.74)/.263)**2));
    return [max(.0008,w*k),max(.0008,h*k*(1-.05*exp(-(((v-.52)/.03)**2))-.04*exp(-(((v-.3)/.025)**2))))];
  },{steps:30,sides:20,light:(up,v)=>mix(.36,1.05,ease(up,.05,.85))*mix(.74,1,ease(v,.08,.4))*(1+.05*sin(v*23+seed*3)*sin(v*9+seed))}));
  stall([-.040,-.024],[-.086,.074],.0215,.0165,1);
  stall([-.021,-.013],[-.048,.104],.0225,.0175,2);
  stall([0,-.009],[-.005,.113],.0225,.018,3);
  stall([.022,-.014],[.036,.104],.0215,.0175,4);
  stall([.043,-.066],[.110,.024],.0235,.0195,5);

  // The web between thumb and forefinger: three bars across two, laced to
  // both sides.
  const out=[cos(WEB),sin(WEB)],off=[-out[1],out[0]];
  const web=(along,across,z)=>[out[0]*along+off[0]*across,out[1]*along+off[1]*across,z];
  add(sheet(8,8,(u,v)=>web(mix(.040,.136,v),mix(-1,1,u)*mix(.030,.036,v),.016+.005*sin(PI*v))),deep);
  for(const x of [-.5,.5])add(roll([web(.052,x*.026,.020),web(.095,x*.034,.026),web(.131,x*.038,.013)],()=>[.0062,.0032],
    {sides:10,light:up=>mix(.55,1,ease(up,-.2,.6))}),dark);
  for(const d of [.072,.094,.116])add(roll([web(d,-.035,.019),web(d+.002,0,.032),web(d,.035,.019)],()=>[.0074,.0036],
    {sides:10,light:up=>mix(.55,1.05,ease(up,-.2,.6))}),light);
  // The lace that ties it to the thumb and to the forefinger.
  for(const s of [-1,1])for(let i=s<0?0:1;i<4;i++){
    const d=.076+i*.0165,w=mix(.020,.030,i/3);
    cord(.0024,lace,web(d,s*w,.030),web(d+.004,s*(w+.007),.0365),web(d+.008,s*(w+.014),.034));
  }

  // Where the hand goes in: dark, with a fleece edge, and a strap over it.
  add(sheet(28,3,(u,v)=>{const a=2*PI*u;return [cos(a)*.052*v,-.066+sin(a)*.036*v,.026]},true),deep);
  add(roll(Array.from({length:19},(_,i)=>{const a=(i/18*360-90)*deg;return [cos(a)*.052,-.066+sin(a)*.036,.026]}),
    v=>[.0056+.0009*sin(v*150),.0070+.0009*cos(v*170)],{sides:10,steps:72,light:up=>mix(.6,1,ease(up,-.3,.6))}),'#eadcc2');

  // Rawhide in and out along the rolled edge, with a knot at the heel.
  for(let a=78;a<=296;a+=20.5){
    const at=(d,z)=>{const q=(a+d)*deg,R=edge(q)-pad(q)*1.02;return [cos(q)*R,sin(q)*R,.002+pad(q)*z]};
    cord(.0031,lace,at(0,.90),at(4,1.08),at(8,1.1),at(12,.90));
  }
  // The strap lies over the wrist.
  const strap=x=>[x,-.036-.10*x-1.2*x*x,.057-6.4*x*x];
  add(sheet(26,6,(u,v)=>{const [x,y,z]=strap(mix(-.092,.084,u)),k=mix(-1,1,v);return [x,y-k*.0165,z-.006*k**4,mix(1,.6,ease(abs(k),.55,1))]}),dark);
  add(sheet(10,3,(u,v)=>{const [x,y,z]=strap(mix(-.024,.022,u)),k=mix(-1,1,v);return [x,y-k*.0125,z+.0025-.002*k*k]}),patch);
  const mark=patch===lace?dark:lace;
  const paw=(x,y,r)=>{const [px,py,pz]=strap(x-.001);add(sheet(12,2,(u,v)=>{const a=2*PI*u;return [px+cos(a)*r*v,py+y+sin(a)*r*v,pz+.0042]},true),mark)};
  paw(0,-.0032,.0052);
  for(const [x,y] of [[-.0078,.0008],[-.003,.0056],[.003,.0056],[.0078,.0008]])paw(x,y,.0022);
  const group=new T.Group();
  for(const [material,list] of parts){
    const mesh=new T.Mesh(mergeGeometries(list),material);
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  // Cut for this pair of hands, so it can go when they put on another.
  group.userData.cut=[...group.children];
  return group;
}

// The wrist in it, with a sweatband in the club's colours. Nobody is there for
// the arm to belong to, so it is gone before the elbow.
const cotton=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,transparent:true});
export function forearm({main,dark,light}){
  const g=roll([[.002,-.040,.016],[.001,-.085,.042],[-.003,-.140,.066],[-.010,-.215,.098],[-.018,-.300,.132]],v=>{
    const band=ease(v,.225,.245)*(1-ease(v,.50,.52));
    return [mix(.030,.045,ease(v,.2,1))+.0032*band,mix(.024,.039,ease(v,.2,1))+.0032*band];
  },{steps:64,sides:22,light:up=>mix(.55,1,ease(up,-.5,.7))});
  const tone=g.attributes.color,count=tone.count,rgba=new Float32Array(count*4),wide=23;
  const [m,d,l]=[main,dark,light].map(c=>new T.Color(c));
  for(let i=0;i<count;i++){
    const v=Math.floor(i/wide)/64,k=tone.getX(i),c=v<.235||v>.51?d:abs(v-.30)<.018||abs(v-.45)<.018?l:m;
    rgba.set([c.r*k,c.g*k,c.b*k,1-ease(v,.56,.98)],i*4);
  }
  g.setAttribute('color',new T.BufferAttribute(rgba,4));
  return new T.Mesh(g,cotton);
}
