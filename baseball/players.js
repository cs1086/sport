import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, sqrt, PI, abs, max, min, exp } = Math
const V = THREE.Vector3
const up = new V(0, 1, 0)
const down = new V(0, -1, 0)
export const THROW_RELEASE = .55
// Distance behind the plate in field metres. At impact the barrel's
// leading surface brushes the visible ball without covering its centre.
export const BATTER_DEPTH = .114
const white = 0xfffaf0, ink = 0x161b2b, shoe = 0x252d3d
const teams = [
  { main: 0xf35327, dark: 0x922e25, light: 0xffc869, letter: 'S', name:'SOLAR' },
  { main: 0x1757bc, dark: 0x103369, light: 0x62cbff, letter: 'H', name:'HARBOR' },
  { main:0x008779, dark:0x084840, light:0xa0ffe4, letter:'F', name:'FALCONS' },
  { main:0x8746cb, dark:0x462279, light:0xffcc77, letter:'T', name:'THUNDER' }
]
const uniform = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 })
const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 })
const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 })
const library = new Map(), prints = new Map()

// Each ring runs from the right seam through the front, left and back.
// Positions are in metres. A warp can sculpt the silhouette and bake soft
// occlusion into recesses, including those too small for a shadow map.
function loft(rows, sides = 16, warp) {
  const pos = [], index = [], colors = [], uvs = []
  for (const [y, rx, rz = rx, z = 0] of rows) {
    const start = pos.length / 3
    for (let i = 0; i <= sides; i++) {
      const u = i/sides, a = (u-.25)*PI*2
      const v = new V(rx*sin(a),y,rz*cos(a)+z)
      const shade = warp?.(v,a) ?? 1
      pos.push(v.x,v.y,v.z)
      colors.push(shade,shade,shade)
      uvs.push(u,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]))
      const p = start+i, q=p-sides-1
      if (start && i) index.push(q-1,q,p,p,p-1,q-1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2))
  g.setIndex(index)
  g.computeVertexNormals()
  const n=g.attributes.normal
  for(let i=0; i<n.count; i+=sides+1){
    const j=i+sides
    const a=new V().fromBufferAttribute(n,i).add(new V().fromBufferAttribute(n,j)).normalize()
    n.setXYZ(i,a.x,a.y,a.z)
    n.setXYZ(j,a.x,a.y,a.z)
  }
  return g
}

function tint(color,amount) {
  return new THREE.Color(color).multiplyScalar(amount)
}

// All layers attached to one bone are baked together. A narrow margin on
// the right of the atlases stays white for unprinted accessories.
class Part {
  pieces = []
  add(color,g,x=0,y=0,z=0,rx=0,ry=0,rz=0,printed=false) {
    if(rz)g.rotateZ(rz)
    if(rx)g.rotateX(rx)
    if(ry)g.rotateY(ry)
    if(x||y||z)g.translate(x,y,z)
    const c=new THREE.Color(color)
    const count=g.attributes.position.count
    const attr=g.attributes.color ?? new THREE.Float32BufferAttribute(new Float32Array(count*3).fill(1),3)
    for(let i=0;i<count;i++) attr.setXYZ(i,attr.getX(i)*c.r,attr.getY(i)*c.g,attr.getZ(i)*c.b)
    g.setAttribute('color',attr)
    if(!printed) {
      const uv=new Float32Array(count*2)
      for(let i=0;i<uv.length;i+=2){uv[i]=.979;uv[i+1]=.5}
      g.setAttribute('uv',new THREE.BufferAttribute(uv,2))
    } else {
      const uv=g.attributes.uv
      for(let i=0;i<count;i++)uv.setX(i,uv.getX(i)*.95)
    }
    this.pieces.push(g)
  }
  oval(color,x,y,z,w,h,d,rx,ry,rz) {
    this.add(color,new THREE.SphereGeometry(1,10,7).scale(w,h,d),x,y,z,rx,ry,rz)
  }
  bar(color,x,y,z,w,h,d,rx,ry,rz) {
    this.add(color,new THREE.BoxGeometry(w,h,d),x,y,z,rx,ry,rz)
  }
  band(color,y,r,height,depth=r) {
    this.add(color,new THREE.CylinderGeometry(r,r,height,20,1,true).scale(1,1,depth/r),0,y)
  }
  cord(color,r,points) {
    const curve=new THREE.CatmullRomCurve3(points.map(a=>new V(...a)))
    this.add(color,new THREE.TubeGeometry(curve,points.length*2,r,5,false))
  }
}

