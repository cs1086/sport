import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, sqrt, PI, abs, max, min, exp } = Math
const V = THREE.Vector3
const up = new V(0, 1, 0)
const down = new V(0, -1, 0)
const white = 0xfffaf0, ink = 0x161b2b, shoe = 0x252d3d
const teams = [
  { main: 0xf35327, dark: 0x922e25, light: 0xffc869, letter: 'S', name:'SOLAR' },
  { main: 0x1757bc, dark: 0x103369, light: 0x62cbff, letter: 'H', name:'HARBOR' }
]
const complexions = [0xd09167, 0xc07c52, 0xa7653f, 0xe2a479, 0x9a5c38, 0xe7ab84]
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
function printedKit(team,id) {
  const cap=id===undefined
  const key=team.letter+(cap?'cap':id)
  if(prints.has(key))return prints.get(key)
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
    patch(name,768,135,56,259,'#fff7e3',navy)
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
  const material=new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:cap?.62:.84})
  prints.set(key,material)
  return material
}

function head(p,skin,hair,id) {
  const shade=tint(skin,.56), lip=tint(0xb56652, id%3===2?.77:1)
  const stubble=id%3===0
  const socket=(x,y)=>exp(-((x-.034)**2/.00049+y*y/.00028))
  const face=loft([
    [-.126,.011,.016,.065],[-.122,.031,.034,.055],[-.112,.046,.052,.041],
    [-.096,.062,.073,.023],[-.078,.074,.087,.009],[-.061,.078,.097,.003],
    [-.048,.082,.102,-.001],[-.033,.087,.107,-.004],[-.022,.09,.111,-.006],
    [-.009,.089,.109,-.007],[.003,.088,.109,-.008],[.013,.088,.113,-.007],
    [.023,.087,.113,-.007],[.043,.088,.11,-.009],[.068,.086,.105,-.01],
    [.096,.078,.093,-.012],[.115,.048,.05,-.01],[.121,.002]
  ],40,(v,a)=>{
    const x=abs(v.x), y=v.y, w=max(0,cos(a)), eye=socket(x,y)*w
    const cheek=exp(-((x-.051)**2/.00052+(y+.029)**2/.00036))*w
    const brow=exp(-((x-.04)**2/.0007+(y-.017)**2/.00008))*w
    v.z+=w*(x*x*3.15)+.005*brow+.005*cheek-.006*eye
    if(cos(a)<-.33 && y>=-.061)return .029
    const jaw=stubble&&y<-.073+max(0,x-.042)*.57
    return (.99-.31*eye+.05*cheek-.17*max(0,y/.04))*(jaw?.68:1)
  })
  p.add(skin,face)
  // Nose bridge, cartilage, lower lip and chin are separate forms.
  p.add(skin,loft([
    [-.052,.005,.006,.104],[-.048,.013,.012,.107],[-.043,.016,.015,.111],
    [-.037,.015,.017,.111],[-.026,.011,.014,.108],[-.01,.009,.011,.102],
    [.005,.011,.008,.099],[.022,.014,.006,.098]
  ],14))
  p.oval(lip,0,-.081,.096,.022,.005,.004)
  p.oval(0x5e3027,0,-.076,.098,.025,.0024,.003)
  for(const s of [-1,1]){
    const a=s*.27
    p.oval(skin,s*.013,-.044,.109,.009,.007,.01)
    p.oval(0x65372a,s*.011,-.049,.115,.0043,.002,.004)
    p.oval(lip,s*.011,-.073,.097,.013,.003,.003,0,a*.35,-s*.16)
    // Ears and short, layered hair.
    p.oval(skin,s*.087,-.019,-.012,.013,.033,.022,.17)
    p.oval(shade,s*.097,-.018,-.006,.004,.021,.012,.15)
    p.oval(skin,s*.097,-.021,-.001,.004,.011,.007,.18)
    p.oval(hair,s*.077,.021,.019,.015,.049,.035,.27,0,-s*.13)
    p.oval(hair,s*.081,-.012,.017,.008,.025,.012,.03)
    // Recessed eyes and an angled lid, iris, wet highlight, brow and eye black.
    p.oval(shade,s*.035,-.001,.091,.023,.009,.006,0,a,s*.12)
    p.oval(0xffecd4,s*.035,-.002,.094,.0174,.0058,.0052,0,a,s*.11)
    p.oval(0x39241e,s*.034,-.001,.0983,.006,.0061,.002,0,a)
    p.oval(0x171622,s*.034,-.001,.0999,.0038,.0041,.0012,0,a)
    p.oval(white,s*.034-.002,.0005,.1009,.0014,.0013,.0008)
    p.cord(hair,.0016,[[s*.018,-.002,.099],[s*.032,.0037,.099],[s*.045,.0035,.095],[s*.054,.001,.089]])
    p.cord(hair,.0041,[[s*.016,.011,.106],[s*.034,.016,.105],[s*.049,.018,.098],[s*.064,.013,.085]])
    p.oval(0x282324,s*.045,-.024,.1014,.022,.0057,.0035,0,s*.387,s*.105)
  }
  p.oval(hair,0,.008,-.052,.088,.094,.061)
  for(let i=-5;i<=5;i++){
    const angle=i*.246
    const z=-cos(angle)*.097-.011
    p.oval(hair,.078*sin(angle),-.041,z,.016,.033+.007*sin(i*13),.011,-.27, -angle, .21)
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
      for(let j=0;j<3;j++)p.oval(ink,s*.103,.06,-.008-j*.018,.004,.012,.004,-.41)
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
    [.116,.016],[.319,.02],[.524,.033],[.573,.036],[.744,.036],
    [.753,.034],[.757,.029],[.758,0]
  ],24,(v,a)=>.95+.062*cos(15*a+sin(v.y*8))))
  p.band(ink,-.002,.017,.223)
  p.band(0xcc5730,.114,.018,.012)
  for(let i=0;i<12;i++)p.band(0x423735,-.101+i*.017,.0176,.003)
  p.band(0x8e4324,.507,.033,.011)
  p.band(ink,.539,.035,.046)
  p.band(0xb16531,.582,.0365,.01)
  p.oval(0xe9ac5b,0,.534,.034,.012,.008,.002)
  p.band(0x6e4028,.742,.0362,.006)
}

