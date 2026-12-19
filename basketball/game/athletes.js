import * as T from 'three'

// Body measurements in metres at the neutral rig height of 1.91 m. All
// segments are authored in the same pose, looking along local positive Z.
export const athletes = [
  { name:'JET', number:'07', height:.997, build:1, skin:0xd89161, lip:0xa95744 },
  { name:'NOVA', number:'23', height:.97, build:.916, skin:0xa35b39, lip:0x73352e },
  { name:'KING', number:'34', height:1.098, build:1.115, skin:0x79402a, lip:0x582b25 },
]
const ink = 0x101319, rubber = 0x262834, white = 0xf7f8f4
const kits = [
  { base:0xffbb0e, trim:ink, edge:white, stripe:0xd98b07 },
  { base:0x194fd1, trim:white, edge:0x071c53, stripe:0x0b3099 }
]
const { sin, cos, sqrt, abs, PI, max, min, pow } = Math
const tau = 2*PI
const vec = (x,y,z) => new T.Vector3(x,y,z)
const clamp = x => max(0,min(1,x))
const mix = (a,b,t) => a+(b-a)*t

// Combine all of a bone's details into a single indexed draw. Profile rows
// describe cross-sections from bottom to top, optionally shifted off-axis.
class Surface {
  xyz = []
  rgb = []
  uv = []
  faces = []
  seams = []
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
        this.uv.push(u,v)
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
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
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
    const mesh = new T.Mesh(geo,material)
    mesh.name = name
    mesh.castShadow = !['Eyes','Compression band','Hair','Waistband'].includes(name)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

// Red holds relief and green holds microsurface roughness. Mip filtering
// takes the pores, sweat, knitted holes and leather grain out at a distance.
function microtexture(kind,repeatX,repeatY) {
  let seed = 974
  const random = () => (seed = Math.imul(seed,16807)>>>0)/4294967296
  const data = new Uint8Array(128*128*4)
  for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
    const i = (128*y+x)*4
    const noise = random()
    const dx = (x+4*(Math.floor(y/8)%2))%8-3.5, dy = y%8-3.5
    const r = sqrt(dx*dx+dy*dy)
    let h=.48+.35*noise, rough=.39+.14*noise
    if(kind==='mesh') {
      h=.39+.13*sin(tau*(x+y)/4)+.36*clamp(r-1.2)
      rough=.79+.12*noise
    } else if(kind==='leather') {
      h=.08+.82*sqrt(max(0,1-r*r/16))+.1*noise
      rough=.54+.14*noise
    } else if(noise>.98) {
      h=1
      rough=.23
    }
    data[i]=255*h
    data[i+1]=255*rough
    data[i+2]=data[i+3]=255
  }
  const map = new T.DataTexture(data,128,128)
  map.generateMipmaps = true
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(repeatX,repeatY)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export function materials() {
  function finish(roughness) {
    return new T.MeshStandardMaterial({vertexColors:true,roughness})
  }
  function grain(type,x,y,depth) {
    const bumpMap = microtexture(type,x,y)
    return new T.MeshStandardMaterial({vertexColors:true,bumpMap,bumpScale:depth,roughnessMap:bumpMap})
  }
  return {
    skin:grain('skin',2,2,.000065), knit:grain('mesh',11,7,.00029),
    leather:grain('leather',11,6,.00047), cloth:finish(.79),
    hair:finish(.63), shoe:finish(.55), eye:finish(.24)
  }
}

// Stitched athletic lettering follows the jersey surface instead of floating
// on planes. Each character is a set of strokes on a 6 by 10 grid.
const strokes = {
  0:['081959686150100108'], 2:['081959686655021060'],
  3:['0819596866552535556461501001'], 4:['4940','490363'], 7:['09696820'],
  A:['003960','1353'], E:['69090060','0555'], I:['0969','3930','0060'],
  J:['09696150201001'], K:['0900','690460'], N:['00096069'], O:['0819596861100008'],
  P:['00095968655404'], T:['0969','3930'], V:['093069'], G:['6819080110606434'],
}
strokes.O=strokes[0]
function label(surface,word,center,width,height,weight,back,base,edge,point) {
  const count=word.length, step=width/count
  const glyph=step*.69
  for(let c=0;c<count;c++) {
    const paths=strokes[word[c]]
    if(!paths) continue
    const origin=(c+.5-count/2)*step
    for(const path of paths) {
      const samples=[]
      for(let i=0;i<path.length;i+=2) {
        const x=origin+(Number(path[i])/6-.5)*glyph
        const y=center+(Number(path[i+1])/9-.5)*height
        samples.push([x,y])
      }
      for(const [fill,w,offset] of [[edge,weight*1.34,.0036],[base,weight,.0052]]) {
        if(!fill) continue
        for(let i=1;i<samples.length;i++) {
          const [x0,y0]=samples[i-1], [x1,y1]=samples[i]
          const dx=x1-x0, dy=y1-y0, len=Math.hypot(dx,dy)
          if(len===0) continue
          surface.fill(1,Math.ceil(len/.015),fill,(u,v)=>{
            const t=v+(v-.5)*w*.69/len, f=(u-.5)*w/len
            const x=x0+dx*t+dy*f, y=y0+dy*t-dx*f
            return point(x,y,back,offset)
          })
        }
      }
    }
  }
}

function torso(root,mat,id,style,kit) {
  const p = new Surface(), neck = new Surface()
  const {skin,build:w,name,number} = style
  const {base,trim,edge,stripe} = kit
  // Jacket cross-sections vary with the athlete's build and spine.
  const rows = [
    [.003,.173,.132,-.008],[.061,.182,.13,-.004],[.094,.17,.117,-.004],
    [.14,.187,.131,-.01],[.18,.18,.126,-.006],[.215,.184,.131,-.002],
    [.25,.175,.124,-.002],[.335,.182,.126,0],[.422,.203,.145,.001],
    [.47,.208,.143,.001],[.521,.198,.124,0],[.568,.192,.097,-.007],
    [.593,.163,.078,-.009],[.621,.093,.067,-.01]
  ]
  function cloth(a,h) {
    let i=1
    while(i<rows.length-1 && rows[i][0]<h)i++
    const lo=rows[i-1], hi=rows[i], t=clamp((h-lo[0])/(hi[0]-lo[0]))
    const at=k=>mix(lo[k],hi[k],t)
    const side=sin(a), front=cos(a)
    const taper=id===1 ? 1-.088*clamp(1-abs(h-.25)*5) : 1
    const gathers=clamp(1-abs(h-.16)*6)
    const fold=.0045*sin(16*a+12*h)+.0024*sin(22*a-9*h)+.002*sin(33*a+16*h)
    const print = clamp((h-.168)*29)*clamp((abs(front)-.52)*4)
    const drape = (fold*(.26+.62*abs(side)+.77*gathers)
      +gathers*(.005*sin(81*h+5*side)+.004*cos(128*h-9*side)))*(1-.88*print)
    const rx=at(1)*w*taper
    const rz=at(2)*sqrt(w)*(id===1 && front>0 ? 1+.107*clamp(1-abs(h-.44)*10) : 1)
    const x=(rx+drape)*side
    const z=at(3)+(rz+drape)*front
    const ao=1+.033*sin(21*a+4*h)+.055*sin(10*a-5*h)+drape*9
      -.31*clamp(1-abs(h-.092)*42)-.18*clamp((h-.56)*13)
    return [x,h,z,ao]
  }
  const neckline=a=>.617-.087*max(0,cos(a))**7-.022*max(0,-cos(a))**3
  const rings=Array.from({length:28},(_,i)=>[mix(.004,.621,i/27),1,1])
  p.profile(base,rings,44,(pos,a,h)=>{
    const [x,y,z,ao]=cloth(a,h<.489 ? h : mix(.489,neckline(a),clamp((h-.489)/.132)))
    pos[0]=x; pos[1]=y; pos[2]=z; pos[3]=ao
    if(abs(cos(a))<.32) pos[4]=stripe
  })
  // Side panels, piping, neckline and waistband.
  for(const side of [-1,1]) {
    for(const [start,end,tint] of [[-.225,.225,trim],[-.25,-.215,edge],[.215,.25,edge]]) {
      p.fill(2,19,tint,(u,v)=>{
        const a=side*PI/2+mix(start,end,u)
        const q=cloth(a,mix(.015,.466,v))
        q[0]+=side*.0025
        return q
      })
    }
    const seam=[]
    for(let i=0;i<=18;i++) {
      const t=i/18, a=side*mix(.71,2.43,t)
      const y=.586-.142*sin(PI*t)
      const [x,,z]=cloth(a,y)
      seam.push([x*1.013,y,z*1.018,.012])
    }
    p.cord(trim,seam,8)
    p.cord(edge,seam.map(([x,y,z])=>[x*.971,y-.009,z*1.085,.004]),6)
  }
  const collar=[]
  for(let i=0;i<=44;i++) {
    const a=i*tau/44
    const [x,y,z]=cloth(a,neckline(a))
    collar.push([x,y,z,.013])
  }
  p.cord(trim,collar,8)
  p.cord(edge,collar.map(([x,y,z])=>[x*1.053,y-.011,z*1.064,.0045]),6)
  const typeAt=(x,y,back,offset)=>{
    const a=back ? PI : 0
    const halfWidth=cloth(PI/2,y)[0]
    const q=cloth(a+Math.asin(max(-.98,min(.98,x/halfWidth))),y)
    q[2]+=back ? -offset : offset
    q[0]=back ? -x : x
    q[3]=1
    return q
  }
  for(const back of [false,true]) {
    label(p,back?name:'TAIPEI',back ? .482 : .435,back ? .174 : .248,.044,.009,back,trim,null,typeAt)
    label(p,number,back ? .333 : .302,back ? .252 : .19,back ? .194 : .157,back ? .028 : .023,back,trim,edge,typeAt)
  }
  const neckBuild=id===1 ? .84 : id===2 ? 1.03 : .91
  neck.fill(44,2,skin,(u,v)=>{
    const a=tau*u
    const [x,y,z]=cloth(a,neckline(a))
    return [mix(x,.082*neckBuild*sin(a),v),mix(y,.64,v),
      mix(z,.076*neckBuild*cos(a)-.003,v),.74+.25*sin(PI*v)]
  },true)
  neck.profile(skin,[
    [.636,.082,.076,-.003],[.662,.071,.067,0,0,.96],[.692,.068,.062,.003,0,.71],
    [.733,.074,.066,.009,0,.56],[.785,.061,.051,.011,0,.36]
  ],24,(q,a,h)=>{
    q[0]*=neckBuild
    q[2]=q[2]*neckBuild+.004*cos(5*a)*max(0,cos(a))*clamp((h-.64)*23)
  })
  const body=p.mesh(root,mat.knit,'Uniform')
  neck.mesh(body,mat.skin,'Neck')
  return body
}

function headModel(body,mat,style,id) {
  const {skin,lip} = style
  const king=id===2, nova=id===1, p=new Surface(), hair=new Surface(), eyes=new Surface()
  const dark=0x100e10, roots=0x21171a
  const profile=[
    [-.118,.009,.011,.061,0,.42],[-.112,.033,.042,.047,0,.64],
    [-.099,.046,.064,.031,0,.93],[-.084,.06,.074,.017,0,.9],
    [-.069,.069,.08,.011],[-.055,.073,.086,.005],
    [-.043,.077,.091,-.004],[-.029,.081,.094,-.004],
    [-.018,.082,.097,-.006],[-.008,.081,.096,-.008,0,.93],
    [.004,.081,.095,-.009,0,.77],[.011,.08,.098,-.008,0,.79],
    [.019,.081,.101,-.006],[.033,.082,.102,-.006],
    [.056,.082,.102,-.007],[.078,.075,.096,-.011],
    [.101,.059,.074,-.016],[.118,.028,.039,-.015],[.12,.001,.001,-.013]
  ]
  p.profile(skin,profile,40,(q,a,h)=>{
    const x=abs(q[0]), forward=max(0,cos(a))
    const ridge=clamp(1-abs(x-.041)/.029), cheek=clamp(1-abs(h+.025)/.027)
    q[2]+=forward*(.011*ridge*cheek+.005*ridge-.008*ridge*clamp(1-abs(h-.002)/.013))
    q[3]*=1-.14*(1-forward)-.2*ridge*clamp(1-abs(h-.004)/.017)
    if(h>.021-.038*(1-cos(a))) {
      const shade=clamp((h-.046+.04*(1-cos(a)))*49)
      q[3]*=1-.92*shade
      if(shade===1)q[4]=roots
    }
    if(h<-.04) q[0]*=king?1.05:nova ? .904 : .956
  })
  // Nasal bridge, alae, philtrum and separate upper/lower lips.
  p.profile(skin,[
    [-.047,.006,.007,.089,0,.54],[-.041,.014,.013,.094,0,.72],
    [-.036,.016,.016,.098],[-.03,.014,.018,.099],
    [-.022,.011,.016,.095],[-.003,.01,.013,.088],
    [.012,.011,.012,.086],[.024,.014,.007,.087]
  ],14,(q)=>{if(id!==0) q[0]*=1.13})
  p.oval(lip,[0,-.072,.092],[.021,nova ? .0065 : .0048,.005])
  p.oval(0x3f1615,[0,-.066,.094],[.026,.0027,.003])
  for(const s of [-1,1]) {
    p.oval(skin,[s*.013,-.038,.094],[.008,.008,.011])
    p.oval(0x452119,[s*.011,-.043,.102],[.005,.0019,.0025],[-.4,0,0])
    p.oval(lip,[s*.011,-.062,.092],[.015,.004,.006],[0,s*.09,-s*.15])
    p.oval(skin,[s*.082,-.014,-.004],[.014,.032,.018],[.05,0,-s*.18])
    p.oval(lip,[s*.089,-.012,.006],[.005,.017,.01],[.13,0,-s*.22],8,.61)
    p.oval(white,[s*.084,-.036,.01],[.003,.003,.003])
    // Upper and lower lids are tapered to avoid oversized, spherical eyes.
    const eyelid=[],brow=[]
    for(let i=0;i<=8;i++) {
      const t=i/8, dx=t-.5
      const x=(.017+.034*t)*s
      const z=.085-.009*t-.005*dx*dx
      eyelid.push([x,.0035+.006*sin(t*PI)+.004*dx,z,.00155])
      brow.push([x+.008*s*t,.014+.009*t+.003*sin(PI*t),.094-.019*t*t,.0054-.003*t])
    }
    p.cord(dark,brow)
    eyes.cord(dark,eyelid,5)
    eyes.oval(0xe3d8c8,[s*.033,.002,.079],[.016,.005,.0035],[0,s*.31,s*.11],8)
    eyes.oval(0x3e2419,[s*.031,.002,.082],[.0066,.005,.002],[0,s*.27,0],8)
    eyes.oval(0x0a090a,[s*.031,.002,.0836],[.0038,.0038,.0013],[0,s*.27,0],6)
    eyes.oval(white,[s*.03-.001,.004,.0848],[.0012,.001,.0007],[],4)
  }
  const head=p.mesh(body,mat.skin,'Face')
  head.position.set(0,.794,.027)
  head.scale.set(nova ? .982 : king?1.054:1.024,1,1)
  head.eyes=eyes.mesh(head,mat.eye,'Eyes')
  // Scalp extends lower at the nape and over each temple.
  hair.fill(32,10,dark,(u,t)=>{
    const a=tau*u, back=(1-cos(a))*.5
    const b=mix(.425-1.20*back+.016*cos(6*a),PI/2,t)
    return [.092*sin(a)*cos(b),.128*sin(b),.117*cos(a)*cos(b)-.008,.91+.11*cos(17*a)]
  },true)
  if(id===0) {
    hair.profile(ink,[[.031,.092,.113,-.006],[.034,.095,.119,-.006],
      [.071,.093,.118,-.009],[.074,.091,.11,-.009]],32,
      (q,a)=>{q[1]-=.027*(1-cos(a))})
    for(let i=0;i<52;i++) {
      const a=i*2.39996, r=sqrt((i+.5)/52)
      const x=sin(a)*r,z=cos(a)*r,h=sqrt(1-r*r)
      const base=[.077*x,.043+.064*h,-.019+.093*z]
      const lock=[]
      for(let j=0;j<=5;j++) {
        const t=j/5
        lock.push([base[0]+.029*x*t+.018*sin(5*t+a)+.021*t,
          base[1]+.035*sin(PI*t)+.011*t+.004*cos(i),
          base[2]+.033*z*t-.021*t,.022*pow(1-t,.66)])
      }
      hair.cord(i%5===0?0x2a2425:dark,lock,6)
    }
    for(let i=0;i<7;i++) {
      const x=.017*i-.045
      hair.cord(i%3===2?roots:dark,[
        [x,.102,.051,.009],[x+.013,.091,.082,.008],
        [x+.018,.067,.102-4*x*x,.005],[x+.013,.046+.013*sin(4*i),.1-4*x*x,.0004]
      ])
    }
  } else if(nova) {
    for(let i=0;i<24;i++) {
      const a=tau*i/24
      const row=[]
      const low=.425-.62*(1-cos(a))
      for(let j=0;j<11;j++) {
        const t=j/10,b=mix(low,1.53,t)
        row.push([.095*sin(a)*cos(b),.131*sin(b),.119*cos(a)*cos(b)-.008-.053*t*t*t,.0085])
      }
      hair.cord(i%4===1?0x4f1b25:roots,row,6)
    }
    hair.oval(dark,[0,.115,-.074],[.054,.036,.052])
    const braid = new Surface()
    for(let i=0;i<13;i++) {
      const a=i*2.4, length=.38+.174*(.5+.5*cos(i))
      const plait=[]
      for(let j=0;j<=24;j++) {
        const t=j/24, r=.027+.026*sin(PI*t)+.046*t*t
        plait.push([r*sin(a)+.004*sin(40*t+i)+.033*sin(4*t+a),
          -.97*length*t*t+.041*sin(4*t)+.019*cos(a),
          -.215*t-.077*sin(3.7*t)+r*cos(a)+.005*cos(40*t+i),.012*(1-.55*t)])
      }
      braid.cord(i%4===2?0x782136:i%3===0?0x471927:dark,plait,6)
    }
    head.braid=braid.mesh(head,mat.hair,'Ponytail')
    head.braid.position.set(0,.119,-.073)
  } else {
    hair.profile(dark,[[.054,.081,.098,-.004],[.072,.091,.105,-.006],
      [.101,.085,.098,-.008],[.126,.074,.083,-.01],[.137,.045,.064,-.011],[.144,.003,.003,-.012]],28)
    for(let i=0;i<103;i++) {
      const a=i*2.4, r=sqrt((i+.5)/103)
      hair.oval(i%4===2?roots:dark,[.082*sin(a)*r,.077+.059*sqrt(1-r*r),-.009+.095*cos(a)*r],
        [.014,.012+.006*sin(i),.014],[0,0,a],5)
    }
    // Follow the jaw down to the chin and leave space around the lips.
    hair.profile(dark,[
      [-.131,.007,.01,.061],[-.122,.039,.039,.057],
      [-.108,.052,.06,.043],[-.096,.067,.077,.026],
      [-.077,.077,.084,.012],[-.054,.081,.089,.005]
    ],28,(q,a,h,j)=>{
      if(j===5)q[1]+=.04*abs(sin(a))**2-.031*max(0,cos(a))**5
    })
    for(const s of [-1,1]) {
      hair.cord(dark,[[s*.003,-.055,.096,.003],[s*.019,-.057,.092,.005],[s*.027,-.063,.088,.004],[s*.032,-.091,.084,.006]])
      hair.cord(dark,[[s*.074,-.042,.025,.009],[s*.078,-.005,.028,.008],[s*.076,.053,.026,.01]])
    }
  }
  hair.mesh(head,mat.hair,'Hair')
  return head
}

function arm(root,mat,style,id,s) {
  const {skin,build:w} = style
  const sleeve = id===1 ? s===-1 : id===0 && s===1
  const biceps = new Surface(), fore = new Surface(), hand = new Surface()
  biceps.profile(skin,[
    [-.369,.005,.007],[-.356,.036,.037,0,0,.76],
    [-.334,.045,.049,-.004,0,.93],[-.3,.047,.045,-.005],
    [-.265,.05,.055,0],[-.235,.056,.062,.002],
    [-.194,.058,.066,.001],[-.165,.058,.065,-.004],
    [-.135,.056,.065,-.008],[-.109,.062,.071,-.012],
    [-.077,.072,.079,-.009],[-.039,.078,.084,-.004],
    [.006,.074,.078,.001],[.038,.064,.067,.003],
    [.059,.048,.049,0],[.071,.028,.032,0],[.076,.001,.001,0]
  ],18,(q,a,h)=>{
    const bulge=clamp(1-abs(h+.21)*15)
    const peak=clamp(1-abs(h+.062)*16)
    q[0]*=w*(1+.056*cos(3*a)*bulge)
    q[2]=q[2]*w+.012*bulge*max(0,cos(a))**4
    q[0]+=s*(.013*peak+.008*bulge)
    q[3]*=(1-.2*peak*max(0,-s*sin(a))-.1*bulge*sin(a*2))
  })
  const upper=biceps.mesh(root,mat.skin,'Upper arm')
  if(sleeve || (s===-1 && id===2)) {
    const band=new Surface()
    const start=sleeve ? -.334 : -.217
    band.profile(ink,[
      [start,sleeve ? .049 : .064,sleeve ? .05 : .075],[start+.008,sleeve ? .051 : .067,sleeve ? .054 : .076],
      [-.208,.068,.077],[-.174,.069,.078],[-.161,.067,.078],[-.155,.067,.078]
    ],16,(q,a,h)=>{q[0]=q[0]*w+s*.005;q[2]*=w;q[3]=.9+.14*cos(300*h)})
    band.mesh(upper,mat.cloth,'Compression band')
  }
  fore.profile(sleeve?ink:skin,[
    [-.315,.031,.024],[-.299,.034,.026],[-.279,.036,.027],
    [-.25,.034,.028],[-.217,.035,.031],[-.169,.039,.038],
    [-.137,.045,.044],[-.099,.051,.048],[-.069,.052,.049],
    [-.039,.047,.047],[-.006,.044,.045],[.016,.04,.039],
    [.033,.023,.024],[.038,.001,.001]
  ],16,(q,a,h)=>{
    q[0]=q[0]*w+s*.006*sin((h+.3)*10)
    q[2]=q[2]*w+.006*sin((h+.3)*10)*cos(2*a)
    q[3]*=1+.09*sin(3*a+h*8)
  })
  if(s===-1 || id===2) {
    const trim=id===2?white:ink
    fore.profile(trim,[[-.286,.037,.03],[-.282,.04,.033],[-.248,.04,.035],[-.244,.037,.032]],16,
      q=>{q[0]*=w;q[2]*=w})
  }
  // Local +Z is the palm normal. Bent digits close around a sphere, with
  // independent fingertip lengths and the thumb opposing the index.
  hand.profile(skin,[
    [-.115,.016,.009,.012],[-.104,.037,.015,.009],
    [-.09,.045,.018,.006],[-.061,.046,.023,.003],
    [-.035,.043,.026],[-.013,.037,.024],[.011,.033,.023]
  ],14)
  for(let i=0;i<4;i++) {
    const x=s*(i-1.5)*.022, f=s*(i-1.5)*.014
    const l=[.084,.094,.09,.072][i]
    const r=i===3 ? .009 : .0105
    hand.cord(skin,[
      [x,-.085,.006,r],[x,-.103,.009,r],[x+f*.45,-.103-l*.42,.018,r*.96],
      [x+f*.77,-.103-l*.74,.031,r*.84],[x+f,-.103-l,.048,r*.74],
      [x+f,-.109-l,.053,.001]
    ],7)
  }
  hand.cord(skin,[[-s*.024,-.034,.009,.019],[-s*.05,-.056,.024,.016],
    [-s*.063,-.08,.039,.014],[-s*.069,-.101,.058,.011],[-s*.069,-.109,.064,.002]],8)
  return {
    upper, fore:fore.mesh(root,sleeve?mat.cloth:mat.skin,'Forearm'),
    hand:hand.mesh(root,mat.skin,'Hand')
  }
}

function legs(root,mat,style,id,kit,s) {
  const {skin,build:w} = style
  const {base,trim,edge,stripe}=kit
  const upper = new Surface(), short = new Surface(), lower = new Surface()
  const pad = id===0 ? s===-1 : id===2 || s===1
  const knee = pad ? ink : skin
  upper.profile(knee,[
    [-.51,.001,.001],[-.493,.045,.053],[-.468,.06,.068],
    [-.442,.064,.069],[-.417,.064,.068],[-.383,.07,.079],
    [-.348,.078,.088],[-.281,.084,.095,0,0,.74],[-.191,.089,.1,0,0,.47]
  ],16,(q,a,h)=>{
    q[0]*=w
    q[2]=q[2]*w+.008*clamp(1-abs(h+.452)*23)*max(0,cos(a))
    q[3]*=1+.08*sin(a*3)
  })
  // A recessed interior under the cuff stops the leg intersecting a flat cap.
  const hem = id===1 ? -.275 : id===2 ? -.34 : -.307
  const rows=[[hem+.033,.079,.09,0,0,.4],[hem,.119,.133,0,0,.57],[hem,.124,.137]]
  for(let j=1;j<=15;j++) {
    const t=j/15
    rows.push([mix(hem,.041,t),.121-.012*t,.136+.004*t,-.014*t])
  }
  function fold(q,a,h) {
    const g=.005*cos(8*a+h*9)+.005*sin(13*a-h*8)+.002*sin(6*a+h*63)
    q[0]=q[0]*sqrt(w)+sin(a)*g
    q[2]=q[2]*sqrt(w)+cos(a)*g
    q[1]+=.009*sin(4*a+1)+.006*cos(9*a)-.016*cos(a)
    q[3]*=1+g*14-.13*clamp(1-abs(h+.024)*12)
  }
  short.profile(base,rows,28,(q,a,h)=>{
    fold(q,a,h)
    if(s*sin(a)>.88)q[4]=stripe
    if(s*sin(a)>.96)q[4]=trim
  })
  for(const [y,tint,thick] of [[.005,trim,.022],[.034,edge,.006]]) {
    short.profile(tint,[[hem+y,.125,.14],[hem+y+thick,.125,.14]],28,fold)
  }
  lower.profile(knee,[
    [-.388,.035,.038],[-.345,.036,.04],[-.292,.039,.043,-.005],
    [-.243,.046,.053,-.01],[-.201,.053,.062,-.014],[-.153,.058,.066,-.017],
    [-.118,.06,.064,-.014],[-.093,.057,.057,-.008],
    [-.062,.052,.051,.002],[-.034,.058,.062,.004],
    [.005,.063,.066,.004],[.031,.056,.059,.004],[.056,.034,.033],[.061,.001,.001]
  ],18,(q,a,h)=>{
    q[0]*=w
    q[2]=q[2]*w+.004*sin(3*a)*clamp(1-abs(h+.16)*11)
    q[3]*=1-.12*clamp(1-abs(h+.051)*23)
  })
  const sock = id===2 ? 0x121519 : white
  lower.profile(sock,[
    [-.461,.036,.044],[-.435,.043,.056],[-.393,.042,.051],
    [-.368,.039,.046],[-.353,.044,.047],[-.343,.041,.046,-.004],
    [-.301,.045,.049,-.005],[-.265,.05,.056,-.007],
    [-.23,.052,.063,-.012],[-.226,.05,.06,-.012]
  ],18,(q,a,h)=>{q[0]*=w;q[2]*=w;q[3]*=.94+.05*cos(a*9)+.08*cos(h*260)})
  for(const h of [-.267,-.25])
    lower.profile(base,[[h,.053,.064,-.01],[h+.009,.055,.065,-.011]],18,
      q=>{q[0]*=w;q[2]*=w})
  const thigh=upper.mesh(root,pad?mat.cloth:mat.skin,'Thigh')
  short.mesh(thigh,mat.knit,'Shorts')
  return { thigh, calf:lower.mesh(root,pad?mat.cloth:mat.skin,'Calf') }
}

function sneaker(root,mat,kit,id,s) {
  const p=new Surface(), {base,trim}=kit
  const shell = id===1 ? white : id===2 ? ink : 0xe9ecec
  const sole = id===2 ? 0xd4d3c9 : white
  // Stack a flat traction sole, foam midsole, curved toe box and ankle collar.
  const footprint = (q,a)=>{
    const f = cos(a)
    q[0]*=.943+.158*f-.105*f*f+.088*sin(a)**2
    q[0]+=s*.01*max(0,f)
    q[1]+=.022*max(0,f)**6
    q[3]*=.95+.05*sin(16*a)
  }
  p.profile(rubber,[[-.101,.002,.005,.064],[-.101,.064,.156,.064],[-.096,.067,.163,.064],[-.086,.068,.164,.064]],24,footprint)
  p.profile(sole,[[-.089,.069,.164,.064],[-.084,.07,.166,.064],[-.067,.069,.165,.064],[-.059,.065,.16,.064]],24,footprint)
  p.profile(shell,[[-.061,.067,.163,.064],[-.048,.066,.162,.064],[-.034,.066,.153,.059],
    [-.02,.065,.131,.042],[-.004,.061,.105,.019],[.015,.059,.085,.004],[.043,.056,.071,-.008],[.054,.042,.058,-.009]],24,footprint)
  p.profile(ink,[[.036,.058,.072,-.007],[.051,.057,.071,-.008],[.055,.046,.055,-.008],[.029,.043,.05,-.008]],22)
  p.profile(base,[[-.061,.068,.092,-.002],[-.04,.069,.099,0],[-.013,.065,.091,-.004],[.012,.061,.085,-.005]],20)
  p.oval(shell,[0,.01,.077],[.041,.08,.016],[-1.012,0,0])
  for(let i=0;i<6;i++) {
    const y=.049-.013*i,z=.055+.017*i
    p.cord(id===1?rubber:white,[[-.033,y,z,.0038],[0,y+.007,z+.01,.0036],[.033,y-.006,z+.009,.0038]],5)
  }
  for(const j of [-1,1]) {
    p.cord(trim,[[j*.058,.02,-.03,.004],[j*.071,-.029,.047,.01],[j*.064,-.039,.157,.003]],6)
    p.cord(base,[[j*.057,-.044,.05,.008],[j*.068,-.043,.095,.008],[j*.066,-.025,.138,.002]],6)
  }
  return p.mesh(root,mat.shoe,'Sneaker')
}

export function buildAthlete(scene,mat,id,index) {
  const root = new T.Group()
  const style = athletes[id], kit=kits[index%2]
  root.name=style.name
  root.scale.setScalar(style.height)
  scene.add(root)
  const hips = new Surface()
  hips.profile(kit.base,[
    [-.154,.068,.056,-.033],[-.126,.162,.113,-.026],[-.079,.189,.145,-.017],
    [-.042,.19,.147,-.016],[.017,.18,.137,-.01],[.056,.177,.136,-.006],[.08,.164,.128,-.004]
  ],24,(q,a,h)=>{
    q[0]*=sqrt(style.build)
    q[3]*=.89+.062*sin(a*15)+.03*cos(h*55)
  })
  hips.profile(kit.stripe,[[.023,.182,.142,-.012],[.069,.18,.14,-.007]],22,
    q=>{q[0]*=sqrt(style.build)})
  const pelvis=hips.mesh(root,mat.knit,'Waistband')
  const body=torso(root,mat,id,style,kit)
  const head=headModel(body,mat,style,id)
  const sides=[-1,1].map(s=>({
    s, ...arm(root,mat,style,id,s), ...legs(root,mat,style,id,kit,s),
    shoe:sneaker(root,mat,kit,id,s)
  }))
  return {root,style,body,pelvis,head,sides}
}

export const radius=.131
export function buildBall(scene,mat) {
  const p=new Surface()
  // Eight leather panels with recessed rubber channels.
  p.fill(56,30,0xcf591f,(u,v)=>{
    const a=tau*u,b=PI*(v-.5)
    const x=cos(b)*sin(a), y=sin(b), z=cos(b)*cos(a)
    const edge=min(abs(x),abs(y),abs(abs(z)-.47-.26*(y*y-x*x)))
    const r=radius-.002*clamp(1-edge/.056)
    return [r*x,r*y,r*z,.82+.18*clamp(edge*17)+.035*cos(a*7+b*4)]
  },true)
  for(const plane of [0,1,2,3]) {
    const seam=[]
    for(let i=0;i<=56;i++) {
      const a=tau*i/56
      const k=.26*cos(2*a)
      const z=plane<2 ? 0 : (plane===2?1:-1)*(2*(.47+k)/(1+sqrt(1+4*k*(.47+k))))
      const r=(radius-.001)*sqrt(1-z*z)
      const x=r*sin(a),y=r*cos(a)
      seam.push(plane===0?[0,y,x,.00285]:plane===1?[x,0,y,.00285]:[x,y,z*(radius-.001),.00285])
    }
    p.cord(0x201a17,seam,6)
  }
  return p.mesh(scene,mat.leather,'Basketball')
}
