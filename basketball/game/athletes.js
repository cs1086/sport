import * as T from 'three'

// Body measurements in metres at the neutral rig height of 1.91 m. All
// segments are authored in the same pose, looking along local positive Z.
export const athletes = [
  { name:'JET', number:'07', height:.997, build:1, skin:0xcd9f81, lip:0xb0645a },
  { name:'NOVA', number:'23', height:.97, build:.916, skin:0x91624d, lip:0x6e3a35 },
  { name:'KING', number:'34', height:1.098, build:1.115, skin:0x694537, lip:0x553029 },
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
const smooth = x => { const u=clamp(x); return u*u*(3-2*u) }
const mix = (a,b,t) => a+(b-a)*t

// Combine all of a bone's details into a single indexed draw. Profile rows
// describe cross-sections from bottom to top, optionally shifted off-axis.
class Surface {
  xyz = []
  rgb = []
  uv = []
  faces = []
  seams = []
  // Hair surfaces also record the strand direction (along each patch's v
  // rows or cord path) for the anisotropic sheen.
  constructor(flow = false) { this.flow = flow ? [] : null }
  fill(nx,ny,shade,point,wrap = false) {
    const first = this.xyz.length/3
    const color = new T.Color()
    for(let j=0;j<=ny;j++) {
      const row = first+j*(nx+1)
      if(wrap) this.seams.push(row,row+nx)
      for(let i=0;i<=nx;i++) {
        const u = i/nx, v = j/ny
        const [x,y,z,ao=1,tint=shade,pu=u,pv=v] = point(u,v,j,i)
        this.xyz.push(x,y,z)
        this.uv.push(pu,pv)
        color.setHex(tint)
        this.rgb.push(color.r*ao,color.g*ao,color.b*ao)
        if(j && i) {
          const d=row+i, c=d-1, b=d-nx-1, a=b-1
          this.faces.push(a,b,c,b,d,c)
        }
      }
    }
    if(this.flow) {
      const p=this.xyz
      for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
        if(this.flat) { this.flow.push(0,0,0); continue }
        const a=3*(first+min(ny,j+1)*(nx+1)+i), b=3*(first+max(0,j-1)*(nx+1)+i)
        this.flow.push(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2])
      }
    }
  }
  pin(from,u,v) {
    for(let i=2*from;i<this.uv.length;i+=2) { this.uv[i]=u; this.uv[i+1]=v }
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
    if(this.flow) geo.setAttribute('flow',new T.Float32BufferAttribute(this.flow,3))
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

// The key light is the first directional light because it is the only one
// casting shadows. Keep its shadowed colour for the skin and hair lobes.
const keyLight = 'vec3 keyColor = vec3( 0. ), keyDir = vec3( 0., 1., 0. );\n'+
  T.ShaderChunk.lights_fragment_begin.replace(
    /(getDirectionalLightInfo\( directionalLight, directLight \);[\s\S]*?)(RE_Direct\()/,
    '$1#if UNROLLED_LOOP_INDEX == 0\nkeyColor = directLight.color;\nkeyDir = directLight.direction;\n#endif\n$2')
// Pre-integrated scattering: a warm band follows the terminator and a soft
// rim of blood colour lifts the silhouette, so dark skin keeps its depth.
function skinShader(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_fragment_begin>',keyLight)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      {
        float ndl = dot( geometryNormal, keyDir );
        float band = exp( -ndl * ndl * 4.8 ) * ( .48 + .52 * smoothstep( -.48, .38, ndl ) );
        reflectedLight.directDiffuse += keyColor * diffuseColor.rgb * vec3( .32, .13, .09 ) * band * .45;
        float rim = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 3. );
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( .9, .46, .32 ) * rim * .12;
      }`)
}
// Two shifted Kajiya-Kay lobes along each strand: a tight white one and a
// broad one tinted by the hair. Cords without a direction stay plain.
function hairShader(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>','#include <common>\nattribute vec3 flow;\nvarying vec3 vFlow;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvFlow = ( modelViewMatrix * vec4( flow, 0. ) ).xyz;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec3 vFlow;')
    .replace('#include <lights_fragment_begin>',keyLight)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      if( dot( vFlow, vFlow ) > 1e-14 ) {
        vec3 strand = normalize( vFlow );
        vec3 halfway = normalize( keyDir + geometryViewDir );
        float a = dot( normalize( strand + geometryNormal * .14 ), halfway );
        float b = dot( normalize( strand - geometryNormal * .1 ), halfway );
        float lit = smoothstep( -.2, .4, dot( geometryNormal, keyDir ) );
        float primary = pow( sqrt( max( 0., 1. - a * a ) ), 110. );
        float secondary = pow( sqrt( max( 0., 1. - b * b ) ), 26. );
        reflectedLight.directSpecular += keyColor * lit * ( primary * .07 + secondary * .32 * diffuseColor.rgb );
      }
      {
        float rim = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 3. );
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 1., .82, .68 ) * rim * .35;
      }`)
}
// Eye vertices carry planar coordinates around the iris centre and the iris
// colour. Sclera, limbal ring, pupil and two corneal catchlights are drawn
// here; the lash and lid cords use far-away coordinates and keep their colour.
function eyeShader(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec2 vEye;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvEye = uv;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec2 vEye;')
    .replace('#include <color_fragment>',`#include <color_fragment>
      {
        float eye = step( vEye.x, 4. );
        vec2 e = ( vEye - .5 ) * 2.;
        float r = length( e );
        float ring = atan( e.y, e.x );
        float iris = 1. - smoothstep( .9, 1.03, r );
        float pupil = 1. - smoothstep( .33, .42, r );
        float fibre = .78 + .22 * sin( ring * 31. + 2. * sin( ring * 7. ) ) * smoothstep( .3, .9, r );
        vec3 tint = diffuseColor.rgb * fibre * ( 1.5 - .8 * smoothstep( .35, 1., r ) );
        tint *= 1. - .62 * smoothstep( .78, 1., r );
        vec3 sclera = vec3( .8, .76, .71 ) * ( 1. - .34 * smoothstep( 1.2, 2.8, r ) );
        vec3 colour = mix( mix( sclera, tint, iris ), vec3( .006 ), pupil );
        colour *= 1. - .42 * smoothstep( .1, 1.2, e.y );
        diffuseColor.rgb = mix( diffuseColor.rgb, colour, eye );
        float glint = 1. - smoothstep( .12, .19, length( e - vec2( -.36, .42 ) ) );
        glint += .5 * ( 1. - smoothstep( .05, .09, length( e - vec2( .42, -.3 ) ) ) );
        totalEmissiveRadiance += eye * glint * 2.4;
      }`)
}