function sleeve(p,team) {
  p.add(team.main,loft([
    [-.218,.076],[-.211,.081],[-.19,.081],[-.172,.084],[-.146,.08],
    [-.114,.086],[-.07,.087],[-.032,.089],[.012,.087],
    [.046,.075],[.063,.047],[.068,.021],[.069,0]
  ],20,(v,a)=>{
    const fold=sin(7*a+v.y*21)+.36*cos(14*a-v.y*41)
    v.x+=.0028*fold*sin(a);v.z+=.0028*fold*cos(a)
    return .91+fold*.064
  }))
  p.band(team.dark,-.19,.085,.03)
  p.band(white,-.183,.0854,.012)
  p.band(team.light,-.204,.084,.006)
  p.add(ink,loft([[-.356,.017],[-.337,.049],[-.302,.054],[-.256,.065],[-.207,.071]],14))
  p.band(shoe,-.243,.066,.007)
}

function wrist(p,team) {
  p.add(ink,loft([[-.298,.037],[-.218,.042],[-.156,.05],[-.081,.059],[-.018,.056],[.002,.051],[.028,.031]],16))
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
  p.add(0xf6f4ec,loft(rows,18,(v,a)=>{
    const knee=exp(-((v.y+.343)**2/.0026))
    const crease=sin(79*v.y+a*4)*knee
    v.z+=.004*crease
    v.y+=.008*knee*cos(a*3)
    return .99-.18*knee+.12*crease
  }))
  const stripe=rows.slice(2,14).map(([y,r])=>[side*r,y,0])
  p.cord(team.main,.006,stripe)
  p.cord(team.dark,.0026,stripe.map(([x,y])=>[x,y,.009]))
}

