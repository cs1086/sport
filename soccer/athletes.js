import * as T from 'three'

// Metre-scale, right-handed rig facing +Z. Profiles use the same coordinate
// convention as the basketball athletes, with one skin draw per player.
const { sin,cos,sqrt,PI,abs,min,max,atan2,exp,sign }=Math
const tau=2*PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const mix=(a,b,k)=>a+(b-a)*k
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)}
const bump=(x,a,b,c)=>smooth((x-a)/(b-a))*(1-smooth((x-b)/(c-b)))
const ink=0x10192d, white=0xfffdf3, gold=0xffd434
const tint=(a,b,k)=>new T.Color(a).lerp(new T.Color(b),k).getHex()
// Per-vertex surface response: roughness, skin scatter, cloth sheen and a
// hair (1) or catchlight (2) flag. One material still covers each athlete.
const KNIT=[.8,0,.75,0], JERSEY=[.6,0,.55,0], SKIN=[.52,1,0,0], LIP=[.3,.75,0,0],
  HAIR=[.52,0,.2,1], SCLERA=[.2,.25,0,0], IRIS=[.12,0,0,0], GLINT=[.1,0,0,2],
  SHOE=[.32,0,.25,0], SOLE=[.72,0,0,0], GLOVE=[.62,0,.45,0], PAD=[.7,0,.3,0]