export function materials() {
  const skinGrain = microtexture('skin',2,2)
  function finish(roughness,ibl,shader,Kind=T.MeshStandardMaterial,extra) {
    const material = new Kind({vertexColors:true,roughness,...extra})
    if(shader) material.onBeforeCompile = shader
    material.userData.ibl = ibl
    return material
  }
  function grain(type,x,y,depth,ibl,Kind=T.MeshStandardMaterial,extra) {
    const bumpMap = microtexture(type,x,y)
    return finish(1,ibl,null,Kind,{bumpMap,bumpScale:depth,roughnessMap:bumpMap,...extra})
  }
  // Faces add a painted map for brows, lips and lids over the same skin.
  const skin = map => finish(1.32,.3,skinShader,T.MeshStandardMaterial,
    {map,bumpMap:skinGrain,bumpScale:.000065,roughnessMap:skinGrain})
  // Fibre sheen takes on the dye, so black trims stay black at grazing angles
  // instead of turning into grey velvet.
  const sheen = {sheen:.55,sheenRoughness:.48,sheenColor:0xffffff}
  const dyed = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.sheenColor *= .2 + .8 * diffuseColor.rgb;')
  }
  const knit = grain('mesh',11,7,.00029,.42,T.MeshPhysicalMaterial,sheen)
  knit.onBeforeCompile = dyed
  return {
    skin:skin(null), face:skin, knit,
    leather:grain('leather',11,6,.00047,.5),
    cloth:finish(.8,.38,dyed,T.MeshPhysicalMaterial,{...sheen,sheen:.4}),
    hair:finish(.74,.3,hairShader), shoe:finish(.46,.6), eye:finish(.16,.75,eyeShader)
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
    [.636,.082,.076,-.003,0,.74],[.662,.071,.067,0,0,.92],[.692,.068,.062,.003,0,.71],
    [.733,.074,.066,.009,0,.56],[.785,.061,.051,.011,0,.36]
  ],24,(q,a,h)=>{
    q[0]*=neckBuild
    q[2]=q[2]*neckBuild+.004*cos(5*a)*max(0,cos(a))*clamp((h-.64)*23)
  })
  const body=p.mesh(root,mat.knit,'Uniform')
  neck.mesh(body,mat.skin,'Neck')
  return body
}

// A smooth curve through tabulated rows, used for the skull and hairline.
function curve(rows,k,h) {
  let i=1
  while(i<rows.length-1 && rows[i][0]<h)i++
  const a=rows[i-1], b=rows[i], z=rows[max(0,i-2)], c=rows[min(rows.length-1,i+1)]
  const span=b[0]-a[0], t=clamp((h-a[0])/span), t2=t*t, t3=t2*t
  const m0=(b[k]-z[k])/(b[0]-z[0])*span, m1=(c[k]-a[k])/(c[0]-a[0])*span
  return (2*t3-3*t2+1)*a[k]+(t3-2*t2+t)*m0+(3*t2-2*t3)*b[k]+(t3-t2)*m1
}
const bell=(x,y,sx,sy)=>Math.exp(-(x*x)/(sx*sx)-(y*y)/(sy*sy))