function attach(parent,key,build,material=uniform) {
  if(!library.has(key)) {
    const p=new Part()
    build(p)
    library.set(key,mergeGeometries(p.pieces))
  }
  const mesh=new THREE.Mesh(library.get(key),material)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

const css = n=>'#'+n.toString(16).padStart(6,'0')
function printedKit(team,id,label='') {
  const cap=id===undefined
  const key=team.letter+(cap?'cap':label?'player':id)
  if(prints.has(key)){
    const prior=prints.get(key)
    if(!label||prior.userData.lettering===id+':'+label)return prior
    prior.map.dispose()
    prior.dispose()
  }
  if(typeof document==='undefined')return uniform
  const canvas=document.createElement('canvas')
  canvas.width=cap?512:1024
  canvas.height=cap?128:512
  const ctx=canvas.getContext('2d')
  const color=css(team.main), navy=css(team.dark), trim=css(team.light)
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.scale(.95,1)
  ctx.fillStyle=color
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.textAlign='center'
  ctx.lineJoin='round'
  function patch(text,x,y,height,width,face,outline) {
    ctx.font='1000 '+height+'px "Arial Black",Arial,sans-serif'
    ctx.strokeStyle=outline
    ctx.lineWidth=height*.109
    ctx.strokeText(text,x,y,width)
    ctx.fillStyle=face
    ctx.fillText(text,x,y,width)
  }
  if(cap){
    ctx.translate(128,0)
    ctx.transform(1,0,-.145,1,11,0)
    patch(team.letter,0,101,62,48,'#fff6d9',navy)
    ctx.resetTransform()
  } else {
    // Side panels, placket and twill names track the curvature of the cloth.
    for(const x of [0,512,1024]){
      ctx.fillStyle=navy
      ctx.beginPath()
      ctx.moveTo(x-36,0);ctx.lineTo(x+36,0);ctx.lineTo(x+12,512);ctx.lineTo(x-12,512)
      ctx.fill()
      ctx.fillStyle=trim
      ctx.fillRect(x-2,0,4,512)
    }
    ctx.fillStyle='rgba(18,20,41,.24)'
    ctx.fillRect(243,19,2,480)
    ctx.fillRect(266,20,3,480)
    ctx.save()
    ctx.translate(256,213)
    ctx.transform(1,-.097,-.14,1,0,0)
    patch(team.name,0,18,92,263,'#fff4df',navy)
    ctx.beginPath()
    ctx.moveTo(128,30);ctx.quadraticCurveTo(-46,20,-132,50)
    ctx.quadraticCurveTo(10,35,123,44);ctx.fill()
    ctx.restore()
    patch(id,347,357,92,90,'#fff6e6',navy)
    const name=['KAO','LIN','CHEN','HSU','WANG','LEE','WU','CHANG','CHOU','TSAI'][id%10]
    patch(label||name,768,135,56,259,'#fff7e3',navy)
    patch(id,768,392,266,257,'#fff7e3',navy)
    // Dark and light thread lines are filtered down to smooth fabric at distance.
    ctx.strokeStyle='rgba(35,20,30,.095)'
    ctx.lineWidth=1
    ctx.beginPath()
    for(let i=-512;i<1024;i+=3){ctx.moveTo(i,0);ctx.lineTo(i+512,512)}
    ctx.stroke()
    ctx.fillStyle='rgba(255,255,255,.048)'
    for(let i=0;i<512;i+=3)ctx.fillRect(0,i,1024,1)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  if(!cap)weave(map)
  const material=textile.clone()
  material.map=map
  material.roughness=cap?.65:.85
  if(label)material.userData.lettering=id+':'+label
  prints.set(key,material)
  return material
}

// Facial landmarks are measured in the 1254px contact sheet. The left
// and right sides share a continuous surface from the brow to the chin.
const faces = [
  {cx:326,eye:235,span:96,nose:355,mouth:444,chin:583,tone:0xc68b6c,width:1.01},
  {cx:950,eye:240,span:98,nose:342,mouth:433,chin:597,tone:0x925d42,width:1.04},
  {cx:326,eye:864,span:98,nose:977,mouth:1079,chin:1233,tone:0xb87a57,width:.98},
  {cx:958,eye:870,span:95,nose:1008,mouth:1096,chin:1230,tone:0xcf9575,width:.96}
]
const complexion = new THREE.MeshStandardMaterial({ color:0xc38a66, vertexColors:true, roughness:.71 })
const textile = new THREE.MeshPhysicalMaterial({
  vertexColors:true, roughness:.83, sheen:.28, sheenColor:0xa8afba, sheenRoughness:.79
})
const cloth=uniform.clone()
let folds
function weave(map) {
  if(!folds)return
  const canvas=map.image,c=canvas.getContext('2d')
  c.save()
  c.resetTransform()
  c.globalCompositeOperation='multiply'
  c.globalAlpha=.88
  for(const x of [0,.475])c.drawImage(folds,x*canvas.width,0,canvas.width*.475,canvas.height)
  c.restore()
  map.needsUpdate=true
}

// The right five percent margin is reserved for unprinted kit details.
// Keep the loading fallback fully playable even on a slow connection.
export function loadPlayerMaps(redraw) {
  const portraits=new Image()
  portraits.onload=()=>{
    const sheet=document.createElement('canvas')
    sheet.width=1320;sheet.height=1254
    const c=sheet.getContext('2d')
    c.fillStyle='#fff';c.fillRect(0,0,sheet.width,sheet.height)
    c.drawImage(portraits,0,0,1254,1254)
    const map=new THREE.CanvasTexture(sheet)
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=4
    complexion.color.set(0xffffff)
    complexion.map=map
    complexion.needsUpdate=true
    redraw()
  }
  portraits.src=new URL('./venue/portraits.webp',import.meta.url).href
  const swatch=new Image()
  swatch.onload=()=>{
    folds=swatch
    const sheet=document.createElement('canvas')
    sheet.width=sheet.height=768
    const c=sheet.getContext('2d')
    c.fillStyle='#fff'
    c.fillRect(0,0,768,768)
    c.globalAlpha=.8
    c.drawImage(swatch,0,0,730,768)
    cloth.map=new THREE.CanvasTexture(sheet)
    cloth.map.colorSpace=THREE.SRGBColorSpace
    cloth.map.anisotropy=4
    cloth.needsUpdate=true
    for(const {map} of prints.values())if(map?.image.height===512)weave(map)
    redraw()
  }
  swatch.src=new URL('./venue/knit.webp',import.meta.url).href
}

function head(p,profile,hair,id) {
  const {tone:skin,width,cx,span,eye,nose,mouth,chin}=profile
  const shade=tint(skin,.61)
  const shape=[
    [-.126,.008,.014,.065],[-.12,.032,.036,.052],[-.108,.054,.056,.036],
    [-.095,.063,.074,.018],[-.078,.071,.089,.007],[-.06,.074,.096,.001],
    [-.043,.078,.102,-.003],[-.022,.082,.105,-.005],[-.01,.082,.104,-.006],
    [0,.082,.105,-.008],[.02,.084,.11,-.009],[.046,.085,.109,-.01],
    [.067,.085,.107,-.012],[.098,.076,.092,-.013],[.117,.043,.05,-.012],[.121,.002,.003,-.011]
  ]
  const rings=[]
  for(let j=1;j<shape.length;j++){
    const a=shape[j-1],b=shape[j],n=Math.ceil((b[0]-a[0])/(a[0]>.023?.01:.0035))
    for(let k=0;k<n;k++)rings.push(a.map((v,i)=>v+(b[i]-v)*k/n))
  }
  rings.push(shape.at(-1))
  const uv=[]
  const g=loft(rings,88,(v,a)=>{
    v.x*=width
    const x=abs(v.x),y=v.y,w=max(0,cos(a))
    const mound=(cx,cy,rx,ry)=>exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2))
    const orbit=mound(.033,0,.022,.012), brow=mound(.035,.017,.03,.009)
    const cheek=mound(.048,-.024,.027,.017)
    const bridge=mound(0,-.018,.011,.031)
    const tip=mound(0,-.036,.014,.012), nostril=mound(.014,-.042,.007,.0075)
    const lip=mound(.006,-.072,.02,.005)+mound(.005,-.08,.017,.005)
    v.z+=w*(x*x*3.36+.006*brow+.006*cheek-.005*orbit+.015*bridge+
      .019*tip+.009*nostril+.004*lip+.003*mound(.032,0,.014,.005)
      -.004*mound(.032,-.069,.011,.015)+.003*mound(0,-.105,.026,.011))
    const u=cx+Math.sign(v.x)*min(194,x/.033*span)
    const sy=y>0?eye-y*2900:y>-.044?eye+(nose-eye)*(-y/.044):
      y>-.075?nose+(mouth-nose)*(-y-.044)/.031:mouth+(chin-mouth)*(-y-.075)/.051
    const aboveHair=y>.033||cos(a)<-.15&&y>-.049
    const back=cos(a)<-.1
    const s=aboveHair?.067:back?.63:1.01-.16*orbit-.08*max(0,y/.03)-.18*(1-w)
    uv.push(back?cx+157:u,back?eye+102:Math.max(eye-110,sy))
    return s
  })
  const attr=g.attributes.uv
  for(let i=0;i<attr.count;i++)attr.setXY(i,uv[i*2]/1254,1-uv[i*2+1]/1254)
  p.add(0xffffff,g,0,0,0,0,0,0,true)
  for(const s of [-1,1]){
    // Helix and concha. Stagger sideburns, then taper hair into the nape.
    p.oval(skin,s*.082,-.016,-.009,.014,.032,.021,.13)
    p.oval(shade,s*.094,-.016,-.005,.004,.022,.013,.21)
    p.oval(skin,s*.096,-.023,0,.003,.011,.008,.17)
    p.cord(tint(skin,1.11),.0028,[[s*.092,.003,.003],[s*.094,.009,-.009],[s*.094,-.001,-.02],[s*.093,-.022,-.017]])
    p.oval(hair,s*.076,.022,.023,.011,.048,.029,.24,0,-s*.12)
    p.oval(hair,s*.078,-.012,.018,.007,.021,.01)
    if(id%3!==1){
      for(let j=0;j<3;j++)p.cord(0x2a2021,.0017,[[s*.026,-.021-.0025*j,.104],[s*.041,-.023-.0025*j,.1],[s*.053,-.022-.0025*j,.094],[s*(.062+j*.001),-.02-.002*j,.086]])
    }
  }
  const length=id%3===1?.018:.005
  const scalp=loft([[-.064-length,.048,.045,-.024],[-.045,.078,.081,-.021],
    [-.022,.085,.096,-.016],[.022,.089,.108,-.012],[.05,.083,.109,-.012]],48,(v,a)=>{
    v.y+=min(.113*max(0,cos(a)+.11),.061-v.y*.45)
    v.z+=.002*sin(a*21)
    return .73+.27*sin(15*a+v.y*11)
  })
  p.add(hair,scalp)
  for(let i=-23;i<=23;i++){
    const a=i*.06,x=.079*sin(a),z=-.097*cos(a)-.011
    const end=-.06-.006*sin(i*13)+.03*abs(a)-length
    p.cord(tint(hair,.75+.33*cos(i*5)),.0036,[[x,.005,z],[x-.002,-.025,z+.001],[.95*x-.004,end,z+.013]])
  }
}

function cap(p,team,helmet) {
  const {main,dark,light}=team
  const dome=loft([
    [.024,.091,.109,-.008],[.025,.099,.121,-.007],[.036,.101,.124,-.008],
    [.069,.1,.122,-.008],[.097,.091,.112,-.009],[.117,.072,.086,-.01],
    [.132,.045,.056,-.012],[.139,.011,.013,-.013],[.14,0,0,-.013]
  ],36,(v,a)=>{
    v.y+=min(0,cos(a))*max(0,.083-v.y)*(helmet?1.45:.68)
    if(helmet){v.x*=1.06;v.z*=1.04}
    return (.84+.15*cos(a*6)**2)*(v.y<.035?.77:1)
  })
  p.add(0xffffff,dome,0,0,0,0,0,0,true)
  // Layered curved visor with a dark underside.
  for(const [color,offset] of [[ink,-.005],[light,-.002],[main,0]]){
    const g=new THREE.SphereGeometry(1,28,8).scale(.089,.003,.081)
    const v=g.attributes.position
    for(let i=0;i<v.count;i++)v.setY(i,v.getY(i)-2.3*v.getX(i)**2-.085*v.getZ(i))
    g.computeVertexNormals()
    p.add(color,g,0,.039+offset,.11)
  }
  if(helmet) {
    for(const s of [-1,1]){
      p.oval(main,s*.095,-.005,.001,.019,.07,.046,-.21)
      p.oval(dark,s*.113,-.024,-.003,.004,.016,.016)
      p.oval(ink,s*.116,-.024,-.003,.002,.01,.01)
      for(let j=0;j<3;j++)p.oval(ink,s*(.106-j*.0017),.06,-.008-j*.018,.004,.012,.004,-.41)
      p.cord(dark,.002,[[s*.039,.118,.054],[s*.044,.133,-.014],[s*.046,.117,-.078],[s*.046,.076,-.118]])
      p.cord(main,.0036,[[s*.035,.123,.054],[s*.04,.135,-.014],[s*.042,.119,-.078],[s*.042,.076,-.118]])
      p.oval(ink,s*.035,.126,-.062,.006,.003,.018,.45)
      p.oval(ink,s*.035,.134,-.022,.006,.003,.012)
    }
    p.bar(white,0,.019,-.137,.032,.014,.003)
    p.bar(dark,.006,.019,-.139,.014,.01,.002)
  }else{
    p.oval(main,0,.14,-.01,.01,.006,.01)
    for(const s of [-1,1]){
      p.cord(dark,.0011,[[s*.063,.031,.087],[s*.062,.084,.082],[s*.047,.114,.056],[s*.005,.139,-.01]])
      p.oval(dark,s*.078,.095,.048,.0038,.0038,.0038)
      p.oval(dark,s*.078,.095,-.071,.0038,.0038,.0038)
    }
  }
}

