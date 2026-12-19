import * as T from 'three'
import { roster } from './roster.js?v=5'

const { sin,cos,sqrt,PI,abs,min,max,atan2,exp }=Math
const tau=2*PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const mix=(a,b,k)=>a+(b-a)*k
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)}
const ink=0x100f21,black=0x171427,white=0xfff9ea,gold=0xffc637
// Two passes share the same bone texture. An ink shell expands along each
// posed normal; delicate face strokes and clothing seams stay unexpanded.
function paint(outline=false){
  return new T.ShaderMaterial({
    side:outline?T.BackSide:T.FrontSide,
    vertexColors:true,
    uniforms:{flash:{value:0},spark:{value:new T.Color()},source:{value:vec()},burst:{value:new T.Color(0)}},
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 surface;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vLight;
      uniform vec3 source;
      varying float vGloss;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 pos=modelViewMatrix*vec4(transformed,1.);
        vec3 n=normalize(normalMatrix*objectNormal);
        vNormal=n;
        vLight=(viewMatrix*vec4(source,1.)).xyz-pos.xyz;
        vColor=color;
        vGloss=surface.y;
        ${outline?'pos.xyz+=n*surface.x; pos.z-=0.007;':''}
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:outline?`
      void main(){
        gl_FragColor=vec4(0.0035,0.0025,0.012,1.);
        #include <colorspace_fragment>
      }`:`
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vLight;
      uniform vec3 burst;
      varying float vGloss;
      uniform float flash;
      uniform vec3 spark;
      void main(){
        vec3 n=normalize(vNormal);
        vec3 key=normalize(vec3(-.47,.82,.71));
        vec3 fill=normalize(vec3(.74,.61,-.31));
        float sun=dot(n,key);
        float soft=clamp(.42+.58*sun,0.,1.);
        float band=.54*smoothstep(-.12,-.035,sun)+.46*smoothstep(.56,.69,sun);
        vec3 light=mix(vec3(.34,.28,.51),vec3(1.26,1.13,.994),.52*soft+.48*band);
        vec3 rgb=vColor*light;
        float h=dot(n,normalize(key+vec3(0.,0.,1.)));
        rgb+=vec3(1.,.88,.66)*vGloss*(.32*smoothstep(.89,.943,h)+.68*smoothstep(.971,.986,h));
        float rim=1.-smoothstep(.03,.46,max(n.z,0.));
        float pink=clamp(dot(n,fill),0.,1.);
        float cyan=clamp(dot(n,vec3(-.956,.28,-.387)),0.,1.);
        rgb+=rim*(.51+vGloss)*(.59*pink*vec3(1.,.19,.11)+.67*cyan*vec3(.14,.69,1.));
        rgb+=burst*max(0.,dot(normalize(vLight),n))*(.07+.33*vColor)/(.55+dot(vLight,vLight));
        rgb=mix(rgb,spark,flash);
        gl_FragColor=vec4(rgb,1.);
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
  finish(line=.006,gloss=.055){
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
    for(let j=0;j<=ny;j++) {
      const row = first+j*(nx+1)
      if(wrap) this.seams.push(row,row+nx)
      for(let i=0;i<=nx;i++) {
        const u = i/nx, v = j/ny
        const [x,y,z,ao=1,tint=shade] = point(u,v,j,i)
        this.xyz.push(x,y,z)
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
    const count=this.xyz.length/3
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
    const shell=new T.SkinnedMesh(geo,paint(true))
    shell.bind(mesh.skeleton,new T.Matrix4())
    shell.frustumCulled=false
    shell.name='Ink contour'
    mesh.add(shell)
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
    p.profile(trim,[[.038,.118,.13,-.001],[.07,.122,.138,-.002]],28)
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

function headModel(p,k,body) {
  const {skin,shadow,hair,rim,iris,flame,jade,iron,specs}=k
  const head=p.bone('Head',body)
  p.finish(.0048,.049)
  p.profile(skin,[
    [-.152,.014,.022,.082,0,.63],[-.143,.044,.047,.064],[-.12,.071,.062,.047],
    [-.093,.087,.082,.034],[-.066,.097,.097,.021],[-.04,.106,.113,.008],[-.016,.108,.116,.003],
    [.004,.105,.115,.001,0,.89],[.018,.106,.119,.001,0,.78],[.037,.108,.122,.001],
    [.066,.106,.121,-.003],[.098,.097,.112,-.012],[.127,.079,.092,-.015],
    [.147,.055,.063,-.009],[.157,.028,.031,-.009],[.16,.002,.001,-.009]
  ],36,(q,a,h)=>{
    const front=max(0,cos(a)),cheek=clamp(1-abs(h+.04)*27)
    q[2]+=.012*front*cheek+.006*front*clamp((h+.107)*22)
    if(h<-.045)q[0]*=jade ? .889:iron?1.047:.963
    q[3]*=.88+.12*cos(a)
    if(h>.064&&!iron)q[4]=hair
  })
  p.finish(.0015,.028)
  p.profile(skin,[
    [-.06,.006,.012,.109],[-.051,.016,.018,.12,0,.82],[-.044,.019,.021,.128],
    [-.033,.013,.02,.127],[-.009,.011,.017,.115],[.017,.012,.016,.115],[.029,.013,.007,.116]
  ],14,(q)=>{q[0]*=iron?1.33:jade ? .79:1})
  for(const s of [-1,1]){
    p.oval(shadow,[s*.014,-.052,.129],[.007,.003,.006],[],8)
    p.oval(skin,[s*.106,-.025,-.013],[.021,.038,.022],[.04,0,-s*.24])
    p.oval(shadow,[s*.118,-.023,-.002],[.011,.025,.014],[.05,0,-s*.23])
    p.cord(skin,[[s*.126,-.015,.008,.005],[s*.119,-.025,.012,.006],[s*.121,-.035,.005,.003]])
    if(jade){
      p.oval(gold,[s*.119,-.054,.001],[.009,.009,.009])
      p.cord(gold,[[s*.119,-.054,0,.003],[s*.127,-.103,-.016,.003]])
      p.oval(rim,[s*.128,-.113,-.021],[.007,.017,.007])
    }
    if(flame&&s===-1) {
      p.cord(0xb5492f,[[-.082,.061,.091,.003],[-.074,.017,.102,.0035],[-.069,-.044,.116,.001]])
      p.oval(gold,[-.12,-.047,.001],[.008,.008,.008])
    }
    if(specs){
      // Wrap the frame around the cheek so both temples meet the ear.
      const lens=[[.013,.018,.146],[.017,.024,.146],[.086,.027,.123],[.098,.019,.116],
        [.095,-.024,.117],[.088,-.032,.121],[.024,-.034,.141],[.014,-.026,.146],[.013,.018,.146]]
      p.cord(ink,lens.map(([x,y,z],i)=>[x*s,y,z,i<4 ? .0065:.0046]),8)
      p.cord(ink,[[s*.094,.015,.117,.008],[s*.115,.013,.074,.008],[s*.115,.011,-.022,.005],[s*.109,-.004,-.046,.005]])
      p.cord(white,[[s*.077,.016,.128,.001],[s*.091,-.005,.123,.002]])
    }
  }
  if(specs)p.cord(ink,[[-.015,.007,.147,.006],[0,.011,.145,.005],[.015,.007,.147,.006]])
  headgear(p,k)
  if(iron&&k.gear!=='fins'){
    p.finish(.004,.021)
    p.profile(hair,[
      [-.183,.026,.057,.057],[-.176,.059,.068,.051],[-.143,.091,.085,.036],
      [-.104,.103,.109,.014],[-.076,.105,.115,.014]
    ],24,(q,a,h,j)=>{
      if(j===4)q[1]+=.061*abs(sin(a))**2-.027*max(0,cos(a))**6
      q[3]*=.82+.18*sin(16*a)
    })
    for(const s of [-1,1]){
      p.cord(hair,[[s*.002,-.07,.133,.01],[s*.029,-.071,.131,.013],
        [s*.049,-.086,.119,.015],[s*.057,-.111,.109,.015]],8)
      p.cord(hair,[[s*.092,-.084,.036,.022],[s*.102,-.042,.035,.016],[s*.103,.008,.028,.007]])
      p.cord(0x5b4c50,[[s*.068,-.093,.103,.002],[s*.057,-.141,.107,.005],[s*.048,-.163,.097,.001]])
    }
  }
  p.finish(0,.01)
  const mouth=p.bone('Expression',head)
  p.oval(0x521f27,[0,0,0],[.038,.007,.006],[0,0,specs ? .04:jade ? .025:-.03])
  p.oval(white,[0,.002,.004],[.032,.0023,.003])
  p.oval(shadow,[0,-.015,-.007],[.016,.002,.003])
  const eyes=p.bone('Eyes',head)
  for(const s of [-1,1]){
    // Ink lashes and angled brows frame real irises and a reflected key.
    const shade=k.id>3?ink:iron?ink:flame?0x661622:jade?0x112137:hair
    const tilt=specs ? .02:jade ? .13:.225
    p.oval(0xfff4e3,[s*.049,0,.115],[.031,.013,.008],[0,s*.418,s*tilt],14)
    p.oval(shade,[s*.043,0,.122],[.013,.014,.005],[0,s*.39,0])
    p.oval(iris,[s*.043,-.002,.124],[.011,.01,.005],[0,s*.39,0])
    p.oval(ink,[s*.043,.001,.128],[.007,.009,.004],[0,s*.39,0])
    p.oval(white,[s*.044-.004,.005,.133],[.0036,.0036,.002],[],8)
    p.cord(ink,[[s*.018,.001,.128,.001],[s*.039,.011,.127,.004],[s*.065,.013+.012*tilt,.115,.005],
      [s*.084,.018+.03*tilt,.099,.001]],6)
    p.cord(shadow,[[s*.039,-.016,.128,.001],[s*.062,-.014,.116,.0024],[s*.071,-.011,.111,.001]])
    p.cord(shade,[[s*.014,.022,.13,.005],[s*.034,.024,.127,specs ? .006:.01],
      [s*.071,.031+.065*tilt,.113,.007],[s*.091,.029+.063*tilt,.086,.001]])
  }
  return {head,mouth,eyes,...hairModel(p,k,head)}
}

function hairModel(p,k,head) {
  const {hair,jade,flame,iron,rim}=k
  const fresh=k.id>3
  if(iron)return {}
  const hairBone=p.bone('Hair',head)
  p.finish(.004,.066)
  p.profile(hair,[[.056,.113,.131,-.006],[.094,.121,.142,-.014],[.15,.103,.117,-.026],
    [.179,.073,.085,-.037],[.192,.005,.005,-.029]],28,(q,a,h,j)=>{
    if(j===0)q[1]-=.085*(1-cos(a))
    if(j===1)q[1]-=.045*(1-cos(a))
    q[3]=.89+.11*cos(21*a)
  })
  if(flame){
    // Staggered, backward-swept, tapered locks, with a narrow warm edge.
    for(let i=0;i<31;i++){
      const a=i*2.4,r=sqrt((i+.5)/31),x=sin(a)*r,z=cos(a)*r
      const rise=.23-.147*r*r+.038*sin(i*5.4)
      const tip=rise+(k.gear==='band'?.028:.082)+.056*cos(i*1.7)
      const tx=.156*x+.049*sin(1.4*i),tz=z*.139-.17+.052*sin(i)
      const rootZ=z*.122-.016
      const path=[[.075*x,.103-.084*r*r,rootZ,.047],
        [.124*x,rise-.07,rootZ-.022,.06],[.144*x,rise-.01,rootZ-.04,.043],
        [tx*.84,rise+.038,tz*.67,.024],[tx,tip,tz,.001]]
      p.cord(i%3===1?(fresh?rim:0xeb2026):hair,path,8)
      p.cord(i%2?(fresh?k.trim:0xff4b13):(fresh?rim:0xff8627),path.slice(1).map(([a,b,c,d],j)=>[a,b+d*.76,c+d*.32,[.014,.013,.008,.001][j]]),5)
    }
    for(const s of [-1,1]) {
      p.cord((fresh?hair:0x9f1020),[[s*.088,.115,.062,.035],[s*.1,.043,.057,.029],[s*.091,-.022,.057,.003]])
      p.cord((fresh?hair:0xe61323),[[s*.062,.14,.083,.042],[s*.075,.071,.111,.029],[s*.063,.029,.134,.001]])
    }
    return {hairBone}
  }
  if(!jade){
    for(let i=0;i<36;i++){
      const a=i*2.4,r=sqrt((i+.5)/36)
      p.cord(i%5===0?(fresh?rim:0x36313e):hair,[
        [.093*r*sin(a),.128-.036*r,.097*r*cos(a)-.011,.036],
        [.116*r*sin(a),.174-.069*r*r,.122*r*cos(a)-.012,.041],
        [.127*r*sin(a)+.037,.209-.096*r*r+.018*sin(i*1.87),.12*r*cos(a)-.047,.003]
      ],7)
    }
    for(let i=-4;i<=4;i++){
      const x=i*.023
      p.cord(hair,[[x-.013,.127,.085,.028],[x,.083,.115-x*x*4,.021],[x+.016,.052+.01*sin(i),.133-x*x*4,.002]])
    }
    return {hairBone}
  }
  for(let i=0;i<19;i++){
    const a=tau*i/19,x=sin(a),z=cos(a)
    p.cord(i%3===0?(fresh?rim:0x08a39e):hair,[
      [.12*x,.066-.083*(1-z),.125*z-.007,.015],
      [.107*x,.122-.059*(1-z),.102*z-.04,.034],
      [.065*x,.161,.068*z-.068,.031],[0,.154,-.099,.018]
    ])
  }
  for(const s of [-1,1]){
    p.cord((fresh?hair:0x047386),[[0,.172,.031,.037],[s*.067,.109,.097,.04],[s*.091,.043,.105,.031],
      [s*.106,-.052,.077,.018],[s*.102,-.145,.126,.001]],8)
    p.cord((fresh?rim:0x11c6c1),[[s*.01,.163,.065,.005],[s*.052,.11,.126,.009],[s*.079,.054,.134,.006],[s*.104,-.07,.088,.002]])
  }
  p.oval(gold,[0,.157,-.121],[.066,.064,.065])
  const tail=p.bone('High ponytail',hairBone)
  p.finish(.004,.104)
  for(let i=0;i<10;i++){
    const x=sin(tau*i/10),z=cos(tau*i/10)
    p.cord(i%4===0?(fresh?rim:0x10b8ae):i%4===1?(fresh?hair:0x05475f):hair,[
      [x*.022,0,z*.031,.027],[x*.039,.075,z*.044-.089,.046],
      [x*.044,.065,z*.052-.198,.052],[x*.045,-.106,z*.047-.311,.048],
      [x*.051,-.289,z*.046-.343,.041],[x*.082,-.447,z*.042-.399,.033],
      [x*.073,-.511,z*.034-.482,.021],[x*.048,-.543+.042*x,z*.047-.612+.065*x,.001]
    ],7)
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
    const gathers=clamp((.34-y)*5)
    const fold=((.005*sin(13*a+y*13)+.003*cos(23*a-y*23))*(.5+side*.36+gathers*.69)+
      .0045*gathers*sin(83*y+side*9))*smooth(y/.13)
    const fit=jade?1-.163*clamp(1-abs(y-.196)*6):iron?1.048:1
    const chest=clamp(1-abs(y-.41)*10)
    const mass=.018*chest*front**3*clamp(side*4)
    // The loose tee hem crosses the top of the independently turning hips.
    const hem=specs ? .045*(1-smooth(y/.18)):0
    return [(at(1)*w*fit+fold+offset+hem)*sin(a),y,
      at(3)+(at(2)*sqrt(w)*fit+mass+fold+offset+hem)*cos(a),
      .91+.064*cos(14*a+y*19)+fold*11-.16*clamp((y-.534)*11)-.24*clamp((.062-y)*27)]
  }
  p.profile(skin,[[.457,.083,.081],[.562,.112,.092],[.637,.091,.079,-.008],
    [.684,.078,.072],[.747,.081,.068]],20,(q,a,h)=>{q[0]*=w;q[3]=.92-.28*clamp((h-.655)*15)})
  // A continuous undershirt covers the core, with a physical collar.
  p.fill(40,28,iron||flame?0x1f1e2c:jersey,(u,v)=>fabric(tau*u,.622*v),true)
  if(flame||iron){
    // Both sides of the sleeveless jacket follow the same cut line.
    const gap=y=>.18+.093*sin(y*13)+.33*smooth((y-.39)/.19)
    p.fill(48,28,jersey,(u,v)=>{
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
      p.oval((k.id>3?jersey:0x322e42),[0,.524,-.15],[.189,.159,.121],[-.29,0,0],24)
      for(const s of [-1,1]){
        p.cord((k.id>3?jersey:0x4a4151),[[s*.064,.538,.123,.038],[s*.118,.607,.056,.058],
          [s*.171,.614,-.053,.074],[s*.143,.532,-.189,.072],[0,.467,-.213,.056]],12)
        p.finish(.002,.072)
        p.cord(trim,[[s*.044,.521,.145,.009],[s*.091,.627,.101,.013],
          [s*.139,.675,-.056,.013],[s*.143,.625,-.166,.011],[0,.617,-.235,.011]],8)
        p.cord(ink,[[s*.069,.561,.148,.009],[s*.092,.455,.189,.007],[s*.069,.321,.189,.007]])
        p.plate(gold,[s*.069,.313,.19],[.009,.02,.009])
      }
    }
  }else if(jade){
    // Short kimono, crossed lapels, contrasting obi and brass knot.
    for(const s of [-1,1]){
      const lapel=Array.from({length:14},(_,i)=>{
        const t=i/13,h=mix(.174,.612,t)
        const a=s*(1.78*t-1.04)
        const [x,y,z]=fabric(a,h,s>0 ? .016:.006)
        return [x,y,z,.028]
      })
      p.finish(.002,.072)
      p.cord(0x15203b,lapel,9)
      p.cord(trim,lapel.map(([x,y,z])=>[x+s*.011,y,z+.022,.006]))
      p.cord(0xffd353,lapel.map(([x,y,z])=>[x-s*.015,y,z+.021,.004]))
    }
    p.finish(.004,.05)
    p.profile(black,[[.045,.177,.148],[.086,.161,.147],[.134,.171,.149],[.203,.154,.132]],24)
    p.profile(0x21405d,[[.124,.174,.152],[.15,.169,.145]],24,(q,a)=>{q[1]+=.026*sin(a)})
    p.profile(gold,[[.112,.173,.152],[.122,.174,.154]],24)
    p.plate(ink,[-.086,.116,.143],[.048,.043,.018],[0,-.37,PI/4])
    p.plate(gold,[-.094,.116,.157],[.032,.032,.017],[0,-.37,PI/4])
    p.plate((k.id>3?trim:0x0da39a),[-.103,.116,.171],[.019,.019,.013],[0,-.37,PI/4])
  }else{
    p.finish(.003,.042)
    p.fill(40,3,0xe5e4ec,(u,v)=>fabric(tau*u,.027*v,.005),true)
    p.profile(0xe6e5ee,[[.557,.13,.118],[.592,.11,.091],[.621,.091,.08],[.614,.075,.069]],22,
      (q,a)=>{q[1]-=.026*cos(a);q[2]+=.013*cos(a)})
    for(const s of [-1,1])for(const z of [-.024,.018]){
      p.cord(ink,[[s*.062,.618,z,.008],[s*.127,.605,z,.009],[s*.192,.566,z,.009]],6)
    }
  }
  if(k.gear==='scarf'||k.gear==='collar'||k.gear==='mask'){
    p.finish(.004,.042)
    for(let j=0;j<3;j++){
      const h=.539+j*.043,r=.179-.023*j
      p.profile(j===1?jersey:trim,[[h,r,.153],[h+.042,r+.006,.152],[h+.059,r-.009,.149]],24,
        (q,a)=>{q[1]+=.029*sin(a+j*.89)})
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
  ],22,(q,a,h)=>{
    const flex=clamp(1-abs(h+.211)*12)
    const broad=clamp(1-abs(h+.044)*14)
    q[0]=w*(q[0]*(1-.089*flex*cos(2*a))+s*(.013*broad+.006*flex))
    q[2]=w*(q[2]+.019*flex*max(0,cos(a))**5)
    q[3]=.96+.078*sin(3*a+17*h)-.14*broad*max(0,-s*sin(a))
    if((jade||specs)&&h>-.176)q[4]=jersey
  })
  if(specs||jade){
    const loose=jade ? .124:.098
    p.finish(.006,.034)
    p.profile(jersey,[[-.202,.061,.07],[-.222,loose,loose+.009],[-.201,loose,loose+.008],[-.158,.097,.099],
      [-.113,.095,.102],[-.089,.102,.115],[-.063,.099,.11],[-.036,.103,.12],[.018,.092,.102],
      [.048,.075,.087],[.073,.046,.051],[.078,.005]],22,
      (q,a,h)=>{q[3]=.92+.071*sin(6*a+h*27);q[1]+=.008*sin(a*4)})
    if(jade){
      p.profile(black,[[-.221,.127,.136],[-.177,.113,.119]],20)
      p.profile(trim,[[-.222,.128,.137],[-.208,.126,.134]],20)
      p.profile(gold,[[-.19,.12,.126],[-.184,.118,.126]],20)
    }else{
      p.finish(.0006,.031)
      for(const z of [-.023,.018]){
        p.cord(ink,[[.008*s,.083,z,.01],[.067*s,.061,z,.01],[.096*s,.012,z,.01],
          [.104*s,-.043,z,.009],[.096*s,-.134,z,.009],[.101*s,-.212,z,.009]],6)
      }
    }
  }else{
    p.finish(.003,.058)
    p.profile(black,[[-.208,.09,.119],[-.169,.09,.101],[-.141,.087,.096]],18,q=>{q[0]*=w;q[2]*=w})
    for(const h of [-.207,-.175])
      p.profile(trim,[[h,.092,.121],[h+.01,.092,.12]],18,q=>{q[0]*=w;q[2]*=w})
  }
  if(k.gear==='pauldrons'||k.gear==='fins'){
    p.oval(ink,[0,-.007,0],[.159,.137,.144])
    p.profile(jersey,[[-.085,.158,.161],[.011,.177,.169],[.112,.122,.137],[.138,.061,.069]],12)
    p.profile(trim,[[-.081,.162,.167],[-.043,.169,.171]],12)
    if(k.gear==='fins')p.cord(k.rim,[[s*.089,.06,0,.06],[s*.121,.161,0,.037],[s*.155,.248,-.026,.002]])
  }
  const fore=p.bone('Forearm')
  p.finish(.005,.047)
  p.profile(skin,[[-.3,.045,.041],[-.256,.046,.042],[-.206,.052,.049],[-.15,.061,.058],
    [-.105,.071,.068],[-.063,.073,.073],[-.028,.068,.069],[.015,.056,.062],[.048,.034,.038],[.057,.001]],16,
    (q,a,h)=>{q[0]*=w;q[2]*=w;q[3]=.91+.081*sin(4*a+21*h)})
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
    p.profile(0xddd7d0,[[-.32,.044],[-.236,.05],[-.156,.061],[-.098,.069],[-.082,.067]],18)
    for(let i=0;i<8;i++){
      const h=-.311+.027*i,r=.047+.0034*i
      p.profile(i===1?trim:white,[[h,r],[h+.031,r+.003]],18,(q,a)=>{
        q[1]+=(i%3===1 ? .017:-.016)*sin(a)
        q[3]=.84+.12*sin(a*.7)
      })
    }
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
  const scale=iron?1.4:flame?1.24:jade ? .99:1
  p.finish(.004,iron ? .213:flame ? .106:.046)
  p.plate(glove,[0,-.069,.009],[.071*scale,.077*scale,.052*scale],[0,0,0],.56)
  for(let i=0;i<4;i++){
    const x=s*(i-1.5)*.035*scale
    const len=(i===3 ? .128:.148)*scale
    p.plate(iron?gold:glove,[x,-len+.027*scale,-.014*scale],[.019*scale,.044*scale,.034*scale],
      [0,0,s*.041*(i-1.5)],.48)
    p.plate(iron?black:flame?(k.id>3?jersey:0x981d10):skin,[x,-len+.033,.031*scale],[.018*scale,.036*scale,.024*scale],[.24,0,0],.53)
  }
  p.cord(glove,[[-s*.045,-.026,.022,.024],[-s*.066*scale,-.059,.041,.032*scale],
    [-s*.049,-.091,.061*scale,.027*scale],[-s*.009,-.096,.062*scale,.018],[-s*.003,-.091,.059*scale,.003]],9)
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
  p.finish(.005,.039)
  const shape=(q,a,h)=>{
    const seam=max(0,s*sin(a))
    const bag=jade ? .002:.009
    const gathers=clamp((-.18-h)*3.5)
    const folds=bag*(.68*sin(a*8+9*h)+gathers*(sin(71*h+4*sin(a))+sin(13*a-19*h)*.55))
    q[0]=(q[0]+folds*sin(a))*w
    q[2]=(q[2]+folds*cos(a))*w
    q[3]*=.89+.05*cos(7*a)+folds*8
    if(seam>.955)q[4]=iron?0x29302a:jade?trim:specs?0x454e72:0x241d36
  }
  p.profile(lower,[[-.527,.022,.025],[-.509,.067,.071],[-.473,.082,.091,.011],
    [-.426,.085,.093,.007],[-.388,.091,.103,.004],[-.346,.098,.119],[-.292,.105,.125,.001],
    [-.237,.108,.128,.004],[-.182,.117,.134],[-.115,.118,.139,-.01],[-.062,.119,.141,-.014],
    [.016,.109,.127,-.017],[.06,.078,.086],[.074,.005]],24,shape)
  if(iron){
    p.finish(.004,.051)
    p.profile(0x242427,[[-.337,.113,.124],[-.285,.116,.138]],18,shape)
    p.plate(0x535b47,[s*.116,-.219,.009],[.049,.113,.099],[0,.04*s,.03])
    p.plate(0x353b2d,[s*.151,-.169,.01],[.026,.043,.106])
    p.plate(0x24242b,[s*.171,-.201,.017],[.011,.041,.022])
    p.oval(trim,[s*.183,-.2,.017],[.005,.013,.013])
    p.plate(0x342d2b,[0,-.444,.095],[.087,.09,.041])
    p.plate(0x544b47,[0,-.452,.132],[.057,.066,.016])
  }
  if(flame){
    p.profile(ink,[[-.395,.106,.125],[-.352,.105,.122]],18,shape)
    p.profile(trim,[[-.372,.108,.131],[-.358,.108,.132]],18,shape)
    p.plate(0x24222c,[0,-.465,.092],[.073,.068,.024])
  }
  if(jade||specs){
    const color=jade?white:0x828ba7
    p.finish(.001,.047)
    p.cord(color,[[s*.103*w,.013,.04,.008],[s*.12*w,-.153,.039,.009],
      [s*.105*w,-.291,.036,.009],[s*.093*w,-.405,.031,.007],[s*.084*w,-.467,.022,.007]])
  }
  const shin=p.bone('Shin')
  p.finish(.005,.032)
  p.profile(lower,[[-.47,.041,.039],[-.424,.057,.062],[-.377,.059,.067],[-.346,.063,.062],
    [-.298,.066,.068,-.003],[-.241,.069,.079,-.014],[-.183,.08,.091,-.017],
    [-.131,.083,.097,-.021],[-.073,.076,.082,-.012],[-.041,.074,.081],
    [.01,.078,.084,.006],[.049,.054,.059],[.064,.005]],22,shape)
  if(jade||specs)p.cord(jade?white:0x828ba7,[[s*.076*w,-.027,.027,.007],[s*.079*w,-.146,.018,.007],
    [s*.069*w,-.254,.023,.007],[s*.052*w,-.397,.028,.006]])
  if(!specs){
    const high=jade?-.241:iron?-.205:-.298
    p.finish(.005,.104)
    p.profile(boot,[[-.448,.066,.079],[-.352,.073,.081],[-.286,.078,.088,-.006],
      [high,.085,.099,-.012],[high+.026,.079,.095,-.009]],18,q=>{q[0]*=w;q[2]*=w})
    p.profile(iron?0x181622:trim,[[high-.036,.086,.103,-.01],[high-.01,.091,.107,-.011]],18,q=>{q[0]*=w;q[2]*=w})
  }
  const shoe=p.bone('Sole')
  p.finish(.005,.076)
  const sole=iron?0x19171d:jade?ink:white
  const shapeShoe=(q,a)=>{
    q[0]*=w*(.975+.145*cos(a)-.078*cos(a)**2)
    q[1]+=.026*max(0,cos(a))**5
  }
  p.profile(ink,[[-.108,.019,.041,.066],[-.108,.074,.17,.069],[-.097,.081,.18,.067]],24,shapeShoe)
  p.profile(sole,[[-.098,.082,.181,.067],[-.066,.083,.183,.067],[-.052,.079,.179,.067]],24,shapeShoe)
  p.profile(boot,[[-.057,.081,.179,.068],[-.034,.079,.177,.066],[-.01,.079,.161,.056],
    [.016,.074,.14,.033],[.049,.072,.113,.009],[.094,.072,.09,-.009],[.102,.049,.062,-.009]],24,shapeShoe)
  p.profile(specs?0xf0f0ee:ink,[[.066,.076,.101,-.008],[.104,.078,.094,-.01],[.11,.048,.059]],18,shapeShoe)
  p.finish(.001,.094)
  for(let i=0;i<5;i++){
    const y=.073-.019*i,z=.099+.021*i
    p.cord(iron?0x97948a:specs?0xc0c7d4:white,[[-.038,y,z,.005],[0,y+.009,z+.012,.006],[.04,y,z,.005]],6)
  }
  for(const j of [-1,1]){
    p.cord(iron?black:specs?0x25498a:white,[[j*.066*w,.045,-.067,.008],
      [j*.082*w,-.012,.016,.016],[j*.081*w,-.031,.119,.005]])
    if(iron)p.plate(gold,[j*.081*w,.026,.037],[.009,.011,.019])
  }
  return {thigh,shin,shoe}
}

function makeActor(root,id){
  const {look,type,height,focus,walk}=roster[id]
  const k={...look,id,type,focus,walk,flame:type==='striker',jade:type==='dancer',iron:type==='titan',specs:id===3}
  const p=new Surface()
  const core=torso(p,k)
  const face=headModel(p,k,core.body)
  const sides=[-1,1].map(s=>({...arms(p,k,s),...legs(p,k,s),anchor:vec()}))
  const mesh=p.mesh(root,paint(),'Fighter '+id)
  face.head.position.set(0,.782,.02)
  face.head.scale.setScalar(k.specs?1.098:k.iron?1.055:1)
  face.eyes.position.set(0,0,0)
  face.mouth.position.set(0,-.089,.118)
  if(face.tail)face.tail.position.set(0,.15,-.153)
  const targets={fist:vec(),foot:vec(),body:vec(),face:vec()}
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
  weight=mix(weight,-.096,fall)
  mesh.position.set(x,y,index?-.037:.037)
  mesh.scale.set(facing*scale,scale,scale)
  hips.position.set(weight,height,0)
  hips.rotation.set(.041,.73+.085*moving-.29*kickPose,-.051-.12*kickPose+.82*fall,'ZYX')
  body.position.copy(hips.position)
  const turn=(iron ? .83:jade ? .55:specs ? .97:.726)+.051*sway-.083*moving
    -.53*straight-.22*kickPose+.28*wind+.58*longArm+.19*block-.37*win
  let lean=.17+.033*breath+.11*walk*sign+.406*rush*sign+.53*low+.072*straight
    -.317*kickPose+.23*longArm-.141*wind-.173*block-.532*damaged-.22*win
  lean=mix(lean,-1.44+.11*win,fall)
  body.rotation.set(.047+.082*damaged+.063*low,turn,-lean,'ZYX')
  // Head counter-rotates through a shoulder turn to keep the eyes on target.
  const lift=.11-.24*low-.31*damaged-.112*win+.131*wind+.033*sway
  const angle=1.096+.08*straight-.12*damaged-.387*win+.023*breath
  headOrientation.setFromEuler(euler.set(lift,angle,-.043+.108*moving+.119*wind+1.317*fall,'ZYX'))
  head.quaternion.copy(body.quaternion).invert().multiply(headOrientation)
  const blink=clamp(1-abs((now+index*.83)%3.71-.084)/.061)
  eyes.scale.y=1-.84*max(blink,damaged,fall)
  mouth.scale.y=1+2.55*hit+.74*wind+2.27*damaged+.93*win
  mouth.position.y=-.089-.01*hit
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
    let yaw=lead?1.47:.24
    let tip=.344*liftStep
    ankle.set(s*spread+walk*.201*travel,.109+.167*liftStep,-s*.149)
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

    shoulder.set(s*.232*k.build,.518,0).applyQuaternion(body.quaternion).add(body.position)
    // Each fighter has a different idle silhouette and rhythm. The visible
    // hand stays below the chin, the leading hand projects into open space.
    const bob=.025*sin(beat+.37*s)+scatter
    if(lead){
      wrist.set(iron ? .51:jade ? .616:specs ? .405:.55,height+(iron ? .43:jade ? .405:.521)+bob,-.117)
    }else{
      wrist.set(iron ? .133:jade ? .151:specs ? .153:.181,height+(iron ? .296:jade ? .287:.393)-bob,.296)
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
  out.fist.set(0,iron?-.197:-.147,0).applyMatrix4(lead.hand.matrixWorld)
  out.foot.set(0,-.037,.228).applyMatrix4(lead.shoe.matrixWorld)
  out.face.set(0,0,.119).applyMatrix4(head.matrixWorld)
  out.body.set(0,.318,.033).applyMatrix4(body.matrixWorld)
}

export function createFighters(scene){
  const root=new T.Group(), actors=[]
  root.name='Fighters'
  scene.add(root)
  return {
    root,
    getTarget(index,bone){
      return actors[index]?.targets[bone]?.clone()??vec()
    },
    update(g,t=g.frame/60,dt=1/60){
      const light=scene.children.find(node=>node.isPointLight)
      g.players.forEach((p,i)=>{
        if(actors[i]?.k.id!==p.id){
          actors[i]?.dispose()
          actors[i]=makeActor(root,p.id)
        }
        pose(actors[i],p,i,g,t,clamp(dt,0,.08),light)
      })
    },
    dispose(){
      for(const actor of actors)actor.dispose()
      actors.length=0
      root.removeFromParent()
    }
  }
}