// Skull cross-sections from the chin to the crown, measured from the eye
// line: [height, half width, half depth, depth offset].
const skullRows=[
  [-.1165,.008,.009,.058],[-.1115,.027,.033,.045],[-.1035,.04,.051,.029],
  [-.093,.05,.065,.016],[-.08,.059,.075,.008],[-.066,.066,.082,.002],
  [-.052,.072,.087,-.003],[-.038,.077,.091,-.006],[-.024,.0805,.095,-.008],
  [-.01,.0815,.096,-.009],[.004,.0815,.097,-.009],[.018,.0815,.099,-.008],
  [.034,.082,.102,-.007],[.054,.082,.102,-.008],[.074,.077,.097,-.011],
  [.093,.064,.082,-.014],[.108,.043,.056,-.016],[.117,.022,.03,-.016],[.1215,.001,.001,-.016]
]
// Midline projection and half width of the nose from its base to the root.
const noseRows=[
  [-.0565,0,.006],[-.052,.0044,.0068],[-.0482,.0126,.0094],[-.0432,.0184,.0106],
  [-.038,.0175,.0097],[-.03,.0143,.0083],[-.018,.0103,.0072],[-.004,.0066,.0068],
  [.008,.003,.0072],[.018,0,.0078]
]
// Bone structure, features and colours of each athlete. The hairline is a
// list of [angle from the nose, height] pairs around the head.
const looks=[
  { width:1.02, jaw:1, vee:.16, brow:1, cheek:1, full:.9, chin:1, nose:1, alar:.0138,
    lipW:.0232, lipU:.0071, lipL:.0079, pout:.95, iris:0x6a4428, brows:0x2a1a12,
    hair:0x16110f, scalp:0x5a3a28, line:[[0,.075],[.45,.072],[.8,.062],[1.02,.046],
    [1.2,.024],[1.31,.004],[1.4,.006],[1.5,.03],[1.68,.036],[1.88,.028],[2.1,-.004],
    [2.5,-.04],[2.85,-.056],[PI,-.06]] },
  { width:.975, jaw:.92, vee:.2, brow:.75, cheek:1.12, full:1.1, chin:.85, nose:.9,
    alar:.0158, lipW:.0236, lipU:.0078, lipL:.0092, pout:1.12, iris:0x86522a,
    brows:0x1d120e, hair:0x120d0e, scalp:0x46281b, line:[[0,.072],[.45,.07],[.8,.061],
    [1.02,.05],[1.2,.032],[1.33,.016],[1.42,.02],[1.5,.034],[1.68,.038],[1.88,.03],
    [2.1,0],[2.5,-.036],[2.85,-.05],[PI,-.054]] },
  { width:1.05, jaw:1.1, vee:.08, brow:1.2, cheek:.95, full:.85, chin:1.1, nose:1.05,
    alar:.0172, lipW:.0248, lipU:.007, lipL:.009, pout:1.1, iris:0x55321b,
    brows:0x120c0a, hair:0x0f0c0c, scalp:0x3a2218, line:[[0,.078],[.4,.075],[.7,.068],
    [.95,.052],[1.15,.03],[1.3,0],[1.4,-.01],[1.5,.028],[1.68,.034],[1.88,.028],
    [2.1,-.004],[2.5,-.04],[2.85,-.055],[PI,-.058]] },
]