function waistband(p) {
  p.add(0xedece6,loft([
    [-.09,.01,.036],[-.082,.045,.084],[-.067,.089,.099,-.003],[-.045,.139,.11,-.003],
    [-.006,.166,.115,-.003],
    [.028,.173,.116,-.003],[.079,.163,.116],[.086,.159,.111]
  ],24))
  p.band(ink,.078,.168,.045,.122)
  p.band(0x393547,.095,.17,.003,.123)
  p.bar(0xc2b294,0,.078,.124,.058,.033,.007)
  p.bar(ink,0,.078,.128,.046,.023,.006)
  p.bar(0xc2b294,.014,.078,.132,.03,.004,.004)
  p.bar(0xc2ac8c,0,.079,-.122,.044,.026,.006)
  for(const s of [-1,1]){
    for(const a of [.55,1.45,2.34])
      p.bar(white,s*.169*sin(a),.079,.123*cos(a),.017,.055,.01,0,s*a)
  }
}

function jersey(p,team,skin) {
  const {dark,light}=team
  const fabric=loft([
    [.073,.159,.112],[.093,.17,.128],[.107,.179,.133],[.119,.181,.136],
    [.132,.17,.125],[.145,.176,.129],[.161,.169,.124],[.177,.166,.123],
    [.201,.168,.124],[.226,.164,.121],[.255,.169,.123],[.283,.177,.124],
    [.309,.185,.126],[.34,.193,.129],[.373,.201,.132],[.408,.213,.138],
    [.432,.217,.14],[.461,.222,.14],[.483,.225,.131],[.506,.222,.122],
    [.531,.218,.113],[.551,.202,.102],[.571,.164,.094],[.584,.12,.089],
    [.589,.086,.075],[.591,.056,.058]
  ],40,(v,a)=>{
    const y=v.y
    const edges=.23+.77*sin(a)**2
    const wrinkle=sin(11*a+7*y)+.6*cos(19*a-18*y)+.67*sin(67*y+5*a)
    const waist=exp(-((y-.142)**2/.006))
    const hem=exp(-((y-.115)**2/.0014))
    const chest=exp(-((y-.435)**2/.003))
    const amount=.0029*wrinkle*edges+.004*waist*sin(y*81+a*6)
    v.z+=amount*cos(a)+.008*chest*max(0,cos(a))*sin(3*a)**2
    v.x+=amount*sin(a)
    v.y+=.007*waist*cos(4*a+y*8)+.002*wrinkle*edges
    return .95+.058*wrinkle*edges-.27*hem-.22*edges*chest-.11*waist
  })
  p.add(0xffffff,fabric,0,0,0,0,0,0,true)
  p.add(tint(skin,.84),loft([
    [.553,.083,.081,.007],[.589,.079,.073,.007],[.627,.064,.065,.003],
    [.667,.059,.064],[.707,.068,.066]
  ],18))
  p.add(dark,loft([
    [.576,.109,.095],[.587,.098,.088],[.604,.081,.081,.003],[.607,.066,.072,.003]
  ],28))
  p.band(light,.6,.087,.004,.087)
  p.add(dark,loft([
    [.499,.003,.002,.127],[.532,.031,.007,.114],[.555,.054,.012,.096],
    [.575,.067,.012,.083],[.587,.065,.014,.074]
  ],16))
  for(const s of [-1,1]){
    p.cord(light,.0033,[[s*.08,.589,.05],[s*.067,.573,.086],[s*.031,.532,.118],[0,.499,.13]])
    p.cord(dark,.0025,[[s*.008,.498,.125],[s*.008,.443,.14],[s*.008,.385,.134],[s*.008,.308,.126],[s*.008,.223,.122],[s*.008,.139,.127]])
  }
  for(const [y,z] of [[.49,.129],[.416,.14],[.341,.13],[.267,.124],[.194,.125],[.128,.131]]) {
    p.oval(0xf6eee3,0,y,z,.0055,.0055,.002)
  }
  p.bar(white,0,.172,-.127,.049,.02,.006)
  p.bar(team.dark,0,.172,-.131,.033,.009,.003)
}

function mitt(p) {
  const leather=0xb96932, shade=0x743918, seam=0x4c271b, trim=0xf8b867
  p.oval(shade,0,.021,-.019,.107,.109,.06)
  p.oval(leather,0,.025,-.003,.102,.108,.053)
  p.oval(shade,.011,.035,.022,.076,.082,.033)
  p.oval(leather,-.086,.054,.026,.039,.108,.047,.19,0,.46)
  for(let i=0;i<4;i++){
    const x=.043*i-.021,y=.105-2.4*x*x
    p.oval(leather,x,y,-.001,.029,.098,.038,.29,0,-x*2.1)
    p.cord(shade,.0038,[[x*.68,.053,-.049],[x,.115,-.032],[x*1.12,y+.087,.012],[x*1.13,y+.074,.047]])
    for(const z of [-.017,.055]){
      p.oval(trim,x*1.12,y+.056,z,.025,.006,.006,0,0,-x*3.1)
      p.oval(seam,x*1.09,y+.047,z-.002,.024,.005,.006,0,0,-x*3.1)
    }
  }
  // Interlaced webbing between thumb and index finger.
  for(let i=0;i<4;i++) p.bar(shade,-.071,.087+i*.021,.044,.089,.015,.011,0,.39,.35)
  for(let i=0;i<3;i++) p.bar(leather,-.095+i*.023,.116,.046-i*.007,.012,.093,.01,.17,.13,.26)
  p.cord(trim,.004,[[-.125,.124,.063],[-.08,.16,.059],[-.016,.174,.034]])
  p.bar(seam,0,-.024,-.071,.135,.047,.026)
  p.bar(0xb34226,0,-.024,-.086,.063,.032,.006)
  p.oval(trim,0,-.024,-.09,.02,.006,.002)
}

function bat(p) {
  p.add(0xeac089,loft([
    [-.133,0],[-.131,.023],[-.115,.023],[-.111,.016],
    [.116,.016],[.319,.02],[.524,.033],[.573,.036],[.615,.036],[.66,.036],[.69,.036],[.724,.036],[.744,.036],
    [.753,.034],[.757,.029],[.758,0]
  ],64,(v,a)=>.9+.09*cos(17*a+sin(v.y*16))+.056*sin(26*a+cos(v.y*27))))
  p.band(ink,-.002,.017,.223)
  p.band(0xcc5730,.114,.018,.012)
  for(let i=0;i<12;i++)p.band(0x423735,-.101+i*.017,.0176,.003)
  p.band(0x8e4324,.507,.033,.011)
  p.band(ink,.539,.035,.046)
  p.band(0xb16531,.582,.0365,.01)
  p.oval(0xe9ac5b,0,.534,.034,.012,.008,.002)
  p.band(0x6e4028,.742,.0369,.006)
}

function sleeve(p,team) {
  p.add(team.main,loft([
    [-.218,.076],[-.211,.081],[-.19,.081],[-.172,.084],[-.146,.08],
    [-.114,.086],[-.07,.087],[-.032,.089],[.012,.087],
    [.046,.075],[.063,.047],[.068,.021],[.069,0]
  ],28,(v,a)=>{
    const fold=sin(7*a+v.y*21)+.36*cos(14*a-v.y*41)
    v.x+=.0028*fold*sin(a);v.z+=.0028*fold*cos(a)
    return .94+fold*.083-.18*exp(-(((v.y+.161)/.018)**2))
  }),0,0,0,0,0,0,true)
  // Embroidered team shield and two rows of contrast piping.
  for(const side of [-1,1]){
    p.oval(team.dark,side*.087,-.091,0,.007,.05,.045)
    p.oval(team.light,side*.09,-.091,0,.006,.044,.039)
    p.oval(ink,side*.092,-.091,0,.005,.04,.035)
    const x=side*.098
    for(const y of [-.083,-.098])p.cord(white,.0037,[[x,y,.021],[x,y-.011,0],[x,y,-.021]])
    p.oval(team.light,x,-.07,0,.002,.007,.007)
  }
  p.band(team.dark,-.19,.085,.03)
  p.band(white,-.183,.0854,.012)
  p.band(team.light,-.204,.084,.006)
  p.add(ink,loft([[-.356,.017],[-.337,.049],[-.302,.054],[-.256,.065],[-.207,.071]],20),0,0,0,0,0,0,true)
  p.oval(shoe,0,-.32,0,.06,.059,.061)
  p.band(ink,-.284,.064,.024)
  p.band(team.dark,-.289,.0645,.005)
  p.band(shoe,-.243,.066,.007)
}

function wrist(p,team) {
  p.add(ink,loft([[-.298,.037],[-.218,.042],[-.156,.05],[-.081,.059],[-.018,.056],[.002,.051],[.028,.031]],20),0,0,0,0,0,0,true)
  p.band(shoe,-.133,.055,.008)
  p.band(team.dark,-.231,.046,.061)
  p.band(team.main,-.231,.047,.049)
  p.band(team.light,-.216,.048,.006)
  p.band(white,-.248,.0473,.005)
}

