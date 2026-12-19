import * as T from 'three'

// Metre-scale, right-handed rig facing +Z. Profiles use the same coordinate
// convention as the basketball athletes, with one skin draw per player.
const { sin,cos,sqrt,PI,abs,min,max,atan2,exp }=Math
const tau=2*PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const mix=(a,b,k)=>a+(b-a)*k
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)}
const ink=0x10192d, white=0xfffdf3, gold=0xffd434
// Combine all of a bone's details into a single indexed draw. Profile rows
// describe cross-sections from bottom to top, optionally shifted off-axis.
class Surface {
  xyz = []
  rgb = []
  faces = []
  seams = []
  bones = []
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
  mesh(parent,material,name) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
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
  const {shirt,trim,skin,build,shorts,number,accent}=k
  const body=p.bone('Jersey')
  const rows=[[.004,.183,.14],[.062,.19,.138],[.085,.174,.132],[.126,.184,.136],
    [.172,.175,.129],[.25,.174,.125],[.34,.188,.132],[.43,.208,.145],
    [.51,.211,.124],[.565,.192,.096],[.591,.146,.083],[.615,.083,.074]]
  function fabric(a,h) {
    let i=1
    while(i<rows.length-1 && rows[i][0]<h)i++
    const l=rows[i-1],r=rows[i],f=(h-l[0])/(r[0]-l[0])
    const side=sin(a),front=cos(a)
    const ripples=.004*sin(14*a+15*h)+.003*cos(10*a-34*h)
    const drape=ripples*(abs(side)*.86+clamp((.23-h)*8))
    const taper=k.pony||k.bob?1-.094*clamp(1-abs(h-.212)*6.5):1
    const w=mix(l[1],r[1],f)*build*taper+drape
    const d=mix(l[2],r[2],f)*sqrt(build)+drape
    return [w*side,h,d*front,1+10*drape-.12*abs(side)]
  }
  p.fill(32,18,shirt,(u,v)=>{
    const a=u*tau,h=.004+v*.61
    const q=fabric(a,h)
    if(abs(cos(a))<.37)q[4]=accent
    if(abs(cos(a))<.1)q[4]=trim
    if(.45<h && h<.56 && abs(sin(a))>.62)q[4]=accent
    if(k.libero&&h>.494)q[4]=accent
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
  p.profile(skin,[[.57,.089,.079],[.67,.075,.07],[.736,.082,.066]],14)
  p.profile(trim,[[.586,.107,.092],[.613,.09,.082],[.615,.073,.067]],20,
    (q,a)=>{q[1]-=.045*max(0,cos(a))**7;q[2]+=.032*max(0,cos(a))**7})
  // Shield and chevron chest marks.
  p.oval(trim,[.096*build,.463,.124*sqrt(build)],[.031,.039,.008],[0,.33,0],8)
  p.cord(accent,[[.08*build,.479,.14,.008],[.094*build,.455,.135,.009],[.112*build,.478,.127,.008]])
  p.cord(trim,[[-.133*build,.467,.113,.006],[-.095*build,.478,.13,.009],[-.077*build,.478,.134,.004]])
  const hips=p.bone('Pelvis')
  p.profile(shorts,[[-.144,.107,.081,-.021],[-.089,.187,.135,-.019],[-.041,.192,.145,-.014],[.04,.182,.137]],18,
    q=>{q[0]*=build})
  p.profile(accent,[[.005,.189,.144,-.01],[.041,.189,.14,-.009]],18,q=>{q[0]*=build})
  return {body,hips}
}

function face(p,k,body){
  const {skin,hair,pony,trim,style,bob}=k
  const head=p.bone('Head',body)
  p.profile(skin,[
    [-.127,.021,.036,.059],[-.115,.053,.054,.043],[-.084,.077,.073,.029],
    [-.043,.091,.099,.009],[-.02,.097,.112],[.012,.095,.111],[.049,.096,.116],
    [.094,.083,.102,-.009],[.13,.051,.064],[.144,.003,.003]
  ],22,(q,a,h)=>{
    if((pony||bob)&&h<-.02)q[0]*=.92
    q[3]=.86+.14*cos(a)
  })
  for(const s of [-1,1]) {
    p.oval(skin,[s*.095,-.012,-.009],[.019,.031,.02],[0,0,-.18*s],8)
    p.oval(white,[s*.04,-.003,.102],[.023,.011,.007],[0,.43*s,.16*s],8)
    p.oval(ink,[s*.039,-.004,.109],[.011,.011,.004],[0,.36*s,.12*s],8)
    p.oval(white,[s*.037,.001,.112],[.003,.003,.002],[],4)
    p.cord(ink,[[s*.015,.005,.112,.002],[s*.041,.008,.109,.004],[s*.069,.015,.089,.002]])
    p.cord(hair,[[s*.013,.019,.115,.005],[s*.051,.032,.105,.008],[s*.074,.03,.085,.002]])
  }
  p.profile(skin,[[-.05,.004,.006,.104],[-.039,.012,.015,.113],[.016,.008,.008,.104]],10)
  p.cord(0x6d3223,[[-.032,-.072,.098,.001],[0,-.076,.107,.004],[.028,-.072,.1,.001]])
  p.profile(hair,[[.035,.102,.12,-.008],[.079,.121,.137,-.011],[.128,.102,.116,-.018],[.157,.066,.076,-.02],[.173,.002,.002]],22,
    (q,a,h,j)=>{if(!j)q[1]-=.087*(1-cos(a))})
  // Swept locks use tapered curved sections with a painted rim highlight.
  if(style===2){
    // A faded undercut with a textured crown of tight curls.
    for(let i=0;i<40;i++) {
      const angle=i*2.4,r=sqrt((i+.5)/40)
      p.oval(i%4?hair:k.light,[.107*sin(angle)*r,.083+.073*sqrt(1-r*r),.113*cos(angle)*r],
        [.033,.036,.033],[.11,angle,0],6)
    }
    return {head}
  }
  for(let i=0;i<19;i++) {
    const a=tau*i/19, x=sin(a), z=cos(a)
    const h=.03-.062*(1-z)+.018*sin(i*2.31)
    const streak=i%4?hair:k.light
    const tip=pony ? .118:.169
    if(bob&&z<.63){
      p.cord(streak,[
        [.03*x,.135,.035*z,.042],[.098*x,.087,.107*z,.048],
        [.113*x,-.017,.134*z,.036],[.125*x,-.079,.138*z,.029],
        [.105*x+.012,-.13+.024*z+.022*sin(3*i),.147*z+.024,.005]
      ])
      continue
    }
    p.cord(streak,[
      [.037*x,.15,-.016+.039*z,.036],[.082*x,.106,.091*z-.013,.042],
      [.103*x,h+.053,.12*z-.006,.03],[tip*x+.025,h+.005,tip*z-.008,.002]
    ],6)
    if(!pony && !bob && i%2) p.cord(streak,[
      [.04*x,.111,.04*z,.049],[.083*x,.16,.092*z,.038],
      [.146*x+.034,.19+.029*sin(i),.127*z-.024,.001]
    ])
  }
  if(!pony) return {head}
  p.profile(white,[[.042,.119,.144],[.048,.12,.147],[.076,.121,.147],[.08,.119,.143]],22,
    (q,a)=>{q[1]-=.029*(1-cos(a))})
  p.profile(k.accent,[[.068,.122,.148],[.075,.122,.148]],22,(q,a)=>{q[1]-=.029*(1-cos(a))})
  const tail=p.bone('Ponytail',head)
  p.oval(trim,[0,0,0],[.054,.054,.052])
  for(let i=0;i<8;i++) {
    const x=sin(i*2.4), z=cos(i*2.4)
    p.cord(i%3?k.hair:k.light,[
      [0,0,0,.035],[x*.03,.04+.025*z,-.074,.041],
      [x*.04,-.067,-.157+.032*z,.04],[x*.039,-.218,-.149+.03*z,.03],
      [x*.052,-.294-.075*z,-.21+.016*z,.001]
    ])
  }
  return {head,tail}
}

function limb(p,k,s) {
  const {skin,shirt,trim,shorts,build,accent,volley,keeper}=k
  const w=build
  const upper=p.bone('Deltoid')
  const long=keeper||volley&&k.style!==0
  const under=keeper?accent:ink
  p.profile(long?under:skin,[[-.374,.012],[-.353,.048],[-.321,.054],[-.28,.058],[-.211,.068,.074],[-.14,.069,.076]],12)
  p.profile(k.libero?accent:shirt,[[-.203,.071,.078],[-.177,.08,.089],[-.135,.077,.085],[-.075,.091,.096],
    [-.01,.092,.099],[.039,.079,.087],[.067,.049,.06],[.08,.002]],16,(q,a,h)=>{
    q[0]*=w
    q[3]=.93+.08*sin(7*a+22*h)
    if(s*sin(a)>.72&&h>-.15)q[4]=accent
  })
  p.profile(trim,[[-.205,.077,.083],[-.182,.082,.09]],14)
  if(k.style===0&&s===1)p.profile(gold,[[-.166,.083,.094],[-.121,.083,.094]],14)

  const fore=p.bone('Forearm')
  p.profile(long?under:skin,[[-.32,.034,.031],[-.252,.038,.033],[-.175,.043,.041],
    [-.101,.054,.052],[-.069,.056,.055],[-.02,.051,.049],[.023,.045],[.046,.003]],12)
  p.profile(s<0?white:ink,[[-.294,.04],[-.245,.041]],12)
  const hand=p.bone('Palm')
  const palm=keeper?white:skin
  p.profile(palm,[[-.114,.032,.018,.011],[-.091,.05,.023,.008],[-.047,.048,.027],[-.021,.037,.029],[.015,.034,.027]],10)
  for(let i=0;i<4;i++) {
    const x=s*(i-1.5)*.023, l=[.186,.203,.193,.17][i]
    const curl=volley||keeper ? .017:.058
    p.cord(palm,[[x,-.088,.009,.014],[x*1.12,-.12,.015,.013],[x*1.3,-l+.022,curl,.011],[x*1.29,-l,curl*1.3,.004]],5)
  }
  p.cord(palm,[[-s*.024,-.031,.012,.02],[-s*.05,-.053,.023,.017],[-s*.067,-.093,.048,.012],[-s*.068,-.107,.054,.003]])
  if(keeper) p.oval(gold,[0,-.063,-.023],[.037,.029,.005])

  const thigh=p.bone('Thigh')
  p.profile(skin,[[-.508,.021],[-.477,.065,.069],[-.439,.069,.081],[-.379,.072,.082],[-.282,.091,.103],[-.156,.097,.107]],14,
    (q,a,h)=>{q[0]*=w;q[3]=1-.28*clamp((h+.32)*10)})
  const hem=volley?-.207:-.273
  const fold=(q,a,h)=>{
    q[0]*=sqrt(w)
    q[1]+=.009*cos(5*a)+.009*sin(3*a)
    q[3]=.88+.09*sin(9*a+h*21)+.05*sin(7*a-h*26)
    if(s*sin(a)>.84)q[4]=accent
  }
  p.profile(shorts,[[hem+.025,.087,.089],[hem,.118,.136],[hem+.019,.121,.138],
    [hem+.052,.116,.132],[-.122,.119,.137],[-.055,.111,.141,-.014],[.045,.096,.124]],18,fold)
  p.profile(shirt,[[hem,.12,.138],[hem+.018,.124,.143]],18,fold)
  if(volley){
    p.profile(ink,[[-.501,.036,.044],[-.469,.079,.088],[-.431,.081,.089],[-.367,.077,.087]],14)
    p.oval(0x273048,[0,-.434,.068],[.073,.081,.039],[],8)
    p.profile(trim,[[-.391,.08,.092],[-.381,.08,.092]],14)
  }
  const calf=p.bone('Calf')
  p.profile(volley?skin:shirt,[[-.456,.038,.043],[-.364,.043,.045],[-.285,.045,.052,-.007],
    [-.197,.062,.069,-.014],[-.127,.067,.073,-.018],[-.088,.064,.061,-.007],[-.048,.059],[.004,.066],[.047,.02]],14)
  if(volley) {
    p.profile(ink,[[-.094,.068,.067,-.007],[-.055,.07,.077,.01],[.005,.077,.086],[.034,.055]],14)
    p.profile(white,[[-.429,.041,.054],[-.334,.047,.054],[-.262,.053,.059,-.007],[-.238,.057,.064,-.011]],14)
    p.profile(shirt,[[-.264,.054,.063,-.007],[-.25,.057,.065,-.011]],14)
  }else{
    p.profile(skin,[[-.109,.065,.069,-.009],[-.04,.065],[.017,.059],[.046,.024]],14)
    p.profile(trim,[[-.143,.071,.078,-.018],[-.108,.071,.074,-.013]],14)
    p.profile(accent,[[-.174,.067,.076,-.016],[-.162,.07,.077,-.018]],14)
  }
  const shoe=p.bone(volley?'Court shoe':'Boot')
  const shell=volley?white:k.style===0?0xffe922:k.style===1?white:0xff432b
  const sole=volley?0xe4a054:ink
  const tip=(q,a)=>{q[1]+=.022*max(0,cos(a))**5;q[0]+=s*.011*max(0,cos(a))}
  p.profile(sole,[[-.099,.003,.002,.065],[-.098,.065,.158,.064],[-.08,.072,.165,.067]],16,tip)
  p.profile(shell,[[-.08,.072,.164,.067],[-.058,.071,.166,.066],[-.033,.067,.154,.06],
    [-.01,.064,.127,.04],[.021,.062,.095,.011],[.048,.053,.066,-.013],[.05,.034,.041]],16,tip)
  p.cord(ink,[[s*.061,.012,-.037,.009],[s*.073,-.048,.032,.015],[s*.062,-.054,.154,.002]])
  for(let i=0;i<4;i++){
    const y=.034-.017*i,z=.08+.023*i
    p.cord(volley?shirt:ink,[[-.038,y,z,.005],[0,y+.008,z+.01,.005],[.038,y,z,.005]],5)
  }
  if(!volley)for(const x of [-.038,.038])for(const z of [-.039,.066,.125])
    p.oval(shell,[x,-.099,z],[.013,.015,.014],[],5)
  return {s,upper,fore,hand,thigh,calf,shoe,plant:vec()}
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
  const k={style,team,keeper,volley,pony,bob,libero,shirt,trim,accent,
    number:['07','23','34','01'][style],
    shorts:libero?base:volley?ink:keeper?accent:team===0?white:ink,
    skin:[0xeaa371,0xdc8e60,0x995835,0xbb7552][style],
    hair:bob?0x55291e:0x161524,
    light:bob?0x995433:0x30304b,
    build:pony||bob ? .926:style===2?1.094:1
  }
  const p=new Surface()
  const {body,hips}=jersey(p,k)
  const {head,tail}=face(p,k,body)
  const sides=[limb(p,k,-1),limb(p,k,1)]
  const root=p.mesh(scene,material,'Player '+k.number)
  const scale=pony ? .956:bob ? .94:style===2?1.023:keeper?1.024:.986
  root.scale.setScalar(scale)
  head.position.set(0,.792,.015)
  if(tail)tail.position.set(0,.128,-.097)
  return {root,scale,head,tail,body,hips,sides,k,run:0,stride:style*.84+team,yaw:null,lastX:0,lastZ:0,land:0}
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
const hip=vec(),ankle=vec(),pole=vec(),shoulder=vec(),wrist=vec(),target=vec()
const turn=a=>atan2(sin(a),cos(a))
function animate(actor,index,g,t,dt) {
  const {root,scale,head,tail,body,hips,sides,k}=actor
  const {volley,keeper,build}=k
  const p=g.players[index],b=g.ball
  const {x,y,z,angle,vx,vz,action,anim}=p
  const reset=actor.yaw===null||Math.hypot(x-actor.lastX,z-actor.lastZ)>1.9
  const speed=Math.hypot(vx,vz),fast=action==='dash',held=b.owner===index
  const kick=action==='kick'?1-smooth((anim-.35)/.65):0
  const charge=action==='charge'?smooth(.28+p.charge):0
  const strike=kick*sin(PI*clamp(anim/.84))
  const slide=action==='tackle'?sin(PI*anim)**.6:0
  const stun=action==='stun'?sin(PI*anim):0
  const dive=action==='dive'?sin(PI*anim)**.6:0
  const save=action==='save'?sin(PI*anim):0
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
  actor.yaw=reset?facing:actor.yaw+bank*(1-exp(-dt*(hit||kick||digging?35:17)))
  const yaw=actor.yaw,sx=sin(yaw),cz=cos(yaw)
  const forward=speed>.1?(vx*sx+vz*cz)/speed:1, side=speed>.1?(vx*cz-vz*sx)/speed:0
  actor.lastX=x;actor.lastZ=z
  if(reset)actor.land=actor.run=0
  else if(actor.up && y<.01)actor.land=.19
  actor.up=y>.01
  actor.land=max(0,actor.land-dt)
  const land=sin(PI*actor.land/.19)
  const goal=clamp(speed/4.2)*(1-airborne)*(1-dive)*(1-slide)*(1-kick)*(1-charge)
  actor.run+=(goal-actor.run)*(1-exp(-16*dt))
  const cadence=1.37+.143*min(8,speed)
  actor.stride=(actor.stride+dt*tau*cadence)%tau
  const run=actor.run,phase=actor.stride,swing=sin(phase)*run
  const ready=volley&&!held&&!cheer&&!hit?(1-run)*.95:keeper&&!held ? .83:0
  const breath=.009*sin(3.8*t+1.92*index)
  const crouch=.087*ready+.065*run+.068*land+.06*charge+.032*stun+.07*save
  let height=.927+breath-.022*run*cos(phase*2)-crouch
  height=mix(height,.978,max(airborne,high))
  height=mix(height,.43,slide)
  height=mix(height,.323,dive)
  let lean=.075+.22*run*forward+.19*ready-.34*stun-.18*charge+.29*strike
  if(fast)lean+=.208
  if(hit)lean=mix(lean,overhead?-.23+.53*smooth((anim-.325)/.36):.025,high)
  if(digging){height-=.112*contact;lean+=.252*contact}
  lean=mix(mix(lean,-.64,slide),1.11,dive)
  const twist=.238*swing*forward+.53*charge-.54*strike+(overhead ? .65*contact*cos(PI*anim):0)
  const tilt=-.11*run*side+.041*swing-.14*clamp(bank,-1,1)*run+.15*strike-.18*slide
  const pushOff=action==='serve'?max(0,2.31-2.23*scale)*smooth((anim-.19)/.27)*smooth((.74-anim)/.28):0
  root.position.set(x,y+.174*celebrate+pushOff,z)
  root.rotation.y=yaw
  hips.position.set(.026*swing-.075*charge,height,-.058*ready-.17*dive)
  hips.rotation.set(.08,-.112*swing*forward-.18*charge+.27*strike,.029*swing)
  body.position.copy(hips.position)
  body.rotation.set(lean,twist,tilt,'YXZ')
  const look=turn(atan2(b.x-x,b.z-z)-yaw)
  const gaze=clamp(atan2(1.49+y-b.y,Math.hypot(b.x-x,b.z-z)),-.81,.41)
  head.rotation.set(-lean*.71+.67*gaze-.15*celebrate,clamp(look,-.72,.72)-twist*.69,-.68*tilt)
  if(tail)tail.rotation.set(-.43*run-.14*run*cos(2*phase)+.16*land-.5*airborne+.05*sin(t*6),.31*swing+.35*clamp(bank,-1,1),0)

  for(const l of sides){
    const {s,thigh,calf,shoe,upper,fore,hand}=l
    const cycle=(phase/tau+(s>0 ? .5:0))%1
    const stance=.505-.184*run
    const progress=clamp((cycle-stance)/(1-stance))
    const lift=sin(PI*progress)**1.7*run
    const distance=min(.427,speed*stance/(2*cadence*scale))
    const stride=cycle<stance?1-2*cycle/stance:2*smooth(progress)-1-.27*sin(tau*progress)
    const spread=mix(.203+.116*ready,.12+.154*abs(side),run)
    hip.set(s*.097*build,0,0).applyQuaternion(hips.quaternion).add(hips.position)
    ankle.set(s*spread+stride*clamp(side*distance,-.191,.191),
      .103+lift*(.226+.095*Number(fast)),.087*s*(1-run)+stride*distance*forward-.119*lift)
    let roll=lift*(.59+.48*cos(PI*progress))+pushOff*2,footYaw=.16*s+.39*side*run
    if(airborne){
      ankle.lerp(target.set(s*.163,.152+(s<0 ? .082:0),-.104+.135*s),airborne)
      roll+=.44*airborne
    }
    if(charge&&s<0)ankle.lerp(target.set(-.142,.423,-.553),charge)
    if(kick&&s<0){
      ankle.lerp(target.set(-.062,.171+.434*strike,.212+.524*strike),kick)
      roll-=.358*strike
      footYaw-=.32*kick
    }
    if(slide)ankle.lerp(target.set(s*.254,.136,s<0 ? .813:.056),slide)
    if(dive)ankle.lerp(target.set(s*.19,.239,-.946),dive)
    ankle.x=s*max(.073,s*ankle.x)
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

    shoulder.set(s*.211*build,.516,0).applyQuaternion(body.quaternion).add(body.position)
    const pump=-stride*run
    const readyArm=ready*(keeper ? .395:.288)
    wrist.set(s*(.327+readyArm+.168*charge+.236*strike),height+.021+.25*run+.056*ready+.183*strike,
      .142+.18*ready+.421*pump+.076*run-.187*strike*s)
    let outward=.46
    if(keeper&&held)wrist.set(.181*s/scale,1.068/scale,.216/scale)
    if(volley&&held)wrist.set(.139*s/scale,1.102/scale,.407/scale)
    if(digging||dive) {
      const power=digging?contact:dive
      wrist.lerp(target.set(.063*s,(digging ? .892:.516)/scale,(digging ? .625:.83)/scale),power)
      outward=.166
    }
    if(hit){
      if(overhead) {
        // Drop the hitting elbow from behind the shoulder through contact;
        // the other arm guides the toss before folding at the chest.
        const cock=smooth(anim/.25),through=smooth((anim-.26)/.215)
        const swingDown=smooth((anim-.456)/.42)
        const blend=cock*smooth((1-anim)/.24)
        if(s<0)wrist.lerp(target.set(-.18+.094*through+.35*swingDown,
          1.814+.324*through-.955*swingDown,-.382+.69*through+.285*swingDown),blend)
        else wrist.lerp(target.set(.158,1.798-.664*through,.418-.102*through),blend)
      } else if(action==='block'){
        wrist.lerp(target.set(.243*s,2.043,.298),high)
      } else {
        wrist.lerp(target.set(.151*s,1.878,.27),high)
      }
    }
    if(slide)wrist.lerp(target.set(.409*s,.23,-.342),slide)
    if(stun)wrist.lerp(target.set(.651*s,height+.362,.141),stun)
    if(cheer || p.call>0&&s>0)wrist.set(s*(.615-.219*celebrate),height+.935+.122*celebrate,.107)
    chain(upper,fore,shoulder,wrist,pole.set(s*outward,-.8,-1),.341,.308)
    hand.position.copy(wrist)
    hand.quaternion.copy(fore.quaternion)
    if(!hit&&!dive&&!digging)hand.rotateY(-s*(held ? .8:1.12))
  }
}

export function createAthletes(scene,{sport,colors,radius}){
  const volley=sport==='volleyball'
  const palette=colors.map(c=>new T.Color(c).getHex())
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.74})
  const actors=[]
  function remove(a) {
    a.root.removeFromParent()
    a.root.skeleton.dispose()
    a.root.geometry.dispose()
  }
  const surface=new Surface()
  if(volley)volleyball(surface,radius)
  else football(surface,radius)
  const ball=surface.mesh(scene,new T.MeshStandardMaterial({vertexColors:true,roughness:.44}),'Ball')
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
        }
        animate(actors[i],i,g,t,dt)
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
    dispose(){
      while(actors.length)remove(actors.pop())
      material.dispose()
      ball.removeFromParent()
      ball.geometry.dispose()
      ball.material.dispose()
    }
  }
}