// One continuous skin surface. Features are smooth reliefs pushed along the
// horizontal radius of the skull, so the nose, lips and brows blend into
// the cheeks instead of intersecting them.
function headShape(look) {
  const {jaw,vee,brow,cheek,full,chin,nose,alar,lipW,lipU,lipL,pout}=look
  const m0=-.0675
  const stomion=X=>m0+.0017*min(1,(X/lipW)**2)
  const upperLip=X=>{
    const k=abs(X)/lipW
    return k>=1 ? 0 : lipU*(1-.2*bell(X,0,.003,1)+.1*bell(abs(X)-.0056,0,.0028,1))*(1-k*k)**.55
  }
  const lowerLip=X=>{
    const k=abs(X)/(lipW*.94)
    return k>=1 ? 0 : lipL*(1-k*k)**.5
  }
  const wide=sqrt(alar/.0138)
  function relief(X,Y) {
    const ax=abs(X)
    let d=brow*.0034*bell(ax-.035,Y-.0205,.021,.0075)+.0012*bell(X,Y-.016,.011,.009)
      -.0074*bell(ax-.0315,Y-.0025,.0168,.0108)
      +cheek*.0036*bell(ax-.05,Y+.0175,.0175,.0135)+full*.0012*bell(ax-.04,Y+.045,.015,.015)
      -.0014*bell(ax-.059,Y+.055,.012,.014)-.0016*bell(ax-.07,Y-.026,.012,.018)
    if(Y>-.06 && Y<.022) d+=curve(noseRows,1,Y)*nose*Math.exp(-((ax/(curve(noseRows,2,Y)*wide))**2.3))
    d+=.0058*bell(ax-alar,Y+.0442,.0052,.0058)-.0017*bell(ax-alar-.0054,Y+.042,.0028,.0085)
      -.0024*bell(ax-.0072,Y+.0484,.0032,.0021)
    d+=.0026*bell(X,Y+.058,.021,.011)-.0009*bell(X,Y+.0575,.0026,.0048)
      +.0007*bell(ax-.0042,Y+.0585,.0013,.0045)
    const m=stomion(X), k=ax/lipW
    if(k<1) {
      const hu=upperLip(X), hl=lowerLip(X)
      if(Y>=m && Y<m+hu) d+=pout*.0058*(1-k*k)**.4*sin(PI*(.24+.76*(Y-m)/hu))**.55
      if(Y<m && Y>m-hl) d+=pout*.0043*(1-k*k)**.4*sin(PI*(.2+.8*(m-Y)/hl))**.75
    }
    d-=.0011*bell(0,Y-m,1,.0011)*smooth((1.06-k)/.12)
    d-=.0014*bell(ax-lipW-.0005,Y-m0-.0017,.0035,.004)
    d-=.0024*bell(X,Y-m0+.0175,.017,.0046)
    return d+chin*.0052*bell(X,Y+.1005,.0155,.011)
  }
  function point(a,h,out) {
    const sa=sin(a), ca=cos(a), front=max(0,ca)
    const w=curve(skullRows,1,h)*mix(1,jaw,smooth((-.03-h)/.05))
    const X=w*sa*(1-vee*front*front*smooth((-.055-h)/.05))
    const fw=smooth((ca-.04)/.4)
    const r=fw>0 ? relief(X,h)*fw : 0
    out[0]=X+sa*r
    out[1]=h
    out[2]=curve(skullRows,3,h)+curve(skullRows,2,h)*ca+ca*r
    return out
  }
  const pa=[0,0,0], pb=[0,0,0], pc=[0,0,0], pd=[0,0,0]
  function normal(a,h,out) {
    point(a+.004,h,pa); point(a-.004,h,pb); point(a,h+.0015,pc); point(a,h-.0015,pd)
    const ux=pa[0]-pb[0], uy=pa[1]-pb[1], uz=pa[2]-pb[2]
    const vx=pc[0]-pd[0], vy=pc[1]-pd[1], vz=pc[2]-pd[2]
    const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx
    const length=Math.hypot(nx,ny,nz)
    if(length<1e-10) { out[0]=0; out[1]=1; out[2]=0 }
    else { out[0]=nx/length; out[1]=ny/length; out[2]=nz/length }
    return out
  }
  // The point of the front of the face at a given x and height.
  function surface(X,Y,out) {
    let lo=0, hi=PI/2
    for(let i=0;i<26;i++) {
      const a=(lo+hi)/2
      if(point(a,Y,out)[0]<abs(X)) lo=a; else hi=a
    }
    point((lo+hi)/2,Y,out)
    if(X<0)out[0]=-out[0]
    return out
  }
  // Skull radius in a direction from its centre, ignoring facial relief.
  const centre=[0,.012,-.012]
  function project(dx,dy,dz,out) {
    let lo=.01, hi=.2
    for(let i=0;i<24;i++) {
      const r=(lo+hi)/2, y=centre[1]+dy*r
      const w=curve(skullRows,1,y), d=curve(skullRows,2,y), zo=curve(skullRows,3,y)
      const x=dx*r/w, z=(centre[2]+dz*r-zo)/d
      if(y<.1215 && x*x+z*z<1) lo=r; else hi=r
    }
    out[0]=dx*lo; out[1]=centre[1]+dy*lo; out[2]=centre[2]+dz*lo
    return out
  }
  return {point,normal,surface,project,centre,stomion,upperLip,lowerLip,m0}
}