function fingers(p,color,team,s) {
  const batting=!!team
  p.oval(color,s*.005,0,-.006,.043,.049,.038)
  for(let i=0;i<4;i++) {
    const y=(1.5-i)*.021
    p.oval(color,-s*.012,y,.018,.033,.0107,.018,0,-s*.3)
    p.oval(color,-s*.031,y,.006,.012,.0106,.019,0,s*.26)
  }
  p.oval(color,s*.015,.021,.022,.016,.033,.018,0,s*.2,s*.68)
  if(batting){
    for(let i=0;i<4;i++){
      const y=(1.5-i)*.021
      p.oval(0xbcc0c4,-s*.016,y,.032,.018,.007,.008,0,-s*.3)
      p.oval(white,-s*.017,y,.034,.015,.006,.008,0,-s*.3)
    }
    p.oval(team.dark,s*.011,0,-.038,.029,.033,.006)
    p.bar(team.light,s*.011,.003,-.045,.03,.008,.003,0,0,.46)
    p.bar(team.main,s*.011,-.008,-.045,.03,.007,.003,0,0,.46)
  }
}

function thigh(p,team,side) {
  const rows=[
    [-.469,.036],[-.449,.067],[-.421,.073],[-.391,.073],[-.368,.075],
    [-.343,.072],[-.329,.077],[-.303,.076],[-.24,.087],[-.17,.096],
    [-.118,.105],[-.064,.108,.109,-.008],[-.004,.105,.112,-.007],[.041,.091],[.059,.058],[.063,0]
  ]
  p.add(0xf6f4ec,loft(rows,28,(v,a)=>{
    const knee=exp(-((v.y+.343)**2/.0026))
    const hip=exp(-((v.y+.079)**2/.006))
    const crease=sin(93*v.y+2.6*cos(a*2))*knee+.69*sin(67*v.y+3.4*sin(a))*hip
    v.z+=.004*crease*cos(a)
    v.x+=.004*crease*sin(a)
    v.y+=.008*knee*cos(a*3)
    return .98-.15*knee+.17*crease-.16*hip-.17*max(0,-side*sin(a))
  }),0,0,0,0,0,0,true)
  const stripe=rows.slice(2,14).map(([y,r])=>[side*r,y,0])
  p.cord(team.main,.006,stripe)
  p.cord(team.dark,.0026,stripe.map(([x,y])=>[x,y,.009]))
}

function shin(p,team) {
  p.add(ink,loft([[-.436,.038],[-.374,.04],[-.273,.044],[-.184,.057],[-.132,.065],[-.02,.059]],20),0,0,0,0,0,0,true)
  p.band(team.main,-.171,.065,.041)
  p.band(white,-.168,.0655,.009)
  p.band(team.main,-.208,.059,.011)
  p.add(0xf8f5ed,loft([
    [-.138,.059],[-.125,.071],[-.113,.074],[-.087,.08],[-.063,.075],
    [-.044,.077],[-.012,.075],[.014,.067],[.037,.051],[.043,.031]
  ],18,(v,a)=>{
    const thread=sin(55*v.y+sin(a*4))
    v.y+=.005*cos(a*3)
    return .91+.15*thread
  }),0,0,0,0,0,0,true)
}

function cleat(p,team) {
  p.add(0xd0d7d7,loft([
    [-.069,0,0,.062],[-.068,.058,.139,.062],[-.054,.061,.146,.062]
  ],16))
  p.add(shoe,loft([
    [-.054,.061,.146,.062],[-.032,.062,.144,.062],[-.017,.062,.134,.053],
    [-.004,.055,.109,.029],[.015,.054,.084,.01],[.051,.049,.061,-.008],[.056,.043,.046,-.009]
  ],16))
  for(const s of [-1,1]){
    p.oval(team.main,s*.054,-.02,.043,.008,.013,.067,.34)
    p.oval(white,s*.06,-.021,.053,.004,.005,.05,.34)
    for(const z of [-.024,.095,.149])p.bar(0x424758,s*.032,-.076,z,.013,.015,.017)
  }
  for(let j=0;j<5;j++)p.bar(white,0,.033-.012*j,.066+.021*j,.067,.005,.008,.52,0,.06*(j%2?1:-1))
}

function mask(p) {
  p.oval(ink,0,-.106,.105,.073,.031,.029)
  for(const s of [-1,1]){
    p.bar(shoe,s*.092,-.035,.096,.018,.128,.024,0,s*.45,-s*.18)
    p.cord(ink,.004,[[s*.024,-.119,.126],[s*.02,-.053,.161],[s*.018,.028,.164]])
    for(const y of [.022,-.029,-.06,-.091])
      p.cord(ink,.004,[[0,y,.161],[s*.057,y,.146],[s*.109,y,.081]])
  }
}

function padding(p) {
  for(let i=0;i<6;i++) {
    p.oval(shoe,0,.14+i*.066,.131,.149+i*.012,.044,.039)
  }
  for(const s of [-1,1])p.oval(ink,s*.178,.512,.082,.102,.067,.082)
}
function shadow() {
  const g = new THREE.RingGeometry(0, 1, 24, 5)
  const rgba = []
  const position = g.getAttribute('position')
  for (let i=0; i<position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i))
    rgba.push(0.015, 0.014, 0.037, 0.36 * (1-r*r)**3)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4))
  g.rotateX(-PI / 2)
  const m = new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false })
  return new THREE.Mesh(g,m)
}

const contact = shadow()
const axis = new V(), bend = new V(), joint = new V(), delta = new V()

function aim(mesh, start, end, length) {
  delta.subVectors(end, start)
  mesh.position.copy(start)
  mesh.scale.y = delta.length() / length
  mesh.quaternion.setFromUnitVectors(down, delta.normalize())
}

// The endpoints are the pose constraints. A two-link solve keeps both
// hands on the bat and both feet planted even as the shoulders rotate.
function limb(upper, lower, start, end, pole, length) {
  axis.subVectors(end, start)
  const d = axis.length()
  axis.normalize()
  bend.copy(pole).addScaledVector(axis, -pole.dot(axis)).normalize()
  const height = sqrt(Math.max(0, length*length - d*d/4))
  joint.lerpVectors(start, end, 0.5).addScaledVector(bend, height)
  aim(upper, start, joint, length)
  aim(lower, joint, end, length)
}

function smooth(x, start, end) {
  const u = Math.max(0, Math.min(1, (x-start)/(end-start)))
  return u*u*(3-2*u)
}

// Load on the incoming pitch, with the front foot almost planted before
// the decision to swing. A take settles back into the stance.
export function battingLoad(progress) {
  return .19*smooth(progress,.04,.56)+.12*smooth(progress,.56,.89)
}

// Sample relative to the plate, including negative time during the pitch.
// A late swing starts from the evasive pose reached at the actual input,
// even when the first frame shown is a seek into the follow-through.
export function evasivePose(pitch,age,swingAge=null) {
  const incoming=min(1,max(0,1+(age-(swingAge??0))/pitch.duration))
  const react=smooth(incoming,.41,.99)
  const recover=swingAge!=null?1-smooth(swingAge,0,.18):
    1-smooth(age,pitch.bodyHit?.45:.14,pitch.bodyHit?1.31:.70)
  const recoil=pitch.bodyHit?smooth(age,0,.09)*(1-smooth(age,.09,.48)):0
  const avoid=react*recover
  const load=.045*(1-smooth(incoming,0,.56))+battingLoad(min(.56,incoming))
  const pull=smooth(incoming,.37,.96)*(swingAge!=null?recover:1-smooth(age,.42,.93))
  return {pull,avoid,withdraw:pitch.withdraw*avoid+.068*recoil,
    trackY:min(1,max(-1,pitch.aim[1]))*react*recover,load:swingAge!=null?load:load*recover}
}

// Finish an upright steal with the lead foot planted on the bag. Use
// distance before arrival and the umpire's clock afterwards, independent
// of frame rate and whether this is live action or a replay seek.
export function stealPlant(from,runner,decision,time) {
  if(!from||!runner||runner.sliding||runner.diving||decision?.sliding||decision?.diving)return 0
  const base=from+1
  if(decision?.base===base){
    const age=time-(decision.receivedAt??decision.at)
    return 1-smooth(age,.54,1.19)
  }
  if(!runner.stealing||runner.target!==base||runner.direction<0)return 0
  return smooth(runner.progress,base-.10,base)
}

// Two Hermite arcs share their velocity at impact. Timing is in seconds.
// A very early swing still has to travel from the current load position.
const impactRate=2.58
export function swingPhase(load,elapsed,plateTime) {
  // A 170 km/h pitch has just 37 ms left at the centre of the timing window.
  const contact=max(plateTime,(.43-load)*.30)
  if(elapsed<contact) {
    const t=max(0,elapsed/contact)
    return load+t*t*((.43-load)*(3-2*t)-impactRate*contact*(1-t))
  }
  return swingFinish(elapsed-contact)
}