// Combine all of a bone's details into a single indexed draw. Profile rows
// describe cross-sections from bottom to top, optionally shifted off-axis.
class Surface {
  xyz = []
  rgb = []
  tone = []
  faces = []
  seams = []
  bones = []
  look = JERSEY
  looks = new Map()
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
    for(let j=0;j<=ny;j++) {
      const row = first+j*(nx+1)
      if(wrap) this.seams.push(row,row+nx)
      for(let i=0;i<=nx;i++) {
        const u = i/nx, v = j/ny
        const [x,y,z,ao=1,tint=shade] = point(u,v,j,i)
        this.xyz.push(x,y,z)
        color.setHex(tint)
        this.rgb.push(color.r*ao,color.g*ao,color.b*ao)
        this.tone.push(...(this.looks.get(tint)??this.look))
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
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    geo.setAttribute('tone',new T.Float32BufferAttribute(this.tone,4))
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
    return geo
  }
  mesh(parent,material,name) {
    const geo = this.geometry()
    let mesh
    if(this.bones.length){
      // Every segment was modelled in bone space. Binding at identity
      // lets IK pose them directly, including the independent hands.
      const count=this.xyz.length/3
      const indices=new Uint16Array(4*count),weights=new Float32Array(4*count)
      this.bones.forEach(({start},i)=>{
        const end=this.bones[i+1]?.start??count
        for(let j=start;j<end;j++){indices[4*j]=i;weights[4*j]=1}
      })
      geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
      geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
      mesh=new T.SkinnedMesh(geo,material)
      for(const {node} of this.bones)if(!node.parent)mesh.add(node)
      mesh.bind(new T.Skeleton(this.bones.map(b=>b.node)))
      mesh.frustumCulled=false
    }else mesh=new T.Mesh(geo,material)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

// Warm terminator scatter on skin, cloth sheen, a hair highlight band and a
// venue-tinted rim that lifts players off busy stands. Roughness is per vertex.
function athleteMaterial(rim){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:0})
  material.onBeforeCompile=shader=>{
    shader.uniforms.rimColor={value:rim}
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec4 tone;\nvarying vec4 vTone;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvTone=tone;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec4 vTone;\nuniform vec3 rimColor;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vTone.x;')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        float facing=saturate(dot(normal,geometryViewDir));
        float fresnel=pow(1.0-facing,3.0);
        float hairBand=step(.5,vTone.w)*step(vTone.w,1.5);
        // Dark hair and skin keep their value under the strong key: the broad
        // dielectric lobe otherwise greys them out.
        reflectedLight.directSpecular*=mix(1.,.22,hairBand)*(1.-.35*vTone.y);
        #if NUM_DIR_LIGHTS > 0
          vec3 keyDir=directionalLights[0].direction;
          vec3 keyColor=directionalLights[0].color;
          float ndl=dot(normal,keyDir);
          float band=exp(-ndl*ndl*4.8)*(.48+.52*smoothstep(-.48,.38,ndl));
          reflectedLight.directDiffuse+=vTone.y*diffuseColor.rgb*vec3(.085,.028,.014)*band*keyColor;
          float ring=exp(-pow((dot(normal,normalize(keyDir+geometryViewDir))-.8)/.11,2.0));
          reflectedLight.directSpecular+=hairBand*ring*keyColor*.038;
        #endif
        // Dark hair keeps its value: damp the sky sheen, keep the ring.
        reflectedLight.indirectSpecular*=mix(1.,.2,hairBand)*(1.-.3*vTone.y);
        float lift=.2+.8*saturate(normal.y*.6+.5);
        reflectedLight.indirectSpecular+=rimColor*fresnel*lift*(.3+.7*vTone.z)*(1.-.7*hairBand)*mix(vec3(1.0),diffuseColor.rgb*2.2+.08,.5);
        totalEmissiveRadiance+=step(1.5,vTone.w)*vec3(1.4);`)
  }
  return material
}

// The six curved three-strip panels meet at the vertices of a spherified cube.
function volleyball(p,r) {
  const palette=[0xfcc800,0x074ed5,white]
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1])for(let i=0;i<3;i++){
    p.fill(22,12,palette[(i+axis)%3],(u,v)=>{
      const along=2*u-1, cross=2*(v+i)/3-1
      const bend=.25*sign*(1-along*along)*(1-cross*cross)
      const b=cross+bend
      const edge=clamp(min(u,1-u,v/3,(1-v)/3)*42)
      const length=r*(.982+.018*edge)/sqrt(1+along*along+b*b)
      const point=[sign*length,along*length,b*sign*length]
      return [point[axis],point[(axis+1)%3],point[(axis+2)%3],.36+.64*edge]
    })
  }
}

// Truncate every icosahedral edge at its thirds to make twelve dark pentagons
// and twenty light hexagons. Project each panel onto a sphere, inset the seams.
function football(p,r) {
  const ico=new T.IcosahedronGeometry(1), verts=ico.attributes.position
  const d=vec()
  function wedge(color,center,left,right) {
    p.fill(7,5,color,(u,v)=>{
      d.lerpVectors(left,right,v).lerp(center,1-u).normalize()
      const edge=clamp((1-u)*10)
      d.multiplyScalar(r*(.985+.015*edge))
      return [d.x,d.y,d.z,.42+.58*edge]
    })
  }
  for(let i=0;i<verts.count;i+=3) {
    const corners=[0,1,2].map(j=>vec().fromBufferAttribute(verts,i+j))
    const center=vec().add(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3)
    const rim=[]
    for(let j=0;j<3;j++){
      const a=corners[j],b=corners[(j+1)%3],c=corners[(j+2)%3]
      const cut=a.clone().lerp(b,1/3)
      wedge(ink,a,cut,a.clone().lerp(c,1/3))
      rim.push(cut,b.clone().lerp(a,1/3))
    }
    rim.forEach((a,j)=>wedge(white,center,a,rim[(j+1)%6]))
  }
  ico.dispose()
}

const numerals={
  0:['081959686150100108'],1:['07393930','0060'],2:['081959686655021060'],
  3:['0819596866552535556461501001'],4:['4940','490363'],7:['09696820']
}
function jersey(p,k) {
  const {shirt,trim,skin,build,shorts,number,accent,female}=k
  const body=p.bone('Jersey')
  // An athletic V-taper: broad chest and lats over a narrower waist.
  const rows=[[.004,.178,.137],[.062,.183,.135],[.11,.174,.13],[.172,.171,.127],
    [.25,.176,.126],[.34,.193,.133],[.43,.21,.145],
    [.515,.207,.122],[.57,.182,.094],[.594,.138,.081],[.615,.078,.072]]
  function fabric(a,h) {
    let i=1
    while(i<rows.length-1 && rows[i][0]<h)i++
    const l=rows[i-1],r=rows[i],f=(h-l[0])/(r[0]-l[0])
    const side=sin(a),front=cos(a)
    // Soft vertical folds; the hem stays a clean line.
    const ripples=.0024*sin(9*a+11*h)+.0016*cos(6*a-24*h)
    const drape=ripples*(abs(side)*.8+.6*clamp((.24-h)*5))*clamp(h*30)
    const taper=female?1-.088*clamp(1-abs(h-.212)*6.5):1
    const bust=female?.012*clamp(1-abs(h-.43)*9)*max(0,front)**2:0
    const w=mix(l[1],r[1],f)*build*taper+drape
    const d=mix(l[2],r[2],f)*sqrt(build)+drape+bust
    return [w*side,h,d*front,1+9*drape-.1*abs(side)-.08*clamp((.08-h)*12)]
  }
  p.look=JERSEY
  p.fill(36,18,shirt,(u,v)=>{
    const a=u*tau,h=.004+v*.61
    const q=fabric(a,h)
    if(abs(cos(a))<.37)q[4]=accent
    if(abs(cos(a))<.1)q[4]=trim
    if(.45<h && h<.56 && abs(sin(a))>.62)q[4]=accent
    if(k.libero&&h>.494)q[4]=accent
    if(h<.03)q[4]=accent
    return q
  },true)
  // Print follows the fabric curvature at both sides of the torso.
  for(const face of [1,-1]){
    const height=face>0 ? .149:.22, weight=height*.17
    const step=height*.7
    for(let j=0;j<2;j++)for(const stroke of numerals[number[j]]) {
      for(let i=2;i<stroke.length;i+=2){
        const x0=(j-.5+(stroke[i-2]-3)*.112)*step, y0=.332+(stroke[i-1]/9-.5)*height
        const dx=(stroke[i]-stroke[i-2])*step*.112,dy=(stroke[i+1]-stroke[i-1])*height/9
        const len=Math.hypot(dx,dy)
        if(!len)continue
        p.fill(2,Math.ceil(len/.024),trim,(u,v)=>{
          const t=v+(v-.5)*weight*.74/len,w=(u-.5)*weight/len
          const x=x0+dy*w+dx*t,h=y0-dx*w+dy*t
          const q=fabric((face>0?0:PI)+Math.asin(clamp(x/fabric(PI/2,h)[0],-.9,.9)),h)
          q[2]+=face*.005
          return q
        })
      }
    }
  }
  // Slimmer neck with trapezius slope; the collar seats outside it.
  p.profile(skin,[[.56,.074,.066],[.6,.066,.06],[.67,.058,.054,.004],[.735,.06,.056,.008]],16)
  p.profile(trim,[[.586,.103,.09],[.613,.087,.08],[.615,.07,.064]],24,
    (q,a)=>{q[1]-=.047*max(0,cos(a))**7;q[2]+=.03*max(0,cos(a))**7})
  // Shield and chevron chest marks.
  p.oval(trim,[.096*build,.463,.124*sqrt(build)],[.031,.039,.008],[0,.33,0],8)
  p.cord(accent,[[.08*build,.479,.14,.008],[.094*build,.455,.135,.009],[.112*build,.478,.127,.008]])
  p.cord(trim,[[-.133*build,.467,.113,.006],[-.095*build,.478,.13,.009],[-.077*build,.478,.134,.004]])
  const hips=p.bone('Pelvis')
  p.look=KNIT
  p.profile(shorts,[[-.144,.105,.08,-.021],[-.089,.184,.133,-.019],[-.041,.19,.143,-.014],[.04,.18,.136]],20,
    q=>{q[0]*=build})
  p.profile(accent,[[.005,.187,.142,-.01],[.041,.187,.138,-.009]],20,q=>{q[0]*=build})
  p.look=JERSEY
  return {body,hips}
}

// The head rows double as the skull for hair: every lock is placed on an
// offset of this surface, so hair stays rooted instead of floating.
function skullRows(female){
  const jaw=female?.9:1
  // A shorter lower face and softer jaw for the women's heads.
  const chin=h=>female&&h<-.04?-.04+(h+.04)*.92:h
  const rows=[
    [-.131,.017*jaw,.03,.063],[-.122,.046*jaw,.052,.047],[-.099,.07*jaw,.071,.031],
    [-.069,.083*(female?.93:1),.088,.018],[-.04,.09,.1,.008],[-.012,.095,.108,.003],
    [.016,.097,.111,0],[.046,.098,.114,-.002],[.08,.092,.11,-.008],
    [.112,.075,.09,-.013],[.137,.045,.056,-.016],[.149,.004,.004,-.016]
  ].map(([h,...rest])=>[chin(h),...rest])
  // Catmull-Rom midpoints double the rings so the jaw and cheeks stay round
  // in close-ups; hair shells follow the same refined surface.
  const fine=[]
  rows.forEach((b,i)=>{
    fine.push(b)
    if(i===rows.length-1)return
    const a=rows[max(0,i-1)],c=rows[i+1],d=rows[min(rows.length-1,i+2)]
    fine.push(b.map((_,j)=>(9*(b[j]+c[j])-a[j]-d[j])/16))
  })
  return fine
}
function rowAt(rows,h){
  let i=1
  while(i<rows.length-1&&rows[i][0]<h)i++
  const l=rows[i-1],r=rows[i],f=clamp((h-l[0])/(r[0]-l[0]))
  return [mix(l[1],r[1],f),mix(l[2],r[2],f),mix(l[3]??0,r[3]??0,f)]
}
// Cross-section of the skull grown outward by t.
function grown(rows,h,t){
  let w=0,d=0,z=0
  for(let i=-4;i<=4;i++){
    const y=h+t*i/4,r=t*sqrt(1-(i/4)**2)
    if(y<rows[0][0]||y>rows.at(-1)[0])continue
    const q=rowAt(rows,y)
    if(q[0]+r>w){w=q[0]+r;d=q[1]+r;z=q[2]}
  }
  return [w,d,z]
}
// Hairline rises over the forehead, clears the ears and wraps the nape.
function shellPoint(rows,a,v,front,depth,lift,out){
  const c=cos(a)
  const line=.022+front*max(0,c)**1.5-.098*max(0,-c)**1.3
  const h=mix(line,.149+depth,1-(1-v)**1.7)
  const [w,d,z]=grown(rows,h,mix(.004,depth,smooth(v*3.5))+lift)
  out[0]=w*sin(a);out[1]=h;out[2]=z+d*cos(a)
  return out
}
function shell(p,rows,shade,front,depth){
  const q=[0,0,0]
  p.fill(32,9,shade,(u,v)=>{
    shellPoint(rows,u*tau,v,front,depth,0,q)
    return [q[0],q[1],q[2],.8+.2*v]
  },true)
}
// A lock follows the shell from the crown toward the hairline. Radius tapers
// to a point; the tip lifts slightly off the surface for a broken silhouette.
function lock(p,rows,shade,a,from,to,front,depth,width,lift,drift=0){
  const path=[]
  for(let i=0;i<5;i++){
    const f=i/4,q=[0,0,0]
    shellPoint(rows,a+drift*f*f,mix(from,to,f),front,depth,.002+lift*f*f,q)
    q.push(width*(1-.88*f**1.6))
    path.push(q)
  }
  p.cord(shade,path,8)
}

// Stylised but grounded faces: compact mid-face, clear eyes with a bright
// sclera and two catchlights, soft brows, a lifted nose tip and tinted lips.
function face(p,k,body){
  const {skin,hair,pony,style,bob,female,eyes}=k
  const head=p.bone('Head',body)
  const blush=tint(skin,0xe0675a,female?.3:.18), shade=tint(skin,0x3b1c16,.3)
  const lips=tint(skin,female?0xc4484f:0x9a4a3f,female?.55:.3)
  p.looks.set(blush,SKIN).set(shade,SKIN).set(lips,LIP)
  const rows=skullRows(female)
  p.look=SKIN
  p.profile(skin,rows,36,(q,a,h)=>{
    q[3]=(.86+.14*cos(a))*(h<-.1?.92:1)
    const cheek=exp(-(((abs(a)-.7)/.32)**2)-((h+.03)/.03)**2)
    if(cheek>.4)q[4]=blush
  })
  const y=.006
  for(const s of [-1,1]) {
    p.oval(skin,[s*.095,-.012,-.007],[.018,.03,.02],[0,0,-.18*s],8)
    p.oval(shade,[s*.1,-.012,-.004],[.009,.018,.012],[0,0,-.18*s],6)
    // Almond sclera, warm iris, pupil and two consistent catchlights.
    p.look=SCLERA
    p.oval(0xf2ede4,[s*.041,y,.0995],[.0255,.0128,.0075],[0,.38*s,.07*s],10)
    p.look=IRIS
    p.oval(eyes,[s*.0397,y-.001,.1052],[.0118,.0126,.0034],[0,.34*s,0],10)
    p.oval(0x07070b,[s*.0396,y-.001,.1078],[.0062,.0068,.0014],[0,.34*s,0],8)
    p.look=GLINT
    p.oval(0xffffff,[s*.0397+.0042,y+.0046,.1088],[.0031,.0031,.0011],[],6)
    p.oval(0xffffff,[s*.0397-.0038,y-.0048,.1083],[.0015,.0015,.0008],[],4)
    // Upper lash line thickens toward the outer corner.
    p.look=HAIR
    p.cord(0x110d10,[[s*.0175,y+.0045,.1045,.0017],[s*.039,y+.0124,.1062,.0029],
      [s*.0595,y+.0102,.0965,.0029],[s*(female?.0715:.0675),y+(female?.0158:.0118),.0895,.0008]],5)
    p.look=SKIN
    p.cord(shade,[[s*.022,y-.0098,.1036,.0011],[s*.042,y-.0128,.1036,.0012],[s*.06,y-.0062,.0965,.0008]],4)
    p.look=HAIR
    const arch=female?.038:.035
    p.cord(hair,[[s*.016,y+.029,.1105,female?.0034:.0052],[s*.043,y+arch,.1085,female?.004:.0058],
      [s*.071,y+.028,.0915,.0018]],5)
  }
  // A small nose with a lifted tip and soft nostril shading.
  const nose=female?.86:1
  p.look=SKIN
  // Narrow bridge widening into a rounded tip, with soft alar wings.
  p.profile(skin,[[-.0415,.0035,.004,.1105],[-.0375,.0092*nose,.0085,.1138],[-.0315,.0118*nose,.0118,.1157+.002*nose],
    [-.022,.0086*nose,.0102,.1136],[-.006,.0062,.0076,.1108],[.012,.0046,.0052,.1082]],14)
  for(const s of [-1,1]){
    p.oval(skin,[s*.0102*nose,-.0352,.1128],[.0062*nose,.0052,.0066],[0,0,.25*s],7)
    p.oval(shade,[s*.0074,-.0378,.1172],[.0036,.0019,.0024],[0,0,-.3*s],5)
  }
  p.look=LIP
  p.cord(0x4a221d,[[-.021,-.0695,.1055,.0011],[0,-.0712,.1088,.0014],[.021,-.0695,.1055,.0011]],5)
  p.oval(tint(lips,0x000000,.15),[0,-.0655,.1062],[.018,.0042,.0055],[.25,0,0],8)
  p.oval(lips,[0,-.0758,.1052],[.0155,female?.0064:.0052,.0062],[-.2,0,0],8)
  p.look=HAIR
  const light=k.light
  if(style===2){
    // A faded undercut with a textured crown of tight curls.
    shell(p,rows,hair,.058,.01)
    for(let i=0;i<52;i++) {
      const angle=i*2.4,r=sqrt((i+.5)/52)
      p.oval(i%4?hair:light,[.1*sin(angle)*r,.104+.062*sqrt(1-r*r),.106*cos(angle)*r-.008],
        [.027,.03,.027],[.11,angle,0],6)
    }
    p.look=JERSEY
    return {head}
  }
  if(bob){
    // Chestnut bob: full shell, jaw-length sides and a soft side-swept fringe.
    shell(p,rows,hair,.07,.022)
    for(let i=0;i<30;i++) {
      const a=tau*(i+.5)/30, x=sin(a), z=cos(a)
      if(z>.55)continue
      const len=.075+.012*sin(i*2.1)+.02*max(0,-z)
      p.cord(i%3?hair:light,[
        [.05*x,.15,.05*z-.008,.03],[.106*x,.1,.118*z-.006,.034],
        [.124*x,.02,.128*z-.002,.03],[.122*x,-len*.55,.122*z+.004,.022],
        [.112*x,-len,.112*z+.01,.004]],6)
    }
    for(let i=0;i<9;i++){
      const x=(i-4)*.021
      p.cord(i%3?hair:light,[[x*.5-.01,.15,.04,.022],[x*.9-.006,.118,.104,.02],[x*1.02+.004,.078,.124,.014],[x*1.05+.016,.05,.123,.003]],6)
    }
    p.look=JERSEY
    return {head}
  }
  if(pony){
    // Hair pulled back to a high tail, with fine face-framing strands.
    shell(p,rows,hair,.072,.019)
    // Sleek pulled-back hair: a few fine strands over a smooth shell.
    for(let i=0;i<13;i++){
      const a=(i/12-.5)*3.3
      lock(p,rows,i%4?hair:light,a,.06,.9,.072,.019,.0055,.001,-.22*a)
    }
    // Loose wisps rest on the temples in front of the ears.
    for(const s of [-1,1]){
      const path=[]
      for(let i=0;i<4;i++){
        const f=i/3,h=.072-.095*f,a=s*(1.16+.1*f),[w,d,z]=grown(rows,h,.005)
        path.push([w*sin(a),h,z+d*cos(a),.0065*(1-.85*f)])
      }
      p.cord(hair,path,5)
    }
    p.look=KNIT
    p.profile(white,[[.072,.118,.137,-.004],[.08,.12,.139,-.004],[.098,.115,.133,-.007],[.104,.112,.13,-.008]],26,
      (q,a)=>{q[1]-=.045*(1-cos(a))})
    p.profile(k.accent,[[.087,.12,.138,-.005],[.093,.119,.137,-.006]],26,(q,a)=>{q[1]-=.045*(1-cos(a))})
    p.look=HAIR
    const tail=p.bone('Ponytail',head)
    p.oval(k.trim,[0,0,0],[.04,.04,.038])
    // A full tapered lock with strands wrapped around it reads as one soft
    // bundle rather than a fan of ribbons.
    p.cord(hair,[[0,.004,-.012,.034],[0,.02,-.066,.042],[0,-.045,-.124,.044],
      [0,-.14,-.15,.037],[0,-.23,-.162,.025],[0,-.3,-.186,.005]],10)
    for(let i=0;i<7;i++){
      const a=tau*i/7+.3, x=sin(a), z=cos(a)
      p.cord(i%3?hair:light,[
        [x*.012,.006+.01*z,-.02+.004*z,.02],[x*.03,.026+.014*z,-.068+.012*z,.024],
        [x*.035,-.042+.012*z,-.126+.016*z,.025],[x*.028,-.148,-.152+.014*z,.019],
        [x*.022,-.255-.022*z,-.17+.012*z,.002]
      ],6)
    }
    p.look=JERSEY
    return {head,tail}
  }
  // Short textured crop: locks sweep from the crown to one side and lift at
  // the fringe, so the hairline reads as a diagonal rather than a bowl.
  const keeper=style===3,side=keeper?-1:1,line=keeper?.056:.07
  shell(p,rows,hair,line,.017)
  for(let i=0;i<38;i++){
    const a=tau*(i+.5)/38+.07*sin(i*2.7)
    const front=max(0,cos(a))
    const end=keeper?.16:.05+.1*max(0,-sin(a)*side)*front
    lock(p,rows,i%4?hair:light,a,.97,end,line,.017,.03,.006+(keeper?.012:.04)*front*front,side*(.12+.5*front*front))
  }
  // A few short tufts break the crown silhouette.
  for(let i=0;i<7;i++){
    const a=tau*i/7+.4
    lock(p,rows,hair,a,.99,.62,line,.017,.026,.03,side*.3)
  }
  p.look=JERSEY
  return {head}
}

function limb(p,k,s) {
  const {skin,shirt,trim,shorts,build,accent,volley,keeper,female}=k
  const w=build
  const upper=p.bone('Deltoid')
  const long=keeper||volley&&k.style!==0
  const under=keeper?accent:ink
  p.look=long?KNIT:SKIN
  p.profile(long?under:skin,[[-.374,.012],[-.353,.045],[-.321,.05],[-.28,.052],[-.211,.057,.061],[-.14,.058,.062]],12)
  // A fitted short sleeve instead of a puffed cap.
  p.look=JERSEY
  p.profile(k.libero?accent:shirt,[[-.197,.063,.067],[-.172,.066,.07],[-.13,.066,.071],[-.075,.068,.073],
    [-.02,.069,.074],[.022,.062,.068],[.046,.044,.05],[.058,.002]],16,(q,a,h)=>{
    q[0]*=w
    q[3]=.94+.06*sin(7*a+22*h)
    if(s*sin(a)>.72&&h>-.15)q[4]=accent
  })
  p.profile(trim,[[-.2,.066,.07],[-.181,.068,.072]],16)
  if(k.style===0&&s===1)p.profile(gold,[[-.163,.069,.074],[-.125,.07,.075]],16)

  const fore=p.bone('Forearm')
  p.look=long?KNIT:SKIN
  p.profile(long?under:skin,[[-.32,.033,.03],[-.252,.036,.032],[-.175,.041,.039],
    [-.101,.051,.049],[-.069,.053,.052],[-.02,.049,.047],[.023,.043],[.046,.003]],12)
  p.look=KNIT
  p.profile(s<0?white:ink,[[-.294,.039],[-.245,.04]],12)
  const hand=p.bone('Palm')
  const palm=keeper?white:skin
  p.look=keeper?GLOVE:SKIN
  const fat=keeper?1.22:1
  p.profile(palm,[[-.114,.032*fat,.018*fat,.011],[-.091,.05*fat,.023*fat,.008],[-.047,.048*fat,.027*fat],[-.021,.037*fat,.029*fat],[.015,.034*fat,.027*fat]],10)
  for(let i=0;i<4;i++) {
    const x=s*(i-1.5)*.023*fat, l=[.186,.203,.193,.17][i]
    const curl=volley||keeper ? .017:.058
    p.cord(palm,[[x,-.088,.009,.014*fat],[x*1.12,-.12,.015,.013*fat],[x*1.3,-l+.022,curl,.011*fat],[x*1.29,-l,curl*1.3,.004]],5)
  }
  p.cord(palm,[[-s*.024,-.031,.012,.02*fat],[-s*.05,-.053,.023,.017*fat],[-s*.067,-.093,.048,.012*fat],[-s*.068,-.107,.054,.003]])
  if(keeper){
    p.oval(gold,[0,-.063,-.025],[.04,.032,.006])
    p.profile(accent,[[-.006,.042,.032],[.03,.044,.034]],10)
  }

  const thigh=p.bone('Thigh')
  p.look=SKIN
  p.profile(skin,[[-.508,.021],[-.477,.063,.067],[-.439,.067,.078],[-.379,.07,.08],[-.282,.088,.1],[-.156,.094,.104]],14,
    (q,a,h)=>{q[0]*=w;q[3]=1-.24*clamp((h+.32)*10)})
  const hem=volley?-.207:-.273
  const fold=(q,a,h)=>{
    q[0]*=sqrt(w)
    q[1]+=.0035*cos(5*a)+.003*sin(3*a)
    q[3]=.9+.07*sin(9*a+h*21)+.04*sin(7*a-h*26)
    if(s*sin(a)>.84)q[4]=accent
  }
  p.look=KNIT
  p.profile(shorts,[[hem+.025,.087,.089],[hem,.116,.134],[hem+.019,.119,.136],
    [hem+.052,.115,.13],[-.122,.118,.135],[-.055,.11,.139,-.014],[.045,.096,.124]],18,fold)
  p.profile(shirt,[[hem,.118,.136],[hem+.018,.122,.141]],18,fold)
  if(volley){
    p.look=PAD
    p.profile(ink,[[-.501,.036,.044],[-.469,.078,.087],[-.431,.08,.088],[-.367,.076,.086]],14)
    p.oval(0x273048,[0,-.434,.067],[.072,.08,.039],[],8)
    p.profile(trim,[[-.391,.079,.091],[-.381,.079,.091]],14)
  }
  const calf=p.bone('Calf')
  p.look=volley?SKIN:KNIT
  p.profile(volley?skin:shirt,[[-.456,.037,.042],[-.364,.042,.044],[-.285,.044,.051,-.007],
    [-.197,.06,.067,-.014],[-.127,.065,.071,-.018],[-.088,.062,.06,-.007],[-.048,.058],[.004,.064],[.047,.02]],14)
  if(volley) {
    p.look=PAD
    p.profile(ink,[[-.094,.067,.066,-.007],[-.055,.069,.076,.01],[.005,.076,.085],[.034,.054]],14)
    p.look=KNIT
    p.profile(white,[[-.429,.04,.053],[-.334,.046,.053],[-.262,.052,.058,-.007],[-.238,.056,.063,-.011]],14)
    p.profile(shirt,[[-.264,.053,.062,-.007],[-.25,.056,.064,-.011]],14)
  }else{
    p.look=SKIN
    p.profile(skin,[[-.109,.064,.068,-.009],[-.04,.064],[.017,.058],[.046,.024]],14)
    p.look=KNIT
    p.profile(trim,[[-.143,.07,.077,-.018],[-.108,.07,.073,-.013]],14)
    p.profile(accent,[[-.174,.066,.075,-.016],[-.162,.069,.076,-.018]],14)
    // Shin guard under the sock.
    p.oval(shirt,[0,-.3,.036],[.038,.085,.018],[-.08,0,0],8,.97)
  }
  const shoe=p.bone(volley?'Court shoe':'Boot')
  const shell=volley?white:k.style===0?0xffe922:k.style===1?white:0xff432b
  const sole=volley?0xe4a054:ink
  const tip=(q,a)=>{q[1]+=.022*max(0,cos(a))**5;q[0]+=s*.011*max(0,cos(a))}
  p.look=SOLE
  p.profile(sole,[[-.099,.003,.002,.063],[-.098,.063,.152,.062],[-.08,.07,.159,.065]],16,tip)
  p.look=SHOE
  p.profile(shell,[[-.08,.07,.158,.065],[-.058,.069,.16,.064],[-.033,.065,.148,.058],
    [-.01,.062,.122,.039],[.021,.06,.092,.011],[.048,.052,.064,-.013],[.05,.033,.04]],16,tip)
  p.cord(ink,[[s*.059,.012,-.036,.009],[s*.071,-.047,.031,.014],[s*.06,-.053,.149,.002]])
  for(let i=0;i<4;i++){
    const y=.034-.017*i,z=.078+.022*i
    p.cord(volley?shirt:ink,[[-.037,y,z,.005],[0,y+.008,z+.01,.005],[.037,y,z,.005]],5)
  }
  if(!volley)for(const x of [-.037,.037])for(const z of [-.038,.064,.12])
    p.oval(shell,[x,-.099,z],[.013,.015,.014],[],5)
  p.look=JERSEY
  return {s,upper,fore,hand,thigh,calf,shoe,plant:vec(),planted:false}
}

function player(scene,material,style,team,volley,colors){
  const keeper=style===3
  const pony=style===(volley?0:1)
  const bob=volley&&style===1,libero=volley&&style===2
  const base=colors[team]
  const shirt=keeper?(team?0x45b8fe:0xffdf24):libero?white:base
  const bright=keeper||libero||volley&&team===1
  const trim=bright?ink:white
  const accent=libero?base:new T.Color(shirt).multiplyScalar(.36).getHex()
  const k={style,team,keeper,volley,pony,bob,libero,shirt,trim,accent,female:pony||bob,
    number:['07','23','34','01'][style],
    shorts:libero?base:volley?ink:keeper?accent:team===0?white:ink,
    skin:[0xe6ad86,0xe3ab8f,0x8c5a40,0xc08463][style],
    eyes:[0x5a3a22,0x6b4426,0x3a2418,0x4f3322][style],
    hair:bob?0x55291e:0x161524,
    light:bob?0x8a5233:0x3a2b26,
    build:pony||bob ? .926:style===2?1.094:1
  }
  const p=new Surface()
  p.looks.set(k.skin,SKIN).set(k.hair,HAIR).set(k.light,HAIR)
  const {body,hips}=jersey(p,k)
  const {head,tail}=face(p,k,body)
  const sides=[limb(p,k,-1),limb(p,k,1)]
  const root=p.mesh(scene,material,'Player '+k.number)
  // Slightly heroic scale and head size keep players readable from the
  // broadcast camera. Uniform scales cannot distort faces.
  const scale=(pony ? .956:bob ? .94:style===2?1.023:keeper?1.024:.986)*(volley?1.035:1.075)
  root.scale.setScalar(scale)
  head.position.set(0,.786,.016)
  head.scale.setScalar(1.06)
  if(tail)tail.position.set(0,.112,-.108)
  return {root,scale,head,tail,body,hips,sides,k,run:0,stride:style*.84+team,yaw:null,lastX:0,lastZ:0,land:0,
    look:0,power:0,last:'idle',dive:1,prep:0}
}

// Solve in athlete space. The supplied pole is projected perpendicular to
// the requested direction, keeping knees in front and elbows behind the chest.
const down=vec(0,-1,0),axis=vec(),joint=vec(),seg=vec()
function pointBone(bone,from,to,length) {
  bone.position.copy(from)
  seg.subVectors(to,from)
  bone.scale.y=seg.length()/length
  bone.quaternion.setFromUnitVectors(down,seg.normalize())
}
function chain(a,b,origin,target,pole,u,v){
  axis.subVectors(target,origin)
  const reach=clamp(axis.length(),abs(u-v)+.01,u+v+.014)
  axis.normalize()
  target.copy(origin).addScaledVector(axis,reach)
  const along=(reach*reach+u*u-v*v)/(2*reach)
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  joint.copy(origin).addScaledVector(axis,along).addScaledVector(pole,sqrt(max(0,u*u-along*along)))
  pointBone(a,origin,joint,u)
  pointBone(b,joint,target,v)
}
const hip=vec(),ankle=vec(),pole=vec(),shoulder=vec(),wrist=vec(),target=vec(),ball=vec(),rest=vec()
const turn=a=>atan2(sin(a),cos(a))
function animate(actor,index,g,t,dt) {
  const {root,scale,head,tail,body,hips,sides,k}=actor
  const {volley,keeper,build}=k
  const p=g.players[index],b=g.ball
  const {x,y,z,angle,vx,vz,action,anim}=p
  const reset=actor.yaw===null||Math.hypot(x-actor.lastX,z-actor.lastZ)>1.9
  const speed=Math.hypot(vx,vz),fast=action==='dash',held=b.owner===index
  // Soccer: the ball leaves on the first kick frame. Hold the strike, then
  // swing through, scaled by the wind-up that was released.
  if(action==='charge')actor.power=p.charge
  else if(action!=='kick')actor.power=0
  const kicking=action==='kick'
  const kick=kicking?smooth((1-anim)/.6):0
  const through=kicking?smooth(anim/.34):0
  const power=actor.power
  const charge=action==='charge'?smooth(.28+p.charge):0
  const strike=kick*(1-.55*through)
  const slide=action==='tackle'?sin(PI*anim)**.6:0
  const stun=action==='stun'?sin(PI*anim):0
  const dive=action==='dive'?sin(PI*anim)**.6:0
  const save=action==='save'?sin(PI*anim)**.7:0
  const airborne=smooth(y/.41)
  const contact=smooth(anim/.29)*smooth((1-anim)/.4)
  const overhead=action==='spike'||action==='serve'
  const hit=action==='block'||overhead||action==='set'
  const digging=action==='pass'
  const high=hit?contact:0
  const facing=volley&&(digging||dive||hit)?(p.team?-1:1)*PI/2:angle
  const cheer=(action==='celebrate' || (volley&&g.phase==='point'&&g.event?.player===index) ||
    (g.phase==='over'&&p.team===g.winner))
  const celebrate=cheer ? .5+.5*sin(10*t+index*.65):0
  const bank=turn(facing-(actor.yaw??facing))
  actor.yaw=reset?facing:actor.yaw+bank*(1-exp(-dt*(hit||kick||digging||save?35:17)))
  const yaw=actor.yaw,sx=sin(yaw),cz=cos(yaw)
  const forward=speed>.1?(vx*sx+vz*cz)/speed:1, side=speed>.1?(vx*cz-vz*sx)/speed:0
  actor.lastX=x;actor.lastZ=z
  // The ball in athlete space lets hands meet it at the moment of contact.
  {
    const dx=(b.x-x)/scale,dz=(b.z-z)/scale
    ball.set(dx*cz-dz*sx,(b.y-y)/scale,dx*sx+dz*cz)
  }
  if(action==='save'&&actor.last!=='save')actor.dive=ball.x<0?-1:1
  actor.last=action
  if(reset)actor.land=actor.run=0
  else if(actor.up && y<.01)actor.land=.19
  actor.up=y>.01
  actor.land=max(0,actor.land-dt)
  const land=sin(PI*actor.land/.19)
  const goal=clamp(speed/4.2)*(1-airborne)*(1-dive)*(1-slide)*(1-kick)*(1-charge)*(1-save)
  actor.run+=(goal-actor.run)*(1-exp(-16*dt))
  const cadence=1.37+.143*min(8,speed)
  actor.stride=(actor.stride+dt*tau*cadence)%tau
  // Volleyball receivers rise into the platform or the setting window as the
  // ball drops toward them, so contact never snaps from a neutral stance.
  const f=g.flight
  const incoming=volley&&g.receiver===index&&f&&g.touches<2&&g.phase==='play'&&!hit&&!digging&&action!=='dive'
    ?smooth(1-(f.at-f.elapsed)/.5):0
  actor.prep+=(incoming-actor.prep)*(1-exp(-14*dt))
  const prep=actor.prep,setting=volley&&g.touches===1
  const run=actor.run,phase=actor.stride,swing=sin(phase)*run
  const ready=volley&&!held&&!cheer&&!hit?(1-run)*.95:keeper&&!held ? .83:0
  const crouch=.087*ready+.065*run+.068*land+.06*charge+.032*stun+.07*save*(1-airborne)+.05*prep
  let height=.927-.022*run*cos(phase*2)-crouch
  height=mix(height,.978,max(airborne,high))
  height=mix(height,.43,slide)
  height=mix(height,.323,dive)
  const approach=action==='spike'?bump(anim,0,.06,.2):0
  let lean=.075+.22*run*forward+.19*ready-.34*stun-.16*charge+.24*strike*(1-through)-.12*power*through+.12*prep*(setting?-.4:1)
  if(fast)lean+=.208
  if(hit)lean=mix(lean,overhead?-.23+.53*smooth((anim-.325)/.36):.025,high)
  lean+=.35*approach
  if(digging){height-=.112*contact;lean+=.252*contact}
  lean=mix(mix(lean,-.64,slide),1.11,dive)
  const twist=.238*swing*forward+.5*charge-.42*strike*through+.2*kick*(1-through)+(overhead ? .65*contact*cos(PI*anim):0)
  let tilt=-.11*run*side+.041*swing-.14*clamp(bank,-1,1)*run+.12*strike-.18*slide
  // Goalkeeper: a sideways spring toward the ball with the body rolled out.
  const sprawl=save*actor.dive
  tilt-=1.05*sprawl
  const pushOff=action==='serve'?max(0,2.31-2.23*scale)*smooth((anim-.19)/.27)*smooth((.74-anim)/.28):0
  root.position.set(x,y+.174*celebrate+pushOff,z)
  root.rotation.y=yaw
  hips.position.set(.026*swing-.075*charge+.38*sprawl,height,-.058*ready-.17*dive)
  hips.rotation.set(.08,-.112*swing*forward-.18*charge+.24*strike,.029*swing-1.05*sprawl)
  body.position.copy(hips.position)
  body.rotation.set(lean,twist,tilt,'YXZ')
  // Damped head gaze keeps eyes on the ball without snapping across.
  const look=clamp(turn(atan2(b.x-x,b.z-z)-yaw),-.72,.72)
  actor.look=reset?look:actor.look+(look-actor.look)*(1-exp(-12*dt))
  const gaze=clamp(atan2(1.49+y-b.y,Math.hypot(b.x-x,b.z-z)),-.81,.41)
  // Breathing reads the settled state so a paused frame (dt=0) is stable.
  const breath=.009*sin(3.8*t+1.92*index)*(1-run)
  hips.position.y+=breath*.4
  body.position.y=hips.position.y
  head.rotation.set(-lean*.71+.67*gaze-.15*celebrate-breath,actor.look-twist*.69,-.68*tilt)
  if(tail)tail.rotation.set(-.43*run-.14*run*cos(2*phase)+.16*land-.5*airborne+.05*sin(t*6),.31*swing+.35*clamp(bank,-1,1),0)

  for(const l of sides){
    const {s,thigh,calf,shoe,upper,fore,hand}=l
    const cycle=(phase/tau+(s>0 ? .5:0))%1
    const stance=.505-.184*run
    const progress=clamp((cycle-stance)/(1-stance))
    const lift=sin(PI*progress)**1.7*run
    const distance=min(.427,speed*stance/(2*cadence*scale))
    const stride=cycle<stance?1-2*cycle/stance:2*smooth(progress)-1-.27*sin(tau*progress)
    const spread=mix(.203+.116*ready+.06*prep,.12+.154*abs(side),run)
    hip.set(s*.097*build,0,0).applyQuaternion(hips.quaternion).add(hips.position)
    ankle.set(s*spread+stride*clamp(side*distance,-.191,.191),
      .103+lift*(.226+.095*Number(fast)),.087*s*(1-run)+stride*distance*forward-.119*lift)
    let roll=lift*(.59+.48*cos(PI*progress))+pushOff*2,footYaw=.16*s+.39*side*run
    if(airborne){
      ankle.lerp(target.set(s*.163,.152+(s<0 ? .082:0),-.104+.135*s),airborne)
      roll+=.44*airborne
    }
    // Wind-up: the striking (right) leg draws back with the knee bent;
    // the support foot plants beside the ball.
    if(charge){
      if(s<0)ankle.lerp(target.set(-.15,.39+.08*p.charge,-.5),charge)
      else ankle.lerp(target.set(.17,.103,.16),charge)
      if(s<0)roll-=.5*charge
    }
    if(kick){
      if(s<0){
        // Contact at the ball, then a follow-through that rises with power.
        target.set(mix(-.08,-.04,through),mix(.14,.42+.3*power,through),mix(.34,.72+.06*power,through))
        ankle.lerp(target,kick)
        roll-=(.5+.4*through)*kick
        footYaw-=.3*kick
      }else{
        ankle.lerp(target.set(.16,.103+.05*power*through,.12),kick)
        roll+=.35*power*through*kick
      }
    }
    if(slide)ankle.lerp(target.set(s*.254,.136,s<0 ? .813:.056),slide)
    if(dive)ankle.lerp(target.set(s*.19,.239,-.946),dive)
    if(save){
      // Hands to the ball, legs trail along the rolled body line.
      const th=1.05*save,d=-actor.dive,reach=s===actor.dive?.7:.84
      target.set(hips.position.x+d*sin(th)*reach+s*.11*cos(th),hips.position.y-cos(th)*reach+s*.11*d*sin(th),hips.position.z+.05*s)
      ankle.lerp(target,save)
    }
    if(save<.05)ankle.x=s*max(.073,s*ankle.x)
    ankle.y=max(ankle.y,.103*cos(roll)+.18*max(0,sin(roll))-y-pushOff)
    // Keep the loaded foot anchored until the heel lifts. Break the anchor
    // for a cut or sudden heading reversal before it can pull the leg apart.
    const planted=run>.52 && cycle<stance && !kick && !slide && !dive && !airborne
    if(l.planted&&planted&&!reset) {
      const dx=(l.plant.x-x)/scale,dz=(l.plant.z-z)/scale
      const ax=dx*cz-dz*sx,az=dx*sx+dz*cz
      if(Math.hypot(ax-ankle.x,az-ankle.z)<.163&&ax*s>.074){ankle.x=ax;ankle.z=az}
    }
    l.planted=planted
    l.plant.set(x+scale*(ankle.x*cz+ankle.z*sx),0,z+scale*(ankle.z*cz-ankle.x*sx))
    const span=hip.distanceTo(ankle)
    if(span>.909){
      const dy=hip.y-ankle.y
      const shorten=sqrt(max(0,.909**2-dy*dy)/max(.001,span*span-dy*dy))
      ankle.x=mix(hip.x,ankle.x,shorten)
      ankle.z=mix(hip.z,ankle.z,shorten)
    }
    chain(thigh,calf,hip,ankle,pole.set(.29*s+.153*side*run,0,1),.46,.445)
    shoe.position.copy(ankle)
    shoe.rotation.set(roll,footYaw,0,'YXZ')

    // Relaxed arms ride the chest: pump from the shoulder in body space so
    // lean and twist carry through hips -> torso -> shoulders -> hands.
    const pump=-stride*run
    rest.set(s*mix(.27+.02*breath*40,.2-.03*pump,run),mix(-.06,.09+.11*pump,run),mix(.05,.03+.25*pump,run))
    if(ready){
      // Volleyball: forearms forward at the waist. Keeper: palms wide and low.
      rest.lerp(target.set(s*(keeper?.38:.19),keeper?.1:.17,keeper?.24:.38),ready*(1-run*.7))
    }
    if(charge)rest.lerp(target.set(s*(s>0?.44:.38),s>0?.3:.2,s>0?.18:-.16),charge)
    if(kick)rest.lerp(target.set(s*.44,s>0?.32:.22,s>0?-.12:.22),kick*(.4+.6*through))
    wrist.copy(rest).applyQuaternion(body.quaternion).add(body.position)
    let outward=.46
    if(keeper&&held)wrist.set(.181*s/scale,1.068/scale,.216/scale)
    if(volley&&held)wrist.set(.139*s/scale,1.102/scale,.407/scale)
    if(prep>.001){
      // Platform for a pass, a window above the forehead for a set.
      if(setting)wrist.lerp(target.set(.12*s,1.86,.2),prep)
      else wrist.lerp(target.set(.04*s,.84,.48),prep)
      if(!setting)outward=mix(outward,.16,prep)
    }
    if(digging||dive) {
      const power=digging?contact:dive
      wrist.lerp(target.set(.04*s,(digging ? .87:.516)/scale,(digging ? .58:.83)/scale),power)
      outward=.16
    }
    if(save){
      // Both hands reach for the ball, stretched toward the dive side.
      target.set(clamp(ball.x,-.9,.9)+s*.07,clamp(ball.y,.6,2.1),clamp(ball.z,.05,.6))
      if(abs(ball.x)>1.3||ball.y>2.6)target.set(actor.dive*.62+s*.1,1.55,.32)
      wrist.lerp(target,save)
      outward=.3
    }
    if(hit){
      if(overhead) {
        // Load: the toss arm lifts while the hitting elbow draws back high.
        // Contact: the hand whips to the ball. Follow-through: across the body.
        const spike=action==='spike'
        const cock=smooth((anim-(spike?.12:.04))/.2),through=smooth((anim-.3)/.15)
        const swingDown=smooth((anim-.5)/.34)
        const blend=max(cock,spike?bump(anim,0,.06,.2):0)*smooth((1-anim)/.2)
        if(s<0){
          target.set(-.24+.12*through+.38*swingDown,1.95+.25*through-.92*swingDown,-.32+.66*through+.2*swingDown)
          if(spike&&anim<.2)target.lerp(rest.set(-.26,.95,-.42),1-cock)
          wrist.lerp(target,blend)
          // At contact the palm meets the ball itself when it is in reach.
          const reach=bump(anim,.3,.45,.58)*smooth((1.1-ball.distanceTo(wrist))/.7)
          if(reach>0)wrist.lerp(target.set(ball.x,ball.y-.07,ball.z-.06),reach*.85)
        }else{
          target.set(.16-.04*through,2.02-.7*through-.3*swingDown,.34-.08*through)
          if(spike&&anim<.2)target.lerp(rest.set(.26,.95,-.42),1-cock)
          wrist.lerp(target,blend)
        }
        outward=mix(.46,.9,blend*(1-swingDown))
      } else if(action==='block'){
        wrist.lerp(target.set(.2*s,2.08,.32),high)
        outward=.3
      } else {
        // Set: hands frame the ball above the forehead and push through.
        const push=smooth((anim-.45)/.25)
        target.set(.11*s,1.9+.16*push,.2+.07*push)
        wrist.lerp(target,high)
        const reach=bump(anim,.4,.47,.62)*smooth((1-ball.distanceTo(target))/.6)
        if(reach>0)wrist.lerp(target.set(ball.x+.07*s,ball.y-.05,ball.z-.09),reach*.7)
        outward=.75
      }
    }
    if(slide)wrist.lerp(target.set(.409*s,.23,-.342),slide)
    if(stun)wrist.lerp(target.set(.651*s,height+.362,.141),stun)
    if(cheer || p.call>0&&s>0)wrist.set(s*(.615-.219*celebrate),height+.935+.122*celebrate,.107)
    // Shoulders lift and protract as the hands go overhead or reach forward.
    shoulder.set(s*.203*build,.505,0).applyQuaternion(body.quaternion).add(body.position)
    const raise=smooth((wrist.y-shoulder.y)/.55)
    shoulder.y+=.035*raise
    shoulder.x-=s*.012*raise
    chain(upper,fore,shoulder,wrist,pole.set(s*outward,-.8,-1),.341,.308)
    hand.position.copy(wrist)
    hand.quaternion.copy(fore.quaternion)
    if(!hit&&!dive&&!digging&&!save&&prep<.5)hand.rotateY(-s*(held ? .8:1.12))
  }
}

// The player's own avatar rides the same bones. The stock athlete stays as
// an invisible skeleton, so every pose and ball contact is unchanged.
const ghost=new T.MeshBasicMaterial({visible:false})
function mountAvatar(actor,avatar,scene){
  const {root,body,hips,head,sides,k}=actor
  root.material=ghost
  avatar.mount({
    root,world:scene,torso:body,hips,head,
    sides:sides.map(l=>({s:l.s,upper:l.upper,fore:l.fore,thigh:l.thigh,shin:l.calf,foot:l.shoe})),
    shoulder:.203*k.build,lengths:{upper:.341,fore:.308,thigh:.46,shin:.445},
    fit:{torso:[1,1.03,1],headAt:[0,-.012,-.012],head:[1.05,1.05,1.05],foot:[1.12,1.12,1.12],footAt:-.01}
  })
}

export function createAthletes(scene,{sport,colors,radius,rim}){
  const volley=sport==='volleyball'
  const palette=colors.map(c=>new T.Color(c).getHex())
  const material=athleteMaterial(new T.Color(rim??(volley?'#8f6cff':'#ffd9a8')).multiplyScalar(volley?.75:.6))
  const actors=[]
  let avatars=[]
  function remove(a) {
    a.root.removeFromParent()
    a.root.skeleton.dispose()
    a.root.geometry.dispose()
  }
  const surface=new Surface()
  if(volley)volleyball(surface,radius)
  else football(surface,radius)
  const ball=surface.mesh(scene,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.42,clearcoat:.6,clearcoatRoughness:.3}),'Ball')
  const spin=vec()
  return {
    update(g,t=g.time,dt=1/60,ballScale=1){
      dt=clamp(dt,0,.075)
      for(let i=0;i<g.players.length;i++){
        const p=g.players[i]
        const valid=Number.isInteger(p.character)&&p.character>=0&&p.character<=2
        const style=p.keeper||i>=6?3:valid?p.character:(i>>1)
        if(!actors[i]||actors[i].k.style!==style||actors[i].k.team!==p.team){
          if(actors[i])remove(actors[i])
          actors[i]=player(scene,material,style,p.team,volley,palette)
          if(avatars[i])mountAvatar(actors[i],avatars[i],scene)
        }
        animate(actors[i],i,g,t,dt)
        const avatar=avatars[i]
        if(avatar){
          const p=g.players[i]
          avatar.mood(p.action==='celebrate'||g.phase==='point'&&g.event?.player===i||g.phase==='over'&&g.winner===p.team?'happy':'calm')
          avatar.update(t,dt,{height:scene.userData.pixels})
        }
      }
      while(actors.length>g.players.length)remove(actors.pop())
      const b=g.ball
      ball.scale.setScalar(ballScale)
      ball.position.set(b.x,b.y,b.z)
      if(volley?b.owner<0:b.owner<6){
        spin.set(b.vz,volley ? .4*b.vy:0,-b.vx)
        const speed=spin.length()
        if(speed>.01)ball.rotateOnWorldAxis(spin.normalize(),min(26,speed/radius*(volley ? .153:1))*dt)
      }
    },
    // New match, new line-up of paper dolls. Rebuild only the players whose
    // outfit changed; everyone else keeps the stock athlete.
    dress(next){
      for(const [i,old] of avatars.entries())if(old){old.dispose();if(actors[i]){remove(actors[i]);actors[i]=undefined}}
      avatars=next
      for(const [i,avatar] of avatars.entries())if(avatar&&actors[i]){remove(actors[i]);actors[i]=undefined}
    },
    remount(){for(const [i,avatar] of avatars.entries())if(avatar&&actors[i])mountAvatar(actors[i],avatar,scene)},
    show(on){for(const a of actors)if(a)a.root.visible=on;ball.visible=on},
    // World position of a player's head bone, for dev-only QA framing.
    anchor(i,target){return actors[i].head.getWorldPosition(target)},
    dispose(){
      for(const avatar of avatars)avatar?.dispose()
      while(actors.length)remove(actors.pop())
      material.dispose()
      ball.removeFromParent()
      ball.geometry.dispose()
      ball.material.dispose()
    }
  }
}

// Spectators are camera-facing cut-outs drawn once into a four-pose atlas
// (seated, cheering, banner overhead, clapping). Shirt, skin and hair live
// in separate channels so one instanced draw colours every fan, and the
// vertex stage animates bounce and pose from a per-seat seed.
function spectatorAtlas(banner){
  const W=128,H=232,canvas=document.createElement('canvas')
  canvas.width=W*4
  canvas.height=H
  const c=canvas.getContext('2d')
  const shirt=a=>`rgb(${255*a|0},0,0)`, skin=a=>`rgb(0,${255*a|0},0)`, hair=a=>`rgb(0,0,${255*a|0})`
  function limb(x0,y0,x1,y1,x2,y2,w,fill){
    c.lineCap='round';c.lineJoin='round'
    c.strokeStyle=fill;c.lineWidth=w
    c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo(x1,y1,x2,y2);c.stroke()
  }
  for(let pose=0;pose<4;pose++){
    c.save()
    c.translate(pose*W,0)
    const cx=W/2,shoulders=150
    // Torso with a soft top light.
    const body=c.createLinearGradient(0,shoulders-6,0,H)
    body.addColorStop(0,shirt(1))
    body.addColorStop(1,shirt(.55))
    c.fillStyle=body
    c.beginPath()
    c.moveTo(cx-40,H)
    c.bezierCurveTo(cx-44,shoulders+30,cx-42,shoulders,cx-24,shoulders-4)
    c.lineTo(cx+24,shoulders-4)
    c.bezierCurveTo(cx+42,shoulders,cx+44,shoulders+30,cx+40,H)
    c.fill()
    c.fillStyle=skin(.78)
    c.fillRect(cx-8,shoulders-16,16,14)
    const hand=(x,y)=>{c.fillStyle=skin(.95);c.beginPath();c.arc(x,y,7.5,0,tau);c.fill()}
    if(pose===0){
      // Seated, forearms folded across the lap below the rail.
      for(const s of [-1,1])limb(cx+s*30,shoulders+6,cx+s*38,shoulders+46,cx-s*6,shoulders+70,15,shirt(.8))
    }else if(pose===1){
      for(const s of [-1,1]){limb(cx+s*30,shoulders+4,cx+s*42,shoulders-40,cx+s*46,shoulders-104,14,shirt(.9));hand(cx+s*46,shoulders-108)}
    }else if(pose===2){
      for(const s of [-1,1]){limb(cx+s*30,shoulders+4,cx+s*44,shoulders-40,cx+s*42,shoulders-92,14,shirt(.9));hand(cx+s*42,shoulders-96)}
      // Banner or scarf held overhead.
      c.fillStyle=shirt(1)
      if(banner==='sign'){c.fillRect(cx-58,shoulders-128,116,34);c.fillStyle=shirt(.35);c.fillRect(cx-46,shoulders-116,92,8)}
      else{c.fillRect(cx-62,shoulders-104,124,14);c.fillStyle='#fff';for(let i=-3;i<=3;i++)c.fillRect(cx+i*17-3,shoulders-104,6,14)}
    }else{
      // Clapping at chin height.
      for(const s of [-1,1])limb(cx+s*30,shoulders+6,cx+s*38,shoulders+22,cx+s*9,shoulders-4,14,shirt(.86))
    }
    // Head with a soft key from the upper left, a shadow under the hair and
    // a darker jaw so the cut-outs read as heads, not discs.
    const face=c.createRadialGradient(cx-7,shoulders-44,3,cx,shoulders-36,27)
    face.addColorStop(0,skin(1))
    face.addColorStop(.7,skin(.78))
    face.addColorStop(1,skin(.55))
    c.fillStyle=face
    c.beginPath();c.ellipse(cx,shoulders-38,19,24,0,0,tau);c.fill()
    c.fillStyle=hair(1)
    c.beginPath();c.ellipse(cx,shoulders-50,21,15,0,PI,tau);c.fill()
    c.beginPath();c.ellipse(cx,shoulders-53,20,12,0,0,tau);c.fill()
    c.fillStyle=hair(.55)
    c.beginPath();c.ellipse(cx+2,shoulders-49,18,4,0,0,PI);c.fill()
    if(pose===3){hand(cx-5,shoulders-6);hand(cx+5,shoulders-4)}
    c.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.NoColorSpace
  map.anisotropy=4
  return map
}

export function createCrowd(scene,{banner='scarf',tint='#ffffff',size=[.74,1.34],saturation=1}={}){
  const seats=[]
  return {
    add(x,y,z,shirt,skin,hair,scale=1){seats.push([x,y,z,shirt,skin,hair,scale])},
    finish(){
      const count=seats.length
      const geometry=new T.PlaneGeometry(1,1)
      geometry.translate(0,.5,0)
      const shirt=new Float32Array(count*3),skin=new Float32Array(count*3),hair=new Float32Array(count*3),seed=new Float32Array(count)
      const color=new T.Color(),m=new T.Matrix4()
      const material=new T.ShaderMaterial({
        uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{atlas:{value:null},time:{value:0},excite:{value:0},
          size:{value:new T.Vector2(...size)},tint:{value:new T.Color(tint)},saturation:{value:saturation}}]),
        fog:true,alphaToCoverage:true,
        vertexShader:`#include <common>
          #include <fog_pars_vertex>
          attribute vec3 shirt;attribute vec3 skin;attribute vec3 hair;attribute float seed;
          uniform float time;uniform float excite;uniform vec2 size;
          varying vec2 vUv;varying vec3 vShirt;varying vec3 vSkin;varying vec3 vHair;
          void main(){
            float phase=seed*6.2831853;
            float fan=step(.3,fract(seed*7.13));
            float hype=excite*fan;
            float pose=0.;
            if(hype>.4)pose=fract(seed*3.7)>.62?2.:1.;
            else if(fract(seed*5.3+floor(time*.35+seed*9.)*.618)>.9)pose=3.;
            float jump=max(0.,sin(time*(6.2+2.4*seed)+phase));
            float idle=sin(time*(1.1+seed)+phase*3.);
            vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
            float s=length(instanceMatrix[0].xyz);
            vec2 corner=position.xy*size*s;
            corner.x+=corner.y*.05*idle;
            mvPosition.xy+=corner+vec2(0.,s*(.01*idle+.17*hype*jump));
            gl_Position=projectionMatrix*mvPosition;
            vUv=vec2((uv.x+pose)*.25,uv.y);
            vShirt=shirt;vSkin=skin;vHair=hair;
            #include <fog_vertex>
          }`,
        fragmentShader:`#include <common>
          #include <fog_pars_fragment>
          uniform sampler2D atlas;uniform vec3 tint;uniform float saturation;
          varying vec2 vUv;varying vec3 vShirt;varying vec3 vSkin;varying vec3 vHair;
          void main(){
            vec4 m=texture2D(atlas,vUv);
            if(m.a<.04)discard;
            vec3 white=vec3(step(.98,m.r*m.g*m.b));
            vec3 color=mix((vShirt*m.r+vSkin*m.g+vHair*m.b)*tint,tint,white.r);
            color=mix(vec3(dot(color,vec3(.3,.59,.11))),color,saturation);
            gl_FragColor=vec4(color,m.a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`
      })
      material.uniforms.atlas.value=spectatorAtlas(banner)
      const mesh=new T.InstancedMesh(geometry,material,count)
      seats.forEach(([x,y,z,a,b,c,scale],i)=>{
        mesh.setMatrixAt(i,m.makeScale(scale,scale,scale).setPosition(x,y,z))
        color.set(a).toArray(shirt,i*3)
        color.set(b).toArray(skin,i*3)
        color.set(c).toArray(hair,i*3)
        seed[i]=(Math.sin(i*12.9898+x*78.233+z*37.719)*43758.5453)%1
        seed[i]=abs(seed[i])
      })
      geometry.setAttribute('shirt',new T.InstancedBufferAttribute(shirt,3))
      geometry.setAttribute('skin',new T.InstancedBufferAttribute(skin,3))
      geometry.setAttribute('hair',new T.InstancedBufferAttribute(hair,3))
      geometry.setAttribute('seed',new T.InstancedBufferAttribute(seed,1))
      mesh.frustumCulled=false
      scene.add(mesh)
      let level=0
      return {
        // Excitement eases in fast after a goal or point and settles slowly.
        update(t,target,dt=1/60){
          level+=(target-level)*(1-exp(-(target>level?6:1.4)*dt))
          material.uniforms.time.value=t
          material.uniforms.excite.value=level
        }
      }
    }
  }
}