function shin(p,team) {
  p.add(ink,loft([[-.436,.038],[-.374,.04],[-.273,.044],[-.184,.057],[-.132,.065],[-.02,.059]],16))
  p.band(team.main,-.171,.065,.041)
  p.band(white,-.168,.0655,.009)
  p.band(team.main,-.208,.059,.011)
  p.add(0xf8f5ed,loft([
    [-.138,.059],[-.125,.071],[-.113,.074],[-.087,.08],[-.063,.075],
    [-.044,.077],[-.012,.075],[.014,.067],[.037,.051],[.043,.031]
  ],18,(v,a)=>{
    const thread=sin(55*v.y+sin(a*4))
    v.y+=.005*cos(a*3)
    return .93+.12*thread
  }))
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

function makeSide(root,side,team,skin) {
  const key=team.letter
  const underfoot=contact.clone()
  root.add(underfoot)
  return {
    side,underfoot,
    upper:attach(root,'sleeve'+key,p=>sleeve(p,team)),
    lower:attach(root,'wrist'+key,p=>wrist(p,team)),
    hand:side<0 ? attach(root,'hand'+skin,p=>fingers(p,skin,null,side)) : null,
    battingGlove:attach(root,'battingGlove'+key+side,p=>fingers(p,white,team,side),hide),
    thigh:attach(root,'thigh'+key+side,p=>thigh(p,team,side)),
    shin:attach(root,'shin'+key,p=>shin(p,team)),
    foot:attach(root,'cleat'+key,p=>cleat(p,team),hide),
    palm:new V()
  }
}

export function makePlayer(team,number) {
  const style=teams[team], id=abs(Number(number)||0)%100
  const skin=complexions[(id+team*2)%complexions.length]
  const hair=id%4===0?0x40291e:0x211c22
  const root=new THREE.Group()
  const hips=attach(root,'belt',waistband)
  const body=attach(root,'body'+style.letter+id,p=>jersey(p,style,skin),printedKit(style,id))
  const chestPad=attach(body,'chest',padding)
  const face=attach(root,'face'+skin+hair+(id%3),p=>head(p,skin,hair,id))
  const crest=printedKit(style)
  const hat=attach(face,'cap'+team,p=>cap(p,style,false),crest)
  const helmetKey='helmet'+team
  if(!prints.has(helmetKey)) {
    const material=crest.clone()
    material.roughness=.28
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
  const origin=new V(),pole=new V(),barrel=new V()
  // The camera can use this endpoint to keep the ball in hand until release.
  const releasePoint=new THREE.Object3D()
  root.add(releasePoint)

  function update(pose='idle',time=0,progress=0,offense=false,gait=0,stride=0,buntAim) {
    const bunting=pose==='bunt'
    const batting=pose==='batter'||pose==='swing'||bunting
    const sliding=pose==='slide', diving=pose==='dive', jumping=pose==='jump'
    const pitching=pose==='pitch', throwing=pose==='throw'
    const catcher=pose==='catcher', portrait=pose==='portrait'
    const catching=pose==='catch', cheering=pose==='cheer'
    const attack=offense||batting||sliding||diving
    club.visible=batting
    helmet.visible=attack||catcher
    hat.visible=!helmet.visible
    cage.visible=chestPad.visible=catcher
    glove.visible=!attack
    const pulse=sin(2.9*time+id*1.4)
    const p=min(1,max(0,progress))
    const dive=diving?smooth(p,0,1):0
    const jump=jumping?p:0, reachUp=smooth(jump,0,.48)
    const swing=pose==='swing'?p:0
    const release=pitching?.72:.55
    const wind=smooth(p,0,release-.2)
    const drive=smooth(p,release-.27,release)
    const finish=smooth(p,release,1)
    const lift=sin(PI*smooth(p,.02,release-.048))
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
      const [across,high]=(buntAim||[0,0]).map(v=>min(1,max(-1,v)))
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
      // The lead shoulder points to the pitcher during the load. Turn the
      // hips first and keep the handle in front of the ribcage throughout.
      const turn=smooth(swing,.206,.52)
      const touch=smooth(swing,.215,.43)
      const follow=smooth(swing,.43,.84)
      const load=sin(PI*smooth(swing,0,.38))
      const legs=smooth(swing,.125,.46)
      const reset=smooth(swing,.82,1)
      yaw=1.61-.18*load+.77*turn+.92*follow-1.69*reset+.018*pulse
      hipYaw=1.74+.87*legs+.36*follow-1.23*reset
      look=2.9-.18*touch+.24*follow-.06*reset
      nod=.093+.18*touch-.23*follow+.05*reset
      lean=.15-.06*follow+.06*reset
      roll=-.054-.053*touch+.152*follow-.099*reset
      y=.843+.006*pulse-.04*load+.041*(follow-reset)
      z=.037+.074*load-.121*legs-.04*follow+.161*reset
      // A compact arc around the torso keeps the back elbow clear and
      // both hands on the same grip. Unwind with the barrel upright.
      const across=-.234-.023*touch+.484*follow-.461*reset
      const front=.378+.039*load-.044*touch+.126*sin(PI*follow)+.226*reset*(1-reset)+.044*reset
      const sweep=smooth(swing,.215,.645)
      const a=PI/2-.066+6.64*(sweep-.5)+.37*follow+(2*PI-7.01)*reset
      const elevation=1.13+.018*pulse-1.226*touch+1.07*follow+.156*reset+.44*sin(PI*reset)
      barrel.set(sin(a)*cos(elevation),sin(elevation),cos(a)*cos(elevation))
      club.quaternion.setFromUnitVectors(up,barrel)
      club.position.set(cos(yaw)*across+sin(yaw)*front,
        y+.56-.393*touch+.431*follow-.038*reset,
        z-sin(yaw)*across+cos(yaw)*front)
      l.copy(club.position).addScaledVector(barrel,-.046)
      r.copy(club.position).addScaledVector(barrel,.046)
    } else if(pitching||throwing) {
      const reach=pitching?1:.62
      const separation=smooth(p,release-.44,release-.14)
      const extend=smooth(p,release-.145,release)
      const reachBack=sin(PI*smooth(p,release-.405,release-.083))
      yaw=-1.277*wind+1.53*drive+.72*finish
      hipYaw=-.94*wind+1.68*smooth(p,release-.32,release-.03)+.19*finish
      lean=.033-.094*wind+.335*drive+.516*finish
      roll=-.064*wind+.076*drive+.172*finish
      y=.934-.087*drive-.084*finish+.02*lift
      x=-.066*lift-.064*finish
      z=reach*(-.065*wind+.318*drive+.143*finish)
      l.set(.055+.231*wind-.04*drive+.034*finish,
        1.324+.123*lift-.179*drive-.136*finish,
        .349+.335*separation-.432*drive+z)
      r.set(-.007-.104*wind-.326*separation+.12*extend+.53*finish,
        1.306+.126*lift-.42*reachBack+.482*separation-.049*extend-.981*finish,
        .304-.786*separation+(pitching?1.401:1.281)*extend-.207*finish)
      glove.rotation.set(-.16,-.76-.64*separation,.64*wind-1.52*drive)
    } else if(diving) {
      // The runner's hands, not the centre of the torso, reach the bag.
      // Pitch the chest over the hips, with the eyes still facing forward.
      y=.881-.69*dive
      z=-.834*dive
      lean=.31+1.137*dive
      nod=.032-.208*dive
      const height=y+.49*cos(lean)-.402+.26*dive
      const forward=z+.49*sin(lean)+.353+.254*dive
      l.set(.239,height,forward)
      r.set(-.235,height+.019,forward-.068)
    } else if(sliding) {
      y=.149
      lean=-1.047
      roll=-.184
      z=-.38
      l.set(.421,.101,-.895)
      r.set(-.482,.534,-.433)
      nod=-.108
    } else if(catcher) {
      stance=.341
      y=.438+.007*pulse
      lean=.328
      z=-.206
      l.set(.015,.858+.012*pulse,.509)
      r.set(-.288,.542,-.322)
      glove.rotation.set(-.162,-.133,.356)
    } else if(cheering) {
      y=.903+.133*max(0,sin(7*time))
      roll=sin(7*time)*.084
      nod=-.253
      l.set(.454,y+1.066,.124)
      r.set(-.41,y+1.075,.132)
      glove.rotation.set(-.1,-.24,-.5)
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
      y+=(.819+.069*step*step-y)*gait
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
    hips.position.set(x,y,z)
    hips.rotation.set(lean*(.31+.69*dive),hipYaw,roll*.26,'YXZ')
    body.position.copy(hips.position)
    body.rotation.set(lean,yaw,roll,'YXZ')
    face.position.set(0,.749,.037).applyQuaternion(body.quaternion).add(body.position)
    face.rotation.set(nod,look,roll*.41,'YXZ')
    glove.position.copy(l)
    releasePoint.position.copy(r)
    shade.scale.set(sliding?.44:.47,1,sliding?.96:.32+.77*dive)
    shade.position.z=-.62*dive
    for(const {side:s,upper,lower,palm,hand,battingGlove,thigh,shin,foot,underfoot} of sides) {
      if(hand){
        hand.visible=!attack
        hand.position.copy(palm)
        hand.rotation.set(-.27,.43,.18)
      }
      battingGlove.visible=attack
      battingGlove.position.copy(palm)
      if(!batting)battingGlove.rotation.set(.23,-s*.47,-s*.09)
      origin.set(s*.193,.49,0).applyQuaternion(body.quaternion).add(body.position)
      pole.set(s*.62,-.81,-.73)
      if(diving)pole.set(s,.114,-.41)
      if(batting){
        // Elbow bend planes travel with the chest. Opening them outward
        // prevents an elbow flipping inside the jersey as the bat passes.
        pole.set(s*.84,s>0?-.79:-.64,s>0?1.25:.43).applyQuaternion(body.quaternion)
      }
      if((pitching||throwing)&&s<0)pole.set(-.95,-.67+wind*.74,-.33)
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
        const step=smooth(swing,.093,.406)-smooth(swing,.82,1)
        foot.position.set(s>0?.032:-.055,.083,-s*.358-(s>0?.093*step:0))
        footYaw+=1.592+(s>0?.246+.28*step:.89*(smooth(swing,.18,.66)-smooth(swing,.82,1)))
        if(s>0)foot.position.y+=.102*sin(PI*smooth(swing,0,.367))
        else toe=.53*(smooth(swing,.25,.71)-smooth(swing,.82,1))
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
          foot.position.z=.203*lift+drive*(pitching?.658:.373)
          toe=.31*lift
        } else {
          foot.position.y+=finish*.425
          foot.position.z=-.207*wind+.115*finish
          toe=.37*drive+.52*finish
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
      foot.position.y+=sin(abs(toe))*(toe>0?.152:.039)
      foot.rotation.set(toe,footYaw,0,'YXZ')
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
  }
  update()
  return {root,update,releasePoint,body,face,club,sides}
}