// After a confirmed touch use the age of the batted ball, including when
// the first frame another player receives is already past the plate.
export function swingFinish(follow) {
  if(follow<.24) {
    const t=follow/.24
    return .43+.39*t*t*(3-2*t)+impactRate*.24*t*(1-t)**2
  }
  return .82+.18*min(1,max(0,(follow-.28)/.39))
}

function makeSide(root,side,team,skin) {
  const key=team.letter
  const underfoot=contact.clone()
  root.add(underfoot)
  return {
    side,underfoot,
    upper:attach(root,'sleeve'+key,p=>sleeve(p,team),cloth),
    lower:attach(root,'wrist'+key,p=>wrist(p,team),cloth),
    hand:side<0 ? attach(root,'hand'+skin,p=>fingers(p,skin,null,side)) : null,
    battingGlove:attach(root,'battingGlove'+key+side,p=>fingers(p,white,team,side),hide),
    thigh:attach(root,'thigh'+key+side,p=>thigh(p,team,side),cloth),
    shin:attach(root,'shin'+key,p=>shin(p,team),cloth),
    foot:attach(root,'cleat'+key,p=>cleat(p,team),hide),
    palm:new V()
  }
}

export function makePlayer(team,number) {
  const style=teams[team], id=abs(Number(number)||0)%100
  const profile=faces[(id+team*2)%faces.length],skin=profile.tone
  const hair=id%4===0?0x40291e:0x211c22
  const root=new THREE.Group()
  const hips=attach(root,'belt',waistband)
  const body=attach(root,'body'+style.letter+id,p=>jersey(p,style,skin),printedKit(style,id))
  const standardKit=body.material
  let customization=''
  function uniformFor(number,name){
    const tag=name?number+':'+name:number&&number!==id?String(number):''
    if(tag===customization&&(!name||body.material===prints.get(style.letter+'player')))return
    customization=tag
    body.material=tag?printedKit(style,number,name):standardKit
  }
  const chestPad=attach(body,'chest',padding)
  const face=attach(root,'face'+skin+hair+(id%3),p=>head(p,profile,hair,id),complexion)
  const crest=printedKit(style)
  const hat=attach(face,'cap'+team,p=>cap(p,style,false),crest)
  const helmetKey='helmet'+team
  if(!prints.has(helmetKey)) {
    const material=crest.clone()
    material.roughness=.31
    material.sheen=0
    material.clearcoat=.88
    material.clearcoatRoughness=.21
    prints.set(helmetKey,material)
  }
  const helmet=attach(face,helmetKey,p=>cap(p,style,true),prints.get(helmetKey))
  const cage=attach(face,'cage',mask)
  const glove=attach(root,'mitt',mitt,hide)
  const club=attach(root,'bat',bat,gloss)
  const shade=contact.clone()
  shade.position.y=.017
  root.add(shade)
  const right=makeSide(root,-1,style,skin)
  const left=makeSide(root,1,style,skin)
  const sides=[right,left]
  const twist=new THREE.Quaternion()
  const origin=new V(),pole=new V(),barrel=new V(),elbowTuck=new V()
  // The camera can use this endpoint to keep the ball in hand until release.
  const releasePoint=new THREE.Object3D()
  root.add(releasePoint)

  // Crossfade the targets BEFORE solving the limbs. Interpolating meshes
  // separately would leave elbows and wrists detached during an exchange.
  let previousPose, transition
  function update(pose='idle',time=0,progress=0,offense=false,gait=0,stride=0,batAim,motion) {
    const group=pose==='swing'?'batter':pose
    if(!motion || motion.reset)transition=null
    else if(previousPose!==group) {
      const duration=pose==='throw'?min(.12,motion.windup*.49):
        pose==='fieldDive'||pose==='jump'||pose==='dive'?.055:
        pose==='slide'?.17:pose==='catch'?.085:.145
      transition={
        at:time,duration,hip:hips.position.clone(),body:body.quaternion.clone(),
        facing:face.quaternion.clone(),pelvis:hips.quaternion.clone(),glove:glove.quaternion.clone(),
        ends:sides.map(s=>({palm:s.palm.clone(),foot:s.foot.position.clone(),sole:s.foot.quaternion.clone()})),
      }
    }
    previousPose=group
    const weight=transition?1-smooth(time,transition.at,transition.at+transition.duration):0
    if(!weight)transition=null
    const bunting=pose==='bunt'
    const batting=pose==='batter'||pose==='swing'||bunting
    const fieldDive=pose==='fieldDive'
    const sliding=pose==='slide', diving=pose==='dive'||fieldDive, jumping=pose==='jump'
    const pitching=pose==='pitch', throwing=pose==='throw'
    const catcher=pose==='catcher', portrait=pose==='portrait'
    const catching=pose==='catch', cheering=pose==='cheer'
    const attack=offense||batting||sliding||pose==='dive'
    club.visible=batting
    helmet.visible=attack||catcher||!!motion?.mask
    hat.visible=!helmet.visible
    cage.visible=chestPad.visible=catcher||!!motion?.mask
    glove.visible=!attack
    const pulse=sin(2.9*time+id*1.4)
    const p=min(1,max(0,progress))
    const dive=diving?smooth(p,0,1):0
    const jump=jumping?p:0, reachUp=smooth(jump,0,.48)
    const swing=pose==='swing'?p:0
    const avoid=batting&&!bunting?motion?.avoid||0:0
    const withdraw=avoid?motion.withdraw||0:0
    const style=motion?.stance
    const compact=style==='compact',flared=style==='open',kick=style==='kick'
    const release=pitching?.72:THROW_RELEASE
    const wind=smooth(p,0,release-.2)
    const drive=smooth(p,release-.27,release)
    const finish=smooth(p,release,1)
    const transfer=pitching?smooth(p,.354,.685):0
    const lift=pitching ? smooth(p,.015,.318)*(1-smooth(p,.351,.63))*(motion?.quick?.35:1)
      :sin(PI*smooth(p,.02,release-.048))
    let y=.941+.004*pulse,z=0,x=0
    let yaw=0,lean=.059,roll=0,look=0,nod=.015
    let stance=.191,hipYaw=0
    const l=left.palm,r=right.palm
    l.set(.314,y+.017,.227)
    r.set(-.273,y-.105,.134)
    glove.rotation.set(.12,-.64,-1.67)

    if(bunting) {
      // Square up to the mound and slide the top hand up the taper.
      // The knees absorb low pitches while the barrel stays above the knob.
      const [across,high]=(batAim||[0,0]).map(v=>min(1,max(-1,v)))
      yaw=2.46
      hipYaw=2.27
      look=2.99
      nod=.12-.105*high
      lean=.29-.1*high
      roll=-.09
      x=.147+.128*across
      y=.74+.174*high+.004*pulse
      z=.123-.09*across
      barrel.set(1,.096,.17+.27*across).normalize()
      club.quaternion.setFromUnitVectors(up,barrel)
      club.position.set(.328+.155*across,.94+.33*high,-.27-.11*across+.041*p)
      l.copy(club.position).addScaledVector(barrel,-.046)
      r.copy(club.position).addScaledVector(barrel,.251)
    } else if(batting) {
      // Shift over the trailing leg, stride and open the pelvis before
      // turning the shoulders. Lead with the hands through the hitting zone.
      // Vary the ready stance by hitter. Settle the waggle during the
      // stride so the barrel still crosses the exact aimed point at impact.
      const ready=1-smooth(swing,0,.18)+smooth(swing,.86,1)
      const gather=1-smooth(swing,.105,.285)+smooth(swing,compact?.918:.85,1)
      const waggle=(compact?.42:1)*ready*(.076*sin(time*4.21+id)+.029*sin(time*6.78+id*.5))
      const open=style?0:ready*((id%3)-1)
      const flare=flared?gather:0
      const turn=smooth(swing,.19,.52)
      const touch=smooth(swing,.213,.441)
      const follow=smooth(swing,.43,.8)
      // As the back heel pivots, finish through the front shoulder. Wind
      // down the torso and the rigid bat together before returning to set.
      const wrap=smooth(swing,.53,.785)-smooth(swing,.82,1)
      const load=sin(PI*smooth(swing,0,.37))
      const legs=smooth(swing,.132,.435)
      const reset=smooth(swing,.82,1)
      const plane=smooth(swing,.31,.43)-smooth(swing,.43,.681)
      const across=plane*min(1,max(-1,batAim?.[0]||0))
      const high=plane*min(1,max(-1,batAim?.[1]||0))
      const low=max(0,-high)
      yaw=1.61-.203*load+.77*turn+.99*follow+.34*wrap-1.76*reset+.012*pulse-.085*open+.12*waggle+.145*flare
      hipYaw=1.74+.97*legs+.316*follow+.23*wrap-1.286*reset-.12*open+.009*ready*pulse+.193*flare
      look=2.91-.215*touch+.41*follow-.195*reset-.16*across
      nod=.09+.23*touch-.26*follow+.03*reset-.142*high-.055*(motion?.trackY||0)*(1-touch)
      lean=.183+.018*load-.044*touch-.015*follow+.045*wrap+.059*reset+.065*across+.103*low
      roll=-.063-.064*load+.142*touch+.024*follow+.068*wrap-.166*reset-.09*across-.20*low
      y=.827+.003*pulse-.035*load+.009*touch-.012*follow+.003*reset-.11*low-(compact?.046:0)*gather
      z=.032+.073*load-.114*legs-.017*follow+.131*reset+.022*across
      x=.119*across+.008*pulse*ready-.043*flare

      // The handle and barrel share a single rigid frame. For an outside
      // pitch reach across the plate; on a low pitch bend at the hips too.
      const side=-.234-.023*touch+.484*follow+.078*wrap-.461*reset+(flared?.047:kick?-.036:0)*gather
      const extend=smooth(swing,.43,.53)-smooth(swing,.53,.704)
      const front=.378+.039*load-.044*touch+.126*sin(PI*follow)+.025*wrap+.226*reset*(1-reset)+.044*reset+.15*waggle+(compact?.013*gather:0)
        +extend*(.222-.162*low-.081*max(0,high))
      club.position.set(cos(yaw)*side+sin(yaw)*front+.165*across,
        y+.56-.403*touch+.418*follow+.038*wrap-.015*reset+.28*high+.156*low+(compact?-.074:kick?.036:0)*gather,
        z-sin(yaw)*side+cos(yaw)*front-.022*across)
      const sweep=smooth(swing,.2,.66)
      const a=PI/2-.104+.098*open+waggle+.024*across+4.95*(sweep-.5)+1.03*follow+1.06*wrap+(2*PI-5.98)*reset
      const level=1.13+.018*pulse-.062*open+waggle*.62-1.226*touch+1.07*follow-.42*wrap+.156*reset+.44*sin(PI*reset)+(compact?-.34:kick?.255:flared?-.16:0)*gather
      const rise=-.052+.14*high-.046*low, run=.518+.135*across
      const elevation=level+Math.atan2(rise,run)-Math.atan2(-.052,.518)
      barrel.set(sin(a)*cos(elevation),sin(elevation),cos(a)*cos(elevation))
      if(motion?.lowerBat){
        const u=motion.lowerBat
        y+=.052*u
        lean-=.11*u
        nod-=.1*u
        look-=.52*u
        club.position.lerp(origin.set(.215,1.005,.51),u)
        barrel.lerp(origin.set(-.71,.12,.704),u).normalize()
      }
      if(avoid){
        // Get the hands, knob and chin out of the lane as one motion.
        // The lead shoulder turns toward the pitch while the hips pull back.
        x-=withdraw
        y-=.086*avoid
        z+=.066*avoid
        lean+=.18*avoid
        yaw-=.99*avoid
        hipYaw-=.52*avoid
        roll+=.11*avoid
        look-=1.31*avoid
        nod+=.39*avoid
        club.position.lerp(origin.set(.045,y+.49,z+.41),avoid)
        club.position.x-=withdraw
        barrel.lerp(origin.set(-.58,.787,.21),avoid).normalize()
      }
      club.quaternion.setFromUnitVectors(up,barrel)
      l.copy(club.position).addScaledVector(barrel,-.046)
      r.copy(club.position).addScaledVector(barrel,.046)
    } else if(pitching||throwing) {
      const reach=pitching?1:.62
      const separation=smooth(p,release-.44,release-.14)
      const set=pitching?(1-wind)*pulse:0
      // The wrist is still moving at release. The trail heel rolls up while
      // the lead leg braces, then the throwing hand crosses the front thigh.
      const extend=pitching?smooth(p,.583,.758):smooth(p,release-.145,release)
      const whip=pitching?smooth(p,.684,.939):finish
      const reachBack=sin(PI*smooth(p,release-.405,release-.083))
      yaw=-1.277*wind+1.53*drive+.72*finish
      hipYaw=-.94*wind+1.68*smooth(p,release-.32,release-.03)+.19*finish
      lean=.033-.094*wind+.335*drive+.516*finish
      roll=-.064*wind+.076*drive+.172*finish
      y=.934-.115*drive-.056*finish+.011*lift+.004*set-.027*sin(PI*drive)-.063*transfer
      x=-.066*lift-.064*finish+.034*transfer
      z=reach*(-.056*wind+.343*drive+.119*finish)+.166*transfer
      l.set(.055+.231*wind-.04*drive+.034*finish,
        1.324+.123*lift+.013*set-.179*drive-.136*finish,
        .349+.335*separation-.432*drive+z)
      r.set(-.007-.104*wind-.326*separation+.12*extend+.64*whip,
        1.306+.126*lift+.013*set-.42*reachBack+.482*separation-.049*extend-.981*whip,
        .304-.786*separation+(pitching?1.735:1.281)*extend-(pitching?.278:.207)*whip)
      // The torso rotates over a braced front leg, the eyes stay on target.
      nod=.019-.082*wind+.096*drive+.129*finish
      look=-.117*wind+.143*drive+.128*finish
      glove.rotation.set(-.16,-.76-.64*separation,.64*wind-1.52*drive)
    } else if(diving) {
      // A runner reaches the bag with both hands. A defender extends the
      // open mitt into the ball's path and braces with the other arm.
      y=.881-.69*dive
      z=(fieldDive?-.45:-.834)*dive
      lean=.31+1.137*dive
      nod=.032+(fieldDive?.038:-.208)*dive
      const height=y+.49*cos(lean)-.402+.26*dive
      const forward=z+.49*sin(lean)+.353+.254*dive
      l.set(.239,height,forward)
      r.set(-.235,height+.019,forward-.068)
      if(fieldDive){
        l.y+=.078*dive
        l.z+=.03*dive
        r.z-=.21*dive
        glove.rotation.set(.2+.79*dive,-.12,-.15)
      }
    } else if(sliding) {
      y=.149
      lean=-1.047
      roll=-.184
      z=-.38
      l.set(.421,.101,-.895)
      r.set(-.482,.534,-.433)
      nod=-.108
    } else if(catcher) {
      const rise=motion?.rise||0
      stance=.341
      y=.438+.007*pulse+.27*rise
      lean=.328
      z=-.206
      const horizontal=motion?.gloveX||0, height=motion?.gloveY??.858
      const low=max(0,.8-height)
      y+=max(0,height-1.04)*.43
      x=.44*horizontal
      lean+=low*.28
      nod=.13*(.96-height)-.215*rise
      l.set(.015+horizontal,height+.012*pulse+.095*rise,.509-abs(horizontal)*.22-.165*rise)
      r.set(-.288+x,y+.104,-.322)
      glove.rotation.set(-.162+.27*low,-.133-horizontal,.356+horizontal*.42)
    } else if(cheering) {
      y=.903+.133*max(0,sin(7*time))
      roll=sin(7*time)*.084
      nod=-.253
      l.set(.454,y+1.066,.124)
      r.set(-.41,y+1.075,.132)
      glove.rotation.set(-.1,-.24,-.5)
    } else if(catching&&motion?.gloveY!=null) {
      const height=min(2.01,max(.12,motion.gloveY))
      const low=1-smooth(height,.14,.95), high=smooth(height,1.09,1.97)
      const side=motion.gloveX||0
      y=.774-.28*low+.132*high
      stance=.335+.073*low-.118*high
      lean=.26+.578*low-.19*high
      roll=-side*.295
      nod=.51*low-.35*high
      x=.34*side
      z=-.093*low
      l.set(.112+side,height,.664+.048*low-.405*high)
      r.set(-.105+.56*side,y+.254-.26*low+.255*high,.526-.193*high)
      glove.rotation.set(-.19+.938*low,-.084-side*.62,.32-2.81*low-.451*high)
    } else if(catching||jumping) {
      // Keep the ground shadow in place while the hips and both feet rise
      // by the simulated height. Lead with the glove, then tuck the knees.
      y=.752+jump+.169*reachUp
      lean=.315-.286*reachUp
      stance=.378-.23*reachUp
      nod=.015-.495*reachUp
      l.set(.043+.166*reachUp,y+.311+.775*reachUp,.709-.514*reachUp)
      r.set(-.132+.04*reachUp,y+.266+.419*reachUp,.591-.229*reachUp)
      glove.rotation.set(-.23+.16*reachUp,-.084,.319-.44*reachUp)
    } else if(portrait) {
      yaw=-.126
      lean=.015
      roll=-.025
      look=.083
      nod=-.054
      l.set(.284,1.221+.006*pulse,.237)
      r.set(.108,1.183,.247)
      glove.rotation.set(-.173,.846,.208)
    } else if(pose==='ready') {
      stance=.328
      y-=.143
      lean=.41
      z=-.073
      nod=-.036
      l.set(.172,y+.017,.495)
      r.set(-.192,y+.035,.398)
      glove.rotation.set(.137,-.227,-2.37)
    }
    // Keep the hands together when moving with the ball. Throws retain
    // their windup and release while the same stride drives the legs below.
    const step=sin(stride), liftPhase=cos(stride)
    if(gait&&!throwing) {
      y+=(.86-.067*step*step-y)*gait
      z*=1-gait
      lean+=(.276-lean)*gait
      yaw=(catching?.12:.36)*step*gait
      hipYaw=-.166*step*gait
      roll=.047*liftPhase*gait
      if(catching) {
        l.y+=gait*(y-.752)
        r.y+=gait*(y-.752)
        l.z-=.18*gait
        r.z-=.18*gait
      } else {
        for(const {side,palm} of sides){
          const phase=-side*step
          palm.lerp(origin.set(side*(.278-.091*phase),y+.197+.245*phase,.151+.425*phase),gait)
        }
        glove.rotation.x+=(.18-glove.rotation.x)*gait
        glove.rotation.y+=(-1.27-glove.rotation.y)*gait
        glove.rotation.z+=(-1.11-glove.rotation.z)*gait
      }
    }
    // Keep a cleat down as the hips absorb the last step. The free leg
    // trails behind and both arms counterbalance the braking torso.
    const plant=pose==='idle'&&offense?motion?.plant||0:0
    if(plant){
      y+=(.635-y)*plant
      z+=(-.187-z)*plant
      lean+=(.58-lean)*plant
      yaw+=(.22-yaw)*plant
      hipYaw+=(.155-hipYaw)*plant
      roll+=(.107-roll)*plant
      nod-=.31*plant
      look-=.38*plant
      l.lerp(origin.set(.505,.893,.399),plant)
      r.lerp(origin.set(-.47,.777,-.208),plant)
    }
    hips.position.set(x,y,z)
    hips.rotation.set(lean*(.31+.69*dive),hipYaw,roll*.26,'YXZ')
    body.position.copy(hips.position)
    body.rotation.set(lean,yaw,roll,'YXZ')
    if(transition) {
      body.position.lerp(transition.hip,weight)
      hips.position.copy(body.position)
      body.quaternion.slerp(transition.body,weight)
      hips.quaternion.slerp(transition.pelvis,weight)
      glove.quaternion.slerp(transition.glove,weight)
      if(!batting){
        r.lerp(transition.ends[0].palm,weight)
        l.lerp(transition.ends[1].palm,weight)
      }
    }
    face.position.set(0,.749,.037).applyQuaternion(body.quaternion).add(body.position)
    face.rotation.set(nod,look,roll*.41,'YXZ')
    if(transition)face.quaternion.slerp(transition.facing,weight)
    shade.scale.set(sliding?.44:.47,1,sliding?.96:.32+.77*dive)
    shade.position.z=-.62*dive
    for(const {side:s,upper,lower,palm,hand,battingGlove,thigh,shin,foot,underfoot} of sides) {
      origin.set(s*.193,.49,0).applyQuaternion(body.quaternion).add(body.position)
      if(!batting && origin.distanceTo(palm)>.649)palm.sub(origin).setLength(.649).add(origin)
      if(hand){
        hand.visible=!attack
        hand.position.copy(palm)
        const snap=(pitching||throwing)?smooth(p,release-.06,release+.07):0
        hand.rotation.set(-.27+1.24*snap,.43-.55*snap,.18-.63*snap)
      }
      battingGlove.visible=attack
      battingGlove.position.copy(palm)
      if(!batting)battingGlove.rotation.set(.23,-s*.47,-s*.09)
      pole.set(s*.62,-.81,-.73)
      if(diving)pole.set(s,.114,-.41)
      if(batting){
        if(!bunting){
          // The reaching shoulder blade slides around the ribs. Leaving
          // the shoulder fixed would lock the elbow on a low away pitch.
          const reach=smooth(origin.distanceTo(palm),.48,.71)
          origin.addScaledVector(pole.set(-s*.042,-.007,.084).applyQuaternion(body.quaternion),reach)
        }
        // Elbow bend planes travel with the chest. Opening them outward
        // prevents an elbow flipping inside the jersey as the bat passes.
        const finish=smooth(swing,.40,.56)-smooth(swing,.78,.974)
        const lead=smooth(swing,.06,.29)-smooth(swing,.379,.49)
        const cock=bunting?0:1-smooth(swing,.18,.362)+smooth(swing,.86,1)
        if(s>0)pole.set(.84-.31*finish,-.79+1.07*lead-.5*finish,1.25)
        else pole.set(-.84+.64*finish,-.64+1.23*finish+.58*cock,.43+.42*finish)
        if(avoid)pole.lerp(elbowTuck.set(.72*s,-1,.23),avoid)
        pole.applyQuaternion(body.quaternion)
      }
      if((pitching||throwing)&&s<0)pole.set(-.94,-.68+wind*.96-.61*finish,-.14+.73*drive)
      limb(upper,lower,origin,palm,pole,.326)
      if(batting){
        // Keep fingers around the handle while the wrists roll with the forearms.
        const roll=smooth(swing,.4,.72)-smooth(swing,.82,1)
        const turn=bunting?(s>0?-.6:2.3):(s>0?.37:2.28)+1.86*roll
        battingGlove.quaternion.copy(club.quaternion).multiply(twist.setFromAxisAngle(up,turn))
      }

      let footYaw=s*.18,toe=0
      foot.position.set(s*stance,.083,0)
      if(bunting) {
        foot.position.set(s>0?.074:-.102,.083,-s*.333)
        footYaw=s>0?2.79:2.04
      } else if(batting) {
        const reset=smooth(swing,.82,1)
        const step=smooth(swing,.082,.316)-reset
        const pivot=smooth(swing,.203,.62)-reset
        if(s>0) {
          // Plant the lead foot before contact and lift it again to reset.
          const strideLift=sin(PI*smooth(swing,0,.317))
          const gather=1-step
          const height=compact?.042:kick?.312:.133
          foot.position.set(.032-(flared?.156:0)*gather,
            .083+height*strideLift+.047*sin(PI*reset),
            -.358-.105*step+(kick?.155*strideLift:compact?-.065*gather:0))
          footYaw=2.018+.49*step+(flared?.24:0)*gather
          if(kick)toe=.31*strideLift
        } else {
          // The rear heel turns about the planted ball of the foot.
          toe=.58*pivot
          footYaw=1.412+1.21*pivot
          const reach=.127*cos(toe)
          foot.position.set(-.055+.127*sin(1.412)-reach*sin(footYaw),.083,
            .358+.127*cos(1.412)-reach*cos(footYaw))
        }
        if(avoid){
          // Plant the back foot first, then pick up the exposed front leg.
          const stepBack=s>0?smooth(avoid,.08,.96):smooth(avoid,0,.73)
          foot.position.x-=withdraw*(s>0?1.1:.94)*stepBack
          foot.position.y+=(s>0?.115:.045)*sin(PI*stepBack)
          foot.position.z+=(s>0?.132:.044)*stepBack
          footYaw-=stepBack*(s>0?.91:.37)
        }
      } else if(diving) {
        foot.position.set(s*(.126+.058*dive),.084+(.063+s*.032)*dive,z-.819*sin(lean))
        toe=1.21*dive
      } else if(jumping) {
        foot.position.y+=jump+(.114+s*.046)*reachUp
        foot.position.z=(s*.177-.098)*reachUp
        toe=.38*reachUp
      } else if(sliding) {
        foot.position.set(s*.141,.112,s>0?.467:.023)
        toe=-1.24
      } else if(pitching||throwing) {
        if(s>0) {
          foot.position.x-=.237*lift
          foot.position.y+=lift*(pitching?.466:.093)
          foot.position.z=.203*lift+(pitching?.82*smooth(p,.341,.653):drive*.373)
          toe=.31*lift
        } else {
          foot.position.y+=finish*.425+.028*transfer
          foot.position.z=-.123*wind+.094*finish+.045*transfer
          toe=.37*drive+.52*finish+.157*transfer
          footYaw-=.86*wind-.771*drive
        }
      } else if(cheering)foot.position.y+=y-.903
      if(gait) {
        const raised=max(0,s*liftPhase)
        // Counter the root's travel during ground contact, then lift through.
        const reach=s*step*(.625-.17*step*step)
        const pushOff=max(0,(-s*step-.56)/.44)
        foot.position.lerp(origin.set(s*.117,.084+.19*raised+.092*pushOff**2,reach),gait)
        footYaw+=(s*.18-footYaw)*gait
        toe+=(.542*raised-.41*s*step-toe)*gait
      }
      if(plant){
        const front=s>0
        foot.position.lerp(origin.set(s*.144,.083,front?.058:-.526),plant)
        toe+=((front?0:.37)-toe)*plant
        footYaw+=((front?.14:-.34)-footYaw)*plant
      }
      foot.position.y+=sin(abs(toe))*(toe>0?.152:.039)
      foot.rotation.set(toe,footYaw,0,'YXZ')
      if(transition){
        const prior=transition.ends[s>0?1:0]
        foot.position.lerp(prior.foot,weight)
        foot.quaternion.slerp(prior.sole,weight)
      }
      const contactWeight=max(0,1-3.7*(foot.position.y-.084))
      underfoot.visible=contactWeight>.04
      underfoot.position.set(foot.position.x+sin(footYaw)*.066,.019,foot.position.z+cos(footYaw)*.066)
      underfoot.rotation.y=footYaw
      underfoot.scale.set(.186*contactWeight,1,.317*contactWeight)
      origin.set(s*.093,-.004,0).applyQuaternion(hips.quaternion).add(hips.position)
      pole.set(sin(hipYaw)+s*(catcher?.98:.19),sliding?1:0,cos(hipYaw))
      if(diving)pole.set(s*(.19+.62*dive),-.75*dive,1-dive)
      limb(thigh,shin,origin,foot.position,pole,.438)
    }
    glove.position.copy(l)
    releasePoint.position.copy(fieldDive?l:r)
  }
  update()
  return {root,update,uniformFor,releasePoint,body,face,club,glove,sides}
}