// Brows, lids, lips and nostrils are painted on a frontal projection of the
// face at about 2.5 texels per millimetre. Colours are relative to the skin
// they multiply, so the painted features never change the skin tone itself.
function facePaint(style,look,shape,id) {
  if(typeof document==='undefined') return null
  const size=512, canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  c.fillStyle='#fff'
  c.fillRect(0,0,size,size)
  c.setTransform(size/.2,0,0,-size/.25,size/2,size/2)
  const skin=new T.Color(style.skin), out=new T.Color(), paint=new T.Color()
  const tone=(hex,amount=1)=>{
    paint.set(hex)
    return out.setRGB(min(1,mix(1,paint.r/skin.r,amount)),min(1,mix(1,paint.g/skin.g,amount)),
      min(1,mix(1,paint.b/skin.b,amount)),T.LinearSRGBColorSpace).getStyle()
  }
  let seed=91+id*7
  const random=()=>(seed=Math.imul(seed,48271)>>>0)/4294967296
  const {stomion,upperLip,lowerLip}=shape, {lipW}=look
  const glow=(x,y,r,colour,alpha)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,colour)
    g.addColorStop(1,'rgba(255,255,255,0)')
    c.globalAlpha=alpha
    c.fillStyle=g
    c.fillRect(x-r,y-r,2*r,2*r)
    c.globalAlpha=1
  }
  // Warmth over the cheeks, nose tip and lower lids.
  const flush=tone(0xc0504a,.22)
  for(const s of [-1,1]) glow(s*.046,-.03,.022,flush,.75)
  glow(0,-.04,.012,flush,.6)
  // Soft shading where the hair meets the forehead.
  const front=curve(look.line,1,0)
  const fringe=c.createLinearGradient(0,front-.012,0,front)
  fringe.addColorStop(0,'rgba(255,255,255,0)')
  fringe.addColorStop(1,tone(look.hair,.55))
  c.fillStyle=fringe
  c.fillRect(-.07,front-.012,.14,.012)
  for(const s of [-1,1]) {
    // Brows: a soft base under short hairs that rise at the head and lie
    // flat towards the tail.
    const browY=t=>.0168+.0084*sin(PI*t*.77)-.002*t
    c.lineCap='round'
    c.strokeStyle=tone(look.brows,.6)
    c.lineWidth=.0034
    c.beginPath()
    for(let i=0;i<=16;i++) {
      const t=i/16
      const x=s*(.0125+.046*t), y=browY(t)
      i ? c.lineTo(x,y) : c.moveTo(x,y)
    }
    c.stroke()
    c.strokeStyle=tone(look.brows,.92)
    for(let i=0;i<150;i++) {
      const t=random(), width=.0016+.0042*(1-t)**1.2
      const x=s*(.0125+.046*t), y=browY(t)+(random()-.5)*width
      const angle=mix(1.25,.12,smooth(t*2.2))-(t>.75 ? .3*(t-.75)/.25 : 0)+(random()-.5)*.35
      const length=.0026+.0022*random()
      c.lineWidth=.00042+.00028*random()
      c.globalAlpha=.55+.4*random()
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+s*cos(angle)*length,y+sin(angle)*length)
      c.stroke()
    }
    c.globalAlpha=1
    // Lid crease and the lash shadow around the opening.
    const ix=s*.0168, ox=s*.0468
    const upper=t=>mix(.0004,.0042,t)+.0066*sin(PI*t)**.85*(1+.12*(.5-t))
    c.strokeStyle=tone(0x4a2a22,.4)
    c.lineWidth=.0007
    c.beginPath()
    for(let i=0;i<=12;i++) {
      const t=.08+.86*i/12, x=mix(ix,ox,t), y=upper(t)+.0034+.0012*sin(PI*t)
      i ? c.lineTo(x,y) : c.moveTo(x,y)
    }
    c.stroke()
    c.strokeStyle=tone(0x120909,.55)
    c.lineWidth=.0016
    c.beginPath()
    for(let i=0;i<=12;i++) {
      const t=i/12, x=mix(ix,ox,t), y=upper(t)+.0006
      i ? c.lineTo(x,y) : c.moveTo(x,y)
    }
    if(id===1) c.lineTo(ox+s*.0046,.0078)
    c.stroke()
    // Nostrils.
    c.fillStyle=tone(0x1e0f0c,.6)
    c.beginPath()
    c.ellipse(s*.0068,-.0489,.0023,.0011,-s*.35,0,tau)
    c.fill()
  }
  // Lips with a darker closure line and a soft vermilion border.
  c.fillStyle=c.shadowColor=tone(style.lip,.9)
  c.shadowBlur=2
  c.beginPath()
  for(let i=0;i<=40;i++) {
    const X=-lipW+2*lipW*i/40
    const y=stomion(X)+upperLip(X)
    i ? c.lineTo(X,y) : c.moveTo(X,y)
  }
  for(let i=40;i>=0;i--) {
    const X=-lipW+2*lipW*i/40
    c.lineTo(X,stomion(X)-lowerLip(X))
  }
  c.fill()
  c.shadowBlur=0
  c.strokeStyle=tone(0x2a1210,.6)
  c.lineWidth=.0009
  c.beginPath()
  for(let i=0;i<=30;i++) {
    const X=(-1+2*i/30)*lipW*1.02
    i ? c.lineTo(X,stomion(X)) : c.moveTo(X,stomion(X))
  }
  c.stroke()
  if(id===2) {
    // Stubble shadow under and around the beard line.
    c.fillStyle=tone(look.hair,.42)
    c.shadowColor=c.fillStyle
    c.shadowBlur=6
    c.beginPath()
    c.moveTo(-.09,.004)
    for(let i=0;i<=24;i++) {
      const X=-.088+.176*i/24, ax=abs(X)
      c.lineTo(X,mix(-.05,-.012,smooth((ax-.026)/.05)))
    }
    c.lineTo(.09,-.13)
    c.lineTo(-.09,-.13)
    c.fill()
    c.shadowBlur=0
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.userData.sharp=true
  return map
}

