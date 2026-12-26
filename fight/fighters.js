import * as T from 'three'
import { finishTypes, fighterSurface } from './lighting.js?v=12'
import { roster } from './roster.js?v=12'

const { sin,cos,sqrt,PI,abs,min,max,atan2,exp }=Math
const tau=2*PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const mix=(a,b,k)=>a+(b-a)*k
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)}
const ink=0x100f21,black=0x171427,white=0xfff9ea,gold=0xffc637
// Keep fine seams unexpanded. A narrow silhouette gives dark costumes
// separation from the city without a heavy contour on the skin.
function outline(){
  return new T.ShaderMaterial({
    side:T.BackSide,
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 surface;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 pos=modelViewMatrix*vec4(transformed,1.);
        pos.xyz+=normalize(normalMatrix*objectNormal)*surface.x*.62;
        pos.z-=.008;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      void main(){
        gl_FragColor=vec4(.006,.004,.019,1.);
        #include <colorspace_fragment>
      }`
  })
}

// Profile, cord and skin batching adapted from the sports player rig.
// The whole fighter costs one skin draw and one line pass.
class Surface {
  xyz = []
  rgb = []
  faces = []
  seams = []
  bones = []
  response = []
  uv = []
  kinds = []
  skinPatches = []
  patches = []
  constructor(look){ this.look=look }
  finish(line=.006,gloss=.055,material){
    this.material=finishTypes[material]
    this.line=line
    this.gloss=gloss
  }
  bone(name,parent=null){
    const node=new T.Bone()
    node.name=name
    parent?.add(node)
    this.bones.push({node,start:this.xyz.length/3})
    return node
  }
  fill(nx,ny,shade,point,wrap = false) {
    const first = this.xyz.length/3
    const color = new T.Color()
    const {skin,shadow,hair}=this.look
    const type=this.material??(shade===skin||shade===shadow?finishTypes.skin:
      shade===hair?finishTypes.hair:this.gloss>=.15?finishTypes.metal:
      this.gloss>=.08?finishTypes.leather:this.gloss<.025?finishTypes.flat:finishTypes.cloth)
    if(type===finishTypes.skin&&ny>=14)this.skinPatches.push({first,nx,ny})
    this.patches.push({first,nx,ny})
    for(let j=0;j<=ny;j++) {
      const row = first+j*(nx+1)
      if(wrap) this.seams.push(row,row+nx)
      for(let i=0;i<=nx;i++) {
        const u = i/nx, v = j/ny
        const [x,y,z,ao=1,tint=shade] = point(u,v,j,i)
        this.xyz.push(x,this.remap?this.remap(y):y,z)
        this.uv.push(u,v)
        this.kinds.push(type)
        this.response.push(this.line,this.gloss)
        color.setHex(tint)
        this.rgb.push(color.r*ao,color.g*ao,color.b*ao)
        if(j && i) {
          const d=row+i, c=d-1, b=d-nx-1, a=b-1
          this.faces.push(a,b,c,b,d,c)
        }
      }
    }
  }
  profile(shade,rows,n=16,warp) {
    this.fill(n,rows.length-1,shade,(u,v,j)=>{
      const [h,w,d=w,z=0,x=0,light=1] = rows[j]
      const a = u*tau
      const p = [x+w*sin(a),h,z+d*cos(a),light,shade]
      if(warp) warp(p,a,h,j)
      return p
    },true)
  }
  plate(color,[x,y,z],[w,h,d],rot=[0,0,0],round=.34) {
    const q=new T.Quaternion().setFromEuler(new T.Euler(...rot))
    const bend=t=>Math.sign(t)*abs(t)**round
    const point=vec()
    this.fill(16,8,color,(u,v)=>{
      const a=tau*u,b=PI*(v-.5)
      point.set(w*bend(sin(a)*cos(b)),h*bend(sin(b)),d*bend(cos(a)*cos(b))).applyQuaternion(q)
      return [x+point.x,y+point.y,z+point.z]
    },true)
  }
  oval(shade,at,size,rotate=[0,0,0],n=10,ao=1) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(...rotate))
    const d = vec()
    this.fill(n,Math.ceil(n/2),shade,(u,v)=>{
      const a = tau*u, b = PI*(v-.5)
      d.set(size[0]*sin(a)*cos(b),size[1]*sin(b),size[2]*cos(a)*cos(b)).applyQuaternion(q)
      return [at[0]+d.x,at[1]+d.y,at[2]+d.z,ao]
    },true)
  }
  // Each tuple is [x,y,z,radius]. Parallel transport the ring along a
  // strand, finger or trim to keep it continuous across a bend.
  cord(shade,path,n=6,ao=1) {
    const tangent = vec(), front = vec(), right = vec(), d = vec()
    this.fill(n,path.length-1,shade,(u,v,j,i)=>{
      if(!i) {
        const a=path[max(0,j-1)], b=path[min(path.length-1,j+1)]
        tangent.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
        if(!j) front.set(0,abs(tangent.z)>.96?1:0,abs(tangent.z)>.96?0:1)
        right.crossVectors(tangent,front).normalize()
        front.crossVectors(right,tangent).normalize()
      }
      const [x,y,z,r] = path[j]
      d.copy(front).multiplyScalar(r*cos(tau*u)).addScaledVector(right,r*sin(tau*u))
      return [x+d.x,y+d.y,z+d.z,ao]
    },true)
  }
  mesh(parent,material,name) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    geo.setAttribute('surface',new T.Float32BufferAttribute(this.response,2))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.setAttribute('finishType',new T.Float32BufferAttribute(this.kinds,1))
    geo.setIndex(this.faces)
    geo.computeVertexNormals()
    const normal = geo.attributes.normal
    const a=vec(), b=vec()
    for(let i=0;i<this.seams.length;i+=2) {
      const x=this.seams[i], y=this.seams[i+1]
      a.fromBufferAttribute(normal,x).add(b.fromBufferAttribute(normal,y)).normalize()
      normal.setXYZ(x,a.x,a.y,a.z)
      normal.setXYZ(y,a.x,a.y,a.z)
    }
    // Smooth shading across unevenly spaced rings on the cheeks and jaw.
    // Only blend within the patch so lips, eyelids and hems stay crisp.
    for(const {first,nx,ny} of this.skinPatches){
      const stride=nx+1
      const normals=normal.array.slice(first*3,(first+stride*(ny+1))*3)
      for(let j=1;j<ny;j++)for(let i=0;i<stride;i++){
        a.set(0,0,0)
        for(let y=-2;y<=2;y++)for(let x=-1;x<=1;x++){
          const k=clamp(j+y,0,ny)*stride+(i+x+nx)%nx
          b.fromArray(normals,3*k)
          a.addScaledVector(b,(x===0?4:1)*(y===0?5:abs(y)===1?3:1))
        }
        a.normalize()
        normal.setXYZ(first+j*stride+i,a.x,a.y,a.z)
      }
    }
    const count=this.xyz.length/3
    // Direction along each strip (strand, seam or limb) for the hair
    // anisotropy. It is skinned with the same bone as the position.
    const strand=new Float32Array(3*count),xyz=this.xyz
    for(const {first,nx,ny} of this.patches){
      const stride=nx+1
      for(let j=0;j<=ny;j++)for(let i=0;i<stride;i++){
        const from=3*(first+max(0,j-1)*stride+i),to=3*(first+min(ny,j+1)*stride+i)
        a.set(xyz[to]-xyz[from],xyz[to+1]-xyz[from+1],xyz[to+2]-xyz[from+2])
        if(a.lengthSq()<1e-12)a.set(0,1,0)
        a.normalize().toArray(strand,3*(first+j*stride+i))
      }
    }
    geo.setAttribute('strand',new T.Float32BufferAttribute(strand,3))
    const indices=new Uint16Array(4*count),weights=new Float32Array(4*count)
    this.bones.forEach(({start},i)=>{
      const end=this.bones[i+1]?.start??count
      for(let j=start;j<end;j++){indices[4*j]=i;weights[4*j]=1}
    })
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    const mesh=new T.SkinnedMesh(geo,material)
    for(const {node} of this.bones)if(!node.parent)mesh.add(node)
    mesh.bind(new T.Skeleton(this.bones.map(b=>b.node)))
    mesh.frustumCulled=false
    const shell=new T.SkinnedMesh(geo,outline())
    shell.bind(mesh.skeleton,new T.Matrix4())
    shell.frustumCulled=false
    shell.name='Ink contour'
    mesh.add(shell)
    mesh.userData.outline=shell
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

// Attach details to the head before the expression and hair bones. They
// follow facing, knockback and crouching without adding more draw calls.
function headgear(p,{gear,trim,hair,rim}){
  p.finish(.003,.11)
  if(gear==='visor'){
    p.profile(ink,[[-.027,.119,.155],[.038,.123,.15]],24,(q,a)=>{q[1]+=.01*sin(a)**2})
    p.profile(trim,[[-.009,.122,.159],[.017,.125,.158]],24)
    p.cord(white,[[-.065,.009,.136,.002],[.001,.009,.159,.003],[.066,.009,.135,.001]])
  }else if(gear==='mask'){
    p.profile(ink,[[-.159,.039,.037,.063],[-.129,.09,.094,.041],[-.07,.108,.123,.033],[-.035,.115,.131,.024]],24,
      (q,a,h)=>{if(h>-.04)q[1]-=.025*sin(a)**2})
    for(const side of [-1,1]){
      p.cord(trim,[[0,-.063,.157,.004],[side*.064,-.087,.132,.006],[side*.105,-.078,.072,.004]])
      p.cord(ink,[[side*.105,-.078,.073,.012],[side*.105,-.009,-.03,.009]])
    }
  }else if(gear==='phones'){
    for(const s of [-1,1]){
      p.oval(ink,[s*.12,-.009,-.017],[.04,.065,.061])
      p.oval(trim,[s*.154,-.009,-.017],[.016,.054,.048])
      p.oval(white,[s*.167,-.003,-.015],[.006,.025,.021])
      p.cord(trim,[[s*.135,.02,-.018,.011],[s*.13,.111,-.021,.012],[s*.085,.174,-.024,.013],[0,.198,-.023,.012]])
    }
  }else if(gear==='flower'||gear==='star'||gear==='wings'||gear==='crescent'){
    for(const s of [-1,1]){
      const n=gear==='wings'?4:gear==='crescent'?8:5
      for(let i=0;i<n;i++){
        const a=gear==='crescent'?i*.4:tau*i/n
        const r=gear==='crescent'?.012:gear==='wings'?.035:.021
        p.oval(gear==='star'?gold:trim,[s*.106,.111+.035*cos(a),-.008+.035*sin(a)],
          [.012,r,gear==='star'?.008:.016],[a,0,0])
      }
      if(gear!=='crescent')p.oval(gear==='star'?white:gold,[s*.124,.111,-.008],[.013,.016,.016])
    }
  }else if(gear==='band'){
    p.profile(trim,[[.045,.118,.14,-.001],[.047,.124,.142,-.002],
      [.064,.129,.145,-.002],[.074,.132,.142,-.002],[.078,.123,.14,-.002]],48,
      (q,a)=>{q[1]+=.008*sin(a+.52)})
    for(const s of [-1,1])p.cord(trim,[[0,.05,-.124,.023],[.02*s,.055,-.227,.019],[.042*s,.096*s,-.35,.008]])
  }else if(gear==='crest'||gear==='fins'){
    for(let i=0;i<11;i++){
      const a=-.64+i*.23, y=cos(a),z=-sin(a)
      p.cord(i%4?hair:rim,[[0,.119*y,.104*z,.047],[0,.194*y,.163*z,.048],[0,.245*y,.21*z-.076,.002]],7)
    }
  }else if(gear==='mane'){
    for(let i=-6;i<=6;i++){
      const a=i*.22
      p.cord(hair,[[.069*sin(a),-.12,.104*cos(a)+.026,.021],
        [.064*sin(a),-.186+.034*abs(a),.096*cos(a)+.024,.024],
        [.037*sin(a),-.266+.064*abs(a),.095*cos(a)+.022,.002]])
    }
  }
}

// Fine facial controls are in millimetres. The eye and mouth inserts follow
// the curvature of the face, including the side seen by the fight camera.
function faceTint(a,b,t){
  const c=i=>Math.round(mix((a>>i)&255,(b>>i)&255,t))
  return (c(16)<<16)|(c(8)<<8)|c(0)
}
// Shorten the face below the eye line. Integrating a smoothstep keeps the
// compression gradual from the cheekbones to the chin, so no ring creases.
function lowerFace(c){
  const a=.04
  return y=>{
    if(y>=0)return y
    const x=-y,u=x/a
    return y+c*(x<a?a*(u**3-u**4/2):x-a/2)
  }
}
function headModel(p,k,body) {
  const {skin,shadow,hair,rim,iris,flame,jade,iron,specs}=k
  const head=p.bone('Head',body)
  const bell=(n,w)=>exp(-(n*n)/(w*w))
  // A compact mid-face and a softer jaw. The female faces taper into a
  // smooth oval with a smaller, lifted nose and fuller lips.
  const face={
    lower:jade?.2:iron?.11:specs?.14:.16,
    taper:jade?.16:iron?.02:.06,
    chin:jade?9:iron?3:6,
    nose:jade?9.5:iron?15:13,
    noseWidth:jade?11.5:iron?18:13.5,
    bridge:jade?5:iron?8:7,
    ala:jade?3.6:iron?5.5:4.6,
    mouth:jade?.72:specs?.78:iron?.86:.8,
  }
  p.remap=lowerFace(face.lower)
  const shape=[
    [-151,4,8,91],[-149,17,20,86],[-144,29,33,79],[-136,44,42,73],
    [-126,58,53,63],[-113,72,68,45],[-107,78,75,37],[-101,82,81,33],
    [-96,84,86,32],[-91,86,88,29],[-87,88,90,27],[-83,89,92,26],
    [-78,91,94,23],[-72,93,97,19],[-66,95,100,17],[-61,97,102,17],
    [-57,98,104,16],[-53,99,105,16],[-50,100,106,16],[-47,101,107,16],
    [-44,102,108,16],[-40,103,109,16],[-35,104,110,15],[-30,105,111,14],
    [-24,106,112,13],[-18,106,112,12],[-12,106,113,10],[-6,105,113,8],
    [0,105,113,7],[8,105,114,7],[15,106,115,8],[22,107,117,9],
    [30,108,119,9],[38,108,120,8],[48,108,121,5],[60,107,121,1],
    [77,104,120,-5],[97,99,115,-10],[125,82,95,-13],[146,61,69,-12],
    [157,34,37,-9],[161,1,1,-9]
  ]
  const width=iron?1.065:jade?.912:specs?.96:1
  const lip=faceTint(skin,jade?0xbc344a:0x913c33,jade?.52:.35)
  // Smooth the cross sections at the jaw, keeping feature landmarks sharp
  // only on the front of the mesh where the lips and nose break the plane.
  const rings=shape.map((row,i)=>row.map((n,j)=>{
    if(i<2||i>=shape.length-2)return n*.001
    const outer=shape[i-2][j]+shape[i+2][j]
    const near=shape[i-1][j]+shape[i+1][j]
    return (outer+4*near+6*n)*.001/16
  }))
  p.finish(.003,.028,'skin')
  p.profile(skin,rings,72,(q,a,h)=>{
    const x=abs(q[0]*1000),y=h*1000,front=max(0,cos(a))
    const jaw=1+(width-1)*smooth((35-y)/112)
    q[0]*=jaw*(1-face.taper*smooth((-y-35)/95))
    if(front>0){
      const socket=bell(x-46,31)*bell(y-4,15)
      const bridge=bell(x,iron?19:13)*bell(y+20,32)
      const nose=bell(x,face.noseWidth)*bell(y+39,11)
      const ala=bell(x-14,8)*bell(y+47,7)
      const blush=bell(x-57,28)*bell(y+30,24)
      const line=bell(x-13,11)*bell(y+51,5)
      const brow=bell(x-45,32)*bell(y-26,12)
      const neck=bell(x-40,25)*bell(y+131,11)
      // Youthful cheek fullness under the eyes; the chin recedes and rounds.
      const cheek=bell(x-48,26)*bell(y+22,26)
      q[2]+=.001*front*(2.6*blush+(jade?2:1)*cheek-3*socket+3*brow+face.bridge*bridge+face.nose*nose+face.ala*ala
        -2*line+1.4*bell(x-9,6)*bell(y+73,8)+2*neck-face.chin*bell(y+128,24))
      q[3]*=1-.25*socket-.31*line-.13*bell(y+58,6)*bell(x,16)-.09*neck
      // A warm rose flush on the cheek apples, never a grey-brown smear.
      const rosy=bell(x-56,19)*bell(y+31,13)
      if(rosy>.01)q[4]=faceTint(skin,jade?0xff8a8e:0xe38a6e,rosy*(jade?.24:.12))
      if(abs(y+89)<12&&x<36)q[4]=faceTint(skin,lip,bell(y+89,8)*bell(x,31))
      if(x>17&&x<75&&abs(y)<13)q[3]*=.87
    }
    // Cool the temples and sides of the neck; warm the cheekbone planes.
    q[3]*=(.74+.26*front)*(1-.28*smooth((-y-125)/28))
    if(!iron){
      const hairline=65-72*(1-cos(a))
      if(y>hairline)q[4]=hair
      else q[3]*=.71+.29*smooth((hairline-y)/27)
    }
  })
  p.finish(0,.012)
  for(const s of [-1,1]){
    p.oval(faceTint(shadow,ink,.3),[s*.012,-.049,jade?.1243:iron?.129:.1262],[.0036,.0013,.0022],[.5,0,s*.24],10)
    const ear=(x,y,z,r)=>[s*x*.001,y*.001,z*.001,r*.001]
    p.oval(skin,[s*.104,-.021,-.011],[.017,.037,.022],[-.14,0,-s*.21],18)
    p.oval(shadow,[s*.116,-.021,-.008],[.005,.024,.014],[-.12,0,-s*.22],14)
    p.cord(skin,[ear(107,-46,0,3),ear(118,-27,6,5),ear(119,-6,9,5),ear(123,5,3,5),
      ear(125,7,-13,5),ear(124,-2,-25,5),ear(119,-19,-27,4),ear(113,-36,-19,3)],8)
    p.cord(skin,[ear(120,-30,0,4),ear(122,-20,-11,4),ear(123,-9,-9,3),ear(121,-6,0,1)],7)
    if(jade){
      p.finish(.001,.25)
      p.oval(gold,[s*.116,-.05,-.004],[.007,.008,.007])
      p.cord(gold,[[s*.116,-.05,0,.002],[s*.125,-.098,-.016,.002]])
      p.oval(gold,[s*.126,-.107,-.018],[.009,.019,.007],[.24,0,0],10)
      p.oval(rim,[s*.13,-.107,-.018],[.007,.015,.006],[.24,0,0],10)
    }
    if(flame&&s===-1) {
      p.cord(shadow,[[-.083,-.024,.0835,.001],[-.074,-.036,.096,.0026],[-.064,-.05,.1005,.001]])
      p.oval(gold,[-.114,-.047,.001],[.007,.007,.007])
    }
    if(specs){
      p.finish(0,.019)
      const lens=[[13,12,144],[15,18,144],[23,21,143],[78,25,120],[91,24,110],[94,20,108],
        [93,-8,108],[88,-20,112],[82,-23,116],[30,-26,141],[21,-24,143],[16,-17,144],[13,12,144]]
      p.cord(ink,lens.map(([x,y,z],i)=>ear(x,y,z,i<6?4.4:3)),9)
      p.cord(ink,[ear(89,14,111,5),ear(109,15,75,5),ear(115,12,-14,4),ear(110,2,-36,3)],9)
      p.cord(0x8693a8,[ear(94,18,111,1),ear(106,19,87,1.2),ear(116,17,22,.6)])
      p.oval(0xb5b8c5,[s*.108,.016,.092],[.002,.002,.005])
      p.cord(0xe3f9ff,[ear(72,18,127,.25),ear(82,4,120,1.3),ear(84,0,119,.2)])
    }
    p.finish(0,.012)
  }
  if(specs)p.cord(ink,[[-.015,.007,.145,.004],[0,.01,.143,.004],[.015,.007,.145,.004]],8)
  headgear(p,k)
  if(iron&&k.gear!=='fins'){
    p.finish(.0014,.014,'hair')
    p.profile(hair,[
      [-.18,.026,.045,.063],[-.174,.051,.069,.044],[-.149,.078,.085,.035],
      [-.128,.094,.102,.021],[-.104,.101,.108,.016],[-.077,.105,.114,.013]
    ],48,(q,a,h,j)=>{
      if(j===5)q[1]+=.049*abs(sin(a))**2-.026*max(0,cos(a))**6+.003*sin(34*a)
      q[3]*=.87+.21*sin(21*a+21*h)
    })
    const silver=faceTint(hair,0xbab6ae,.21)
    for(const s of [-1,1]){
      hairLock(p,hair,[[s,-66,125,4],[27*s,-73,123,11],[46*s,-84,112,12],[55*s,-121,105,2]])
      hairLock(p,hair,[[100*s,14,27,.5],[104*s,-34,30,11],[95*s,-81,32,14],[81*s,-107,45,1]])
      for(let j=0;j<10;j++){
        const a=.1+j*.145,x=s*sin(a),z=cos(a),h=47+50*z
        hairLock(p,j%4===3?silver:hair,[[94*x,-h,104*z+12,1],[101*x,-h-15,109*z+14,4],
          [83*x,-132,100*z+19,5],[48*x,-171+38*(1-z)+9*sin(3.7*j),72*z+41,.2]],2)
      }
    }
  }
  // The mouth is authored around its own bone, which moves with the face.
  const remap=p.remap
  p.remap=null
  p.finish(0,.003,'lip')
  const mouth=p.bone('Expression',head)
  const curl=specs?-.003:jade?.0025:-.001
  const wide=face.mouth
  const mouthPoint=(x,y,z,r)=>[x*.001*wide,y*.001+curl*abs(x/38),.001*(z-.0066*x*x*wide*wide),r*.001]
  p.cord(faceTint(lip,ink,jade?.22:.3),[mouthPoint(-38,0,0,.4),mouthPoint(-18,2,2,jade?3.4:3.6),
    mouthPoint(0,jade?2:1,3,jade?3.7:3.9),mouthPoint(18,2,2,jade?3.4:3.6),mouthPoint(38,0,0,.4)],8)
  p.cord(0x451f29,[mouthPoint(-40,0,1,.4),mouthPoint(-25,0,3,jade?2.6:3.4),mouthPoint(0,0,5,jade?3.4:4.4),
    mouthPoint(25,0,3,jade?2.6:3.4),mouthPoint(40,0,1,.4)],9)
  const full=jade?1.45:1
  p.cord(lip,[mouthPoint(-25,-3,0,1*full),mouthPoint(-14,-5,3,2*full),mouthPoint(0,-5.5,4,3*full),
    mouthPoint(14,-5,3,2*full),mouthPoint(25,-3,0,1*full)],8)
  p.finish(0,.003,'flat')
  p.oval(faceTint(skin,white,.36),[0,-.005,.007],[.013*wide,.0011,.001],[],10)
  p.remap=remap
  // Luminous irises are cut by the lids instead of floating over the skin:
  // the iris disc is clamped to the opening, the upper lid shades its top,
  // and two corneal catchlights sit in the same corner of both eyes.
  const eyes=p.bone('Eyes',head)
  for(const s of [-1,1]){
    const shade=flame?faceTint(hair,ink,.57):jade?faceTint(hair,ink,.72):ink
    const tilt=specs?5:jade?8:10
    const open=specs?19.5:jade?23.5:19.5
    const x0=jade?21:22,span=jade?55:53
    const point=(x,y,z,r)=>[s*x*.001,y*.001,.001*(128-.005*x*x+z),r*.001]
    const arc=t=>sin(clamp(t)*PI)**.75
    const lid=(t,v)=>(t-.5)*tilt+arc(t)*(v-.45)*open
    p.finish(0,.02,'eye')
    p.fill(22,6,white,(u,v)=>{
      const t=s>0?u:1-u
      return point(x0+span*t,lid(t,v),arc(t)*2,780+220*(1-v))
    })
    const cx=x0+span*.47,cy=lid(.47,.45)-1.3
    const radius=jade?11.4:specs?10:10.2
    const deep=faceTint(iris,ink,.62),mid=faceTint(iris,ink,.18),glow=faceTint(iris,white,.34)
    const disc=(r0,lift,colour)=>p.fill(20,5,mid,(u,v)=>{
      const angle=tau*(s>0?u:1-u),r=r0*(1-v)
      const x=cx+r*cos(angle)
      const t=(x-x0)/span
      const y=clamp(cy+r*sin(angle)*1.05,lid(t,0)+.7,lid(t,1)-1.1)
      const dome=.8*(1-(r/radius)**2)
      return [...point(x,y,arc(t)*2+lift+dome,1).slice(0,3),1,colour(v,y-cy,r)]
    },true)
    disc(radius,.55,(v,dy)=>v<.22?deep:faceTint(mid,glow,clamp(-dy/radius)*.9*smooth(v*2.5)))
    p.oval(faceTint(iris,ink,.82),[s*.001*cx,.001*(cy+.3),.001*(128-.005*cx*cx+arc(.47)*2+3.3)],
      [.0048,.0055,.0012],[0,s*.42,0],14)
    // Upper lid shadow on the iris and the corneal catchlights.
    p.cord(faceTint(iris,ink,.7),Array.from({length:7},(_,i)=>{
      const t=.3+.34*i/6
      return point(x0+span*t,lid(t,1)-2.3,arc(t)*2+2.9,1.3)
    }),6)
    const glint=(dx,dy,r,lift)=>p.oval(white,[.001*s*(cx+dx*s),.001*(cy+dy),.001*(128-.005*cx*cx+arc(.47)*2+lift)],
      [r*.001,r*.00088,.0006],[0,s*.42,0],10)
    glint(-3.4,3.9,jade?2.7:2.4,4.2)
    glint(3.6,-3.9,1.15,4)
    p.finish(0,.012)
    // Lower lid, upper lash line with a lifted outer flick, crease and brow.
    p.cord(shadow,Array.from({length:6},(_,i)=>{
      const t=.12+.8*i/5
      return point(x0+span*t,lid(t,0)-.5,arc(t)*2+.6,i===0||i===5?.4:jade?.75:1)
    }))
    const lash=jade?1.18:specs?.82:.95
    p.cord(ink,[point(x0-3,lid(0,1)+.4,0,.5),...[.08,.28,.5,.72,.9].map((t,i)=>
      point(x0+span*t,lid(t,1)+.6+i*.15,arc(t)*2+.6,[1.3,2,2.4,2.7,2.5][i]*lash)),
      point(x0+span*1.05+(jade?6:2),lid(1,1)+(jade?5.5:3),-3,.35)],8)
    if(jade)for(const [t,dx,dy] of [[.78,5,4.5],[.9,8,3]]){
      p.cord(ink,[point(x0+span*t,lid(t,1)+1.4,arc(t)*2+.6,.9),point(x0+span*t+dx,lid(t,1)+1.4+dy,arc(t)*2-1.2,.25)],5)
    }
    p.cord(shadow,[0,.25,.5,.75,1].map((t,i)=>point(x0+3+span*.88*t,lid(t,1)+(jade?6.2:5.4)+2.2*arc(t),arc(t)*2+.5,[.3,.9,1.1,.9,.3][i])))
    const brow=jade?.42:specs?.8:.8
    p.cord(shade,[point(14,16,2,1),point(23,18+(jade?1.5:0),3,5*brow),point(42,24+(jade?2:0),4,7*brow),
      point(65,27+tilt*.71,3,6*brow),point(77,29+tilt*.63-(jade?1:0),0,3*brow),point(91,25+tilt*.55-(jade?3:0),-8,.35)],9)
  }
  const parts={head,mouth,eyes,mouthHeight:remap(-.089),...hairModel(p,k,head)}
  p.remap=null
  return parts
}

// Interpolate guide points with a tapered radius. Thin paired strands catch
// the backlight but share the same animated skull or ponytail bone.
function hairLock(p,color,points,detail=3,shine=1){
  const knots=points.length-1, curve=[]
  for(let i=0;i<knots;i++)for(let j=0;j<detail;j++){
    const a=points[max(0,i-1)],b=points[i],c=points[i+1],d=points[min(knots,i+2)]
    const u=j/detail,v=1-u
    curve.push(b.map((n,k)=>
      .001*(mix(n,c[k],smooth(u))+.5*u*v*((c[k]-a[k])*v-(d[k]-b[k])*u))))
  }
  curve.push(points[knots].map(n=>n*.001))
  const tangent=vec(),axis=vec(),across=vec(),delta=vec()
  p.fill(detail===2?7:10,curve.length-1,color,(u,v,j,i)=>{
    if(i===0){
      const a=curve[max(0,j-1)],b=curve[min(curve.length-1,j+1)]
      tangent.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
      if(j===0)axis.set(abs(tangent.y)>.94?1:0,abs(tangent.y)>.94?0:1,0)
      across.crossVectors(tangent,axis).normalize()
      axis.crossVectors(across,tangent).normalize()
    }
    const [x,y,z,r]=curve[j],a=tau*u
    delta.copy(axis).multiplyScalar(.79*r*cos(a)).addScaledVector(across,r*sin(a))
    const ridge=.78+.32*cos(a+.3*sin(v*4))+.13*cos(3*a)
    return [x+delta.x,y+delta.y,z+delta.z,shine*ridge*(.66+.36*sin(PI*v))]
  },true)
}

function hairModel(p,k,head) {
  const {hair,jade,flame,iron,rim,specs}=k
  const fresh=k.id>3
  if(iron)return {}
  const hairBone=p.bone('Hair',head)
  const shade=faceTint(hair,ink,specs?.38:.49)
  const light=faceTint(hair,specs?0x866553:rim,specs?.21:.31)
  const streak=faceTint(hair,specs?0xc5a182:rim,specs?.4:.58)
  p.finish(.0015,.025,'hair')
  p.profile(shade,[[.061,.109,.126,-.007],[.079,.114,.134,-.008],
    [.1,.119,.136,-.011],[.128,.113,.13,-.015],[.155,.096,.116,-.017],
    [.174,.071,.085,-.02],[.186,.048,.052,-.021],[.191,.002,.002,-.021]],52,(q,a,h,j)=>{
    if(j<4){
      const line=(1-cos(a))
      q[1]-=[.077,.063,.044,.017][j]*line
      if(j===0)q[1]+=.005*sin(a*15)
    }
    if(j<2){
      const fade=smooth((.036-q[1])/.117)
      q[0]*=1-.16*fade
      q[2]*=1-.19*fade
    }
    if(specs)q[1]-=.019*smooth((q[1]-.084)/.1)
    q[3]=.83+.12*cos(21*a+32*h)+.065*sin(38*a-18*h)
  })
  const lock=(color,path,n,shine)=>hairLock(p,color,path,n,shine)
  if(flame){
    for(let i=0;i<24;i++){
      const a=i*2.4,r=sqrt((i+.5)/24),x=sin(a)*r,z=cos(a)*r
      const rise=213-115*r*r+31*sin(i*5.4)
      const tip=rise+(k.gear==='band'?37:73)+51*cos(i*1.7)
      const tx=158*x+36*sin(1.4*i),tz=z*139-174+51*sin(i)
      const path=[[75*x,103-84*r*r,z*115-12,31],
        [109*x,rise-70,z*120-10,43],[131*x,rise-10,z*133-48,32],
        [tx*.84,rise+38,tz*.67,17],[tx,tip,tz,.3]]
      lock(i%5===1?light:i%4===2?shade:hair,path)
      lock(i%2?light:streak,path.slice(1).map(([x,y,z,r],j)=>[x,y+r*.59,z+r*.56,[4,5,3,.2][j]]),2)
      lock(i%3?hair:light,path.map(([x,y,z,r],j)=>[x+20*sin(i)+j*3,y-r*.53,z+r*.47,r*.33]),2)
    }
    for(const s of [-1,1]){
      lock(hair,[[67*s,112,44,15],[96*s,132,55,21],[117*s,166,37,13],[121*s,207,-26,.25]])
      lock(light,[[92*s,122,75,3],[119*s,157,49,6],[123*s,189,19,.2]])
      lock(shade,[[83*s,119,71,24],[103*s,58,59,21],[98*s,-12,46,1]])
      lock(hair,[[28*s,157,82,21],[79*s,108,97,24],[86*s,66,106,13],[76*s,22,110,.25]])
      lock(streak,[[74*s,121,101,2],[89*s,67,112,4],[80*s,34,114,.25]])
    }
    return {hairBone}
  }
  // The temple strands turn behind the helix; sideburns come to a narrow tip.
  for(const s of [-1,1]){
    for(let j=0;j<10;j++){
      const a=1.8+j*.137,z=cos(a),x=s*sin(a),y=62+77*z
      const h=y-75+7*cos(j*3.15)
      lock(j%3===0?shade:hair,[[80*x,108,102*z,6],[105*x,89,121*z-6,8],
        [117*x,y+21,128*z-9,9],[109*x,h+39,123*z-6,6],
        [87*x,h+11+10*sin(3.4*j),110*z-7,.15]],2,.79)
    }
    lock(shade,[[85*s,83,52,12],[100*s,47,47,16],[101*s,9,31,10],[98*s,-17,22,.8]])
    lock(hair,[[97*s,66,58,8],[107*s,39,48,11],[106*s,10,42,5],[100*s,-6,35,.2]])
  }
  if(!jade){
    // Layered crop following the skull, thinning progressively at the temples.
    const crown=(a,t,w,l=0)=>[
      (111+l)*cos(t)*sin(a),60+(specs?110+l:126+l)*sin(t),
      (135+l)*cos(t)*cos(a)-10,w
    ]
    for(let j=0;j<5;j++){
      const count=[26,22,18,14,8][j]
      for(let i=0;i<count;i++){
        const seed=i+31*j
        const a=tau*(i+j*.43+.16*sin(seed*7.13))/count
        const back=(1-cos(a))/2, turn=.28*sin(a)-.23+.12*cos(seed*11.2)
        const t=.37+.285*j+.079*sin(seed*5.6)
        const length=(specs?7:17)+j*2+6*sin(seed*2.1)
        const h=-.36+.15*sin(seed*3.5)-.24*back
        const path=[crown(a-turn,t+.15,10,-12),crown(a-.5*turn,t+.025,16,0),
          crown(a,t+h*.28,13,8),crown(a+turn*.42,t+h*.66,8,length*.75),
          crown(a+turn,t+h,.12,length)]
        if(j===0&&back>.46){
          for(let s=0;s<path.length;s++){
            path[s][1]-=26*s*back
            path[s][2]+=15*back
            path[s][0]*=.95
          }
        }
        lock(seed%6===0?light:seed%3===0?shade:hair,path,3,.9+.23*sin(seed))
      }
    }
    // A broken, asymmetric fringe tapers towards the brows.
    for(let i=-7;i<=7;i++){
      const x=i/7,d=x*x
      const point=(specs?61:39)+14*cos(i*4.2)-26*d
      const bend=15*sin(i*2.46)-14
      const path=[[86*x-bend,129-40*d,87-43*d,11],
        [96*x-bend*.6,105-31*d,119-60*d,16],
        [99*x,80-23*d,127-65*d,10],
        [99*x+bend,point,137-64*d,.2]]
      lock(i%4===2?light:hair,path,2)
    }
    return {hairBone}
  }
  // Pull the crown into a bound knot. Short wisps frame the cheek without
  // hiding the eye. The ponytail itself is attached to the animated bone.
  for(let i=0;i<26;i++){
    const a=tau*i/26,x=sin(a),z=cos(a)
    lock(i%5===0?light:i%4?hair:shade,[
      [106*x,65-71*(1-z),119*z-7,11],[112*x,95-64*(1-z),132*z-14,18],
      [94*x,143-48*(1-z),107*z-38,20],[58*x,177-21*(1-z),74*z-74,17],
      [27*x,153,28*z-130,4]
    ])
  }
  for(const s of [-1,1]){
    // Diagonal gathering as the side sections sweep into the knot.
    for(let j=0;j<12;j++){
      const d=j/11,a=.58+d*1.74, x=sin(a),z=cos(a),base=77*z-13
      const sweep=[[s*94*x,base,111*z-4,6],[s*112*x,base+24,120*z,13],
        [s*117*x,base+45,124*z-13,14],[s*(70+50*x),143-103*d,75-168*d,13],
        [s*(44+60*x),170-68*d,4-115*d,13],
        [s*(47+14*d),183-50*d,-67-68*d,9],[s*13,165-23*d,-131,1]]
      lock(j%4===0?light:j%3===1?shade:hair,sweep)
      if(j%2===0)lock(j%4?light:streak,sweep.map(([x,y,z,r])=>[x+s*r*.79,y+r*.47,z+r*.17,.14*r]),2)
    }
    lock(hair,[[20*s,168,58,11],[62*s,118,108,14],[86*s,70,98,10],[98*s,30,80,10],
      [98*s,-10,70,8],[92*s,-44,63,5],[85*s,-66,57,.3]],4)
    lock(light,[[40*s,150,84,2],[76*s,98,108,4],[95*s,46,88,3],[97*s,2,74,1.5],[90*s,-36,66,.1]],4)
    lock(hair,[[48*s,131,75,13],[84*s,84,96,18],[104*s,39,77,12],
      [106*s,-26,60,6],[98*s,-68,40,.2]],4)
    lock(shade,[[97*s,51,56,9],[112*s,22,30,7],[108*s,-30,26,4],[103*s,-70,30,.2]],4)
    lock(hair,[[24*s,150,92,9],[38*s,110,126,11],[50*s,74,133,8],[61*s,44,128,.3]],3)
    lock(light,[[10*s,148,96,5],[17*s,106,130,6],[26*s,70,136,.2]],3)
  }
  p.finish(.0015,.19,'metal')
  p.oval(gold,[0,.157,-.121],[.062,.055,.068],[],20)
  p.oval(shade,[0,.154,-.134],[.063,.054,.063],[],18)
  p.remap=null
  const tail=p.bone('High ponytail',hairBone)
  p.finish(.0016,.05,'hair')
  for(let i=0;i<17;i++){
    const a=tau*i/17,x=sin(a),z=cos(a)
    const rise=56+53*z
    const wave=16*sin(2*a)
    const path=[[23*x,6,28*z,21],[43*x,rise*.7,-78+32*z,31],
      [53*x,rise+wave,-163+26*z,33],[48*x,rise*.64-78+wave,-263+52*z,39],
      [63*x,-223+69*z,-286+57*z+wave,34],[49*x,-349+68*z,-320+36*z-wave,29],
      [81*x,-476+44*z,-390+44*z-wave,22],[71*x,-554+38*z-wave,-482+45*x,12],
      [32*x,-611+94*z+22*sin(i*4),-568+82*x+33*cos(i*3),.2]]
    lock(i%5===0?light:i%4===1?shade:hair,path,4)
    if(i%3===0)lock(i%2?streak:light,path.map(([a,b,c,r])=>[a+x*r,b+z*r*.7,c+z*r*.55,r*.16]),4)
  }
  return {hairBone,tail}
}

function torso(p,k){
  const {skin,build:w,jersey,lower,trim,jade,iron,flame,specs}=k
  const hips=p.bone('Pelvis')
  p.finish(.006,.038)
  p.profile(lower,[[-.126,.056,.075,-.019],[-.083,.177,.126,-.024],
    [-.043,.206,.151,-.019],[.016,.197,.142,-.017],[.098,.168,.121,-.009]],24,
    (q,a,h)=>{q[0]*=sqrt(w);q[3]*=.74+.113*cos(8*a+14*h)})
  const body=p.bone('Trunk')
  const rows=[[0,.185,.146,-.009],[.042,.192,.146,-.011],[.073,.17,.133,-.007],
    [.109,.187,.141,-.004],[.164,.174,.134,-.007],[.219,.191,.129,-.008],
    [.269,.202,.137,-.006],[.34,.219,.159,-.008],[.403,.236,.167,-.004],
    [.467,.24,.158,-.001],[.51,.229,.135,-.004],[.561,.221,.103,-.008],
    [.594,.16,.081,-.009],[.626,.092,.076,-.011]]
  const fabric=(a,y,offset=0)=>{
    let i=1
    while(i<rows.length-1&&rows[i][0]<y)i++
    const l=rows[i-1],r=rows[i],u=clamp((y-l[0])/(r[0]-l[0]))
    const at=i=>mix(l[i],r[i],u)
    const front=max(0,cos(a)),side=abs(sin(a))
    const gathers=clamp((.36-y)*6)
    // Diagonal pull lines from each armhole meet the tucked waistband.
    const crease=pleat(y-.195+.065*sin(a+.13),.023)+.69*pleat(y-.284-.095*sin(a-.38),.018)
      +.6*pleat(y-.148+.039*cos(a*3+.4),.016)
    const fold=((.004*sin(10*a+y*12)+.002*cos(17*a-y*23))*(.18+side*.62+gathers*.86)+
      .011*crease*(.51+side*.47)+.004*side*sin(54*y+4*a))*smooth(y/.09)
    const fit=jade?1-.2*exp(-(((y-.205)/.1)**2))-.07*(1-smooth(y/.13))-.03*smooth((y-.47)/.09):iron?1.048:1
    const chest=exp(-(((y-.408)/.081)**2))
    const mass=(jade?.046:.02)*chest*front**3*(.46+.54*smooth(side*3))
    // The loose tee hem crosses the top of the independently turning hips.
    const hem=specs ? .04*(1-smooth(y/.2)):0
    const shade=.92+.038*cos(14*a+y*19)+fold*15-.28*clamp((y-.535)*12)
      -.24*clamp((.062-y)*27)-.17*exp(-(((y-.49)/.11)**2))*side**4
    return [(at(1)*w*fit+fold+offset+hem)*sin(a),y+.008*sin(a*3)*gathers,
      at(3)+(at(2)*sqrt(w)*fit+mass+fold+offset+hem)*cos(a),
      max(.32,shade)]
  }
  p.profile(skin,[[.457,.083,.081],[.562,.112,.092],[.637,.091,.079,-.008],
    [.684,.078,.072],[.747,.081,.068]],20,(q,a,h)=>{
    const slim=jade?1-.12*smooth((h-.55)/.1):1
    q[0]*=w*slim
    q[2]*=slim
    q[3]=.92-.28*clamp((h-.655)*15)
  })
  // A continuous undershirt covers the core, with a physical collar.
  p.fill(56,45,iron||flame?0x1f1e2c:jersey,(u,v)=>fabric(tau*u,jade?mix(.086,.622,v):.622*v),true)
  if(flame||iron){
    // Both sides of the sleeveless jacket follow the same cut line.
    const gap=y=>.18+.093*sin(y*13)+.33*smooth((y-.39)/.19)
    p.fill(60,45,jersey,(u,v)=>{
      const y=.059+.56*v,a=mix(gap(y),tau-gap(y),u)
      const q=fabric(a,y,.014)
      if(abs(cos(a))<.26)q[4]=iron?(k.id>3?lower:0xad681f):0x232035
      return q
    })
    for(const s of [-1,1]){
      p.finish(.001,.13)
      const seam=Array.from({length:17},(_,i)=>{
        const h=.061+i*.0346
        const [x,y,z]=fabric(gap(h)*s,h,.021)
        return [x,y,z,iron ? .012:.014]
      })
      p.cord(iron?ink:trim,seam,8)
      p.cord(iron?gold:(k.id>3?k.rim:0xffac4b),seam.map(([x,y,z])=>[x,y,z+.01,.003]),5)
      const piping=Array.from({length:16},(_,i)=>{
        const t=i/15,a=s*(.8+1.53*t),h=.561-.165*sin(PI*t)
        const [x,y,z]=fabric(a,h,.018)
        return [x,y,z,.012]
      })
      p.cord(iron?black:trim,piping)
      if(iron){
        // Utility pouches with bevels, lids and brass fasteners.
        p.finish(.005,.057)
        for(const y of [.206,.39]){
          p.plate((k.id>3?lower:0xa06122),[s*.173,y,.139],[.079,.071,.04],[0,s*.52,0])
          p.plate(jersey,[s*.195,y+.034,.167],[.08,.034,.023],[0,s*.52,.05])
          p.plate(ink,[s*.202,y,.19],[.017,.029,.011],[0,s*.52,0])
          p.oval(gold,[s*.21,y+.005,.199],[.008,.009,.006],[],8)
        }
        p.plate((k.id>3?lower:0x322a26),[s*.216,.543,.058],[.062,.029,.105],[0,s*.18,0])
        p.plate(trim,[s*.218,.561,.058],[.036,.019,.109],[0,s*.18,.08])
      }else{
        for(let j=0;j<3;j++){
          const seam=[]
          for(let i=0;i<6;i++){
            const a=s*(1.78+i*.17),h=.231+j*.046-.073*i/5
            const [x,y,z]=fabric(a,h,.017)
            seam.push([x,y,z,.013-i*.002])
          }
          p.cord(j===2?trim:(k.id>3?lower:0xa72c17),seam)
        }
      }
    }
    if(flame&&k.gear!=='collar'){
      p.finish(.007,.037)
      // The hood is folded flat over the shoulder blades, clear of the neck.
      p.oval((k.id>3?jersey:0x322e42),[0,.5,-.162],[.158,.118,.088],[-.29,0,0],24)
      for(const s of [-1,1]){
        p.cord((k.id>3?jersey:0x4a4151),[[s*.07,.536,.12,.024],[s*.124,.598,.05,.034],
          [s*.166,.598,-.052,.042],[s*.138,.516,-.178,.042],[0,.458,-.2,.034]],12)
        p.finish(.002,.072)
        p.cord(trim,[[s*.052,.53,.138,.007],[s*.104,.622,.07,.009],
          [s*.15,.632,-.054,.009],[s*.14,.57,-.17,.008],[0,.5,-.228,.008]],8)
        p.cord(ink,[[s*.069,.561,.148,.009],[s*.092,.455,.189,.007],[s*.069,.321,.189,.007]])
        p.plate(gold,[s*.069,.313,.19],[.009,.02,.009])
      }
    }
  }else if(jade){
    // Tapered silk lapels, braided closures and a wrapped sash.
    const overlap=(h,s)=>s*(1.78*(h-.174)/.438-1.04)
    for(const s of [-1,1]){
      p.finish(.002,.072)
      const lapel=(u,v,raise=0)=>{
        const h=mix(.178,.618,v),a=overlap(h,s)+(u-.5)*(.37+.19*v)
        return fabric(a,h,(s>0?.017:.008)+.006*sin(PI*u)+raise)
      }
      p.fill(7,32,0x15203b,(u,v)=>lapel(u,v))
      for(const [u,shade,r] of [[.08,trim,.004],[.87,gold,.0026]]){
        p.cord(shade,Array.from({length:26},(_,i)=>[...lapel(u,i/25,.003).slice(0,3),r]))
      }
    }
    p.finish(.0005,.12)
    for(const h of [.422,.472,.522]){
      const a=overlap(h,1)
      for(const s of [-1,1]){
        const points=Array.from({length:11},(_,i)=>{
          const t=i*PI/5
          return [...fabric(a+s*(1-cos(t))*.128,h+.011*sin(t),.032).slice(0,3),.0055]
        })
        p.cord(white,points)
      }
      p.finish(.0005,.26,'metal')
      p.oval(gold,fabric(a,h,.039),[.013,.012,.012],[],12)
      p.finish(.0005,.12)
    }
    // A cinched obi follows the waist instead of boxing it in.
    p.finish(.004,.05)
    const obi=(u,v,raise=0)=>{
      const a=tau*u,h=mix(.104,.236,v)
      const q=fabric(a,h,.01+.005*sin(PI*v)+raise)
      q[3]=.84+.14*cos(h*103+2*a)
      return q
    }
    p.fill(48,6,black,(u,v)=>obi(u,v),true)
    p.cord(0x293856,Array.from({length:49},(_,i)=>[...obi(i/48,.42+.12*sin(tau*i/48),.002).slice(0,3),.0062]),5)
    p.finish(.001,.22,'metal')
    for(const v of [.03,.97])p.cord(gold,Array.from({length:49},(_,i)=>[...obi(i/48,v,.002).slice(0,3),.0026]),5)
    const knot=(offset)=>fabric(-.48,.17,offset).slice(0,3)
    p.plate(ink,knot(.024),[.04,.036,.014],[0,-.48,PI/4])
    p.plate(gold,knot(.034),[.028,.028,.012],[0,-.48,PI/4])
    p.plate((k.id>3?trim:0x0da39a),knot(.044),[.017,.017,.01],[0,-.48,PI/4])
  }else if(k.type==='runner'){
    p.finish(.001,.09)
    for(const s of [-1,1]){
      const panel=(v,t)=>{
        const h=.073+.448*t,a=.473+.43*sin(PI*t)+.27*t+.62*v
        return fabric(s*a,h,.006)
      }
      p.fill(8,32,lower,(u,v)=>panel(s>0?u:1-u,v))
      p.cord(trim,Array.from({length:23},(_,i)=>[...panel(0,i/22).slice(0,3),.005]))
      for(let j=0;j<3;j++){
        const points=Array.from({length:9},(_,i)=>{
          const h=.399-j*.047+i*.011,a=s*(.02+i*.1)
          return [...fabric(a,h,.012).slice(0,3),.013-.0011*i]
        })
        p.cord(j===0?trim:k.rim,points)
      }
    }
    p.profile(ink,[[.566,.163,.122],[.59,.139,.11],[.621,.116,.105],[.649,.099,.081]],28)
    p.profile(trim,[[.621,.119,.107],[.631,.114,.104]],28)
  }else{
    p.finish(.003,.042)
    p.fill(56,3,0xe5e4ec,(u,v)=>fabric(tau*u,.024*v,.005),true)
    p.fill(56,1,ink,(u,v)=>fabric(tau*u,.017+.004*v,.006),true)
    p.profile(0xe6e5ee,[[.557,.13,.118],[.592,.11,.091],[.621,.091,.08],[.614,.075,.069]],22,
      (q,a)=>{q[1]-=.026*cos(a);q[2]+=.013*cos(a)})
    p.profile(ink,[[.598,.112,.095],[.611,.099,.088],[.616,.086,.079]],32,
      (q,a)=>{q[1]-=.029*cos(a);q[2]+=.012*cos(a)})
    // Two concentric diamonds are stitched onto the left breast.
    for(const [size,color] of [[.046,ink],[.032,0x31548b],[.019,gold]]){
      p.plate(color,[-.079,.448,.141+(.046-size)*.23],[size*.71,size*.71,.005],[0,-.42,PI/4])
    }
    for(const s of [-1,1])for(const z of [-.024,.018]){
      p.cord(ink,[[s*.062,.618,z,.008],[s*.127,.605,z,.009],[s*.192,.566,z,.009]],6)
    }
  }
  if(k.gear==='scarf'||k.gear==='collar'||k.gear==='mask'){
    p.finish(.004,.042)
    for(let j=0;j<3;j++){
      const h=.548+j*.033,r=.152-.016*j
      const fold=(q,a,y)=>{
        q[1]+=.036*sin(a+j*.89)+.01*cos(a*2+j*.41)-.021*cos(a)
        q[2]+=.012*sin(4*a+13*y)
        q[3]=.68+.16*cos(5*a+17*y)-.25*clamp((h+.021-y)*48)
      }
      p.profile(j===1?trim:jersey,[[h-.01,r-.02,.114],[h,r,.13],[h+.018,r+.006,.135],
        [h+.034,r+.005,.132],[h+.043,r-.012,.124],[h+.045,r-.038,.083]],32,fold)
    }
    if(k.gear==='scarf'){
      p.cord(trim,[[0,.594,-.114,.049],[.068,.525,-.25,.051],[.159,.325,-.325,.04],[.272,.184,-.364,.027]])
    }
  }
  if(k.gear==='beads'){
    for(let i=0;i<21;i++){
      const a=tau*i/21
      p.oval(i%5===0?trim:0x421f21,[.207*sin(a),.575-.126*cos(a),.227*cos(a)],[.038,.038,.038])
    }
  }
  if(!jade&&!specs){
    p.finish(.004,.115)
    p.profile(black,[[.014,.205,.17,-.007],[.045,.21,.175,-.009],[.093,.195,.171,-.005]],24,q=>{
      q[0]*=w
      q[2]*=sqrt(w)
    })
    const belt=.17*sqrt(w)
    p.plate(iron?gold:0xbdafac,[0,.052,belt],[.061,.036,.016])
    p.plate(ink,[0,.052,belt+.012],[.04,.019,.011])
    p.plate(trim,[.018,.052,belt+.025],[.028,.006,.004])
  }
  const ribbons=[]
  if(jade||flame)for(let s=-1;s<=1;s+=2){
    ribbons.push(p.bone('Sash',hips))
    p.finish(.003,.072)
    p.profile(s===1?trim:k.id>3?jersey:jade?0x007e8e:0xb43011,[
      [-.41,.025,.006,.057],[-.324,.036,.008,.036],[-.256,.043,.006,.011],
      [-.131,.033,.005,-.014],[-.062,.036,.006],[.031,.032,.009]
    ],12,(q,a,h)=>{q[0]+=.041*sin(12*h);q[2]+=s*.051*cos(8*h)})
  }
  return {hips,body,ribbons}
}

// A pressed ridge and recessed valley either side of a tension line.
// The same profile drives both the fabric relief and its cavity shading.
function pleat(distance,width){
  const t=distance/width
  return exp(-t*t)-.66*exp(-((t+1.23)**2))
}

// Author each segment straight down the local Y axis. The limbs share
// measurements across costumes so the gloves and soles meet the same targets.
function arms(p,k,s){
  const {jade,specs,iron,skin,build:w,jersey,trim,flame}=k
  const upper=p.bone('Upper arm')
  p.finish(.005,.057)
  p.profile(skin,[
    [-.4,.007],[-.386,.047,.056,-.005],[-.354,.063,.069,-.01],
    [-.318,.061,.072,-.008],[-.281,.073,.084,-.01],[-.236,.079,.092,-.004],
    [-.203,.081,.096],[-.16,.079,.086],[-.124,.077,.091,-.003],[-.078,.096,.102,-.013],
    [-.034,.103,.112,-.004],[.005,.096,.107],[.039,.083,.09],[.07,.06,.069],
    [.088,.027,.037],[.092,.001]
  ],30,(q,a,h)=>{
    const flex=exp(-(((h+.211)/.078)**2))
    const broad=exp(-(((h+.037)/.084)**2))
    const crease=exp(-(((h+.129-.021*cos(a))/.025)**2))
    const elbow=exp(-(((h+.336)/.037)**2))
    const triceps=flex*max(0,-cos(a+.64*s))**5
    const arm=w*(jade?.92:1)
    q[0]=arm*(q[0]*(1-.06*flex*cos(2*a))+s*(.013*broad+.005*flex+.007*triceps))
    q[2]=arm*(q[2]+.019*flex*max(0,cos(a))**5-.014*triceps-.005*elbow)
    q[3]=.96+.066*sin(3*a+17*h)-.14*broad*max(0,-s*sin(a))-.19*crease-.13*elbow
    if((jade||specs)&&h>-.176)q[4]=jersey
  })
  if(specs||jade){
    const loose=jade ? .103:.095
    const sleeve=(q,a,h)=>{
      const pleats=.004*cos(8*a+12*h)+.0022*sin(11*a-26*h)
        +.006*pleat(h+.126-.026*sin(a*2),.021)
      q[0]+=pleats*sin(a)
      q[2]+=pleats*cos(a)
      q[1]+=.007*sin(a*3)+.004*cos(a)
      q[3]=.94+16*pleats-.21*max(0,-s*sin(a))-.12*clamp((-.185-h)*33)
    }
    p.finish(.006,.034)
    p.profile(jersey,[[-.198,.052,.057],[-.221,loose-.008,loose],[-.221,loose,loose+.009],[-.204,loose,loose+.008],
      [-.184,loose-.002,loose+.006],[-.167,.1,.11],[-.147,.097,.104],[-.127,.096,.106],
      [-.111,.098,.107],[-.097,.099,.11],[-.084,.101,.115],[-.062,.102,.114],[-.036,.103,.12],
      [-.008,.103,.114],[.018,.096,.108],[.048,.082,.091],[.073,.059,.066],[.091,.01]],32,sleeve)
    if(jade){
      p.finish(.001,.094)
      p.profile(black,[[-.222,.106,.115],[-.199,.106,.114],[-.177,.102,.11]],32,sleeve)
      p.profile(trim,[[-.222,.108,.117],[-.211,.108,.117]],32,sleeve)
      p.finish(.001,.29,'metal')
      p.profile(gold,[[-.189,.106,.114],[-.184,.105,.113]],32,sleeve)
    }else{
      p.finish(.0006,.031)
      p.profile(ink,[[-.216,.096,.106],[-.209,.096,.106]],32,sleeve)
      for(const a of [.35,.714]){
        const rows=[[.084,.041],[.07,.067],[.049,.087],[.027,.104],[.003,.111],
          [-.032,.117],[-.069,.112],[-.103,.109],[-.142,.103],[-.165,.109],[-.191,.102],[-.211,.101]]
        p.cord(ink,rows.map(([y,r])=>{
          const q=[s*r*.925*sin(a),y,r*cos(a),1]
          sleeve(q,a*s,y)
          return [q[0],q[1],q[2],.0095]
        }),8)
      }
    }
  }else{
    p.finish(.002,.074)
    const fit=q=>{q[0]=w*(q[0]+.006*s);q[2]*=w}
    p.profile(black,[[-.214,.082,.107],[-.21,.092,.122],[-.194,.092,.12],
      [-.169,.091,.115],[-.138,.086,.108],[-.134,.076,.092]],28,fit)
    for(const [h,d] of [[-.206,.125],[-.161,.116]]){
      p.profile(trim,[[h,.094,d],[h+.01,.094,d-.001]],28,fit)
    }
  }
  if(k.gear==='pauldrons'||k.gear==='fins'){
    p.oval(ink,[0,-.007,0],[.159,.137,.144])
    p.profile(jersey,[[-.085,.158,.161],[.011,.177,.169],[.112,.122,.137],[.138,.061,.069]],12)
    p.profile(trim,[[-.081,.162,.167],[-.043,.169,.171]],12)
    if(k.gear==='fins')p.cord(k.rim,[[s*.089,.06,0,.06],[s*.121,.161,0,.037],[s*.155,.248,-.026,.002]])
  }
  const fore=p.bone('Forearm')
  p.finish(.005,.047)
  p.profile(skin,[[-.337,.022,.023],[-.324,.039,.038],[-.3,.045,.041],[-.275,.047,.041],
    [-.256,.046,.042],[-.206,.052,.049],[-.15,.061,.058],[-.121,.068,.064],[-.105,.071,.068],
    [-.063,.075,.072],[-.028,.071,.067],[.015,.061,.062],[.042,.044,.043],[.057,.027],[.063,.001]],26,
    (q,a,h)=>{
      const elbow=exp(-(((h+.007)/.052)**2))
      const flex=exp(-(((h+.102)/.082)**2))
      const tendon=cos(4*a+3*s*h)
      q[0]=w*(q[0]*(1+.038*tendon)+s*.006*flex)
      q[2]=w*(q[2]+.009*flex*max(0,cos(a))**4-.008*elbow)
      q[3]=.945+.064*tendon-.16*elbow-.19*clamp((-.271-h)*18)
    })
  if(iron){
    p.finish(.007,.25)
    p.profile(0x242532,[[-.321,.096,.093],[-.304,.121],[-.23,.119],[-.171,.128],[-.108,.132],[-.077,.122],[-.052,.081]],10)
    for(const h of [-.302,-.115])
      p.profile(gold,[[h,.124],[h+.014,.135],[h+.031,.133],[h+.038,.127]],10)
    for(let j=0;j<6;j++){
      const a=tau*j/6
      p.plate(0x43435a,[.123*sin(a),-.188,.123*cos(a)],[.053,.079,.018],[.04,a,0])
      p.plate(black,[.14*sin(a),-.169,.14*cos(a)],[.03,.04,.005],[.04,a,0])
      for(let i=0;i<3;i++)p.plate(trim,[.147*sin(a),-.192+i*.021,.147*cos(a)],[.024,.005,.004],[0,a,0])
    }
  }else if(jade){
    p.finish(.002,.035)
    p.profile(0xaba5b5,[[-.32,.045],[-.236,.05],[-.156,.061],[-.098,.069],[-.068,.065]],24)
    for(let i=0;i<9;i++){
      const h=-.319+.0255*i,r=.046+.00344*i
      p.profile(i===1?trim:white,[[h,r-.001],[h+.005,r+.003],[h+.029,r+.006],[h+.032,r+.003]],24,(q,a,y,j)=>{
        q[1]+=(i%3===1 ? .017:-.016)*sin(a+i*.47)
        q[3]=[.48,.76,.86,.61][j]+.09*sin(a*3+i*.7)
      })
    }
    p.finish(.001,.108)
    p.profile(ink,[[-.101,.079],[-.068,.078],[-.066,.071]],24)
    p.profile(trim,[[-.083,.08],[-.077,.08]],24)
  }else if(flame){
    p.finish(.005,.115)
    p.profile((k.id>3?jersey:0xd43611),[[-.32,.067],[-.304,.085],[-.249,.091],[-.191,.093],
      [-.124,.101],[-.086,.097],[-.067,.071]],14)
    p.profile(ink,[[-.247,.094],[-.193,.099],[-.124,.107]],14)
    for(let j=0;j<5;j++){
      const a=tau*j/5
      p.plate(trim,[.097*sin(a),-.185,.097*cos(a)],[.047,.053,.013],[0,a,.178])
    }
    p.profile((k.id>3?k.rim:0xffb03b),[[-.124,.105],[-.101,.106]],16)
    p.profile(ink,[[-.301,.089],[-.265,.094]],16)
  }
  if(k.type==='runner'){
    p.profile(ink,[[-.312,.066],[-.236,.068],[-.141,.085],[-.107,.078]],12)
    for(let j=0;j<3;j++)p.profile(trim,[[-.297+j*.046,.07+j*.007],[-.277+j*.046,.073+j*.007]],12)
  }
  const hand=p.bone('Fist')
  const glove=k.type==='runner'?trim:iron?0x262631:flame?trim:jade?white:skin
  const scale=iron?1.38:flame?1.18:jade?.92:specs?.94:1
  const gloss=iron?.213:flame?.106:.046
  // The signed X axis runs from forefinger to little finger. Shape the
  // heel of the hand and curl each finger under the first row of knuckles.
  p.finish(.003,gloss)
  p.profile(glove,[[-.13,.044,.027,-.011],[-.111,.062,.038,-.005],[-.089,.064,.042],
    [-.057,.059,.047,.002],[-.032,.053,.042],[-.013,.046,.038],[.012,.04,.037],[.023,.021,.02]],24,
    (q,a,y)=>{
      q[0]*=scale;q[1]*=scale;q[2]*=scale
      q[3]=.9+.057*sin(3*a)-.19*clamp((-.086-y)*20)
    })
  const digit=(color,path,ao=1)=>p.cord(color,path.map(([x,y,z,r])=>[s*x*scale,y*scale,z*scale,r*scale]),12,ao)
  const palm=iron?black:flame?(k.id>3?jersey:0x981d10):jade?0xe1d7cb:specs?skin:ink
  p.finish(.0015,gloss)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.031
    const len=[.131,.134,.126,.113][i],r=[.018,.018,.0168,.0156][i]
    digit(iron?gold:glove,[[x*.55,-.043,-.028,.006],[x*.87,-.083,-.034,r*.78],
      [x,-len+.016,-.032,r],[x,-len+.005,-.028,r*1.09],[x,-len,-.018,r*1.07],
      [x,-len-.001,.003,r],[x,-len+.002,.022,r*.92]])
    digit(palm,[[x,-len-.001,.009,r*.97],[x,-len+.003,.027,r],
      [x,-len+.01,.038,r*.97],[x*.966,-len+.022,.043,r*.92],
      [x*.912,-len+.039,.034,r*.84],[x*.9,-len+.048,.023,.003]],.72)
  }
  digit(glove,[[-.03,-.018,.014,.014],[-.046,-.041,.029,.022],[-.055,-.06,.043,.024],
    [-.045,-.077,.057,.021],[-.029,-.087,.062,.019],[-.011,-.091,.063,.017],
    [.003,-.089,.06,.012],[.009,-.087,.057,.002]])
  if(specs){
    p.oval(0xe5ac8b,[-s*.007,-.084,.073],[.012,.009,.003],[0,.12,-s*.18],12)
  }
  if(flame||iron){
    p.finish(.003,.19)
    p.plate(ink,[0,-.068,-.054*scale],[.052,.042,.011],[0,0,.136])
    p.plate(gold,[0,-.069,-.065*scale],[.029,.028,.008],[0,0,.865])
  }
  return {s,upper,fore,hand}
}

function legs(p,k,s){
  const {lower,boot,trim,build,jade,iron,flame,specs}=k
  const w=sqrt(build)*(jade ? .927:iron?1.066:flame?1.096:1)
  const thigh=p.bone('Thigh')
  p.finish(.004,jade?.068:.042)
  const shape=(q,a,h)=>{
    const seam=s*sin(a)
    const bag=jade ? .003:specs?.008:.011
    // Trouser creases are concentrated near joints and the boot cuff,
    // keeping the rest of the silhouette clean through a full kick.
    const folds=bag*(.41*sin(7*a+7*h)+.19*sin(12*a-19*h)
      +.91*pleat(h+.386+.03*cos(a*2),.021)
      +.76*pleat(h+.346+.026*sin(a*2),.017)
      +.93*pleat(h+.073-.024*cos(a),.022)
      +.72*pleat(h+.12+.041*sin(a),.022))
    const inner=max(0,-seam)
    q[0]=(q[0]+folds*sin(a))*w
    q[2]=(q[2]+folds*cos(a))*w
    q[3]*=.91+.048*cos(7*a)+folds*19-.28*inner**3*clamp((h+.28)*4)
    if(seam>.956)q[4]=iron?0x29302a:jade?0x294457:specs?0x384871:0x241d36
  }
  const trousers=(rows,top)=>{
    const sample=(a,h)=>{
      let i=1
      while(i<rows.length-1&&rows[i][0]<h)i++
      const l=rows[i-1],r=rows[i],u=clamp((h-l[0])/(r[0]-l[0]))
      const q=[mix(l[1],r[1],u)*sin(a),h,mix(l[2],r[2],u)*cos(a)+mix(l[3]||0,r[3]||0,u),1,lower]
      shape(q,a,h)
      q[3]*=1-.26*clamp((h+.08)*10)-.21*clamp((-.402-h)*14)
      return q
    }
    p.fill(32,36,lower,(u,v)=>sample(u*tau,mix(rows[0][0],rows.at(-1)[0],v)),true)
    if(jade||specs){
      p.finish(.0005,.066)
      for(const offset of [0,.18]){
        const seam=Array.from({length:28},(_,i)=>{
          const t=i/27,h=top?mix(-.47,-.045,t):mix(specs?-.409:-.231,-.014,t)
          const a=s*(1.26-offset+.14*sin(t*PI))
          const [x,y,z]=sample(a,h)
          return [x+.001*sin(a),y,z+.001*cos(a),offset?.0024:.0058]
        })
        p.cord(jade?(offset?gold:trim):(offset?0x5482c1:0xb7c2db),seam)
      }
    }
  }
  trousers([[-.539,.007,.011],[-.524,.05,.056],[-.509,.067,.071],[-.473,.082,.091,.011],
    [-.426,.085,.093,.007],[-.388,.091,.103,.004],[-.346,.098,.119],[-.292,.107,.125,.001],
    [-.237,.112,.13,.004],[-.182,.118,.138],[-.115,.123,.143,-.01],[-.062,.121,.144,-.014],
    [.016,.109,.127,-.017],[.06,.078,.086],[.074,.005,.005]],true)
  if(iron){
    p.finish(.004,.051)
    p.profile(0x242427,[[-.337,.113,.124],[-.285,.116,.138]],18,shape)
    p.plate(0x535b47,[s*.116,-.219,.009],[.049,.113,.099],[0,.04*s,.03])
    p.plate(0x353b2d,[s*.151,-.169,.01],[.026,.043,.106])
    p.plate(0x24242b,[s*.171,-.201,.017],[.011,.041,.022])
    p.oval(trim,[s*.183,-.2,.017],[.005,.013,.013])
    p.plate(0x342d2b,[0,-.444,.095],[.087,.09,.041])
    p.plate(0x544b47,[0,-.452,.132],[.057,.066,.016])
    for(const j of [-1,1]){
      p.plate(0x2c282a,[0,-.452+j*.034,.148],[.044,.007,.004],[0,0,.12])
      p.oval(gold,[j*.069,-.455,.131],[.006,.006,.005],[],8)
    }
  }
  if(flame){
    p.profile(ink,[[-.395,.106,.125],[-.352,.105,.122]],18,shape)
    p.profile(trim,[[-.372,.108,.131],[-.358,.108,.132]],18,shape)
    p.plate(0x24222c,[0,-.465,.092],[.073,.068,.024])
    p.plate(0x403746,[0,-.465,.115],[.049,.046,.008],[0,0,PI/4])
    p.plate(trim,[0,-.465,.124],[.029,.005,.003],[0,0,-.61])
  }
  const shin=p.bone('Shin')
  p.finish(.004,jade?.066:.034)
  trousers([[-.47,.041,.039],[-.424,.057,.062],[-.377,.061,.067],[-.346,.063,.062],
    [-.298,.065,.068,-.003],[-.241,.073,.079,-.014],[-.183,.082,.091,-.017],
    [-.131,.086,.097,-.019],[-.073,.076,.082,-.012],[-.041,.074,.081],
    [.01,.078,.084,.006],[.049,.054,.059],[.064,.005,.005]],false)
  if(!specs){
    const high=jade?-.241:iron?-.205:-.298
    p.finish(.005,.104)
    const shaft=q=>{q[0]*=w;q[2]*=w}
    p.profile(boot,[[-.448,.066,.079],[-.352,.073,.081],[high-.044,.078,.088,-.006],
      [high,.085,.099,-.012],[high+.026,.079,.095,-.009],[high+.031,.062,.073,-.01]],24,shaft)
    p.profile(ink,[[high-.043,.082,.097,-.01],[high+.009,.089,.104,-.01]],24,shaft)
    p.profile(iron?0x181622:trim,[[high-.033,.087,.102,-.01],[high-.01,.091,.107,-.011]],24,shaft)
    p.profile(gold,[[high-.006,.091,.107,-.011],[high,.091,.107,-.011]],24,shaft)
  }
  const shoe=p.bone('Sole')
  p.finish(.005,.076)
  const sole=iron?0x19171d:jade?ink:0xd6d8e0
  const leather=specs?0xd6dceb:iron?0x292831:jade?0x112342:ink
  const shapeShoe=(q,a)=>{
    const toe=max(0,cos(a))
    q[0]*=w*(.972+.137*cos(a)-.049*cos(a)**2-.12*exp(-(((q[2]-.028)/.046)**2)))
    q[1]+=.022*toe**5
    q[3]=.94-.18*clamp((q[1]-.033)*13)-.2*clamp((-.028-q[1])*18)
  }
  p.profile(ink,[[-.108,.019,.041,.066],[-.108,.073,.169,.066],[-.101,.08,.176,.065],[-.093,.081,.178,.065]],36,shapeShoe)
  p.profile(sole,[[-.094,.081,.178,.065],[-.087,.082,.179,.065],[-.066,.083,.181,.065],[-.058,.079,.177,.065]],36,shapeShoe)
  p.profile(specs?0x224b96:trim,[[-.078,.083,.181,.065],[-.073,.083,.181,.065]],36,shapeShoe)
  p.profile(boot,[[-.062,.079,.177,.065],[-.036,.079,.176,.063],[-.02,.078,.165,.06],[-.007,.075,.15,.048],
    [.009,.073,.134,.034],[.04,.07,.112,.009],[.078,.071,.084,-.008],[.086,.049,.061,-.009]],36,shapeShoe)
  p.profile(leather,[[.04,.074,.099,-.008],[.078,.081,.098,-.01],[.086,.079,.093,-.009],[.094,.044,.061,-.005]],24,shapeShoe)
  // Reinforced toe, tongue, heel counter and crossed laces.
  p.finish(.001,.075)
  p.fill(18,4,leather,(u,v)=>{
    const a=mix(-.89,.89,u),z=.065+(.182-.003*v)*cos(a)
    const q=[.083*sin(a),-.06+.03*v+.008*v*cos(a*2),z,1]
    shapeShoe(q,a)
    return q
  })
  p.plate(boot,[0,.044,.12],[.04*w,.079,.014],[-.76,0,0],.68)
  p.plate(leather,[0,.006,-.087],[.058*w,.062,.024],[.08,0,0],.58)
  p.plate(iron?gold:specs?0x25498a:trim,[0,.077,-.098],[.018*w,.032,.009])
  p.finish(.001,.094)
  for(let i=0;i<5;i++){
    const y=.081-.017*i,z=.089+.016*i
    for(const j of [-1,1]){
      const x=j*.037*w
      p.oval(ink,[x,y,z],[.009,.007,.008],[],8)
      p.cord(iron?0x97948a:specs?0x7081a2:white,[[x,y,z,.004],[0,y+.01,z+.028,.004],[-x,y-.011,z+.011,.004]],6)
    }
  }
  for(const j of [-1,1]){
    p.cord(iron?black:specs?0x25498a:white,[[j*.058*w,.034,-.061,.009],
      [j*.067*w,.004,-.026,.014],[j*.072*w,-.026,.018,.016],[j*.078*w,-.034,.07,.012],[j*.08*w,-.03,.139,.003]])
    p.cord(iron?gold:specs?0x5980ab:trim,[[j*.064*w,.046,-.036,.006],
      [j*.071*w,.015,.006,.007],[j*.077*w,-.019,.062,.004]])
    if(specs){
      p.oval(0x284571,[j*.075*w,.041,-.009],[.008,.023,.024],[],14)
      p.oval(white,[j*.079*w,.041,-.009],[.007,.016,.017],[],14)
      p.plate(0x335b9a,[j*.085*w,.041,-.009],[.003,.007,.007],[PI*.25,0,0])
    }
    if(iron)p.plate(gold,[j*.081*w,.026,.037],[.009,.011,.019])
  }
  return {thigh,shin,shoe}
}

function makeActor(root,id,lighting){
  const {look,type,height,focus,walk}=roster[id]
  const k={...look,id,type,focus,walk,flame:type==='striker',jade:type==='dancer',iron:type==='titan',specs:id===3}
  const p=new Surface(k)
  const core=torso(p,k)
  const face=headModel(p,k,core.body)
  const sides=[-1,1].map(s=>({...arms(p,k,s),...legs(p,k,s),anchor:vec()}))
  const mesh=p.mesh(root,fighterSurface(lighting),'Fighter '+id)
  face.head.position.set(0,k.jade?.77:.774,.02)
  face.head.scale.setScalar(k.specs?1.098:k.iron?1.055:1)
  face.eyes.position.set(0,0,0)
  face.mouth.position.set(0,face.mouthHeight,.118)
  if(face.tail)face.tail.position.set(0,.15,-.153)
  const targets={fist:vec(),foot:vec(),body:vec(),face:vec(),front:vec(),back:vec()}
  return {
    ...core,...face,k,sides,mesh,targets,
    scale:height/1.92,cycle:0,walk:0,low:0,land:0,swing:0,hair:0,t:0,
    dispose(){
      mesh.removeFromParent()
      mesh.skeleton.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.getObjectByName('Ink contour').material.dispose()
    }
  }
}

const down=vec(0,-1,0),axis=vec(),joint=vec(),segment=vec()
function aim(bone,from,to,length=0) {
  bone.position.copy(from)
  segment.subVectors(to,from)
  if(length)bone.scale.y=segment.length()/length
  bone.quaternion.setFromUnitVectors(down,segment.normalize())
}
function solve(first,second,origin,target,pole,u,v){
  axis.subVectors(target,origin)
  const reach=clamp(axis.length(),abs(u-v)+.012,u+v+.018)
  axis.normalize()
  target.copy(origin).addScaledVector(axis,reach)
  const along=(reach*reach+u*u-v*v)/(2*reach)
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  joint.copy(origin).addScaledVector(axis,along).addScaledVector(pole,sqrt(max(0,u*u-along*along)))
  aim(first,origin,joint,u)
  aim(second,joint,target,v)
}

// X follows the attack line and +Z points towards the audience. Mirror the
// whole pose for player two so the leading glove never obscures the face.
const hip=vec(),ankle=vec(),pole=vec(),shoulder=vec(),wrist=vec(),target=vec()
const headOrientation=new T.Quaternion(),euler=new T.Euler()
const restingTail=new T.Quaternion().setFromEuler(new T.Euler(.46,.56,0,'YXZ'))
const restingSashes=[vec(.46,-.1,-.88),vec(.83,-.1,-.54)]
  .map(direction=>new T.Quaternion().setFromUnitVectors(down,direction.normalize()))
const ease=(a,b,t)=>smooth((t-a)/(b-a))
const damp=(a,b,s,dt)=>mix(a,b,1-exp(-s*dt))
function pose(actor,p,index,g,t,dt,light){
  const {mesh,k,sides,scale,head,hips,body,eyes,mouth,hairBone,tail,ribbons}=actor
  const {specs,flame,jade,iron}=k
  const {action:a,anim:u,x,y,facing}=p
  const kick=a==='kick',punch=a==='punch',superMove=a==='super'
  const ranged=superMove||a==='special'
  const air=clamp(y*5),guard=a==='block'
  const walking=a==='walk'
  const startup=p.duration?p.startup/p.duration:0
  const hitFrame=startup>0?startup:punch ? .25:kick ? .345:superMove ? .413:.333
  const attack=punch||kick||ranged
  const extend=attack?ease(hitFrame*(punch ? .14:kick ? .42:.64),hitFrame,u):0
  const release=attack?1-ease(hitFrame+(punch ? .14:kick ? .16:.096),.94,u):0
  const hit=extend*release
  // Follow-through: the torso keeps travelling past the contact frame, then
  // settles with a damped overshoot. Pure functions of the move clock, so a
  // paused frame (dt=0) poses identically.
  const after=attack?clamp((u-hitFrame)/max(.05,1-hitFrame)):0
  const follow=attack&&u>hitFrame?sin(PI*min(1,after*2.4))*exp(-2.6*after):0
  const snap=a==='hit'?sin(PI*clamp(u/.32))*(1-u):0
  const wind=attack?ease(0,hitFrame*.57,u)*(1-extend):0
  const kickPose=kick?hit:0
  const longArm=ranged?hit:0
  const straight=punch?hit:0
  const fall=a==='ko'?ease(.04,.63,u):0
  const downed=a==='ko'?ease(.31,.59,u):0
  const bounce=a==='ko' ? .089*sin(PI*clamp((u-.58)/.27)):0
  const win=a==='win'?ease(.09,.73,u):0
  const damaged=a==='hit'?(1-ease(.2,.94,u))*(.82+.18*sin(PI*min(1,u*4))):0
  const rush=a==='dash'?sin(PI*u)**.58:0
  const block=guard?1:0
  const sign=p.vx*facing<0?-1:1
  const fresh=actor.lastX==null||abs(x-actor.lastX)>1.28||actor.facing!==facing
  if(fresh){
    actor.walk=walking?1:0
    actor.low=p.crouch?1:0
    actor.land=actor.hair=actor.swing=0
  }
  if(!fresh&&actor.up&&y===0)actor.land=.18
  actor.up=y>.02
  actor.lastX=x
  actor.facing=facing
  actor.land=max(0,actor.land-dt)
  actor.walk=damp(actor.walk,walking?1:0,23,dt)
  actor.low=damp(actor.low,p.crouch?1:0,29,dt)
  const low=attack||damaged?Number(p.crouch):actor.low
  const walk=attack||damaged?0:actor.walk
  const land=attack?0:sin(PI*actor.land/.18)
  const now=g.hitstop?actor.t:t
  actor.t=now
  const other=g.players[1-index]
  const closeGuard=(1-ease(.67,1.24,abs(x-other.x)))*(1-hit)*(1-air)*(1-fall)
  const beat=now*(k.id>3?k.walk*1.92:specs?7.8:iron?4.8:6.25)+index*1.87
  const breath=sin(beat),sway=sin(beat*.5+.73)
  actor.cycle=(actor.cycle+sign*dt*tau*(.75+abs(p.vx)*.38))%tau
  const cycle=actor.cycle
  const moving=walk*sin(cycle)
  const scatter=specs ? .046*sin(16*now):0
  const baseline=iron ? .83:jade ? .817:specs ? .877:.846
  let height=baseline+breath*.021+.033*abs(moving)-.089*land
  height-=.35*low+.096*wind+.125*rush+.057*block+.049*damaged
  height+=.049*kickPose+.031*win+.084*air
  height=mix(height,(iron ? .25:.207)+bounce,downed)
  let weight=.026*sway+.021*moving+.094*straight+.149*kickPose+.168*longArm
  weight+=.168*sign*rush-.117*wind-.084*block-.085*damaged-.056*low
  weight=mix(weight-.058*closeGuard,-.096,fall)
  mesh.position.set(x,y,index?-.037:.037)
  mesh.scale.set(facing*scale,scale,scale)
  hips.position.set(weight,height,0)
  hips.rotation.set(.041,.73+.085*moving-.29*kickPose,-.051-.12*kickPose+.82*fall,'ZYX')
  body.position.copy(hips.position)
  const turn=(iron ? .83:jade ? .55:specs ? .97:.726)+.051*sway-.083*moving
    -.53*straight-.22*kickPose+.28*wind+.58*longArm+.19*block-.37*win-.15*follow*(punch?1:.5)
  let lean=.17+.033*breath+.11*walk*sign+.406*rush*sign+.53*low+.072*straight
    -.317*kickPose+.23*longArm-.141*wind-.173*block-.532*damaged-.22*win+.07*follow-.12*snap
  lean=mix(lean,-1.44+.11*win,fall)
  body.rotation.set(.047+.082*damaged+.063*low,turn,-lean,'ZYX')
  // Head counter-rotates through a shoulder turn to keep the eyes on target.
  const heightGap=roster[other.id].height+other.y-(other.crouch?.35:0)-roster[k.id].height-y
  const gaze=clamp(-heightGap/Math.max(1.45,abs(x-other.x)),-.19,.22)
  const lift=.036+gaze-.24*low-.31*damaged-.112*win+.131*wind+.033*sway-.2*snap+.05*follow
  const angle=1.037+.08*straight-.12*damaged-.387*win+.023*breath+.12*snap
  headOrientation.setFromEuler(euler.set(lift,angle,-.043+.108*moving+.119*wind+1.317*fall,'ZYX'))
  head.quaternion.copy(body.quaternion).invert().multiply(headOrientation)
  const blink=clamp(1-abs((now+index*.83)%3.71-.084)/.061)
  eyes.scale.y=1-.84*max(blink,damaged,fall)
  mouth.scale.y=1+2.55*hit+.74*wind+2.27*damaged+.93*win
  mouth.position.y=actor.mouthHeight-.01*hit
  if(hairBone){
    actor.hair=damp(actor.hair,.153*sign*rush+.135*hit-.14*damaged+.017*p.vy,14,dt)
    hairBone.rotation.x=actor.hair
    if(tail){
      actor.swing=damp(actor.swing,clamp(p.vx*facing*.12+p.vy*.069+.49*hit+.19*wind,-.51,.9),8,dt)
      tail.rotation.set(.33+actor.swing+.083*breath+.378*low,.31+.104*sin(beat*.68),.103*sway)
      if(fall){
        const rest=headOrientation.copy(body.quaternion).multiply(head.quaternion)
          .multiply(hairBone.quaternion).invert().multiply(restingTail)
        tail.quaternion.slerp(rest,fall)
      }
    }
  }
  ribbons.forEach((bone,j)=>{
    bone.position.set(-.128,.074+j*.012,-.065)
    bone.rotation.set(.66+.27*sin(beat*.55+j)+.48*hit+.57*air,.34-.238*j,-.43-j*.34-.067*p.vx*facing+.121*breath)
    if(fall)bone.quaternion.slerp(headOrientation.copy(hips.quaternion).invert().multiply(restingSashes[j]),fall)
  })

  for(const l of sides){
    const {s,upper,fore,hand,thigh,shin,shoe}=l
    const lead=s>0
    hip.set(s*.101*sqrt(k.build),0,0).applyQuaternion(hips.quaternion).add(hips.position)
    const travel=sin(cycle+(lead?PI:0))
    const liftStep=max(0,sign*cos(cycle+(lead?PI:0)))**1.74*walk
    let spread=iron ? .378:jade ? .418:specs ? .292:.365
    spread+=.068*wind+.124*low+.102*rush
    let yaw=lead?1.47:-.47
    let tip=.344*liftStep
    ankle.set(s*spread+walk*.201*travel,.109+.167*liftStep,-s*.149)
    if(lead)ankle.x-=closeGuard*(specs?.075:.109)
    if(rush)ankle.x+=sign*.041
    if(low)ankle.x-=.112*low
    if(air){
      const tuck=lead ? .486:.354
      ankle.lerp(target.set(lead ? .444:-.274,tuck+s*.031*sin(beat),-s*.135),air)
      tip+=air*(lead ? .22:.883)
      yaw=mix(yaw,lead?1.47:.97,air)
    }
    if(kick){
      if(lead){
        // Fold the knee before extension. Kick height follows the hitbox,
        // including low attacks and angled aerial kicks.
        const chamber=ease(.02,hitFrame*.64,u)*(1-ease(hitFrame+.15,.87,u))
        ankle.lerp(target.set(.224,.614-.243*low,-.119),chamber)
        const kickY=y>.005 ? .693:p.crouch ? .55:1.10
        ankle.lerp(target.set(1.073,kickY-.021,.001),hit)
        tip=mix(tip,-.25,hit)
        yaw=mix(yaw,PI/2,hit)
      }else{
        ankle.x+=.147*hit
        yaw-=.453*hit
      }
    }
    if(a==='ko'){
      ankle.lerp(target.set(lead ? .77:.554,.147+s*.005,-s*.156),downed)
      yaw=mix(yaw,PI/2,fall)
      tip=mix(tip,-1.13,fall)
    }
    if(win)ankle.x*=1-.32*win
    const support=walking&&walk>.4&&liftStep===0
    if(l.planted&&support&&!fresh){
      const planted=(l.anchor.x-x)*facing/scale
      if(abs(planted-ankle.x)<.17)ankle.x=planted
    }
    l.planted=support
    l.anchor.x=x+ankle.x*facing*scale
    const dy=hip.y-ankle.y
    if(hip.distanceTo(ankle)>.932) {
      const reach=sqrt(max(0,.932**2-dy*dy)/max(.001,(hip.x-ankle.x)**2+(hip.z-ankle.z)**2))
      ankle.x=mix(hip.x,ankle.x,reach)
      ankle.z=mix(hip.z,ankle.z,reach)
    }
    solve(thigh,shin,hip,ankle,pole.set(lead ? .98:.25,.17,lead?-.24:.92),.47,.446)
    shoe.position.copy(ankle)
    shoe.rotation.set(tip,yaw,.088*air*s,'YXZ')

    // Clavicle: the striking shoulder lifts and protracts into the blow and
    // pulls back in the wind-up; the guard shrugs and a hit hunches both.
    const reach=(lead?straight+.55*longArm:.4*longArm)+.35*(lead?follow:0)
    shoulder.set(s*.232*k.build*(1-.05*reach),.518+.024*reach+.016*block+.022*damaged-.01*wind,
      .045*reach-.028*wind*(lead?1:.4)+.014*block).applyQuaternion(body.quaternion).add(body.position)
    // Each fighter has a different idle silhouette and rhythm. The visible
    // hand stays below the chin, the leading hand projects into open space.
    const bob=.025*sin(beat+.37*s)+scatter
    if(lead){
      wrist.set(iron ? .51:jade ? .616:specs ? .473:.55,height+(iron ? .43:jade ? .405:.521)+bob,-.117)
    }else{
      wrist.set(iron ? .133:jade ? .151:specs ? .184:.181,height+(iron ? .296:jade ? .287:.393)-bob,.296)
    }
    // Keep the guard out of the opponent's face until a strike starts.
    const crowd=closeGuard
    if(lead){
      wrist.x-=crowd*(jade?.147:specs?.011:.094)
      wrist.y+=crowd*(specs?-.033:.036)
    }
    if(k.focus==='punch')wrist.y+=.078
    if(k.focus==='kick')wrist.x+=s*.063
    if(k.focus==='dash')wrist.y-=s*.085
    if(k.focus==='special')wrist.x-=.092
    wrist.x+=weight+.089*moving*s
    wrist.y-=.173*low+.071*abs(moving)
    if(damaged)wrist.lerp(target.set(lead ? .433:-.487,height+.205+s*.077,-s*.28),damaged)
    if(guard)wrist.set(.285+.033*s,height+.59+.08*s-.183*low,-s*.151)
    if(rush)wrist.lerp(target.set(lead ? .46:-.512,height+.264,-s*.188),rush)
    if(air)wrist.lerp(target.set(lead ? .532:-.312,height+.439+.248*s,-s*.226),air)
    if(punch){
      if(lead){
        wrist.x-=.129*wind
        const targetY=y>.005 ? .896:p.crouch ? .64:1.28
        wrist.lerp(target.set(iron ? .786:.827,targetY,-.026),hit)
      }else wrist.lerp(target.set(-.022,height+.343,.246),hit)
    }
    if(kick){
      wrist.lerp(target.set(lead ? .385:-.634,height+.31+.102*s,-s*.206),hit)
    }
    if(ranged){
      wrist.lerp(target.set(-.262,height+.211+.132*s,.16-.122*s),wind)
      wrist.lerp(target.set((superMove ? .761:.712)+.03*s,(superMove?1.08:1.05)+s*.064,-s*.108),hit)
    }
    if(win){
      const fist=specs?target.set(.174,height+.762,.107):target.set(.273,height+1.068,-.114)
      if(lead)wrist.lerp(fist,win)
      else wrist.lerp(target.set(-.087,height+.138,.237),win)
    }
    if(fall)wrist.lerp(target.set(lead?-.136:-.754,iron ? .15:.121,lead?-.347:.377),fall)
    pole.set(-.44,-1,-s*.58)
    if(fall)pole.lerp(target.set(-.76,.09,-s),fall)
    solve(upper,fore,shoulder,wrist,pole,.355,.306)
    hand.position.copy(wrist)
    hand.quaternion.copy(fore.quaternion)
    hand.rotateY(s*(.722-.411*straight))
    if(fall)hand.quaternion.slerp(headOrientation.setFromEuler(euler.set(0,0,s*PI/2)),fall)
    if(lead&&closeGuard){
      const upGuard=headOrientation.setFromUnitVectors(down,target.set(.17,.96,.16).normalize())
      hand.quaternion.slerp(upGuard,closeGuard*.55)
    }
    if((punch&&lead)||ranged){
      headOrientation.setFromUnitVectors(down,target.set(1,0,0))
      hand.quaternion.slerp(headOrientation,hit)
    }
  }
  const uni=mesh.material.uniforms
  uni.flash.value=a==='hit' ? .57*(1-smooth(u/.27)):a==='block'&&p.stun ? .27*(1-smooth(u/.31)):0
  uni.spark.value.set(a==='block'?0x74e2ff:0xffe2bb)
  if(light){
    uni.source.value.copy(light.position)
    uni.burst.value.copy(light.color).multiplyScalar(min(10,light.intensity))
  }
  mesh.updateMatrixWorld(true)
  const out=actor.targets,lead=sides[1]
  out.front.set(0,-.093,.065).applyMatrix4(lead.shoe.matrixWorld)
  out.back.set(0,-.093,.065).applyMatrix4(sides[0].shoe.matrixWorld)
  out.fist.set(0,iron?-.197:-.147,0).applyMatrix4(lead.hand.matrixWorld)
  out.foot.set(0,-.037,.228).applyMatrix4(lead.shoe.matrixWorld)
  out.face.set(0,0,.119).applyMatrix4(head.matrixWorld)
  out.body.set(0,.318,.033).applyMatrix4(body.matrixWorld)
}

// Charging fists and live projectiles light both fighters in their colour.
// Module scratch state keeps this per-frame pass free of closures.
const charges=roster.map(f=>new T.Color(f.palette[1]))
let lit=null,brightest=0
function consider(chest,x,y,z,id,power){
  const weight=power/(.5+(x-chest.x)**2+(y-chest.y)**2+(z-chest.z)**2)
  if(weight<=brightest)return
  brightest=weight
  lit.glowSource.value.set(x,y,z+.12)
  lit.glow.value.copy(charges[id]).multiplyScalar(power)
}
function energy(actor,g,actors){
  lit=actor.mesh.material.uniforms
  brightest=0
  lit.glow.value.setRGB(0,0,0)
  const chest=actor.targets.body
  for(let j=0;j<g.players.length;j++){
    const p=g.players[j],fist=actors[j]?.targets.fist
    if(!fist||(p.action!=='special'&&p.action!=='super')||p.frame>=p.startup+5)continue
    consider(chest,fist.x,fist.y,fist.z,p.id,(p.action==='super'?2.1:1.25)*clamp(p.frame/max(1,p.startup)))
  }
  for(const shot of g.projectiles){
    const owner=g.players[shot.owner]
    if(owner)consider(chest,shot.x,shot.y,0,owner.id,shot.kind==='super'?2.6:1.5)
  }
}

export function createFighters(scene,lighting){
  const root=new T.Group(), actors=[]
  let light=null
  root.name='Fighters'
  scene.add(root)
  return {
    root,
    getTarget(index,bone,out=vec()){
      const v=actors[index]?.targets[bone]
      out.x=v?v.x:0
      out.y=v?v.y:0
      out.z=v?v.z:0
      return out
    },
    update(g,t=g.frame/60,dt=1/60){
      light??=scene.children.find(node=>node.isPointLight)
      for(let i=0;i<g.players.length;i++){
        const p=g.players[i]
        if(actors[i]?.k.id!==p.id){
          actors[i]?.dispose()
          actors[i]=makeActor(root,p.id,lighting)
        }
        pose(actors[i],p,i,g,t,clamp(dt,0,.08),light)
      }
      for(let i=0;i<actors.length;i++)energy(actors[i],g,actors)
    },
    dispose(){
      for(const actor of actors)actor.dispose()
      actors.length=0
      root.removeFromParent()
    }
  }
}