// Umpires have their own kit and skeleton. Sharing the construction tools
// keeps their scale, light response and ground contact consistent with the teams.
const umpireKit = { main: 0x192534, dark: 0x0c121d, light: 0x97d3e9, letter: 'U' }
const slate = 0x697282
function polo(p,skin,plate) {
  const {main,dark,light}=umpireKit
  p.add(slate,loft([[-.09,.07,.062],[-.055,.147,.112],[.035,.18,.133],[.084,.177,.136]],20))
  p.band(dark,.075,.182,.049,.14)
  p.bar(0xb8bbbf,0,.075,.143,.059,.036,.006)
  p.bar(dark,0,.075,.147,.045,.024,.007)
  p.add(main,loft([
    [.093,.172,.14],[.129,.194,.157],[.158,.187,.145],[.186,.195,.151],
    [.29,.195,.159],[.41,.226,.155],[.49,.233,.141],[.545,.225,.123],
    [.58,.157,.11],[.60,.09,.08],[.603,.065,.062]
  ],24,(v,a)=>.96+.046*sin(7*a+v.y*14)+.036*cos(14*a-v.y*12)))
  p.band(skin,.622,.069,.114)
  p.band(dark,.588,.115,.045,.105)
  p.band(white,.608,.11,.006,.105)
  for(const s of [-1,1]) {
    p.bar(dark,.071*s,.54,.113,.073,.117,.022,.36,.21*s,-s*.45)
    p.bar(light,.047*s,.535,.133,.009,.124,.008,.36,.21*s,-s*.45)
    if(plate) {
      // Ball bags sit outside the hips, clear of the crouching knees.
      p.bar(dark,.189*s,.008,-.035,.082,.18,.196,0,-s*.11,-s*.11)
      p.bar(main,.191*s,.065,-.034,.09,.056,.207)
    }
  }
  p.bar(dark,0,.435,.154,.034,.109,.011)
  for(const y of [.405,.452,.496])p.oval(white,0,y,.161,.006,.006,.004)
  p.bar(white,.103,.439,.142,.068,.063,.012,0,.28)
  p.bar(dark,.104,.439,.146,.059,.055,.013,0,.28)
  p.bar(light,.106,.439,.155,.033,.032,.011,0,.28,.785)
}
function trousers(p,upper){
  const rows=upper?
    [[-.477,.035],[-.442,.083],[-.416,.09],[-.37,.086],[-.279,.096],[-.126,.098],[-.064,.105],[.015,.095],[.071,.042]]:
    [[-.431,.082,.081],[-.41,.09,.098],[-.394,.083,.094],[-.364,.091,.092],[-.301,.081,.082],[-.168,.088],[-.06,.089],[.014,.082],[.046,.047]]
  p.add(slate,loft(rows,16,(v,a)=>.93+.05*sin(7*a+v.y*23)+.04*cos(12*a-v.y*7)))
  p.bar(0x828996,0,-.227,.089,.006,.323,.006)
}
function umpireArm(p,skin,upper){
  if(upper){
    p.add(umpireKit.main,loft([[-.254,.072],[-.232,.082],[-.12,.087],[.006,.091],[.059,.068],[.081,.015]],16))
    p.band(white,-.217,.084,.019)
    p.band(umpireKit.light,-.24,.082,.009)
    p.add(skin,loft([[-.362,.039],[-.33,.055],[-.246,.064]],14))
  }else{
    p.add(skin,loft([[-.314,.039],[-.254,.041],[-.116,.053],[-.057,.061],[.014,.052],[.042,.023]],14))
    p.band(ink,-.262,.045,.049)
  }
}