function headModel(body,mat,style,id,kit) {
  const {skin}=style, look=looks[id], shape=headShape(look)
  const {point,normal,surface,stomion,upperLip,lowerLip}=shape
  const {lipW,alar}=look
  const hairline=a=>curve(look.line,1,abs(a))
  const face=new Surface(), eyes=new Surface(), hair=new Surface(true)
  const q=[0,0,0], n=[0,0,0]
  const mixer=new T.Color(), from=new T.Color(), to=new T.Color()
  const blend=(a,b,t)=>mixer.copy(from.setHex(a)).lerp(to.setHex(b),clamp(t)).getHex()
  // Rows are densest across the eyes, nose and lips.
  const rows=[]
  for(let h=-.1165;h<.1195;h+=h<-.1?.004:h<-.036?.0025:h<.03?.003:h<.09?.0065:.0058) rows.push(h)
  rows.push(.1215)
  face.fill(56,rows.length-1,skin,(u,v,j)=>{
    const s=2*u-1, a=PI*s-.55*sin(PI*s), h=rows[j], ca=cos(a)
    point(a,h,q)
    const X=q[0], ax=abs(X), front=max(0,ca)
    let ao=(1-.14*(1-front))*(1-.3*smooth((-.1-h)/.016))
    if(front>0) ao*=(1-.26*front*bell(ax-.0185,h-.001,.0055,.0075))*(1-.16*bell(ax-.0315,h-.0025,.019,.011))
      *(1-.3*bell(ax-.0068,h+.0486,.0034,.0022))*(1-.14*bell(X,h+.052,.011,.0035))
      *(1-.3*bell(ax-lipW,h-stomion(lipW),.0045,.0042))*(1-.12*bell(ax-alar-.006,h+.042,.003,.008))
      *(1-.1*bell(X,h+.088,.016,.004))
    const line=hairline(a)
    const tint=h>line-.008 ? blend(skin,look.scalp,smooth((h-line+.008)/.014)) : skin
    return [q[0],q[1],q[2],ao,tint,ca>0 ? .5+X/.2 : X<0 ? .001 : .999,.5+h/.25]
  },true)
  const shell=face.xyz.length/3
  for(const s of [-1,1]) {
    // The almond opening tilts up towards the outer corner. The eyeball
    // follows a sphere but never sinks behind the lids around it.
    const cx=s*.0315, cy=.0025, ri=.0059, ball=.0118
    const ix=s*.0168, ox=s*.0468
    const xAt=t=>mix(ix,ox,t), mid=t=>mix(.0004,.0042,t)
    const upper=t=>mid(t)+.0066*sin(PI*clamp(t))**.85*(1+.12*(.5-t))
    const lower=t=>mid(t)-.0052*sin(PI*clamp(t))**.9*(1-.1*(.5-t))
    const zc=surface(cx,cy,q)[2]+.0021-ball
    const depth=(x,y)=>{
      const dx=x-cx, dy=y-cy, rr=dx*dx+dy*dy
      const sphere=zc+sqrt(max(0,ball*ball-rr))+.0009*max(0,1-rr/(ri*ri))
      return max(sphere,surface(x,y,q)[2]+.0004)
    }
    eyes.fill(16,8,look.iris,(f,v)=>{
      const u=s>0 ? f : 1-f, x=xAt(u), y=mix(lower(u),upper(u),v)
      return [x,y,depth(x,y),1,look.iris,.5+(x-cx)/(2*ri),.5+(y-cy)/(2*ri)]
    })
    const lashes=eyes.xyz.length/3, lash=[], rim=[], lid=[], under=[]
    for(let i=0;i<=14;i++) {
      const t=-.02+1.05*i/14, x=xAt(t), y=upper(t), z=depth(x,y)
      lash.push([x,y,z+.001,.0006+.001*sin(PI*clamp(t))**.5])
      lid.push([x,y+.0022+.0007*sin(PI*clamp(t)),z+.0003,.0004+.0017*sin(PI*clamp(t))**.6])
      const yl=lower(t), zl=depth(x,yl)
      rim.push([x,yl,zl+.0005,.0004+.0003*sin(PI*clamp(t))])
      under.push([x,yl-.0012,zl+.0002,.0003+.0009*sin(PI*clamp(t))**.6])
    }
    lash.push([ox+s*.0024,.0062,depth(ox,.0042)+.0004,.0003])
    eyes.cord(0x0b0808,lash,5)
    eyes.cord(0x4a302a,rim,4)
    eyes.pin(lashes,9,9)
    face.cord(skin,lid,6,.86)
    face.cord(skin,under,5,.95)
    // The ear leans back, faces slightly forward and flares at the rim.
    const flare=.3, ey=-.013, ez=-.016
    point(s*PI/2,ey,q)
    const outward=vec(s*cos(flare),0,sin(flare)), up=vec(0,1,0), back=vec(s*sin(flare),.12,-cos(flare)).normalize()
    const centre=vec(q[0]*.985,ey,ez)
    const ear=(o,u,b)=>{
      const p=centre.clone().addScaledVector(outward,o).addScaledVector(up,u).addScaledVector(back,b)
      return [p.x,p.y,p.z]
    }
    const turn=new T.Euler().setFromRotationMatrix(new T.Matrix4().makeBasis(outward,up,vec().crossVectors(outward,up)))
    const rotation=[turn.x,turn.y,turn.z]
    face.oval(skin,ear(.0035,0,.004),[.0052,.029,.0172],rotation,12,.93)
    const helix=[]
    for(let i=0;i<=14;i++) {
      const f=-.55+3.15*i/14
      helix.push([...ear(.0068+.0018*sin(f),.0272*cos(f),.0042+.0166*sin(f)),.0026-.0008*clamp((f-2)/1.1)])
    }
    face.cord(skin,helix,6,.97)
    face.oval(skin,ear(.0066,-.004,.0028),[.0018,.0086,.0062],rotation,8,.62)
    face.oval(skin,ear(.0042,-.0245,.0062),[.0042,.0068,.0064],rotation,8,.95)
    face.oval(white,ear(.0084,-.026,.0045),[.0022,.0022,.0022],[],6)
  }
  face.pin(shell,.999,.999)
  mat.faces??=[]
  const head=face.mesh(body,mat.faces[id]??=mat.face(facePaint(style,look,shape,id)),'Face')
  head.position.set(0,.789,.027)
  head.scale.set(look.width,1,1)
  head.eyes=eyes.mesh(head,mat.eye,'Eyes')

  // Hair grows out of the scalp: an offset shell whose offset is negative
  // below the hairline, with colour fading from the scalp into the hair.
  const noise=(a,h,f)=>sin(f*a+5*sin(1.7*f*h))*sin(1.9*f*h+4*sin(.6*f*a))
  function cap(thick,shade) {
    hair.fill(64,24,look.hair,(u,v)=>{
      const s=2*u-1, a=PI*s-.3*sin(PI*s)
      const line=hairline(a), h=mix(line-.007,.1215,v**1.15)
      point(a,h,q)
      normal(a,h,n)
      const rise=smooth((h-line)/.009)
      const t=thick(a,h)*rise-.0013*(1-rise)
      const [ao,tint]=shade(a,h,rise)
      return [q[0]+n[0]*t,q[1]+n[1]*t,q[2]+n[2]*t,ao,tint]
    },true)
  }
  if(id===0) {
    // Textured crop: full on top, faded at the sides and nape.
    const thick=(a,h)=>{
      const side=smooth((abs(a)-.85)/.7), top=smooth((h-.035)/.06)
      return .0022+.0105*top*(1-.6*side)+.0016*noise(a,h,41)*top
    }
    cap(thick,(a,h,rise)=>[.84+.16*noise(a,h,57),blend(look.scalp,look.hair,.35+.65*rise)])
    // Short locks comb forward and up out of the crop, lying close to it.
    const comb=vec(), lift=vec()
    for(let i=0;i<64;i++) {
      const f=(i+.5)/64, a=(i*2.39996)%tau-PI
      const h=max(.1215-.062*sqrt(f),hairline(a)+.016)
      point(a,h,q)
      normal(a,h,n)
      const base=thick(a,h)-.0022
      const root=[q[0]+n[0]*base,q[1]+n[1]*base,q[2]+n[2]*base]
      lift.set(n[0],n[1],n[2])
      comb.set(.18*sin(a),.45,1).addScaledVector(lift,-lift.dot(comb)).normalize().addScaledVector(lift,.32).normalize()
      const length=.011+.009*((i*.618)%1)
      const lock=[]
      for(let j=0;j<=4;j++) {
        const t=j/4
        lock.push([root[0]+comb.x*length*t+.0015*sin(i+5*t),root[1]+comb.y*length*t-.003*t*t,
          root[2]+comb.z*length*t,.0032*(1-t)**.85+.0004])
      }
      hair.cord(i%5===0 ? 0x2a1e19 : look.hair,lock,5,.86+.14*((i*.37)%1))
    }
    // Sweatband over the hairline in the team's trim colour.
    const ring=a=>.064-.02*(1-cos(a))/2
    hair.flat=true
    hair.fill(72,6,kit.trim,(u,v)=>{
      const a=tau*u-PI, h=ring(a)+(v-.5)*.024
      point(a,h,q)
      normal(a,h,n)
      const lift=max(0,thick(a,ring(a)+.012)*smooth((ring(a)+.012-hairline(a))/.009),
        thick(a,ring(a))*smooth((ring(a)-hairline(a))/.009))+.0016+.0022*sin(PI*v)**.6
      return [q[0]+n[0]*lift,q[1]+n[1]*lift,q[2]+n[2]*lift,.9+.1*sin(PI*v),abs(v-.5)<.12 ? kit.base : kit.trim]
    },true)
    hair.flat=false
  } else if(id===1) {
    // Cornrows run from the hairline over the scalp into a high ponytail.
    cap(()=>.0021,(a,h,rise)=>[.9,blend(look.scalp,look.hair,.25+.45*rise)])
    const {project,centre}=shape
    const root=point(PI,.1,[0,0,0]), to=vec(root[0]-centre[0],root[1]-centre[1],root[2]-centre[2]).normalize()
    const dir=vec(), start=vec()
    for(let i=0;i<18;i++) {
      const a=-PI+tau*(i+.5)/18
      point(a,hairline(a)+.003,q)
      start.set(q[0]-centre[0],q[1]-centre[1],q[2]-centre[2]).normalize()
      // Alternate the shade of each plait so the rows read as braided.
      const row=[], first=hair.xyz.length/3
      for(let j=0;j<=30;j++) {
        const t=j/30
        dir.lerpVectors(start,to,t).normalize()
        project(dir.x,dir.y,dir.z,q)
        const lift=.0036+.0008*(1-t)
        row.push([q[0]+dir.x*lift,q[1]+dir.y*lift,q[2]+dir.z*lift,
          (.0026+.0018*smooth(t*6))*(1-.25*t)*(j%2 ? .86 : 1)])
      }
      hair.cord(i%6===2 ? 0x3c1620 : look.hair,row,5,.95)
      for(let v=first, k=0;v<hair.xyz.length/3;v++,k++) if(Math.floor(k/6)%2) {
        hair.rgb[3*v]*=.62; hair.rgb[3*v+1]*=.62; hair.rgb[3*v+2]*=.62
      }
    }
    const braid=new Surface(true)
    braid.flat=true
    const tie=[]
    for(let i=0;i<=20;i++) tie.push([.016*cos(tau*i/20),.016*sin(tau*i/20)+.002,-.004,.0042])
    braid.cord(0xd9a52e,tie,6)
    braid.flat=false
    for(let i=0;i<12;i++) {
      const a=i*2.4, length=.36+.16*(.5+.5*cos(1.7*i))
      const plait=[]
      for(let j=0;j<=30;j++) {
        const t=j/30, r=.011+.022*sin(PI*t)*.6+.042*t*t
        plait.push([r*sin(a)+.003*sin(40*t+i)+.03*sin(4*t+a)*t,
          -.95*length*t*t+.036*sin(4*t)+.012*cos(a)*t,
          -.205*t-.07*sin(3.7*t)+r*cos(a)+.004*cos(40*t+i),.0062*(1-.42*t)])
      }
      braid.cord(i%4===2 ? 0x6e1f31 : i%3===0 ? 0x3f1724 : look.hair,plait,6,.9+.1*cos(i))
    }
    head.braid=braid.mesh(head,mat.hair,'Ponytail')
    head.braid.position.set(...root)
  } else {
    // Short curls on top, a skin fade at the sides and a full beard.
    const thick=(a,h)=>{
      const side=smooth((abs(a)-.8)/.75), top=smooth((h-.03)/.05)
      return .0016+.0092*top*(1-.75*side)+.0024*noise(a,h,61)*top+.0009*noise(a,h,137)*top
    }
    cap(thick,(a,h,rise)=>{
      const side=smooth((abs(a)-.8)/.75)*(1-smooth((h-.06)/.03))
      return [.8+.2*noise(a,h,73),blend(look.scalp,look.hair,(.3+.7*rise)*(1-.45*side))]
    })
    hair.fill(56,44,look.hair,(u,v)=>{
      const s=2*u-1, a=1.56*(.55*s+.45*s*s*s), h=mix(-.1165,.004,v)
      point(a,h,q)
      normal(a,h,n)
      const X=q[0], ax=abs(X)
      let m=smooth((mix(-.0515,-.004,smooth((abs(a)-.32)/1.05))-h)/.011)*smooth((1.5-abs(a))/.16)
      const st=stomion(X), k=ax/(lipW+.0028)
      if(k<1.2) {
        // Ease the shell into the skin over more than one row of the grid,
        // so the lip opening has a clean edge instead of a ragged one.
        const open=smooth((h-(st-lowerLip(X)-.0045))/.004)*smooth((st+upperLip(X)+.004-h)/.0035)
        m*=1-open*smooth((1.08-k)/.14)
      }
      const curl=noise(a,h,83)
      const t=m*(.0034+.0009*curl+.0018*smooth((-.085-h)/.025)+.0008*smooth((abs(a)-.5)/.6))-.0024*(1-m)
      return [q[0]+n[0]*t,q[1]+n[1]*t,q[2]+n[2]*t,.78+.16*curl,blend(look.scalp,look.hair,.55+.45*m)]
    })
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
  const head=headModel(body,mat,style,id,kit)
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