export function makeUmpire(base){
  const plate=base===4
  const profile=faces[(base+4)%faces.length],skin=profile.tone
  const root=new THREE.Group()
  root.name=plate?'Home plate umpire':'Base umpire '+base
  const body=attach(root,'official'+base,p=>polo(p,skin,plate),cloth)
  const face=attach(root,'umpireHead'+base,p=>head(p,profile,0x221a1b,base),complexion)
  attach(face,'umpCap',p=>cap(p,umpireKit,false),printedKit(umpireKit))
  const cage=plate?attach(face,'cage',mask):null
  const shade=contact.clone()
  shade.position.y=.017
  root.add(shade)
  const sides=[-1,1].map(side=>({
    side,palm:new V(),
    upper:attach(root,'umpSleeve'+skin,p=>umpireArm(p,skin,true)),
    lower:attach(root,'umpArm'+skin,p=>umpireArm(p,skin,false)),
    hand:attach(root,'umpPalm'+skin+side,p=>fingers(p,skin,null,side),complexion),
    thigh:attach(root,'umpThigh',p=>trousers(p,true),cloth),
    shin:attach(root,'umpShin',p=>trousers(p,false),cloth),
    foot:attach(root,'umpShoe',p=>cleat(p,umpireKit),hide),
  }))
  const origin=new V(), pole=new V(), target=new V()
  // age is game time since the ruling, independent of the animation rate.
  function update(time,kind='',age=0,set=0,gait=0,stride=0,turn=0){
    const call=kind?smooth(age,.045,.215)*(1-smooth(age,.85,1.27)):0
    const punch=smooth(age,.17,.29)*(1-smooth(age,.45,.8))
    const crouch=max(0,set)*(1-call)*(1-gait)
    const step=sin(stride), lift=cos(stride)
    const y=.925-(plate?.289:.149)*crouch+.01*sin(time*2.74+base)+gait*(.064*step*step-.082)
    const lean=.07+crouch*.37+.16*gait
    body.position.set(0,y,-.12*crouch)
    body.rotation.set(lean,gait*step*.25-(kind==='strike'?.38:0)*call,0,'YXZ')
    face.position.set(0,.751,.034).applyQuaternion(body.quaternion).add(body.position)
    face.rotation.set(.041+crouch*(plate?-.07:.12),turn,0,'YXZ')
    shade.scale.set(.55,1,.37)
    if(cage)cage.visible=plate
    for(const {side:s,palm,upper,lower,hand,thigh,shin,foot} of sides){
      palm.set(s*(.308+.02*crouch),y-.113-.022*crouch,.104+.24*crouch)
      palm.lerp(target.set(s*.279,y+.103-.17*s*step,.12-.34*s*step),gait)
      if(call){
        if(kind==='safe'){
          // Sweep both hands out from the chest and finish at shoulder level.
          const wide=smooth(age,.112,.279)
          palm.lerp(target.set(s*(.092+.725*wide),y+.47,.452-.338*wide),call)
        }else if(kind==='ibb'){
          // Time, then extend the arm on the first-base side.
          const give=smooth(age,.31,.59)
          palm.lerp(target.set(s*(.43+(s<0?.4:-.17)*give),y+1.01-(s<0?.55:1.04)*give,.21+(s<0?.23:.04)*give),call)
        }else if(kind==='hbp'){
          // Call time with both arms, then award first.
          const give=smooth(age,.42,.68)
          palm.lerp(target.set(s*(.43+(s>0?.32:-.20)*give),y+1.008-(s>0?.54:.87)*give,.16),call)
        }else if(kind==='foul'){
          palm.lerp(target.set(s*.496,y+1.025,.146),call)
        }else if(kind!=='ball'){
          if(s>0)palm.lerp(target.set(.199,y+.179,.221),call)
          else if(kind==='homer'){
            palm.lerp(target.set(-.237+.161*cos(age*11),y+1.048,.165+.128*sin(age*11)),call)
          }else if(kind==='strike'){
            palm.lerp(target.set(-.672,y+.542,.339),call)
          }else{
            palm.lerp(target.set(-.445-.102*punch,y+.934-.22*punch,.147+.232*punch),call)
          }
        }
      }
      origin.set(s*.205,.486,0).applyQuaternion(body.quaternion).add(body.position)
      if(origin.distanceTo(palm)>.647)palm.sub(origin).setLength(.647).add(origin)
      hand.position.copy(palm)
      hand.rotation.set(-.2,-s*.42,-s*(.13+call*1.39))
      hand.scale.set(1,1+(kind==='safe'||kind==='foul'||kind==='ibb'?.72:0)*call,1)
      pole.set(s*.69,-.6,-.83)
      limb(upper,lower,origin,palm,pole,.326)
      foot.position.set(s*(.226+.138*crouch-.088*gait),.084+.17*max(0,s*lift)*gait,.057*s+.35*s*step*gait)
      foot.rotation.set(0,s*.21,0)
      origin.set(s*.094,y,-.12*crouch)
      pole.set(s*(.24+.46*crouch),0,1)
      limb(thigh,shin,origin,foot.position,pole,.44)
    }
  }
  update(0)
  return {root,base,body,face,cage,sides,update}
}
