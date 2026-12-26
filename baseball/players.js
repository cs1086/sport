import * as THREE from 'three'
import {rosters} from './rosters.js?v=sport51'
import {createDelivery,PITCH_RELEASE,PITCHER_SHOULDER} from './delivery.mjs?v=sport51'
import {armAt,gaitAt,roof,sampleStride,trunkAt} from './stride.js?v=sport51'
import {diveAge,diveAt} from './dive.js?v=sport51'
import {enterThrow,stageAt,stillStep,throwLift,throwPose,throwStep} from './footwork.js?v=sport51'
import {scoopPose,scoopStance,scoopStep} from './scoop.js?v=sport51'
import {riseAt} from './outs.js?v=sport51'
import {EDGE,slideAt,TOP} from './slide.js?v=sport51'
import {REST,strut,thumbOf} from './twirl.js?v=sport51'
import {FINISH,lastTouch,swagger} from './swagger.js?v=sport51'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, sqrt, PI, abs, max, min, exp } = Math
const V = THREE.Vector3
const up = new V(0, 1, 0)
const down = new V(0, -1, 0)
export const THROW_RELEASE = .55
// Distance behind the plate in field metres. At impact the barrel's
// leading surface brushes the visible ball without covering its centre.
export const BATTER_DEPTH = .114
// What a dive moves along the ground.
const ALONG = ['z','gloveZ','handZ','pushZ','leadZ']
const white = 0xfffaf0, ink = 0x161b2b, shoe = 0x252d3d
const teams = [
  { main: 0xf35327, dark: 0x922e25, light: 0xffc869, letter: 'S', name:'SOLAR' },
  { main: 0x1757bc, dark: 0x103369, light: 0x62cbff, letter: 'H', name:'HARBOR' },
  { main:0x008779, dark:0x084840, light:0xa0ffe4, letter:'F', name:'FALCONS' },
  { main:0x8746cb, dark:0x462279, light:0xffcc77, letter:'T', name:'THUNDER' }
]
for(const [i,team] of teams.entries())team.roster=rosters[i]
// Club colours for the player's own avatar when a slot has no bought item.
export const clubKit = team => { const {main,dark,light,name}=teams[team]; return {main:css(main),dark:css(dark),light:css(light),name} }
// Shared look controls. The lighting rig sets the rim colour per time of day.
export const playerLook = { rimColor: { value: new THREE.Color(0xe8f3ff).multiplyScalar(.6) } }
let anisotropy = 4
const noiseGLSL = `
  float mgHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float mgNoise(vec3 x){
    vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(mgHash(i),mgHash(i+vec3(1,0,0)),f.x),mix(mgHash(i+vec3(0,1,0)),mgHash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(mgHash(i+vec3(0,0,1)),mgHash(i+vec3(1,0,1)),f.x),mix(mgHash(i+vec3(0,1,1)),mgHash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }`
// Every kit material gets object-space roughness breakup (it rides with the
// limb, so it never swims) and a camera-relative backlight that separates the
// players from the turf. Skin adds a warm scatter band along the terminator.
// Material.clone() drops shader hooks, so dress each clone again.
function dress(material, { grain = .14, scale = 46, skin = false } = {}) {
  material.onBeforeCompile = shader => {
    shader.uniforms.rimColor = playerLook.rimColor
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal=position;')
    const scatter = skin ? `
      #if NUM_DIR_LIGHTS > 0
        float ndl=dot(normal,directionalLights[0].direction);
        float band=exp(-ndl*ndl*4.8)*(.48+.52*smoothstep(-.48,.38,ndl));
        outgoingLight+=diffuseColor.rgb*vec3(.34,.12,.07)*band*directionalLights[0].color*.3;
      #endif
      outgoingLight+=diffuseColor.rgb*vec3(.05,.012,.006)*(1.-facing);` : ''
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nvarying vec3 vLocal;\n' + noiseGLSL)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wear=mgNoise(vLocal*${scale.toFixed(1)})*.62+mgNoise(vLocal*${(scale * 4.3).toFixed(1)})*.38;
        roughnessFactor=clamp(roughnessFactor+(wear-.5)*${grain.toFixed(3)},.04,1.);`)
      .replace('#include <opaque_fragment>', `
        float facing=1.-saturate(dot(normal,normalize(vViewPosition)));
        float behind=saturate(dot(normal,normalize(vec3(.34,.46,-1.)))*.75+.25);
        float edge=smoothstep(.5,1.,facing);
        outgoingLight+=rimColor*mix(vec3(1.),diffuseColor.rgb,.45)*edge*edge*behind;
        ${scatter}
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'mg-kit-' + grain + '-' + scale + (skin ? '-skin' : '')
  return material
}
const uniform = dress(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .8, sheen: .1, sheenColor: 0xc9ced8, sheenRoughness: .72 }), { grain: .16 })
const gloss = dress(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, clearcoat: .55, clearcoatRoughness: .26 }), { grain: .2, scale: 30 })
// The glove. The mitt in the catcher's view is cut from it too.
export const leather = dress(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, clearcoat: .18, clearcoatRoughness: .5, sheen: .2, sheenColor: 0xffe2c4, sheenRoughness: .6 }), { grain: .24, scale: 70 })
const metal = dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .55 }), { grain: .12 })
const palms = dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .56 }), { grain: .1, scale: 140, skin: true })
const library = new Map(), prints = new Map()
export function setAnisotropy(n) {
  anisotropy = max(1, min(16, n || 4))
  for (const m of [complexion, ...complexions, cloth, ...prints.values()]) if (m.map) { m.map.anisotropy = anisotropy; m.map.needsUpdate = true }
}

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

function bake(key,build) {
  if(!library.has(key)) {
    const p=new Part()
    build(p)
    library.set(key,mergeGeometries(p.pieces))
  }
  return library.get(key)
}
function attach(parent,key,build,material=uniform,shadow=true) {
  const mesh=new THREE.Mesh(bake(key,build),material)
  mesh.castShadow=shadow
  mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

const css = n=>'#'+n.toString(16).padStart(6,'0')
function printedKit(team,id,label='',rosterId=id) {
  const cap=id===undefined
  const key=team.letter+(cap?'cap':label?'player':id+'-'+rosterId)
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
    const name=team.roster[(rosterId+8)%9].name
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
  map.anisotropy=anisotropy
  if(!cap)weave(map)
  const material=dress(textile.clone(),{ grain:cap?.12:.16 })
  material.map=map
  material.roughness=cap?.66:.84
  if(label)material.userData.lettering=id+':'+label
  prints.set(key,material)
  return material
}

// Facial landmarks are measured in the 1254px contact sheet. The left
// and right sides share a continuous surface from the brow to the chin.
const faces = [
  {cx:326,eye:235,span:96,nose:355,mouth:444,chin:583,tone:0xc08b71,width:1.01},
  {cx:950,eye:240,span:98,nose:342,mouth:433,chin:597,tone:0x93613f,width:1.04},
  {cx:326,eye:864,span:98,nose:977,mouth:1079,chin:1233,tone:0xbc856a,width:.98},
  {cx:958,eye:870,span:95,nose:1008,mouth:1096,chin:1230,tone:0xba876b,width:.96}
]
const skinDress = { grain:.16, scale:190, skin:true }
const complexion = dress(new THREE.MeshStandardMaterial({ color:0xc38a66, vertexColors:true, roughness:.62 }), skinDress)
// Corneas add only their reflections. The vertex colour marks a fixed
// catchlight so the eyes stay alive under a cap brim.
const cornea = new THREE.MeshStandardMaterial({ vertexColors:true, color:0x000000, roughness:.05, envMapIntensity:2.2,
  transparent:true, depthWrite:false, blending:THREE.AdditiveBlending })
cornea.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*1.25;')
}
cornea.customProgramCacheKey = () => 'mg-cornea'
const textile = new THREE.MeshPhysicalMaterial({
  vertexColors:true, roughness:.83, sheen:.24, sheenColor:0xc4cad6, sheenRoughness:.74
})
const cloth=dress(uniform.clone(),{ grain:.16 })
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
// Keep the officials' portrait material separate. Club sheets are shared
// by the live nine, career portraits, lobby and replay. Load a reserve
// club only when one of its players is actually built.
const complexions=teams.map(()=>dress(complexion.clone(),skinDress))
let repaint
const early=new Map()                 // asked for before the photos may load
function loadFaces(name,material) {
  if(!repaint){early.set(name,material);return}
  if(material.userData.requested)return
  const portraits=new Image()
  material.userData.requested=true
  let finish
  material.userData.ready=new Promise(done=>{finish=done})
  portraits.onload=()=>{
    const sheet=document.createElement('canvas')
    sheet.width=1320;sheet.height=1254
    const c=sheet.getContext('2d')
    c.fillStyle='#fff';c.fillRect(0,0,sheet.width,sheet.height)
    c.drawImage(portraits,0,0,1254,1254)
    const map=new THREE.CanvasTexture(sheet)
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=anisotropy
    material.color.set(0xffffff)
    material.map=map
    material.needsUpdate=true
    repaint()
    finish(true)
  }
  portraits.onerror=()=>{material.userData.requested=false;finish(false)}
  portraits.src=new URL('./venue/'+name+'.webp',import.meta.url).href
}
function clubFaces(team){
  loadFaces(teams[team].name.toLowerCase(),complexions[team])
  return complexions[team]
}
// The portrait sheet of a club, for the realistic athletes. Landmarks are in
// the 1254 px contact sheet; the canvas has a white margin on the right.
export async function faceSheet(team) {
  const material=clubFaces(team)
  return await material.userData.ready&&{map:material.map,size:[1320,1254]}
}
export const rosterOf=team=>teams[team].roster
// The four officials share the first portrait sheet, two by two.
export async function officialSheet() {
  loadFaces('portraits',complexion)
  return await complexion.userData.ready&&{map:complexion.map,size:[1320,1254]}
}
export const officialFace=base=>({...faces[(base+4)%faces.length],hair:0x221a1b})
export function loadPlayerMaps(redraw) {
  repaint=redraw
  loadFaces('portraits',complexion)
  clubFaces(0)
  clubFaces(1)
  for(const [name,material] of early)loadFaces(name,material)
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
    cloth.map.anisotropy=anisotropy
    cloth.needsUpdate=true
    for(const {map} of prints.values())if(map?.image.height===512)weave(map)
    redraw()
  }
  swatch.src=new URL('./venue/knit.webp',import.meta.url).href
}

// Photo landmarks map to x=±.033 at the pupils and y=0 on the eye line.
function eyeSurface(width) {
  const c=sqrt(max(0,1-(.033/(.082*width))**2))
  return .105*c-.008+.0022*c
}
// A low variant keeps the same photo mapping for players far from the camera.
function head(p,profile,hair,id,low=false) {
  const {tone:skin,width,cx,span,eye,nose,mouth,chin}=profile
  const shade=tint(skin,.61)
  const athlete=!!profile.name
  const shape=[
    [-.126,.008,.014,.065],[-.12,.032,.036,.052],[-.108,.054,.056,.036],
    [-.095,.063,.074,.018],[-.078,.071,.089,.007],[-.06,.074,.096,.001],
    [-.043,.078,.102,-.003],[-.022,.082,.105,-.005],[-.01,.082,.104,-.006],
    [0,.082,.105,-.008],[.02,.084,.11,-.009],[.046,.085,.109,-.01],
    [.067,.085,.107,-.012],[.098,.076,.092,-.013],[.117,.043,.05,-.012],[.121,.002,.003,-.011]
  ]
  const rings=[]
  for(let j=1;j<shape.length;j++){
    const a=shape[j-1],b=shape[j],n=Math.ceil((b[0]-a[0])/(a[0]>.023?.01:.0035)/(low?2.4:1))
    for(let k=0;k<n;k++)rings.push(a.map((v,i)=>v+(b[i]-v)*k/n))
  }
  rings.push(shape.at(-1))
  const uv=[]
  const g=loft(rings,low?36:88,(v,a)=>{
    v.x*=width*(athlete?1+.094*exp(-(((v.y+.093)/.025)**2)):1)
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
    const u=cx+Math.sign(v.x)*min(athlete?span*2.2:194,x/.033*span)
    const sy=y>0?eye-y*2900:y>-.044?eye+(nose-eye)*(-y/.044):
      y>-.075?nose+(mouth-nose)*(-y-.044)/.031:mouth+(chin-mouth)*(-y-.075)/.051
    const aboveHair=y>.033||cos(a)<-.15&&y>-.049
    const back=cos(a)<-.1
    const s=aboveHair?.067:back?.63:1.01-.16*orbit-.08*max(0,y/.03)-.18*(1-w)
    uv.push(back?cx+(athlete?span*1.81:157):u,back?eye+71:Math.max(eye-110,sy))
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
    if(id%3!==1&&!low){
      for(let j=0;j<3;j++)p.cord(0x2a2021,.0017,[[s*.026,-.021-.0025*j,.104],[s*.041,-.023-.0025*j,.1],[s*.053,-.022-.0025*j,.094],[s*(.062+j*.001),-.02-.002*j,.086]])
    }
  }
  const length=id%3===1?.018:.005
  const scalp=loft([[-.064-length,.048,.045,-.024],[-.045,.078,.081,-.021],
    [-.022,.085,.096,-.016],[.022,.089,.108,-.012],[.05,.083,.109,-.012]],low?24:48,(v,a)=>{
    v.y+=min(.113*max(0,cos(a)+.11),.061-v.y*.45)
    v.z+=.002*sin(a*21)
    return .73+.27*sin(15*a+v.y*11)
  })
  p.add(hair,scalp)
  for(let i=-23;i<=23;i+=low?4:1){
    const a=i*.06,x=.079*sin(a),z=-.097*cos(a)-.011
    const end=-.06-.006*sin(i*13)+.03*abs(a)-length
    p.cord(tint(hair,.75+.33*cos(i*5)),low?.0085:.0036,[[x,.005,z],[x-.002,-.025,z+.001],[.95*x-.004,end,z+.013]])
  }
}

// Specular corneas over the photographed irises, with a fixed catchlight.
function corneas(p,width) {
  const z=eyeSurface(width)
  for(const s of [-1,1]){
    const dome=new THREE.SphereGeometry(.0105,20,6,0,2*PI,0,.62)
    dome.rotateX(PI/2)
    p.add(0x000000,dome,s*.033,.0004,z+.0013-.0105)
    p.add(0xffffff,new THREE.CircleGeometry(.00125,10),s*.033-.0029,.0031,z+.0011)
    p.add(0x9aa6b8,new THREE.CircleGeometry(.0007,8),s*.033+.0024,-.0024,z+.0010)
  }
}

function cap(p,team,helmet) {
  const {main,dark,light}=team
  const dome=loft([
    [.024,.086,.106,-.008],[.025,.092,.114,-.007],[.036,.093,.116,-.008],
    [.068,.092,.114,-.008],[.094,.084,.105,-.009],[.112,.067,.082,-.01],
    [.125,.042,.053,-.012],[.131,.011,.013,-.013],[.132,0,0,-.013]
  ],36,(v,a)=>{
    v.y+=min(0,cos(a))*max(0,.083-v.y)*(helmet?1.45:.68)
    if(helmet){v.x*=1.06;v.z*=1.04}
    return (.84+.15*cos(a*6)**2)*(v.y<.035?.77:1)
  })
  p.add(0xffffff,dome,0,0,0,0,0,0,true)
  // Layered curved visor with a dark underside.
  for(const [color,offset] of [[ink,-.005],[light,-.002],[main,0]]){
    const g=new THREE.SphereGeometry(1,28,8).scale(.084,.003,.076)
    const v=g.attributes.position
    for(let i=0;i<v.count;i++)v.setY(i,v.getY(i)-2.3*v.getX(i)**2-.085*v.getZ(i))
    g.computeVertexNormals()
    p.add(color,g,0,.038+offset,.104)
  }
  if(helmet) {
    for(const s of [-1,1]){
      p.oval(main,s*.09,-.005,.001,.017,.068,.044,-.21)
      p.oval(dark,s*.106,-.024,-.003,.004,.016,.016)
      p.oval(ink,s*.109,-.024,-.003,.002,.01,.01)
      for(let j=0;j<3;j++)p.oval(ink,s*(.098-j*.0017),.058,-.008-j*.018,.004,.012,.004,-.41)
      p.cord(dark,.002,[[s*.036,.112,.05],[s*.041,.126,-.014],[s*.043,.111,-.074],[s*.043,.073,-.112]])
      p.cord(main,.0034,[[s*.032,.116,.05],[s*.037,.128,-.014],[s*.039,.113,-.074],[s*.039,.073,-.112]])
      p.oval(ink,s*.032,.119,-.058,.006,.003,.018,.45)
      p.oval(ink,s*.032,.127,-.022,.006,.003,.012)
    }
    p.bar(white,0,.019,-.128,.032,.014,.003)
    p.bar(dark,.006,.019,-.13,.014,.01,.002)
  }else{
    p.oval(main,0,.132,-.01,.009,.005,.009)
    for(const s of [-1,1]){
      p.cord(dark,.0011,[[s*.058,.031,.082],[s*.057,.08,.077],[s*.043,.108,.053],[s*.005,.131,-.01]])
      p.oval(dark,s*.072,.09,.044,.0036,.0036,.0036)
      p.oval(dark,s*.072,.09,-.066,.0036,.0036,.0036)
    }
  }
}

function waistband(p) {
  // Tailored pelvis blending smoothly into both pant legs with natural seat contour.
  p.add(0xedece6,loft([
    [-.084,.025,.046,-.004],[-.072,.072,.082,-.005],[-.052,.112,.094,-.006],[-.022,.138,.101,-.006],
    [.014,.147,.103,-.005],[.046,.149,.103,-.004],[.086,.145,.101,-.002],[.096,.141,.098]
  ],24))
  p.band(ink,.088,.148,.042,.106)
  p.band(0x393547,.103,.15,.003,.107)
  p.bar(0xc2b294,0,.088,.108,.05,.029,.007)
  p.bar(ink,0,.088,.112,.038,.02,.006)
  p.bar(0xc2b294,.012,.088,.115,.025,.004,.004)
  p.bar(0xc2ac8c,0,.089,-.106,.038,.024,.006)
  for(const s of [-1,1]){
    for(const a of [.55,1.45,2.34])
      p.bar(white,s*.149*sin(a),.089,.107*cos(a),.015,.05,.009,0,s*a)
  }
}

function jersey(p,team,skin) {
  const {dark,light}=team
  const fabric=loft([
    [.086,.141,.098],[.104,.148,.108],[.118,.152,.112],[.131,.152,.113],
    [.146,.146,.106],[.162,.149,.108],[.181,.146,.105],[.201,.146,.105],
    [.228,.149,.107],[.256,.153,.109],[.285,.16,.112],[.314,.169,.116],
    [.344,.178,.12],[.376,.186,.123],[.408,.192,.125],[.436,.196,.126],
    [.463,.199,.125],[.488,.201,.121],[.511,.199,.114],[.534,.189,.106],
    [.555,.169,.097],[.575,.137,.087],[.592,.102,.077],[.604,.077,.067],
    [.61,.062,.059]
  ],40,(v,a)=>{
    const y=v.y
    const edges=.23+.77*sin(a)**2
    const wrinkle=sin(11*a+7*y)+.6*cos(19*a-18*y)+.67*sin(67*y+5*a)
    const waist=exp(-((y-.152)**2/.0055))
    const hem=exp(-((y-.124)**2/.0014))
    const chest=exp(-((y-.435)**2/.0032))
    const amount=.0018*wrinkle*edges+.0032*waist*sin(y*81+a*6)
    const front=max(0,cos(a))
    const pec=chest*front*exp(-(((abs(v.x)-.082)/.068)**2))
    const back=exp(-(((y-.422)/.114)**2))*max(0,-cos(a))
    const lat=exp(-(((y-.35)/.067)**2))*edges
    v.z+=amount*cos(a)+.012*pec-.009*back*sin(3*a)**2
    v.x+=amount*sin(a)+.004*lat*sin(a)
    v.y+=.005*waist*cos(4*a+y*8)+.0016*wrinkle*edges
    return .977+.05*wrinkle*edges-.22*hem-.14*edges*chest-.09*waist
      -.055*front*exp(-(((y-.369)/.019)**2))+.04*pec-.05*lat
  })
  p.add(0xffffff,fabric,0,0,0,0,0,0,true)
  // Normal human neck diameter (~11.5–12.5 cm) rising cleanly into the jawline.
  p.add(tint(skin,.84),loft([
    [.565,.074,.074,.005],[.602,.065,.064,.005],[.638,.059,.06,.002],
    [.674,.057,.06],[.71,.058,.06]
  ],22))
  p.add(dark,loft([
    [.592,.102,.083],[.602,.09,.079],[.612,.076,.073,.002],[.616,.067,.066,.002]
  ],28))
  p.band(light,.609,.083,.004,.079)
  p.add(dark,loft([
    [.496,.003,.002,.122],[.532,.026,.007,.105],[.568,.044,.01,.088],
    [.591,.056,.011,.076],[.605,.06,.012,.07]
  ],16))
  for(const s of [-1,1]){
    p.cord(light,.003,[[s*.075,.607,.044],[s*.057,.592,.078],[s*.026,.532,.113],[0,.496,.123]])
    p.cord(dark,.0023,[[s*.007,.496,.124],[s*.007,.443,.13],[s*.007,.385,.124],[s*.007,.308,.116],[s*.007,.223,.108],[s*.007,.145,.109]])
  }
  for(const [y,z] of [[.491,.124],[.422,.13],[.351,.122],[.267,.111],[.194,.108],[.136,.111]]) {
    p.oval(0xf6eee3,0,y,z,.005,.005,.0018)
  }
  p.bar(white,0,.176,-.109,.044,.018,.005)
  p.bar(team.dark,0,.176,-.112,.03,.008,.003)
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

function sleeve(p,team,skin,wrapped) {
  // Fitted baseball raglan sleeve hugging normal deltoid width and blending into the shoulder slope.
  p.add(team.main,loft([
    [-.166,.06],[-.156,.063],[-.139,.064],[-.127,.064],[-.106,.067],
    [-.081,.069],[-.045,.072],[-.008,.071],[.022,.067],[.043,.058],
    [.059,.044],[.069,.028],[.073,.012],[.074,.002]
  ],28,(v,a)=>{
    const fold=sin(7*a+v.y*21)+.36*cos(14*a-v.y*41)
    v.x+=.0016*fold*sin(a)
    v.z+=.0016*fold*cos(a)
    return .965+fold*.055-.15*exp(-(((v.y+.121)/.012)**2))
  }),0,0,0,0,0,0,true)
  for(const side of [-1,1]){
    p.oval(team.dark,side*.069,-.059,0,.005,.037,.034)
    p.oval(team.light,side*.071,-.059,0,.004,.033,.03)
    p.oval(ink,side*.073,-.059,0,.004,.029,.026)
    const x=side*.076
    for(const y of [-.054,-.066])p.cord(white,.0028,[[x,y,.015],[x,y-.008,0],[x,y,-.015]])
    p.oval(team.light,x,-.044,0,.0018,.005,.005)
  }
  p.band(team.dark,-.148,.065,.028)
  p.band(white,-.141,.0655,.009)
  p.band(team.light,-.157,.065,.004)
  const muscle=wrapped?ink:skin
  p.add(muscle,loft([
    [-.36,.018],[-.348,.038],[-.328,.044],[-.305,.045],[-.283,.047,.048],
    [-.262,.05,.053],[-.237,.053,.057],[-.214,.055,.059],
    [-.186,.056,.059],[-.167,.056,.058],[-.138,.058,.058]
  ],26,(v,a)=>{
    const belly=exp(-(((v.y+.209)/.05)**2))
    const line=cos(a)
    v.z+=.0035*belly*line
    v.x+=.0018*belly*sin(3*a)
    return .984-.105*belly*exp(-((line-.22)**2/.056))-.2*exp(-(((v.y+.151)/.017)**2))
  }),0,0,0,0,0,0,wrapped)
  p.oval(muscle,0,-.325,-.002,.045,.044,.045)
  if(wrapped){
    p.band(team.dark,-.289,.048,.01)
    p.band(shoe,-.273,.051,.007,.054)
  }
}

function wrist(p,team,skin,wrapped) {
  // Natural athletic forearm seamlessly meeting the elbow and tapering to the wrist.
  p.add(wrapped?ink:skin,loft([
    [-.314,.026,.024],[-.283,.03,.026],[-.242,.033,.03],
    [-.199,.036,.032],[-.171,.039,.035],[-.141,.043,.039],
    [-.105,.047,.044],[-.077,.049,.046],[-.054,.048,.046],
    [-.03,.046,.044],[0,.044,.043],[.026,.036],[.04,.022]
  ],26,(v,a)=>{
    const muscle=exp(-(((v.y+.097)/.073)**2))
    v.z+=.0035*muscle
    v.x+=.002*muscle*sin(2*a)
    return .985-.08*muscle*cos(3*a)
  }),0,0,0,0,0,0,wrapped)
  if(wrapped)p.band(shoe,-.133,.045,.007,.042)
  p.band(team.dark,-.245,.037,.058,.034)
  p.band(team.main,-.245,.038,.042,.035)
  p.band(team.light,-.229,.0385,.005,.0355)
  p.band(white,-.261,.0385,.005,.0355)
}

function fingers(p,color,team,s) {
  const batting=!!team
  p.oval(color,s*.004,0,-.005,.036,.044,.029)
  for(let i=0;i<4;i++) {
    const y=(1.5-i)*.019
    p.oval(color,-s*.011,y,.015,.029,.0092,.015,0,-s*.3)
    p.oval(color,-s*.028,y,.005,.01,.009,.016,0,s*.26)
  }
  p.oval(color,s*.013,.019,.019,.014,.029,.015,0,s*.2,s*.68)
  if(batting){
    for(let i=0;i<4;i++){
      const y=(1.5-i)*.019
      p.oval(0xbcc0c4,-s*.014,y,.027,.015,.006,.007,0,-s*.3)
      p.oval(white,-s*.015,y,.029,.013,.0055,.007,0,-s*.3)
    }
    p.oval(team.dark,s*.009,0,-.032,.025,.029,.005)
    p.bar(team.light,s*.009,.003,-.037,.026,.007,.003,0,0,.46)
    p.bar(team.main,s*.009,-.007,-.037,.026,.006,.003,0,0,.46)
  }
}

function thigh(p,team,side) {
  const rows=[
    [-.469,.03],[-.449,.053],[-.421,.057],[-.391,.058],[-.368,.06],
    [-.343,.061],[-.329,.064],[-.303,.067,.071],[-.24,.075,.081],[-.17,.082,.09],
    [-.118,.086,.094],[-.064,.089,.097,-.006],[-.004,.089,.096,-.005],[.038,.081,.086,-.004],[.06,.054],[.066,0]
  ]
  p.add(0xf6f4ec,loft(rows,28,(v,a)=>{
    const knee=exp(-((v.y+.343)**2/.0026))
    const hip=exp(-((v.y+.079)**2/.006))
    const crease=sin(93*v.y+2.6*cos(a*2))*knee+.69*sin(67*v.y+3.4*sin(a))*hip
    v.z+=.0032*crease*cos(a)
    v.x+=.0032*crease*sin(a)
    v.y+=.006*knee*cos(a*3)
    return .98-.14*knee+.15*crease-.14*hip-.15*max(0,-side*sin(a))
  }),0,0,0,0,0,0,true)
  const stripe=rows.slice(2,14).map(([y,r])=>[side*r,y,0])
  p.cord(team.main,.005,stripe)
  p.cord(team.dark,.0022,stripe.map(([x,y])=>[x,y,.007]))
}

function shin(p,team) {
  p.add(ink,loft([[-.436,.032],[-.374,.034],[-.273,.039],[-.205,.049,.054,-.005],[-.154,.055,.059,-.007],[-.132,.056,.06,-.007],[-.02,.05]],20),0,0,0,0,0,0,true)
  p.band(team.main,-.171,.056,.038,.063)
  p.band(white,-.168,.057,.008,.064)
  p.band(team.main,-.208,.051,.01,.058)
  p.add(0xf8f5ed,loft([
    [-.138,.05],[-.125,.057],[-.113,.06],[-.087,.063],[-.063,.06],
    [-.044,.061],[-.012,.059],[.014,.054],[.037,.043],[.043,.026]
  ],18,(v,a)=>{
    const thread=sin(55*v.y+sin(a*4))
    v.y+=.004*cos(a*3)
    return .91+.14*thread
  }),0,0,0,0,0,0,true)
}

function cleat(p,team) {
  p.add(0xd0d7d7,loft([
    [-.069,0,0,.058],[-.068,.049,.132,.058],[-.054,.051,.138,.058]
  ],16))
  p.add(shoe,loft([
    [-.054,.051,.138,.058],[-.032,.052,.136,.058],[-.017,.052,.126,.05],
    [-.004,.047,.103,.027],[.015,.046,.079,.009],[.051,.042,.056,-.007],[.056,.037,.042,-.008]
  ],16))
  for(const s of [-1,1]){
    p.oval(team.main,s*.046,-.02,.04,.007,.012,.062,.34)
    p.oval(white,s*.051,-.021,.049,.0035,.0045,.046,.34)
    for(const z of [-.022,.09,.14])p.bar(0x424758,s*.027,-.076,z,.012,.015,.015)
  }
  for(let j=0;j<5;j++)p.bar(white,0,.032-.012*j,.063+.019*j,.056,.0045,.007,.52,0,.06*(j%2?1:-1))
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
    p.oval(shoe,0,.15+i*.064,.106+i*.005,.128+i*.012,.04,.032)
  }
  for(const s of [-1,1])p.oval(ink,s*.162,.514,.082,.082,.056,.068)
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
const wrapAngle = a => Math.atan2(sin(a), cos(a))
// The run a body falls into when nobody measures its speed, as in a still.
const jog = gaitAt(6.5)
// How much further than in full stride the first step leans, in radians.
const FALL = .6

function aim(mesh, start, end, length) {
  delta.subVectors(end, start)
  mesh.position.copy(start)
  mesh.scale.y = delta.length() / length
  mesh.quaternion.setFromUnitVectors(down, delta.normalize())
}

// The endpoints are the pose constraints. A two-link solve keeps both
// hands on the bat and both feet planted even as the shoulders rotate.
// A knee that would sink below `floor` swings out to its own side instead.
function limb(upper, lower, start, end, pole, length, floor=-9, side=1) {
  axis.subVectors(end, start)
  const d = axis.length()
  axis.normalize()
  bend.copy(pole).addScaledVector(axis, -pole.dot(axis)).normalize()
  const height = sqrt(Math.max(0, length*length - d*d/4))
  joint.lerpVectors(start, end, 0.5)
  const need = floor - joint.y
  if (bend.y*height < need) {
    delta.crossVectors(axis, bend)
    if (delta.x*side < 0) delta.negate()
    const most = Math.hypot(bend.y, delta.y)*height, top = Math.atan2(delta.y, bend.y)
    const turn = (top < 0 ? top + 2*PI : top) - Math.acos(Math.min(1, need/Math.max(1e-6, most)))
    bend.multiplyScalar(cos(turn)).addScaledVector(delta, sin(turn))
  }
  joint.addScaledVector(bend, height)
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
  const contact=swingContact(load,plateTime)
  if(elapsed<contact) {
    const t=max(0,elapsed/contact)
    return load+t*t*((.43-load)*(3-2*t)-impactRate*contact*(1-t))
  }
  return swingFinish(elapsed-contact)
}

// After a confirmed touch use the age of the batted ball, including when
// the first frame another player receives is already past the plate.
export function swingFinish(follow) {
  const wrapped=.27, settle=.39
  if(follow<wrapped) {
    // Slows into the finish without ever standing still there.
    const t=follow/wrapped
    return .43+.39*t*t*(3-2*t)+wrapped*t*(1-t)*(impactRate*(1-t)-settle*t)
  }
  return min(1,.82+settle*(follow-wrapped))
}

// Nothing in the way: the bat pulls them off balance, a step round and ahead.
// They catch themselves on that leg, gather, and walk back into the stance. The
// phases run on past the finish, faster where there is more to do.
export const SETTLED=1.7
const SETTLING=[[.27,.82],[.33,.8415],[.4,.8655],[.47,.876],[.65,.8885],[.82,.898],[1.05,.912],[1.2,.9235],[1.35,.9435],[1.5,.9655],[1.6,.978],[SETTLED,1],[1.9,1.045]]
let settling
export function swingSettle(follow) {
  return follow<.27?swingFinish(follow):min(1,(settling??=keyed(SETTLING,[0,.39]))(follow)[1])
}
// Strike three swinging: they catch themselves and gather, and stay there.
export const swingBeaten=follow=>swingSettle(follow<.95?follow:1.1-.15*exp(-(follow-.95)/.15))
// Seconds from the start of a swing to where it meets the plate.
export const swingContact=(load,plateTime)=>max(plateTime,(.43-load)*.30)

// The wrist bends behind the ball. Two fingertips roll off the leather,
// then splay as the forearm pronates. The grip origin is the ball centre.
const crossAxis=new V(1,0,0),forwardAxis=new V(0,0,1)
function pitchingGrip(root,skin,wrist){
  const regular=wrist.geometry
  const key='windupWrist'+regular.uuid
  if(!library.has(key))library.set(key,regular.clone().scale(1,.872,1))
  const short=library.get(key)
  const hand=attach(root,'pitchHand'+skin,p=>{
    p.oval(skin,.002,-.059,-.009,.044,.04,.027,-.38)
    p.oval(skin,.004,-.039,-.026,.043,.026,.018,-.3)
    p.cord(skin,.013,[[-.019,-.061,.002],[-.031,-.033,.02],[-.019,-.021,.031],[.001,-.022,.035]])
    p.oval(skin,.001,-.022,.035,.013,.012,.01)
    for(let i=0;i<2;i++){
      const x=.025+i*.013
      p.cord(skin,.0095,[[x-.004,-.051,-.023],[x,-.021,-.029+i*.012],
        [x+.009,-.006-i*.012,-.014+i*.012],[x+.008,-.006-i*.016,.006]])
      p.oval(skin,x+.008,-.006-i*.016,.006,.0095,.0095,.01)
    }
  },palms)
  const tips=attach(hand,'pitchFingers'+skin,p=>{
    for(const x of [-.014,.007]){
      const d=x<0?-.002:0
      p.cord(skin,.0096,[[x,0,0],[x,.028,-.009+d],[x,.053,-.005+d],[x,.068,.011]])
      p.oval(skin,x,.068,.011,.0097,.0097,.01)
    }
  },palms,false)
  tips.position.set(0,-.034,-.034)
  const dir=new V(),rot=new THREE.Quaternion()
  function show(action,elbow,centre){
    wrist.geometry=action?short:regular
    hand.visible=!!action
    if(!action)return
    const {plane,phase}=action
    hand.position.copy(centre)
    // A vertical reference would turn the hand over as it whips through
    // twelve o'clock. Orient it before tilting the entire arm path.
    dir.subVectors(centre,elbow).normalize().applyAxisAngle(forwardAxis,-plane)
    hand.quaternion.setFromUnitVectors(crossAxis,dir)
      .multiply(rot.setFromAxisAngle(forwardAxis,-PI/2))
      .multiply(rot.setFromAxisAngle(up,-.49+.57*smooth(phase,.38,.69)+1.62*smooth(phase,.702,.814)))
      .premultiply(rot.setFromAxisAngle(forwardAxis,plane))
    tips.rotation.x=-.71*smooth(phase,.705,.739)+.53*smooth(phase,.78,.897)
  }
  return {hand,show}
}

// What a hitter does while waiting: the weight goes from foot to foot (towards
// the catcher when positive), they breathe and the bat rolls in the hands.
// Only the clock and the shirt number decide, so a replay shows the same.
// All of it is gone at the release, and back once a missed swing is over.
const waits=(swing,still=0)=>1-smooth(swing,0,.045)+smooth(swing,swingSettle(1.4),1)*(1-still)
const waiting={sway:0,breath:0,roll:0,tip:0,tap:0}
function fidget(id,time) {
  const own=(id*.618)%1, t=time*(.9+.22*own), at=6.3*own
  // Never at an even pace: they get going, slow down and hold quite still for
  // a moment with their eyes on the pitcher, and start again.
  const pace=1.42+.3*own, go=t-.93*sin(pace*t+at+1)/pace
  waiting.sway=.86*sin(2.3*go+at)+.14*sin(4.1*go+2*at)
  waiting.breath=sin(1.9*t+at)
  // Every few seconds the front heel taps twice and the bat winds up wider.
  const beat=(go/3.1+own)%1/.24
  waiting.tap=beat>0&&beat<1?sin(2*PI*beat)**2*(1-.35*beat):0
  // The barrel draws a circle, wider for a moment and then calmer.
  const wide=.85+.27*sin(.9*t+at)+.3*waiting.tap
  waiting.roll=wide*(.2*sin(4.21*go+id)+.04*sin(6.78*go+id*.5))
  waiting.tip=wide*.27*cos(4.21*go+id)
  return waiting
}

// Where a hitter's trunk is through one swing: how far the hips and then the
// chest have turned (90 degrees faces the plate, 180 the pitcher), the middle
// of the hips, and how far they lean towards the plate and the catcher.
// Taken from footage of big league hitters. The hips coil and open first, the
// chest coils further and only catches up with them at contact, at .43.
const TRUNK=[
  //      hips chest    x    y    z  plate catcher brace
  [.000,  100,  88, -.050, .815,  .032,  16.3,  -3.1, .00],
  [.045,  100,  87, -.050, .811,  .046,  16.5,  -3.2, .00],
  [.115,   72,  64, -.050, .792,  .100,  17.5,   1.0, .00],
  [.178,   73,  56, -.050, .784,  .125,  18.0,   3.0, .00],
  [.216,   83,  61, -.049, .780,  .100,  17.5,   3.6, .00],
  [.245,   94,  70, -.047, .776,  .066,  17.0,   3.4, .00],
  [.296,  114,  89, -.060, .770, -.016,  18.0,   3.0, .05],
  [.310,  132, 106, -.068, .767, -.033,  18.4,   5.2, .08],
  [.340,  147, 122, -.077, .765, -.050,  19.0,   7.3, .22],
  [.370,  155, 133, -.073, .748, -.049,  20.4,   8.2, .63],
  [.430,  169, 152, -.050, .743, -.043,  21.1,   8.8, .89],
  // Nobody gets here: it only says where they are heading at contact.
  [.503,  176, 166, -.056, .746, -.064,  19.6,   6.4, .86]
]
// From contact on. The front leg stays straight and the head down where the
// ball was: the trunk comes up no faster than the hips give way.
const THROUGH=[
  [.430,  169, 152, -.050, .743, -.043,  21.1,   8.8, .89],
  [.503,  176, 166, -.049, .750, -.025,  21.3,   8.6, .96],
  [.548,  179, 174, -.082, .751, -.047,  20.4,   7.5, .85],
  [.608,  181, 187, -.136, .741, -.085,  19.4,   7.5, .89],
  [.677,  183, 200, -.176, .738, -.062,  15.5,   7.9, .77],
  [.719,  184, 210, -.173, .738, -.043,  12.9,   8.1, .68],
  [.775,  186, 220, -.144, .728, -.033,   9.6,   7.0, .81],
  [.820,  187, 223, -.125, .710, -.036,   8.1,   6.0, .89],
  // As far as this table goes. The last row only says where they are heading.
  [.865,  182, 200, -.020, .755, -.150,  12.0,   0.0, .70]
]
// After a miss, in seconds from where the ball would have been. The bat takes
// the weight on over the front leg and out towards the plate, bent forwards.
// They sink on to the leg that catches them, come up off it and go back.
const MISSED=[
  //    hips chest    x    y    z  plate catcher brace
  [.27],
  [.37,  195, 232, -.075, .728, -.095,  15.0,  -8.0, .55],
  [.47,  205, 236,  .015, .748, -.160,  17.0, -22.0, .20],
  [.57,  209, 232,  .110, .742, -.195,  15.0, -32.0, .00],
  [.67,  207, 223,  .155, .730, -.200,  11.0, -34.0, .00],
  [.82,  197, 208,  .130, .780, -.205,   7.0, -23.0, .00],
  [.97,  184, 189,  .080, .828, -.215,   5.0, -10.0, .00],
  [1.12, 169, 170,  .055, .838, -.205,   6.0,  -3.0, .00],
  [1.26, 141, 144,  .020, .815, -.110,   8.0,   0.0, .00],
  [1.40, 114, 113, -.030, .812, -.010,  12.0,  -1.0, .00],
  [1.55, 102,  92, -.048, .815,  .036,  15.3,  -3.0, .00],
  [SETTLED,  100,  88, -.050, .815,  .032,  16.3,  -3.1, .00]
]
// A smooth curve through the rows that never swings past them. It may set off
// at the pace another one arrives with.
function keyed(rows,from) {
  const slopes=[],now=[]
  rows.forEach((row,i)=>slopes[i]=row.map((v,k)=>{
    const a=rows[i-1],b=rows[i+1]
    if(!a||!b)return !a&&from?from[k]:0
    const h=row[0]-a[0],g=b[0]-row[0],p=(v-a[k])/h,q=(b[k]-v)/g
    return p*q<=0?0:3*(h+g)/((2*g+h)/p+(g+2*h)/q)
  }))
  return u=>{
    let i=rows.length-2
    while(i&&rows[i][0]>u)i--
    const a=rows[i],b=rows[i+1],h=b[0]-a[0],t=min(1,max(0,(u-a[0])/h)),r=1-t
    for(let k=1;k<a.length;k++)now[k]=r*r*((1+2*t)*a[k]+t*h*slopes[i][k])+t*t*((1+2*r)*b[k]-r*h*slopes[i+1][k])
    return now
  }
}
const upToContact=keyed(TRUNK),atContact=[...upToContact(.43)],justBefore=[...upToContact(.43-1e-5)]
const fromContact=keyed(THROUGH,atContact.map((v,k)=>(v-justBefore[k])/1e-5))
// A swing that hit something never gets past the finish.
const FINISHED=.82
const atFinish=[...fromContact(FINISHED)],beforeFinish=[...fromContact(FINISHED-1e-5)]
const inPhase=rows=>rows.map(([at,...row])=>[swingSettle(at),...row])
MISSED[0]=[.27,...atFinish.slice(1)]
const fromFinish=keyed(inPhase(MISSED),atFinish.map((v,k)=>(v-beforeFinish[k])/1e-5))
const hitterTrunk=swing=>swing<.43?upToContact(swing):swing>FINISHED?fromFinish(swing):fromContact(swing)
// How far the hands stay from the arc of the barrel once the ball is gone:
// both elbows give a little instead of locking, and the finish is up beside
// the helmet, clear of the front shoulder.
const GRIP=[
  //      x    y    z
  [.430,  .000,  .000,  .000],
  [.480, -.142, -.042,  .003],
  [.526, -.257, -.037,  .076],
  [.569, -.248, -.033,  .157],
  [.608, -.178, -.018,  .207],
  [.677, -.095,  .029,  .169],
  [.775, -.040,  .062,  .118],
  [.820, -.022,  .069,  .119]
]
const hitterGrip=keyed(GRIP)

// The handle and barrel share a single rigid frame, from the stance to the
// finish at .82. It has a turn and a height of its own: the trunk moves under
// it, and the barrel still crosses the exact aimed point at impact.
function clubFrame(swing,shape,pos,dir) {
  const {id,time,mirror,batAim,compact,flared,kick,style,motion,short}=shape
  // Vary the ready stance by hitter. Settle the waggle during the stride.
  const ready=1-smooth(swing,0,.18), gather=1-smooth(swing,.105,.285), calm=1-smooth(swing,0,.045)
  const {sway,breath,roll:bat,tip}=fidget(id,time)
  const loose=(compact?.35:1)*calm, waggle=loose*bat
  const pulse=shape.pulse*max(calm,smooth(swing,.2,.31))
  const open=style?0:ready*((id%3)-1), flare=flared?gather:0
  const turn=smooth(swing,.19,.52), touch=smooth(swing,.213,.441), follow=smooth(swing,.43,.8)
  const wrap=smooth(swing,.53,.785), load=sin(PI*smooth(swing,0,.37)), legs=smooth(swing,.132,.435)
  const plane=smooth(swing,.31,.43)-smooth(swing,.43,.681)
  const across=mirror*plane*min(1,max(-1,batAim?.[0]||0)), high=plane*min(1,max(-1,batAim?.[1]||0)), low=max(0,-high)
  const yaw=1.61-.203*load+.77*turn+.99*follow+.34*wrap+.012*pulse-.085*open+.12*waggle+.145*flare
  const y=.827+.003*pulse-.035*load+.009*touch-.012*follow-.11*low-(compact?.046:0)*gather
  const z=.032+.073*load-.114*legs-.017*follow+.022*across
  // For an outside pitch reach across the plate.
  const side=-.234-.023*touch+.484*follow+.078*wrap+(flared?.047:kick?.012:0)*gather
  const extend=smooth(swing,.43,.53)-smooth(swing,.53,.704)
  const front=.378+.039*load-.044*touch+.126*sin(PI*follow)+.025*wrap+.05*waggle+(compact?.013*gather:0)
    +extend*(.222-.162*low-.081*max(0,high))
  pos.set(cos(yaw)*side+sin(yaw)*front+.165*across,
    y+.56-.403*touch+.418*follow+.038*wrap+.28*high+.156*low+(compact?-.074:kick?.055:0)*gather,
    z-sin(yaw)*side+cos(yaw)*front-.022*across)
  // Right behind the ball both arms go out towards the pitcher with the barrel.
  // Only then do the hands come up and around the front shoulder.
  const swell=smooth(swing,.69,.81)*(1-(motion?.proud||0))
  const through=smooth(swing,.44,.57)-smooth(swing,.6,.74), inside=smooth(swing,.43,.53)-smooth(swing,.6,.74)
  const sweep=smooth(swing,.2,.66), over=smooth(swing,.54,.8)
  const a=PI/2-.104+.098*open+waggle+.024*across+4.95*(sweep-.5)+1.03*follow+1.06*wrap-.5*through+.3*swell
  const level=1.13-.42*swell+.018*pulse-.062*open+loose*tip-1.226*touch+1.07*follow-.42*wrap+(compact?-.34:kick?.255:flared?-.16:0)*gather
  const rise=-.052+.14*high-.046*low, run=.518+.135*across
  const elevation=level+Math.atan2(rise,run)-Math.atan2(-.052,.518)
  dir.set(sin(a)*cos(elevation),sin(elevation),cos(a)*cos(elevation))
  // Hands in by the back shoulder, so that the front elbow stays bent. Past
  // the hitting zone they go along with the body, up beside the helmet.
  pos.x-=.03*swell+.05*inside+.01*gather+.026*over-.006*breath*calm
  pos.y-=.05*swell-.02*breath*calm
  pos.z+=.056*gather-.092*inside-.125*over+.02*sway*calm
  if(swing>.43){
    const off=hitterGrip(swing)
    pos.x+=off[1];pos.y+=off[2];pos.z+=off[3]
    if(short)pos.lerp(lane.set(0,1.3,-.08),short*smooth(swing,.43,.5))
  }
}
// A missed swing carries on past the finish. The hands come down to the front
// hip with the barrel up and outside the body and rest there while the feet are
// busy. On the way back they set off first, low across the belt, and the barrel
// comes after them up to the rear shoulder. The hands and the way the barrel
// points, in the frame of the chest, by the second.
const AFTER=inPhase([
  [.27],
  [.42,  .20, .47, .40,   .72, .67,-.15],
  [.57,  .19, .31, .35,   .48, .87, .10],
  [.72,  .19, .19, .34,   .57, .74, .36],
  [.92,  .12, .21, .31,   .62, .56, .55],
  [1.12, .05, .15, .33,   .60, .45, .66],
  [1.27,-.09, .25, .33,   .34, .54, .77],
  [1.38,-.18, .36, .33,   .02, .76, .65],
  [1.51,-.23, .50, .30,  -.24, .90, .35],
  [SETTLED]
])
// Through a list of hands and barrels without stopping at any of them.
const passing=[]
function glide(rows,u) {
  let i=rows.length-2
  while(i&&rows[i][0]>u)i--
  const a=rows[i],b=rows[i+1],c=rows[i-1],d=rows[i+2],h=b[0]-a[0],t=(u-a[0])/h,r=1-t
  for(let k=1;k<7;k++)passing[k]=r*r*((1+2*t)*a[k]+(c?t*h*(b[k]-c[k])/(b[0]-c[0]):0))+t*t*((1+2*r)*b[k]-(d?r*h*(d[k]-a[k])/(d[0]-a[0]):0))
  return passing
}
// Off to first base the top hand lets go and the bat comes along: it finishes
// its way round, hangs behind the shoulder for a moment, and only then does the
// other hand let the barrel down outside the front hip and open. After a bunt
// the barrel is still out in front and simply sinks. Seconds from the first
// step, which is .19 after contact.
export const dropAt=bunted=>bunted?.21:.3
const LEAVING=.19, HELD=.08
const wrapped=drop=>swingFinish(LEAVING+.08*(1-(1-min(1,drop/.16))**2))
const LOWER=[
  [HELD],
  [.165,  .29, .51, .38,   .89, .24,-.40],
  [.236,  .42, .25, .23,   .77,-.60,-.17],
  [.3,    .46, .06, .13,   .46,-.88, .05]
]
const SINK=[
  [0,     .08, .32, .34,  -.88, .15, .44],
  [.07,   .23, .30, .33,  -.50,-.22, .80],
  [.14,   .39, .22, .24,   .06,-.62, .74],
  [.21,   .48, .15, .13,   .38,-.80, .42]
]
function clubAfter(swing,shape,pos,dir) {
  const ends=(row,at,phase)=>{
    clubFrame(at,shape,pos,dir)
    const [,,chest,x,y,z,plate,catcher]=hitterTrunk(phase),c=cos(chest/57.3),n=sin(chest/57.3),up=pos.y-y
    const dx=pos.x-x-up*sin(plate/57.3),dz=pos.z-z-up*sin(catcher/57.3)
    row.splice(1,6,dx*c-dz*n,up,dx*n+dz*c,dir.x*c-dir.z*n,dir.y,dir.x*n+dir.z*c)
  }
  ends(AFTER[0],FINISHED,FINISHED);ends(AFTER.at(-1),.045*(shape.motion?.still||0),1)
  const mix=glide(AFTER,swing), near=1-(shape.short||0)*(smooth(swing,.82,.84)-smooth(swing,.95,1))
  const [,,chest,atX,y,atZ,plate,catcher]=hitterTrunk(swing),e=cos(chest/57.3),n=sin(chest/57.3)
  const x=atX+mix[2]*sin(plate/57.3),z=atZ+mix[2]*sin(catcher/57.3)
  const side=mix[1]*near, up=.49+(mix[2]-.49)*near, front=mix[3]*near
  pos.set(x+side*e+front*n,y+up,z-side*n+front*e)
  dir.set(mix[4]*e+mix[6]*n,mix[5],mix[6]*e-mix[4]*n).normalize()
}


// One swing phase fully determines the body and the club. The pose and the
// swept barrel trail both sample it, so the trail never depends on frame rate.
const swingState={yaw:0,hipYaw:0,look:0,nod:0,lean:0,roll:0,x:0,y:0,z:0}, swingShape={}, lane=new V()
// Where the rear shoe goes after a miss: up, down, x, z, the way it points and
// how high. It catches them in front of the plate, wide of the other one, comes
// in under them and takes them back into the box. The front one follows it.
const STEPS=inPhase([
  [.27,   .52,  .430, -.225, 2.80, .09],
  [.80,   .97,  .245, -.110, 2.40, .045],
  [1.13, 1.38, -.055,  .385, 1.412, .07]
]).map(([up,down,...row])=>[up,swingSettle(down),...row])
const RETURNING=[1.16,1.4].map(swingSettle), HOMEWARD=[1.44,1.62].map(swingSettle)
// When the elbows come down to the ribs and leave them, and the eyes come up.
const TUCKING=[.28,1].map(swingSettle), LOOKING=[.5,1.2].map(swingSettle), RAISING=[1.15,1.7].map(swingSettle)
// Where one of the hitter's shoes is: s is 1 for the front foot.
function battingShoe(s,swing,{compact,flared,kick},idling,out) {
  if(s>0) {
    // Up while they coil, and down well before the hips open. From then on
    // this shoe does not move, and the leg behind it straightens.
    const back=smooth(swing,...HOMEWARD), step=smooth(swing,.13,.235)-back, gather=1-step
    const lift=smooth(swing,.03,.15)*(1-smooth(swing,.16,.24))
    out.x=.032-(flared?.156:0)*gather
    out.y=.083+(compact?.042:kick?.29:.133)*lift+.055*sin(PI*back)
    out.z=-.385-.09*step+.05*lift+(kick?.12*lift:compact?-.05*gather:0)
    // It opens on its heel under hips that go on round after a miss.
    out.yaw=2.018+.3*step+(flared?.24:0)*gather+.46*(smooth(swing,.82,.862)-smooth(swing,...RETURNING))
    // The heel comes up a little whenever the weight is on the back leg, and
    // the toes hang down from a leg in the air.
    out.pitch=.34*lift+idling*min(.65,.4*smooth(waiting.sway,.1,.9)+.42*waiting.tap)
    return
  }
  // The rear heel turns about the planted ball of the foot, on until the sole
  // faces the catcher, and comes down slowly.
  const pivot=smooth(swing,.225,.45), reach=pitch=>.127*cos(pitch), idle=idling*.42*smooth(-waiting.sway,.15,.95)
  out.pitch=.8*pivot+.3*(smooth(swing,.43,.6)-smooth(swing,.7,.86))+idle
  out.yaw=1.412+1.21*pivot
  out.x=-.055+.127*sin(1.412)-reach(out.pitch)*sin(out.yaw)
  out.y=.083
  out.z=.385+.127*cos(1.412)-reach(out.pitch)*cos(out.yaw)-.04*smooth(swing,.45,.7)
  // With nothing in the way it follows the bat round.
  for(const [up,down,x,z,yaw,lift] of STEPS)if(swing>up) {
    const u=min(1,(swing-up)/(down-up)),t=smooth(u,0,1)
    out.x+=(x-out.x)*t;out.z+=(z-out.z)*t;out.yaw+=(yaw-out.yaw)*t
    // Off the toes, over the ground and down on the whole sole.
    out.pitch=out.pitch*(1-smooth(u,.2,.9))+.34*sin(PI*min(1,1.25*u))*(1-u)
    out.y=.083+lift*sin(PI*u)
  }
  if(swing>FINISHED&&idle) {
    const back=.127-reach(idle)
    out.pitch+=idle;out.x+=back*sin(out.yaw);out.z+=back*cos(out.yaw)
  }
}
const settledState={},readyClub=new V(),readyDir=new V()
function swingFrame(swing,shape,out,pos,dir) {
  const rest=shape.motion?.rest||0
  if(rest>0&&swing>0){
    // Out of the stride without a swing they come back up into the stance.
    trunkFrame(swing,shape,out,pos,dir)
    trunkFrame(0,shape,settledState,readyClub,readyDir)
    for(const key in settledState)out[key]+=(settledState[key]-out[key])*rest
    pos.lerp(readyClub,rest);dir.lerp(readyDir,rest).normalize()
  }else trunkFrame(swing,shape,out,pos,dir)
}
function trunkFrame(swing,shape,out,pos,dir) {
  const {id,time,mirror,batAim,compact,flared,kick,style,motion,avoid,withdraw}=shape
  if(swing>FINISHED)clubAfter(swing,shape,pos,dir)
  else clubFrame(swing,shape,pos,dir)
  const ready=1-smooth(swing,0,.18)+smooth(swing,...RAISING)
  const gather=1-smooth(swing,.105,.285)+smooth(swing,...RAISING)
  // Between pitches they breathe, rock from foot to foot and roll the bat,
  // each in a rhythm of their own.
  const calm=waits(swing,motion?.still)
  const {sway,breath,roll:bat,tap}=fidget(id,time)
  const pulse=shape.pulse*max(calm,smooth(swing,.2,.31)-smooth(swing,.82,.9))
  const open=style?0:ready*((id%3)-1), flare=flared?gather:0
  const touch=smooth(swing,.213,.441)-smooth(swing,...LOOKING)
  // The eyes go with the pitch to the bat and only then out to the field.
  const seen=smooth(swing,.3,.43)-smooth(swing,...LOOKING), away=smooth(swing,.53,.82)-smooth(swing,...LOOKING)
  const plane=smooth(swing,.31,.43)-smooth(swing,.43,.681)
  const across=mirror*plane*min(1,max(-1,batAim?.[0]||0)), high=plane*min(1,max(-1,batAim?.[1]||0)), low=max(0,-high)
  // Some coil more than others.
  const coil=(smooth(swing,.045,.13)-smooth(swing,.24,.33))*(kick?6:compact?-5:flared?2:style?0:3*((id%3)-1))
  const [,hips,chest,atX,atY,atZ,plate,catcher,brace]=hitterTrunk(swing)
  let hipYaw=(hips-coil)/57.3-.12*open+.193*flare+.009*calm*pulse+(.1*sway+.07*tap)*calm
  let yaw=(chest-coil)/57.3+.012*pulse-.085*open+.145*flare+.12*(compact?.35:1)*calm*bat
  let look=2.91-1.02*seen+1.21*away-.16*across
  let nod=.09+.12*touch+.22*seen-.37*away-.142*high-.055*(motion?.trackY||0)*(1-touch)
  let x=atX+.119*across-.043*flare+(.008*pulse+.006*breath-.036*sway)*calm
  let y=atY-.12*low-(compact?.046:0)*gather+(.003*pulse+.009*breath-.017*(sway<0?sway*sway:0)-.004-.008*tap)*calm
  // Shorter legs sit as deep into the stride, to push up as far at contact.
  if(shape.short)y-=.3*shape.short*smooth(swing,.12,.25)*(1-smooth(swing,.31,.43))
  let z=atZ+.022*across+.06*sway*calm
  // The spine leans the same way whatever the chest is turned to.
  const toPlate=sin((plate+4*across+5*low)/57.3), toCatcher=sin(catcher/57.3)
  let roll=-Math.asin(toPlate*cos(yaw)-toCatcher*sin(yaw))
  let lean=Math.atan2(toPlate*sin(yaw)+toCatcher*cos(yaw),sqrt(1-toPlate*toPlate-toCatcher*toCatcher))
  lean+=(.055*sway-.018*breath)*calm
  roll-=.06*sway*calm
  // The neck only goes so far, the eyes do the rest.
  look=min(look,yaw+1.53)
  if(motion?.lowerBat){
    const u=motion.lowerBat
    y+=.052*u
    lean-=.11*u
    nod-=.1*u
    look-=.52*u
    pos.lerp(lane.set(.215,1.005,.51),u)
    if(motion.retired)dir.lerp(lane.set(-.56,-.817,.126),u).normalize()
    else dir.lerp(lane.set(-.71,.12,.704),u).normalize()
  }
  if(motion?.beaten>.6){
    // The barrel sinks outside the front leg, the head goes down and the
    // shoulders heave.
    const u=smooth(motion.beaten,.6,1.35),heave=u*sin(2.6*(motion.beaten-.6)),rock=u*sin(1.4*(motion.beaten-.6))
    y+=.009*heave-.02*u;x+=.012*rock;z-=.016*rock
    lean+=.07*u-.02*heave
    nod+=.3*u-.03*heave
    const e=cos(yaw),n=sin(yaw),near=1-.7*(shape.short||0),side=.13*near,front=.3*near
    pos.lerp(lane.set(x+side*e+front*n,y+.09+.012*heave,z-side*n+front*e),u)
    dir.lerp(lane.set(.66*e+.4*n,-.63,.4*e-.66*n),u).normalize()
  }
  if(avoid){
    // Get the hands, knob and chin out of the lane as one motion.
    // The lead shoulder turns toward the pitch while the hips pull back.
    x-=withdraw
    y-=.086*avoid
    z+=.066*avoid
    lean+=.18*avoid
    yaw-=.62*avoid
    hipYaw-=.1*avoid
    roll+=.11*avoid
    look-=1.31*avoid
    nod+=.39*avoid
    pos.lerp(lane.set(.045,y+.49,z+.41),avoid)
    pos.x-=withdraw
    dir.lerp(lane.set(-.58,.787,.21),avoid).normalize()
  }
  out.yaw=yaw;out.hipYaw=hipYaw;out.look=look;out.nod=nod;out.lean=lean;out.roll=roll
  out.x=x;out.y=y;out.z=z;out.brace=brace
}

// A short additive ribbon swept by the barrel through the hitting zone.
const TRAIL=14, trailState={...swingState}, trailBase=new V(), trailDir=new V()
function sweptTrail() {
  const position=new THREE.BufferAttribute(new Float32Array(TRAIL*6),3).setUsage(THREE.DynamicDrawUsage)
  const color=new THREE.BufferAttribute(new Float32Array(TRAIL*6),3).setUsage(THREE.DynamicDrawUsage)
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',position)
  g.setAttribute('color',color)
  const index=[]
  for(let i=1;i<TRAIL;i++){const a=2*i-2;index.push(a,a+1,a+2,a+1,a+3,a+2)}
  g.setIndex(index)
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false}))
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.renderOrder=2
  return mesh
}

function makeSide(root,side,team,skin,wrapped) {
  const key=team.letter
  const armKey=key+(wrapped?'cloth':skin)
  const underfoot=contact.clone()
  root.add(underfoot)
  return {
    side,underfoot,
    upper:attach(root,'sleeve'+armKey,p=>sleeve(p,team,skin,wrapped),cloth),
    lower:attach(root,'wrist'+armKey,p=>wrist(p,team,skin,wrapped),cloth),
    hand:side<0 ? attach(root,'hand'+skin,p=>fingers(p,skin,null,side),palms,false) : null,
    battingGlove:attach(root,'battingGlove'+key+side,p=>fingers(p,white,team,side),leather,false),
    thigh:attach(root,'thigh'+key+side,p=>thigh(p,team,side),cloth),
    shin:attach(root,'shin'+key,p=>shin(p,team),cloth),
    foot:attach(root,'cleat'+key,p=>cleat(p,team),leather),
    palm:new V()
  }
}

export function makePlayer(team,number) {
  const style=teams[team], id=abs(Number(number)||0)%100
  const profile=style.roster[(id+8)%9],skin=profile.tone,hair=profile.hair
  const root=new THREE.Group()
  const hips=attach(root,'belt',waistband)
  const body=attach(root,'body'+style.letter+id,p=>jersey(p,style,skin),printedKit(style,id))
  const standardKit=body.material
  let customization=''
  function uniformFor(number,name){
    const tag=name?number+':'+name:number&&number!==id?String(number):''
    if(tag===customization&&(!name||body.material===prints.get(style.letter+'player')))return
    customization=tag
    body.material=tag?printedKit(style,number,name,id):standardKit
  }
  const chestPad=attach(body,'chest',padding)
  const faceKey='face'+style.letter+id
  const face=attach(root,faceKey,p=>head(p,profile,hair,id),clubFaces(team))
  const eyes=attach(face,'eyes'+profile.width,p=>corneas(p,profile.width),cornea,false)
  const nearFace=face.geometry
  let farFace
  const crest=printedKit(style)
  const hat=attach(face,'cap'+team,p=>cap(p,style,false),crest)
  const helmetKey='helmet'+team
  if(!prints.has(helmetKey)) {
    const material=dress(crest.clone(),{ grain:.1, scale:24 })
    material.roughness=.36
    material.sheen=0
    material.clearcoat=1
    material.clearcoatRoughness=.12
    prints.set(helmetKey,material)
  }
  const helmet=attach(face,helmetKey,p=>cap(p,style,true),prints.get(helmetKey))
  const cage=attach(face,'cage',mask,metal,false)
  const glove=attach(root,'mitt',mitt,leather)
  const club=attach(root,'bat',bat,gloss)
  const shade=contact.clone()
  shade.position.y=.017
  root.add(shade)
  const right=makeSide(root,-1,style,skin)
  const left=makeSide(root,1,style,skin,id===1||id%3===0)
  const sides=[right,left]
  let grip
  // Natural athletic human builds centered around realistic 181cm proportions.
  const build=[1,.99,1.04,1.05,.96,1.02,.97,1.01,.96,1.01][id]||1
  const shoulder=id===1?PITCHER_SHOULDER:.186+(build-1)*.085
  const headScale=.96
  body.scale.set(build,1,1+(build-1)*.75)
  hips.scale.set(build,1,1+(build-1)*.72)
  face.scale.setScalar(headScale)
  for(const side of sides){
    side.upper.scale.set(build,1,build)
    side.lower.scale.set(build,1,build)
    side.thigh.scale.set(build,1,build)
    side.shin.scale.set(build,1,build)
  }
  const twist=new THREE.Quaternion()
  const origin=new V(),origin2=new V(),pole=new V(),barrel=new V(),elbowTuck=new V()
  // The walk to the box: what the bat is up to, and how the hand lies on it.
  const flair={},clasp=new THREE.Quaternion(),pinch=new THREE.Quaternion(),wrist=[0,0,0]
  // And after a home run: where the swing left it, in the chest's frame.
  const swung={hand:[0,0,0],barrel:[0,1,0]},clutch=new THREE.Quaternion()
  // Running: the trunk of this moment, each arm's bones and the leather's turn.
  const trunk={},laid={},risen={},away={x:0,z:0,side:1,yaw:0},skid={side:1,x:0,z:0,far:0,foot:0,s:3},fold=new V(),seen=new V(),tilt=new THREE.Quaternion(),basis=new THREE.Matrix4()
  for(const side of sides)Object.assign(side,{swing:0,elbow:new V(),fore:new V(),want:{x:0,y:0,z:0,yaw:0,pitch:0},shoe:{}})
  let clock=0,glance=0,nodding=0,over=0,sag=0
  // Which way round the body on show was drawn: -1 for a left-hander.
  let reflected=1
  // A throw takes over from whatever the body was doing. What is left of that
  // pose fades out while the feet are already on their way.
  const sling={line:null,began:0,room:.2,held:null,arms:sides.map(()=>[new V(),new V()])},flung={},plan={}
  // A ball off the ground: where the leather meets it, and the body for that.
  const picked={x:0,y:0,z:0,t:0,speed:0},bent={}
  const angle=new THREE.Euler(),undo=new THREE.Quaternion()
  function grab() {
    const {x,y,z}=hips.position,held={x,y,z}
    angle.setFromQuaternion(hips.quaternion,'YXZ')
    held.hips=angle.y;held.tip=angle.x;held.list=angle.z
    angle.setFromQuaternion(body.quaternion,'YXZ')
    held.chest=angle.y;held.lean=angle.x;held.roll=angle.z
    undo.copy(body.quaternion).invert()
    held.arms=sides.map(({upper,lower,palm})=>[
      new V().subVectors(lower.position,upper.position).normalize().applyQuaternion(undo),
      new V().subVectors(palm,lower.position).normalize().applyQuaternion(undo)])
    return held
  }
  // A point on the chest, in the frame of the whole player.
  const chest=(x,y,z)=>origin.set(x,y,z).applyQuaternion(body.quaternion).add(body.position)
  // How high the bag is under a shoe. Its sides run along the base paths.
  const ledgeAt=(shoe,bag)=>{
    const c=cos(root.rotation.y),n=sin(root.rotation.y),k=root.scale.y,flip=Math.sign(root.scale.x)*k
    const x=root.position.x+c*flip*shoe.x+n*k*shoe.z-bag.x,z=root.position.z-n*flip*shoe.x+c*k*shoe.z-bag.z
    return TOP/k*(1-smooth(max(abs(x+z),abs(x-z))*Math.SQRT1_2,EDGE-.05,EDGE+.05))
  }
  // The camera can use this endpoint to keep the ball in hand until release.
  const releasePoint=new THREE.Object3D()
  const delivery=createDelivery()
  const leadElbow=new V()
  root.add(releasePoint)
  const ribbon=sweptTrail()
  root.add(ribbon)

  // Crossfade the targets BEFORE solving the limbs. Interpolating meshes
  // separately would leave elbows and wrists detached during an exchange.
  let previousPose, transition
  function update(pose='idle',time=0,progress=0,offense=false,gait=0,stride=0,batAim,motion) {
    // On the field motion.steps remembers where each shoe came down. The other
    // poses, and a player without it, place their own feet.
    const steps=motion?.steps, path=steps?.motion
    const roaming=pose==='ready'||pose==='idle'||pose==='catch'||pose==='act'||pose==='walkup'||pose==='swagger'
    // A throw knows which shoe is due where and when.
    const cue=pose==='throw'?motion?.throw??null:null,treading=!!steps&&!!cue
    const planted=!!steps&&(roaming||treading)
    // Going down for a ball on the ground blends in like a pose of its own.
    const group=pose==='swing'?'batter':pose==='catch'&&motion?.scoop?'scoop':pose
    const dt=motion?.reset?0:min(.1,max(0,time-clock))
    clock=time
    // Reflect the skeleton across its local sagittal plane. Give printed
    // meshes and the head a second reflection to keep the same person,
    // with readable lettering, cap badge and jersey number.
    const mirror=motion?.left?-1:1
    root.scale.x=mirror*abs(root.scale.x)
    reflected=mirror
    body.scale.x=mirror*build
    face.scale.set(mirror*headScale,headScale,headScale)
    // Off with the bat after a home run: it starts from where the swing left it.
    const strolling=pose==='swagger'
    const lowering=motion?.drop!=null&&!strolling&&!!motion.steps, holding=lowering&&motion.drop<dropAt(motion.bunted)
    if(strolling&&previousPose!=='swagger'||lowering&&(previousPose==='batter'||previousPose==='bunt')){
      if(motion&&!motion.reset&&(previousPose==='batter'||previousPose==='bunt')){
        undo.copy(body.quaternion).invert()
        clutch.copy(undo).multiply(club.quaternion)
        origin.subVectors(club.position,body.position).applyQuaternion(undo).toArray(swung.hand)
        origin.copy(up).applyQuaternion(clutch).toArray(swung.barrel)
      }else{
        const [,...from]=lowering&&motion.bunted?SINK[0]:[0,...FINISH.hand,...FINISH.barrel]
        for(let i=0;i<3;i++){swung.hand[i]=from[i];swung.barrel[i]=from[i+3]}
        clutch.setFromUnitVectors(up,origin.fromArray(swung.barrel).normalize())
      }
    }
    const slinging=pose==='throw'&&(previousPose!=='throw'||(cue?.line??null)!==sling.line)
    if(slinging){
      const held=motion&&!motion.reset&&previousPose?grab():null
      Object.assign(sling,{line:cue?.line??null,began:time,held,room:cue?max(.1,cue.set-cue.at):max(.08,(motion?.windup??.25)*.5)})
      if(held&&treading)enterThrow(cue,{x:path.dx*path.speed,z:path.dz*path.speed},held.chest,steps.feet[0].mode==='down'?steps.feet[0].at:null)
    }
    if(!motion || motion.reset)transition=null
    else if(previousPose!==group||slinging) {
      const duration=pose==='throw'?min(.12,(motion.windup??.25)*.49):
        previousPose==='fieldDive'||previousPose==='rise'||pose==='rise'?.2:pose==='fieldDive'?.11:
        // Off the ground at the bag takes a push, not a blink. So does the
        // first step after a swing, or a pitcher's back onto the rubber.
        (previousPose==='slide'||previousPose==='dive')&&roaming?.32:strolling?.46:
        (previousPose==='batter'||previousPose==='bunt'||previousPose==='pitch')&&roaming?.26:
        pose==='pitch'&&previousPose==='ready'?.34:
        // Out of the follow-through, upright and hands to the front.
        previousPose==='throw'&&roaming?.3:
        pose==='jump'||pose==='dive'?.055:pose==='leap'?.08:
        pose==='slide'?.12:group==='scoop'?.12:previousPose==='scoop'?.14:pose==='catch'?.085:pose==='act'?.11:pose==='getup'?.06:.145
      transition={
        at:time,duration,hip:hips.position.clone(),body:body.quaternion.clone(),
        facing:face.quaternion.clone(),pelvis:hips.quaternion.clone(),glove:glove.quaternion.clone(),
        ends:sides.map(s=>({palm:s.palm.clone(),foot:s.foot.position.clone(),sole:s.foot.quaternion.clone()})),
        // The feet turn to the bag at once. The hips and then the chest come
        // round after them, once the bat has stopped.
        unwinds:lowering&&!motion.bunted&&(!previousPose||previousPose==='batter'),heading:root.rotation.y,
      }
    }
    if(pose==='slide'&&previousPose!=='slide') {
      // They go down off the shoe that is on the ground, or about to be, and
      // shoot out the other one.
      const [a,b]=steps?.feet??[],down=f=>f.mode==='down'
      const push=!a||motion.reset?null:down(a)!==down(b)?down(a)?a:b:a.at.z>b.at.z?a:b
      Object.assign(skid,{side:push?-push.side:motion?.slide?.side??1,x:root.position.x,z:root.position.z,foot:push?.at.z??-.1,far:0})
    }
    previousPose=group
    const weight=transition?1-smooth(time,transition.at,transition.at+transition.duration):0
    const since=transition?time-transition.at:0
    const chestTurn=transition?.unwinds?1-smooth(since,.08,.36):weight, hipTurn=transition?.unwinds?1-smooth(since,.02,.28):weight
    if(!weight&&!chestTurn)transition=null
    const bunting=pose==='bunt'
    const batting=pose==='batter'||pose==='swing'||bunting
    // Strolling to the plate with the bat on the shoulder, then showing off.
    const entering=pose==='walkup'||strolling
    if(strolling)swagger(motion.cue,swung,flair)
    else if(entering)strut(motion.cue,api.rest,flair)
    const gone=strolling&&flair.gone
    // A runner gets up the way a fielder does, from a little further back:
    // it was the hands that reached the bag.
    const fieldDive=pose==='fieldDive'||pose==='rise'
    const sliding=pose==='slide', diving=pose==='dive'||fieldDive, jumping=pose==='jump'
    const pitching=pose==='pitch', throwing=pose==='throw'
    const catcher=pose==='catcher', portrait=pose==='portrait'
    const catching=pose==='catch',scoop=catching&&motion?.scoop||null
    // An out from close up, keyed to the moment of the catch or the tag, and
    // somebody getting up from a slide in their own time.
    // With both shoes off the ground the pose has those as well.
    const leaping=pose==='leap', acting=pose==='act'||leaping, act=acting?motion.act:null
    const rising=pose==='getup'
    if(sliding) {
      // Where the bag is from here, whatever the way the body follows its mark.
      const {end,s=3,pop=0,flat=false}=motion?.slide??{},c=cos(root.rotation.y),n=sin(root.rotation.y),k=1/root.scale.y
      const left=end?(n*(end.x-root.position.x)+c*(end.z-root.position.z))*k:0
      skid.far=max(skid.far,left)
      skid.s=s
      slideAt({s,left,far:skid.far||4.5,bag:!flat,pop},risen)
    }
    const attack=offense||batting||entering||sliding||rising||pose==='dive'
    club.visible=batting||entering&&!gone||holding
    api.loose=holding
    helmet.visible=attack&&!motion?.cap||catcher||!!motion?.mask
    hat.visible=!helmet.visible
    cage.visible=chestPad.visible=catcher||!!motion?.mask
    glove.visible=!attack
    api.clasp=entering?clasp:null
    api.pinch=entering&&(flair.pinch||strolling&&flair.off<1)?pinch:null
    api.openHand=entering&&flair.open
    const pulse=sin(2.9*time+id*1.4)
    const p=min(1,max(0,progress))
    if(fieldDive) {
      diveAt(motion?.age??diveAge(p,false),laid,motion?.proud)
      if(motion?.back)for(const at of ALONG)laid[at]-=motion.back
    }
    const dive=fieldDive?smooth(laid.tilt,.35,1.45):diving?smooth(p,0,1):0
    const jump=jumping?p:0, reachUp=smooth(jump,0,.48)
    const swing=pose==='swing'?p:0
    const avoid=batting&&!bunting?motion?.avoid||0:0
    const rest=swing?motion?.rest||0:0, armed=swing*(1-rest)
    const withdraw=avoid?motion.withdraw||0:0
    const style=motion?.stance
    const compact=style==='compact',flared=style==='open',kick=style==='kick'
    const action=pitching?delivery(p,motion?.quick,motion?.armSlot):null
    const release=pitching?PITCH_RELEASE:THROW_RELEASE
    let y=.941+.004*pulse,z=0,x=0
    let yaw=0,lean=.059,roll=0,look=0,nod=.015,tuck=0,tilted=0
    let stance=.191,hipYaw=0
    const l=left.palm,r=right.palm
    l.set(.314,y+.017,.227)
    r.set(-.273,y-.105,.134)
    glove.rotation.set(.12,-.64,-1.67)

    if(bunting) {
      // Square up to the mound and slide the top hand up the taper.
      // The knees absorb low pitches while the barrel stays above the knob.
      const across=mirror*min(1,max(-1,batAim?.[0]||0))
      const high=min(1,max(-1,batAim?.[1]||0))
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
      Object.assign(swingShape,{id,time,pulse,mirror,batAim,compact,flared,kick,style,motion,avoid,withdraw,short:api.short})
      swingFrame(swing,swingShape,swingState,club.position,barrel)
      ;({yaw,hipYaw,look,nod,lean,roll,x,y,z}=swingState)
      if(motion?.proud){
        // They stay in the finish and watch it go: tall, over the front leg.
        const u=motion.proud
        y+=.093*u;z-=.062*u;lean-=.225*u;roll*=1-.5*u
        club.position.y+=.012*u;club.position.z-=.062*u
      }
      club.quaternion.setFromUnitVectors(up,barrel)
      l.copy(club.position).addScaledVector(barrel,-.046)
      r.copy(club.position).addScaledVector(barrel,.046)
    } else if(entering) {
      // At ease on the way to the box and in front of it.
      y=.921+.004*pulse
      lean=.035
      nod=(strolling?-.09:-.05)+flair.nod
      look=(motion.glance||0)+flair.look
      stance=.178
      l.set(.292,y-.1,.05)
    } else if(pitching) {
      const {torso,phase,glove:mitt}=action
      x=torso[0];y=torso[1];z=torso[2]
      hipYaw=torso[3];yaw=torso[4];lean=torso[5];roll=torso[6]
      y+=.004*pulse*(1-smooth(phase,0,.138))
      nod=.027-.065*smooth(phase,.078,.317)+.082*smooth(phase,.542,.72)+.113*smooth(phase,.74,.924)
      look=-.092*smooth(phase,.04,.291)+.122*smooth(phase,.486,.71)+.086*smooth(phase,.723,.868)
      glove.rotation.set(-.14-.35*smooth(phase,.59,.81),mitt[3],mitt[4])
    } else if(throwing) {
      const {held,room}=sling,since=time-sling.began,gone=span=>held?1-smooth(since,0,span):0
      throwPose(cue?.kind??((motion?.windup??.25)<.2?'toss':'full'),stageAt(p),cue??undefined,flung)
      if(slinging&&held) {
        for(const key of ['x','y','z','lean','roll'])held[key]-=flung[key]
        for(const key of ['hips','chest'])held[key]=wrapAngle(held[key]-flung[key])
        held.tip-=.31*(held.lean+flung.lean);held.list-=.26*(held.roll+flung.roll)
      }
      // The hips come round first and the shoulders close behind them.
      const turned=gone(max(.12,min(.5,room-.2))),closed=gone(max(.13,min(.56,room-.1))),risen=gone(max(.13,min(.45,.7*room))),moved=gone(max(.1,min(.35,.5*room)))
      ;({chest:yaw,hips:hipYaw,lean,roll,x,y,z,nod}=flung)
      let low=cue?throwLift(cue,cue.at):0
      if(held) {
        yaw+=held.chest*closed;hipYaw+=held.hips*turned
        lean+=held.lean*risen;roll+=held.roll*risen;y+=held.y*risen
        // Up from a ball on the ground they are low enough to stop as it is.
        if(low<0)low=min(0,low-.8*min(0,held.y*risen))
        x+=held.x*moved;z+=held.z*moved
        tuck=held.tip*risen;tilted=held.list*risen
      }
      if(treading) {
        // Sit back against the run, whichever way the chest happens to face.
        const give=1.1*(held?smooth(since,0,.15):1)*(1-smooth(cue.at,cue.set-.2,cue.set)),side=give*max(-.4,min(.4,path.bank)),front=give*max(-.4,min(.4,path.push))
        const deep=held?1-smooth(-held.y*risen,.05,.2):1
        lean+=(side*sin(yaw)+front*cos(yaw))*(.45+.55*deep)
        roll-=side*cos(yaw)-front*sin(yaw)
        low-=.09*Math.hypot(side,front)*deep
      }
      y+=low
      const fold=gone(min(.16,max(.07,.5*room)))
      sling.arms.forEach((arm,i)=>arm.forEach((bone,j)=>{
        bone.fromArray(flung.arms[2*i+j]).normalize()
        if(fold)bone.lerp(held.arms[i][j],fold).normalize()
      }))
      // Eyes on the target, as far as the neck goes.
      look=yaw+max(-1.15,min(1.15,-yaw))
    } else if(fieldDive) {
      // Laid out at full stretch behind the open mitt, chest to the dirt,
      // then up again off the bare hand and a knee.
      y=laid.y
      z=laid.z
      lean=laid.chest
      nod=laid.nod;look=laid.look*(motion?.open??1)
      l.set(laid.gloveX,laid.gloveY,laid.gloveZ)
      r.set(laid.handX,laid.handY,laid.handZ)
    } else if(acting) {
      y=act.y+.004*pulse;x=act.x;z=act.z
      yaw=act.yaw;hipYaw=act.hip;lean=act.lean;roll=act.roll
      nod=act.nod;look=act.look;stance=act.stance
    } else if(rising) {
      const {side:d}=skid
      riseAt(p,risen)
      y=risen.y;z=risen.z;lean=risen.lean;yaw=d*risen.yaw;hipYaw=.5*yaw;roll=d*risen.roll;nod=risen.nod
      ;(d>0?l:r).set(d*risen.lx,risen.ly,risen.lz)
      ;(d>0?r:l).set(d*risen.rx,risen.ry,risen.rz)
    } else if(diving) {
      // A runner reaches the bag with both hands.
      y=.881-.69*dive
      z=-1.16*dive
      lean=.31+1.137*dive
      nod=.032-.208*dive
      const height=y+.49*cos(lean)-.402+.26*dive
      const forward=z+.49*sin(lean)+.353+.254*dive
      l.set(.239,height,forward)
      r.set(-.235,height+.019,forward-.068)
    } else if(sliding) {
      const {side:d}=skid
      y=risen.y;z=risen.z;lean=risen.lean;yaw=d*risen.yaw;hipYaw=d*risen.hip;roll=d*risen.roll;nod=risen.nod
      ;(d>0?l:r).set(d*risen.lx,risen.ly,risen.lz)
      ;(d>0?r:l).set(d*risen.rx,risen.ry,risen.rz)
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
    } else if(scoop) {
      const c=cos(root.rotation.y),n=sin(root.rotation.y),dx=scoop.x-root.position.x,dz=scoop.z-root.position.z
      picked.x=mirror*(c*dx-n*dz);picked.z=max(.16,n*dx+c*dz);picked.y=scoop.y-root.position.y
      const far=Math.hypot(picked.x,picked.z),near=min(1,1.16/far)
      picked.x*=near;picked.z*=near;picked.t=scoop.t;picked.speed=scoop.speed
      scoopPose(picked,bent)
      ;({x,y,z,yaw,hipYaw,lean,roll,nod}=bent)
      l.fromArray(bent.l);r.fromArray(bent.r)
      glove.rotation.set(.137,-.227,-2.37)
      if(bent.lay) {
        fold.fromArray(bent.fingers);pole.fromArray(bent.pocket);origin.crossVectors(fold,pole)
        glove.quaternion.slerp(tilt.setFromRotationMatrix(basis.makeBasis(origin,fold,pole)),bent.lay)
      }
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
      const trophy=motion.trophy||0
      if(trophy) {
        // Look what I have here: the glove high, the other arm at ease.
        l.lerp(origin.set(.36,1.96,.13),trophy)
        r.lerp(origin.set(-.31,y-.02,.09),trophy)
        nod+=(-.1-nod)*trophy
        lean+=(.02-lean)*trophy
        stance+=(.2-stance)*trophy
      }
      // The ball is still on its way: come out of the alert stance in time.
      const wait=1-(motion.reaching??1)
      if(wait) {
        y+=(.856-y)*wait;lean+=(.3-lean)*wait;roll*=1-wait
        stance+=(.262-stance)*wait
        nod+=(-.032-nod)*wait
        x*=1-wait;z+=(-.05-z)*wait
        l.lerp(origin.set(.165,.986,.43),wait)
        r.lerp(origin.set(-.18,.991,.36),wait)
        glove.rotation.x+=(.137-glove.rotation.x)*wait
        glove.rotation.y+=(-.227-glove.rotation.y)*wait
        glove.rotation.z+=(-2.37-glove.rotation.z)*wait
      }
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
      look=-.24-.04*(id%3)
      nod=-.054
      l.set(.284,1.221+.006*pulse,.237)
      r.set(.108,1.183,.247)
      glove.rotation.set(-.173,.846,.208)
    } else if(pose==='ready') {
      // Easy between pitches, down on the balls of the feet for each one.
      const set=motion?.set||0
      stance=.262+.1*set
      y-=.085+.145*set
      lean=.3+.27*set
      z=-.05-.075*set
      nod=-.032
      l.set(.165-.027*set,y+.13-.155*set,.43+.1*set)
      r.set(-.18+.02*set,y+.135-.15*set,.36+.13*set)
      glove.rotation.set(.137,-.227,-2.37)
    }
    const secure=catching&&motion?.secure||0
    if(secure) {
      // The ball is safe: stand tall with both hands at the chest.
      y+=(.89-y)*secure
      lean+=(.15-lean)*secure
      stance+=(.262-stance)*secure
      x*=1-secure;z*=1-secure;roll*=1-secure
      l.lerp(origin.set(.06,y+.325,.335),secure)
      r.lerp(origin.set(-.062,y+.33,.3),secure)
    }
    // Down from a jump, the knees take it.
    const landed=(planted&&!throwing||jumping)&&motion?.sink||0
    if(landed){y-=.19*landed;lean+=.24*landed;stance+=.05*landed}
    // Running: one cycle turns the hips against the shoulders and swings the
    // arms. Close to the ball the hands leave it to make the play.
    const near=(acting?act.near:motion?.near)||0
    const w=steps?(roaming?path.weight:0):throwing?0:gait
    const g=steps?path.gait:jog, phase=steps?path.phase:stride/(2*PI)
    // Out of a start the whole body falls forward and they run to catch it.
    const flat=roaming&&steps?path.dash*w:0, forward=roaming&&steps?FALL*path.low+api.bow*flat:0
    let list=0
    if(w) {
      trunkAt(g,phase,trunk)
      const k=w*(1-(scoop?1:.7)*near)
      y+=(trunk.y-y)*k
      x+=(trunk.x-x)*k
      z*=1-k
      lean+=(trunk.lean-lean)*k
      y-=api.squat*flat
      yaw+=(trunk.yaw-yaw)*k
      hipYaw+=(trunk.hipYaw-hipYaw)*w
      list=trunk.list*w
      roll+=(-.4*trunk.list-roll)*k
      if(strolling&&!gone){
        // Nobody is in less of a hurry.
        const proud=.55*w*smooth(motion.cue.s-motion.cue.hold,.2,.8)
        yaw+=proud*trunk.yaw;list+=proud*trunk.list;x+=proud*trunk.x;roll-=.3*proud*trunk.list
      }
    }
    if(planted&&!throwing) {
      // Lean into a start, sit back to stop and bank through a turn. The
      // pelvis opens towards the run before the shoulders do.
      const sit=max(0,-path.push),loose=(scoop?1-.75*near:1)*(1+.7*path.cut)
      lean+=(.22*max(0,path.push)*(1-path.dash)-.3*sit)*loose
      roll-=.21*path.bank*loose
      hipYaw+=path.turn*loose
      yaw+=.3*path.turn*loose
      if(path.chest){
        // Half open to the ball, and the hands go where the chest goes.
        const c=cos(path.chest),n=sin(path.chest)
        yaw+=path.chest;glove.rotation.y+=path.chest
        for(const palm of [l,r])palm.set(x+(palm.x-x)*c+(palm.z-z)*n,palm.y,z+(palm.z-z)*c-(palm.x-x)*n)
      }
      y-=.075*sit*loose+.1*path.cut
    }
    // Off the bag they sit down low between two wide shoes along the base line,
    // with the chest to the mound and the hands loose ahead of the knees.
    const off=pose==='idle'&&motion?.lead||null,low=off?.w||0
    if(off) {
      const c=cos(root.rotation.y),n=sin(root.rotation.y),{dx,dz}=off
      away.x=mirror*(c*dx-n*dz);away.z=n*dx+c*dz
      away.side=away.x<0?-1:1
      away.yaw=Math.atan2(-away.z*away.side,abs(away.x))
      // The weight goes from one leg to the other, for everybody at their own pace.
      const beat=2.6+.23*(id%5),shift=.03*sin(beat*time+id)+.012*sin(1.7*beat*time+2*id),dip=.008*sin(2*beat*time+id)
      const along=(.14*(1-low)+low*(shift+.045*off.armed))*(1-w)
      const chest=wrapAngle(Math.atan2(mirror*(c*off.mx-n*off.mz),n*off.mx+c*off.mz))
      y+=(.796-.036*off.armed+dip-y)*low
      z+=(-.17-z)*low
      x+=away.x*along;z+=away.z*along
      lean+=(max(.2,.8+.14*(path?.low||0)-forward)-lean)*low
      yaw+=(max(-.7,min(.7,chest))-yaw)*off.still
      hipYaw+=(.6*away.yaw+.25*max(-.7,min(.7,chest))-hipYaw)*off.still*(1-w)
      roll*=1-low;list*=1-low
      l.lerp(origin.set(.23,y-.2,z+.47),low);r.lerp(origin2.set(-.23,y-.2,z+.47),low)
    }
    if(entering) {
      // The bat pulls at whoever swings it, in mid-stride too.
      x+=flair.x;y-=flair.dip
      lean+=flair.lean;yaw+=flair.yaw;roll+=flair.roll;list+=flair.list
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
    const dodge=pose==='idle'?motion?.dodge:null
    if(dodge) {
      // Away from the glove at the hip.
      x+=dodge.x;roll+=dodge.roll;yaw+=dodge.yaw;lean+=dodge.lean;nod+=dodge.nod
    }
    // A hand up to slap somebody else's turns the chest towards them. They
    // use the right one, which is the left of a rig that is mirrored.
    const five=motion?.five,raised=five?.raise||0,slapping=mirror>0?-1:1
    if(raised){yaw+=mirror*five.twist*raised;hipYaw+=.3*mirror*five.twist*raised}
    // Shoes first. The hips ride no higher than the legs that carry them.
    let roofed=9
    if(treading&&cue.full) {
      cue.hips=z
      for(const {side:s,want,shoe} of sides) {
        throwStep(cue,s,cue.at,path,steps.feet,plan)
        if(steps.fresh)Object.assign(shoe,steps.place(s,stillStep(s,stageAt(p),shoe),y,true))
        else if(plan.walk)Object.assign(shoe,steps.place(s,Object.assign(want,{x:plan.x,y:.083,z:plan.z,yaw:plan.yaw,pitch:0}),y))
        else Object.assign(shoe,steps.tread(s,plan))
      }
      roofed=steps.ceiling(x,z,hipYaw)
    }else if(planted) {
      for(const {side:s,want,shoe} of sides) {
        const wide=catching&&motion.reach?(motion.gloveX||0)*(motion.grab??motion.reaching):0
        want.x=s*stance+(s*wide>.25?.5*(wide-s*.25):0)
        want.y=.083
        want.z=acting?(s>0?act.ahead:-.7*act.ahead):0
        want.pitch=0
        want.yaw=s*(.18+(acting&&s<0?1.2*act.ahead:0))
        if(off) {
          // One shoe on the bag to begin with, and both of them clear of it later.
          const far=s===away.side?.385:-.385*low
          want.x=away.x*far;want.z=away.z*far;want.yaw=away.yaw+s*(.18+.12*low)
        }
        if(scoop) {
          // With the ball out of the dirt the shoes are free to follow the body.
          const down=bent.down*(1-smooth(scoop.t,.12,.3))
          scoopStep(s,picked,path,steps.feet,plan)
          if(!plan.walk&&down>.05&&scoop.t<.15&&!steps.fresh){Object.assign(shoe,steps.tread(s,plan));continue}
          scoopStance(s,picked,plan)
          want.x+=(plan.x-want.x)*down;want.z+=(plan.z-want.z)*down;want.yaw+=(plan.yaw-want.yaw)*down
        }
        // A short toss is a small step towards them.
        if(throwing&&p<.8){want.z=s>0?.24:-.12;want.yaw=s>0?-.1:-.75}
        Object.assign(shoe,scoop?steps.place(s,want,y,false,x,z):steps.place(s,want,y))
      }
      roofed=steps.ceiling(x,z,hipYaw)
    }else if(gait) {
      for(const {side:s,shoe} of sides) {
        sampleStride(jog,phase,s,y,shoe)
        if(gait>.99&&shoe.down)roofed=min(roofed,roof(shoe,s,x,z,hipYaw))
      }
    }
    if(motion?.bag&&planted&&!throwing){const up=min(...sides.map(({shoe})=>ledgeAt(shoe,motion.bag)));y+=up;roofed+=up}
    // They sink with a shoe that stays behind, and take a push to rise again.
    const sink=v=>{
      const low=min(.17,max(0,v-roofed))
      return v-(sag=dt>0?max(low,sag-1.3*dt):low)
    }
    if(!transition||throwing)y=sink(y)
    hips.position.set(x,y,z)
    hips.rotation.set(fieldDive?laid.tilt:lean*(.31+.69*dive+(sliding?.42*smooth(skid.s,1,2.6)*(1-smooth(motion?.slide?.pop||0,0,.3)):rising?.42*(1-smooth(p,0,.3)):0))+tuck,hipYaw,roll*.26+list+tilted,'YXZ')
    body.position.copy(hips.position)
    body.rotation.set(lean,yaw,roll,'YXZ')
    // In the air the chest opens towards home, where the ball comes from.
    if(fieldDive)body.quaternion.multiply(tilt.setFromAxisAngle(up,laid.twist*(motion?.open??1)))
    const breath=sin(1.85*time+id*.9)*(1-gait)*(batting||pitching||throwing?.4:1)
    body.scale.set(mirror*build*(1+.006*breath),1,(1+(build-1)*.75)*(1+.011*breath))
    if(transition&&!throwing) {
      body.position.lerp(transition.hip,weight)
      body.position.y=sink(body.position.y)
      hips.position.copy(body.position)
      if(transition.unwinds)tilt.setFromAxisAngle(up,reflected*wrapAngle(transition.heading-root.rotation.y))
      else tilt.identity()
      body.quaternion.slerp(undo.copy(tilt).multiply(transition.body),chestTurn)
      hips.quaternion.slerp(undo.copy(tilt).multiply(transition.pelvis),hipTurn)
    }
    if(forward) {
      // The way they run, wherever the chest still points.
      body.quaternion.premultiply(tilt.setFromAxisAngle(crossAxis,forward))
      hips.quaternion.premultiply(tilt.setFromAxisAngle(crossAxis,.6*forward))
      nod+=.6*forward
    }
    if(throwing)sides.forEach(({side:s,palm,elbow,fore},i)=>{
      elbow.copy(sling.arms[i][0]).applyQuaternion(body.quaternion)
      fore.copy(sling.arms[i][1]).applyQuaternion(body.quaternion)
      palm.set(s*shoulder,.49,0).applyQuaternion(body.quaternion).add(body.position).addScaledVector(elbow,.326).addScaledVector(fore,.326)
    })
    if(acting) {
      l.fromArray(act.l).applyQuaternion(body.quaternion).add(body.position)
      r.fromArray(act.r).applyQuaternion(body.quaternion).add(body.position)
    }
    // Shorter arms swing a smaller circle, or the elbows open out.
    const bone=.326*(1-api.short*flat)
    for(const side of sides) {
      const {side:s,palm,elbow,fore}=side
      const free=side.swing=entering&&s<0?strolling?w*(.2+.8*g.straight)*flair.loose:0:w*(1-.85*low*(off?.still??0))*(.2+.8*g.straight)*(1-(s>0||scoop?near:acting?act.both:.7*near))*(1-(s===slapping?1:.35)*raised)
      if(!free)continue
      armAt(g,s,trunk.arm,s>0&&!attack,lean+forward,elbow,fore)
      elbow.applyQuaternion(body.quaternion)
      fore.applyQuaternion(body.quaternion)
      palm.lerp(origin.set(s*shoulder,.49,0).applyQuaternion(body.quaternion).add(body.position)
        .addScaledVector(elbow,bone).addScaledVector(fore,bone),free)
    }
    if(entering) {
      // The bat goes where the chest goes. The hand holds on to it, except
      // where it rolls through the fingers.
      const chest=body.quaternion
      if(strolling){
        // The arm that has let go falls back into the walk.
        origin.fromArray(flair.hand).applyQuaternion(chest).add(body.position)
        club.position.copy(origin)
        r.lerp(origin,1-(right.swing||flair.loose))
        // The bat turns with the hand and never about itself.
        pole.copy(up).applyQuaternion(clutch)
        clutch.premultiply(tilt.setFromUnitVectors(pole,barrel.fromArray(flair.barrel).normalize())).normalize()
        club.quaternion.copy(chest).multiply(clutch)
      }else{
        r.fromArray(flair.hand).applyQuaternion(chest).add(body.position)
        club.position.copy(r)
        barrel.fromArray(flair.barrel).normalize().applyQuaternion(chest)
        pole.set(-.825,0,.565).applyQuaternion(chest)
        pole.addScaledVector(barrel,-pole.dot(barrel)).normalize()
        club.quaternion.setFromRotationMatrix(basis.makeBasis(pole,barrel,origin.crossVectors(pole,barrel)))
      }
      clasp.setFromUnitVectors(up,barrel.fromArray(flair.thumb).normalize().applyQuaternion(chest))
      if(flair.reach)l.lerp(origin.fromArray(flair.free).applyQuaternion(chest).add(body.position),flair.reach)
    }
    if(dodge&&dodge.arms) {
      for(const [palm,to] of [[l,dodge.l],[r,dodge.r]])
        palm.lerp(origin.fromArray(to).applyQuaternion(body.quaternion).add(body.position),dodge.arms)
      for(const side of sides)side.swing*=1-dodge.arms
    }
    // Quiet things to do with the hands: one short pump of the fist, clapping
    // a teammate home, a punch into the glove, a touch of the cap, a hand up
    // to the stands.
    const {fist=0,clap=0,pound=0,tip=0,greet=0}=motion??{}
    if(fist)r.lerp(chest(-.27,.66,.28),fist)
    if(clap){
      const open=abs(sin(PI*(time*2.15+(motion.beat||0))))**.75
      l.lerp(chest(.022+.05*open,.3-.01*open,.345),clap)
      r.lerp(chest(-.022-.13*open,.325+.045*open,.35),clap)
    }
    if(pound){
      l.lerp(chest(.09,.27,.335),pound)
      r.lerp(chest(-.17+.205*motion.punch,.36-.06*motion.punch,.33+.075*motion.punch),pound)
    }
    if(tip)r.lerp(chest(-.075,.845,.205),tip)
    if(greet)r.lerp(chest(-.36+.03*motion.sway,.71,.19),greet)
    if(raised){
      const c=cos(root.rotation.y),n=sin(root.rotation.y),k=1/root.scale.y,dx=five.x-root.position.x,dz=-five.y-root.position.z
      ;(slapping<0?r:l).lerp(seen.set(mirror*(c*dx-n*dz)*k,(five.z-root.position.y)*k,(n*dx+c*dz)*k),raised)
    }
    if(transition&&!batting&&!throwing) {
      if(!strolling&&!transition.unwinds)r.lerp(transition.ends[0].palm,weight)
      l.lerp(transition.ends[1].palm,weight)
    }
    if(lowering) {
      const {bunted}=motion,end=dropAt(bunted),drop=min(end,max(0,motion.drop)),own=smooth(motion.drop,end,end+.16)
      if(bunted)letDown(SINK,swung.hand,swung.barrel,drop)
      else{
        Object.assign(swingShape,{id,time,pulse,mirror,batAim:null,motion,avoid:0,withdraw:0,short:api.short})
        swingFrame(wrapped(drop),swingShape,swingState,club.position,barrel)
        undo.setFromEuler(angle.set(swingState.lean,swingState.yaw,swingState.roll,'YXZ')).invert()
        club.position.sub(origin.set(swingState.x,swingState.y,swingState.z)).applyQuaternion(undo)
        barrel.applyQuaternion(undo)
        if(drop>HELD)letDown(LOWER,club.position.toArray(),barrel.toArray(),drop)
      }
      club.position.applyQuaternion(body.quaternion).add(body.position)
      barrel.normalize().applyQuaternion(body.quaternion)
      club.quaternion.setFromUnitVectors(up,barrel)
      l.lerp(origin.copy(club.position).addScaledVector(barrel,-.046),1-own)
      if(transition?.unwinds)r.lerp(origin.copy(club.position).addScaledVector(barrel,.046),1-smooth(drop,.04,.2))
    }
    if(pitching){
      const {arm,glove:mitt,phase}=action
      origin.set(-shoulder,.49,0).applyQuaternion(body.quaternion).add(body.position)
      leadElbow.set(arm[0],arm[1],arm[2]).setLength(.326).add(origin)
      r.set(arm[3],arm[4],arm[5]).setLength(.326).add(leadElbow)
      l.set(r.x+.053,r.y+.026,r.z+.051)
      l.lerp(origin.set(mitt[0],mitt[1],mitt[2]),smooth(phase,.275,.396))
      // Reel the glove in front of the moving chest. A world-space
      // target here can cross the shoulder and flip the folded elbow.
      const tuck=smooth(phase,.618,.743)
      if(tuck)l.lerp(origin.set(.132,.404,.267).applyQuaternion(body.quaternion).add(body.position),tuck)
      if(transition) {
        r.lerp(transition.ends[0].palm,weight)
        l.lerp(transition.ends[1].palm,weight)
      }
    }
    const reach=motion?.reach
    if(reach&&!scoop&&(catching||fieldDive||acting||jumping)) {
      // The leather goes to the ball itself, as far as the arm allows.
      const c=cos(root.rotation.y),n=sin(root.rotation.y),dx=reach.x-root.position.x,dz=reach.z-root.position.z
      seen.set(mirror*(c*dx-n*dz),reach.y-root.position.y,n*dx+c*dz)
      if(catching)seen.z=min(1.1,max(.24,seen.z))
      seen.y=max(.1,seen.y)
      seen.sub(l).clampLength(0,fieldDive?.42:.7)
      // With two hands on it the bare one goes along.
      if(acting&&act.pair)r.addScaledVector(seen,act.reach*act.pair)
      l.addScaledVector(seen,acting?act.reach:motion.grab??motion.reaching)
    }
    if(action&&!grip){
      grip=pitchingGrip(root,skin,right.lower)
      if(shell)grip.hand.traverse(o=>{if(o.isMesh)o.material=shell})
    }
    grip?.show(action,leadElbow,r)
    face.position.set(0,.749,.037).applyQuaternion(body.quaternion).add(body.position)
    // Fielders, runners and the catcher track the ball within the neck's range.
    const gaze=motion?.gaze
    const watch=!gaze?0:pose==='ready'||catching||catcher?1:acting?act.eyes:strolling?1:batting?motion?.proud||0:pose==='idle'?(1-(offense?.65+.3*(path?.dash||0):0)*w)*(1-plant)*(1-(dodge?.down||0)):0
    if(watch) {
      const c=cos(root.rotation.y),n=sin(root.rotation.y),k=1/root.scale.y
      const wx=gaze.x-root.position.x,wz=gaze.z-root.position.z
      const dx=mirror*(c*wx-n*wz)*k-face.position.x,dz=(n*wx+c*wz)*k-face.position.z
      const dy=(gaze.y-root.position.y)*k-face.position.y
      let turn=wrapAngle(Math.atan2(dx,dz)-yaw)
      // With the ball straight behind, keep looking over the same shoulder.
      if(abs(turn)>2.3&&turn*over<0)turn=-turn
      else if(abs(turn)>.2)over=turn
      look+=watch*wrapAngle(yaw+min(1.05,max(-1.05,turn))-look)
      // Watching one leave the park is a lifted chin, not a craned neck.
      nod+=watch*min(.4,max(strolling||batting?-.33:-.45,-Math.atan2(dy,Math.hypot(dx,dz))-nod))
    }
    // The eyes stay on the ball while the body turns beneath them. A neck
    // takes a moment, and only goes so far.
    const heading=root.rotation.y+mirror*look
    if(planted&&dt>0) {
      glance+=wrapAngle(heading-glance)*(1-exp(-dt*13))
      nodding+=(nod-nodding)*(1-exp(-dt*13))
      look=yaw+min(1.15,max(-1.15,wrapAngle(mirror*(glance-root.rotation.y)-yaw)))
      nod=nodding
    }else if(!planted||motion.reset){glance=heading;nodding=nod}
    face.rotation.set(nod,look,roll*.41,'YXZ')
    if(transition)face.quaternion.slerp(transition.facing,weight)
    shade.scale.set(sliding?.44:.47,1,sliding?.96:.32+.77*dive)
    shade.position.z=pitching?z:-.62*dive
    for(const {side:s,upper,lower,palm,hand,battingGlove,thigh,shin,foot,underfoot,shoe,swing:free,elbow} of sides) {
      origin.set(s*shoulder,.49,0).applyQuaternion(body.quaternion).add(body.position)
      // Both arms stay the way the swing left them until the hand lets go of
      // the bat, or lets it down.
      const held=!transition?.unwinds||!lowering?0:1-(s>0?smooth(motion.drop,.1,.25):smooth(motion.drop,.04,.28))
      if(held)reachOut(origin,palm,s,held)
      if(!batting && !(pitching&&s<0) && !(entering&&s<0&&!gone) && origin.distanceTo(palm)>.649)palm.sub(origin).setLength(.649).add(origin)
      if(hand){
        hand.visible=!attack&&!pitching
        hand.position.copy(palm)
        const snap=(pitching||throwing)?smooth(p,release-.06,release+.07):0
        hand.rotation.set(-.27+1.24*snap,.43-.55*snap,.18-.63*snap)
      }
      battingGlove.visible=attack
      battingGlove.position.copy(palm)
      if(!batting)battingGlove.rotation.set(.23,-s*.47,-s*.09)
      if(entering&&s<0)battingGlove.quaternion.copy(clasp).multiply(twist.setFromAxisAngle(up,2.28))
      pole.set(s*.62,-.81,-.73)
      if(strolling){
        // The elbows come down from the finish with the hands.
        const u=smooth(motion.cue.s-motion.cue.hold,0,.5)
        if(s<0)pole.set(-.28-.32*u,.44-1.24*u,.8-1.25*u)
        else pole.set(.57+.05*u,-1.23+.42*u,1.25-1.98*u)
        pole.applyQuaternion(body.quaternion)
      }
      if(held)pole.lerp((s>0?elbowTuck.set(.53,-1.29,1.25):elbowTuck.set(-.2,.59,.85)).applyQuaternion(body.quaternion),held)
      if(free)pole.lerp(elbow,free)
      if(diving)pole.lerp(elbowTuck.set(s,.114,-.41),fieldDive?dive:1)
      // The elbow of the hand on the dirt stays clear of it.
      if((sliding||rising)&&s!==skid.side)pole.lerp(elbowTuck.set(s*.55,.25,-.75),sliding?smooth(skid.s,1.2,2.3)*(1-smooth(motion?.slide?.pop||0,.1,.5)):1-smooth(p,.1,.5))
      // Two fingers to the brim with the elbow in front, not a salute.
      const brim=s<0?tip:0
      if(brim)pole.lerp(elbowTuck.set(s*.46,-.82,.62).applyQuaternion(body.quaternion),brim)
      if(batting){
        if(!bunting){
          // The reaching shoulder blade slides around the ribs. Leaving
          // the shoulder fixed would lock the elbow on a low away pitch.
          reachOut(origin,palm,s,1)
        }
        // Elbow bend planes travel with the chest. Opening them outward
        // prevents an elbow flipping inside the jersey as the bat passes.
        const finish=smooth(armed,.40,.56)-smooth(armed,.78,.974)
        const lead=smooth(armed,.06,.29)-smooth(armed,.379,.49)
        const cock=bunting?0:1-smooth(armed,.18,.362)+smooth(armed,...RAISING), low=smooth(armed,...TUCKING)-smooth(armed,...RAISING)
        if(s>0)pole.set(.84-.31*finish,-.79+1.07*lead-.5*finish,1.25)
        else pole.set(-.84+.64*finish,-.64+1.23*finish+.95*cock,.43+.42*finish)
        // Hands low after a miss: the elbows hang by the ribs.
        if(low>0)pole.lerp(elbowTuck.set(.75*s,-1,s>0?.5:.12),low)
        if(avoid)pole.lerp(elbowTuck.set(.72*s,-1,.23),avoid)
        pole.applyQuaternion(body.quaternion)
      }
      if(throwing)pole.copy(elbow)
      if(pitching&&s<0&&!transition){
        aim(upper,origin,leadElbow,.326)
        aim(lower,leadElbow,palm,.326)
      }else{
        if(pitching&&s<0)pole.subVectors(leadElbow,origin)
        else if(pitching){
          pole.set(.94,-.81,.21-.86*smooth(action.phase,.36,.61))
          pole.lerp(elbowTuck.set(1,-.72,-.39).applyQuaternion(body.quaternion),smooth(action.phase,.55,.718))
        }
        limb(upper,lower,origin,palm,pole,.326)
        if(sliding||rising){
          // The fingers reach past the palm the way the forearm points. They
          // brush the dirt, they do not dig into it.
          const deep=.05-palm.y+.14*max(0,lower.position.y-palm.y)/.326
          if(deep>0){palm.y+=deep;limb(upper,lower,origin,palm,pole,.326)}
        }
      }
      if(s>0&&api.pinch){
        // Palm to the chest for the sleeve, whichever way the forearm comes.
        seen.subVectors(palm,lower.position).normalize().applyQuaternion(tilt.copy(body.quaternion).invert())
        pinch.setFromUnitVectors(up,seen.fromArray(thumbOf(seen.toArray(wrist),flair.pinch,wrist)).applyQuaternion(body.quaternion))
        // It opens off the handle, it does not blink off it.
        if(strolling)pinch.slerp(clasp,1-flair.off)
      }
      if(batting){
        // Keep fingers around the handle while the wrists roll with the forearms.
        const roll=smooth(swing,.4,.72)-smooth(swing,.82,1)
        const turn=bunting?(s>0?-.6:2.3):(s>0?.37:2.28)+1.86*roll
        battingGlove.quaternion.copy(club.quaternion).multiply(twist.setFromAxisAngle(up,turn))
      }

      let footYaw=s*.18,toe=0,stay=0,over=0
      foot.position.set(s*stance,.083,0)
      if(bunting) {
        foot.position.set(s>0?.074:-.102,.083,-s*.333)
        footYaw=s>0?2.79:2.04
      } else if(batting) {
        battingShoe(s,swing,swingShape,avoid?0:waits(swing,motion?.still),plan)
        if(rest){
          // Nothing to swing at. The front foot is down already and goes back.
          const {x,y,z,yaw,pitch}=plan,back=s>0?smooth(rest,.05,.75):smooth(rest,.35,1)
          battingShoe(s,0,swingShape,0,plan)
          for(const [key,from] of [['x',x],['y',y],['z',z],['yaw',yaw],['pitch',pitch]])plan[key]=from+(plan[key]-from)*back
          if(s>0)plan.y+=.05*sin(PI*back)
        }
        foot.position.set(plan.x,plan.y,plan.z)
        footYaw=plan.yaw;toe=plan.pitch
        if(avoid){
          // Plant the back foot first, then pick up the exposed front leg.
          const stepBack=s>0?smooth(avoid,.08,.96):smooth(avoid,0,.73)
          foot.position.x-=withdraw*(s>0?1.1:.94)*stepBack
          foot.position.y+=(s>0?.115:.045)*sin(PI*stepBack)
          foot.position.z+=(s>0?.132:.044)*stepBack
          footYaw-=stepBack*(s>0?.91:.37)
        }
      } else if(fieldDive) {
        // The right shoe drives off the ground, the left one leads.
        if(s<0){foot.position.set(laid.pushX,laid.pushY,laid.pushZ);toe=laid.pushToe}
        else{foot.position.set(laid.leadX,laid.leadY,laid.leadZ);toe=laid.leadToe}
        footYaw=s*.12
      } else if(diving) {
        foot.position.set(s*(.126+.058*dive),.084+(.063+s*.032)*dive,z-.819*sin(lean))
        toe=1.21*dive
      } else if(leaping) {
        if(s>0)foot.position.set(act.fx,act.fy,act.fz)
        else foot.position.set(act.bx,act.by,act.bz)
        toe=s>0?act.fp:act.bp
        footYaw=s*.1
      } else if(jumping) {
        foot.position.y+=jump+(.114+s*.046)*reachUp
        foot.position.z=(s*.177-.098)*reachUp
        toe=.38*reachUp
      } else if(sliding) {
        const {side:d}=skid,front=s===d
        if(front){foot.position.set(d*risen.fx,risen.fy,risen.fz);toe=risen.fp;footYaw=s*.05}
        else {
          foot.position.set(d*risen.bx,risen.by,risen.bz);toe=risen.bp;footYaw=d*risen.by_;over=d*risen.br
          // It stays where it came down until the body has gone past it.
          stay=steps?1-smooth(skid.s,.55,1):0
          if(stay) {
            const gone=Math.hypot(root.position.x-skid.x,root.position.z-skid.z)/root.scale.y,back=max(-.72,skid.foot-gone)
            foot.position.z+=(back-foot.position.z)*stay
          }
        }
      } else if(pitching){
        const shoe=s>0?action.front:action.back
        foot.position.set(shoe[0],.083+shoe[1],shoe[2])
        toe=shoe[3];footYaw=shoe[4]
      } else if(throwing) {
        stillStep(s,stageAt(p),plan)
        foot.position.set(plan.x,plan.y,plan.z)
        toe=plan.pitch;footYaw=plan.yaw
      } else if(rising) {
        const {side:d}=skid
        if(s===d)foot.position.set(d*risen.fx,risen.fy,risen.fz)
        else{foot.position.set(d*risen.bx,risen.by,risen.bz);footYaw=d*risen.by_;over=d*risen.br}
        toe=s===d?risen.fp:risen.bp
      }
      // Shoes that remember their place know how far they are off the
      // ground. For the others the heel or the toes lift the ankle.
      let raise=fieldDive||leaping||throwing||sliding||rising?0:1
      if(planted) {
        foot.position.copy(shoe)
        toe=shoe.pitch
        footYaw=shoe.yaw
        raise=0
      }else if(gait) {
        foot.position.lerp(shoe,gait)
        toe+=(shoe.pitch-toe)*gait
        footYaw+=(shoe.yaw-footYaw)*gait
        raise*=1-gait
      }
      if(plant){
        const front=s>0
        foot.position.lerp(origin.set(s*.144,.083,front?.058:-.526),plant)
        toe+=((front?0:.37)-toe)*plant
        footYaw+=((front?.14:-.34)-footYaw)*plant
        raise+=(1-raise)*plant
      }
      foot.position.y+=raise*sin(abs(toe))*(toe>0?.152:.039)
      foot.rotation.set(toe,footYaw,over,'YXZ')
      if(transition&&!planted){
        const prior=transition.ends[s>0?1:0]
        // Only how far back it is belongs to the ground, it still has to come down.
        const {z}=foot.position
        foot.position.lerp(prior.foot,weight)
        if(stay)foot.position.z+=(z-foot.position.z)*stay
        foot.quaternion.slerp(prior.sole,weight)
      }
      if(steps&&!planted)steps.place(s,Object.assign(shoe,{x:foot.position.x,y:foot.position.y,z:foot.position.z,yaw:footYaw,pitch:toe}),y,true)
      // The bag is there to be stood on.
      const ledge=motion?.bag&&!diving?ledgeAt(foot.position,motion.bag):0
      if(ledge)foot.position.y=max(foot.position.y,ledge+(foot.position.y-.083)*.5+.083)
      const contactWeight=max(0,1-3.7*(foot.position.y-ledge-.084))
      underfoot.visible=contactWeight>.04
      underfoot.position.set(foot.position.x+sin(footYaw)*.066,.019+ledge,foot.position.z+cos(footYaw)*.066)
      underfoot.rotation.y=footYaw
      underfoot.scale.set(.186*contactWeight,1,.317*contactWeight)
      origin.set(s*.093,-.004,0).applyQuaternion(hips.quaternion).add(hips.position)
      // Never stretch a leg for a shoe that has been left behind.
      if((planted||gait||throwing)&&origin.distanceTo(foot.position)>.8755)foot.position.sub(origin).setLength(.8755).add(origin)
      // Knees point where the hips do, and barely apart on the run. Into a slide
      // they only come up once the shoe behind them has swung through.
      const apart=s*(catcher?.98:.19-.13*w+(scoop?.42*bent.down:0))
      // Off the run they go with the toes of a shoe that is turned in or out.
      const along=planted&&!throwing?hipYaw+.65*(1-path.dash)*wrapAngle(footYaw-s*(.18-.11*w)-hipYaw):hipYaw
      pole.set(sin(along)+apart*(w?cos(along):1),0,cos(along)-(w?apart*sin(along):0))
      if(pitching){
        const angle=(s>0?action.front:action.back)[5]
        const down=smooth(action.phase,.56,.78)*(1-smooth(action.phase,.88,1))
        pole.set(sin(angle),s>0?action.front[1]*1.77:-.86*down,cos(angle))
      }
      if(sliding||rising) {
        // The front knee points up, the other one lies out to the side.
        const open=rising?1-smooth(p,.1,.5):risen.out
        if(s===skid.side)pole.set(s*.12,1,.35).lerp(origin2.set(s*.12,.15,1),sliding?1-smooth(skid.s,.6,1.8):smooth(p,.3,.7))
        else pole.set(s*(.12+.85*open),.05*(1-open),1-.25*open)
      }
      if(throwing){
        // Half way between the hips and the toes.
        const open=hipYaw+.55*max(-1.1,min(1.1,wrapAngle(footYaw-hipYaw)))
        pole.set(sin(open)+.12*s*cos(open),0,cos(open)-.12*s*sin(open))
      }
      if(fieldDive)pole.set(s*.2,-laid.prone,1.05-laid.prone)
      else if(diving)pole.set(s*(.19+.62*dive),-.75*dive,1-dive)
      limb(thigh,shin,origin,foot.position,pole,.438,fieldDive?.075:sliding||rising?.085:-9,s)
    }
    glove.position.copy(l)
    // On the run the mitt rides the forearm with its pocket turned inwards.
    // In a dive the pocket opens towards the ball.
    const tucked=max(secure,pound),carry=max(left.swing,tucked,throwing?1:0)
    if(carry||fieldDive||acting) {
      fold.subVectors(l,left.lower.position).normalize()
      if(fieldDive)pole.set((motion?.open??1)*.85,.62,.1)
      else if(acting)pole.fromArray(act.pocket).lerp(origin.set(-1,-.12,.16),left.swing).applyQuaternion(body.quaternion)
      else {
        if(tucked)fold.lerp(up,.45*tucked*(1-left.swing)).normalize()
        pole.set(-1,-.12,.16-.5*tucked*(1-left.swing)).applyQuaternion(body.quaternion)
      }
      origin.crossVectors(fold,pole).normalize()
      pole.crossVectors(origin,fold)
      tilt.setFromRotationMatrix(basis.makeBasis(origin,fold,pole))
      glove.quaternion.slerp(tilt,fieldDive||acting?1:carry)
    }
    if(transition)glove.quaternion.slerp(transition.glove,weight)
    // The realistic body straightens a standing leg. Leave it alone on the
    // run and on the ground, where the knees should stay bent.
    // Down on the dirt it would only lift the seat off it.
    const prone=sliding?(1-smooth(motion?.slide?.pop||0,.45,1)):rising?1-smooth(p,.55,1):0
    const settled=fieldDive||leaping?0:(1-prone)*(1-w)*(pose==='ready'?.5:throwing?.35:scoop?1-bent.down:batting&&!bunting?max(motion?.lowerBat||0,motion?.proud||0,swing?swingState.brace:0):1-low)
    api.stand=dt>0&&!swing&&!prone?settled+(api.stand-settled)*exp(-dt*12):settled
    api.inward=w
    api.pelvis=treading?hipYaw:null
    releasePoint.position.copy(fieldDive?l:r)

    // The barrel sweeps a short additive ribbon through the hitting zone.
    const sweep=pose==='swing'&&api.trail>0&&!avoid?smooth(p,.27,.36)*(1-smooth(p,.58,.72)):0
    ribbon.visible=sweep>.01
    if(ribbon.visible) {
      const {position:at,color}=ribbon.geometry.attributes
      for(let i=0;i<TRAIL;i++) {
        const f=i/(TRAIL-1), fade=(1-f)**2*sweep*api.trail*.5
        swingFrame(max(0,p-.07*f),swingShape,trailState,trailBase,trailDir)
        at.setXYZ(2*i,trailBase.x+trailDir.x*.5,trailBase.y+trailDir.y*.5,trailBase.z+trailDir.z*.5)
        at.setXYZ(2*i+1,trailBase.x+trailDir.x*.765,trailBase.y+trailDir.y*.765,trailBase.z+trailDir.z*.765)
        const [cr,cg,cb]=api.streak
        color.setXYZ(2*i,fade*.08*cr,fade*.08*cg,fade*.08*cb)
        color.setXYZ(2*i+1,fade*cr,fade*cg,fade*cb)
      }
      at.needsUpdate=color.needsUpdate=true
    }
  }
  // Full face detail only where it can be seen (about 24px of head or more).
  function detail(near) {
    face.geometry=near?nearFace:farFace??=bake(faceKey+'-far',p=>head(p,profile,hair,id,true))
    eyes.visible=near
  }
  // The player's own avatar rides this skeleton. Its clothes attach to the
  // same bones, so hide the stock meshes but keep the joints and shadows.
  let shell=null
  function hollow(material){
    shell=material
    const parts=[hips,body,chestPad,face,eyes,hat,helmet,cage,glove,club,
      ...sides.flatMap(p=>[p.upper,p.lower,p.hand,p.battingGlove,p.thigh,p.shin,p.foot])]
    for(const part of parts)if(part)part.material=material
    grip?.hand.traverse(o=>{if(o.isMesh)o.material=material})
  }
  // Where the hips are on the field, and which way they point.
  function stance() {
    const c=cos(root.rotation.y),n=sin(root.rotation.y),{x,z}=hips.position
    origin.set(0,0,1).applyQuaternion(hips.quaternion)
    return {x:root.position.x+c*reflected*x+n*z,z:root.position.z-n*reflected*x+c*z,
      yaw:wrapAngle(root.rotation.y+reflected*Math.atan2(origin.x,origin.z))}
  }
  // Move the root there without moving the player. The next pose blends out
  // of this one, so the joints it starts from need the new frame.
  function reseat(x,z,yaw) {
    const c=cos(yaw),n=sin(yaw)
    const dx=root.position.x-x,dz=root.position.z-z
    tilt.setFromAxisAngle(up,reflected*(root.rotation.y-yaw))
    origin.set(reflected*(c*dx-n*dz),0,n*dx+c*dz)
    for(const point of [hips.position,body.position,club.position,...sides.flatMap(s=>[s.palm,s.foot.position,s.upper.position,s.lower.position])])point.applyQuaternion(tilt).add(origin)
    for(const part of [hips,body,face,glove,club,...sides.map(s=>s.foot)])part.quaternion.premultiply(tilt)
  }
  // The bat on its way down, seen from the chest.
  function letDown(rows,hand,to,drop) {
    const at=glide([[rows[0][0],...hand,...to],...rows.slice(1)],drop)
    club.position.set(at[1],at[2],at[3]);barrel.set(at[4],at[5],at[6])
  }
  const lastOfDrop=bunted=>{
    const [from,to]=[1/60,0].map(u=>{const at=glide(bunted?SINK:LOWER,dropAt(bunted)-u);return {hand:at.slice(1,4),barrel:at.slice(4,7)}})
    return {span:1/60,from,to}
  }
  // The bat on the field as it leaves the hand, and how it is moving by then.
  function release(kind,bunted) {
    const {span,from,to}=kind==null?lastOfDrop(bunted):lastTouch(kind)
    root.updateWorldMatrix(true,false)
    const out=([x,y,z])=>root.localToWorld(new V(x,y,z).applyQuaternion(body.quaternion).add(body.position))
    const at=out(to.hand),v=at.clone().sub(out(from.hand)).divideScalar(span)
    const way=({hand,barrel})=>out(hand.map((e,i)=>e+barrel[i])).sub(out(hand)).normalize(),a=way(from),b=way(to)
    const w=a.clone().cross(b),n=w.length()
    w.multiplyScalar(n>1e-6?Math.asin(min(1,n))/n/span:0)
    club.updateWorldMatrix(true,false)
    const q=new THREE.Quaternion()
    club.matrixWorld.decompose(origin,q,pole)
    return {at:at.toArray(),v:v.toArray(),w:w.toArray(),q:q.toArray()}
  }
  function reachOut(origin,palm,s,amount) {
    const reach=amount*smooth(origin.distanceTo(palm),.48,.71)
    origin.addScaledVector(pole.set(-s*.042,-.007,.084).applyQuaternion(body.quaternion),reach)
  }
  const api={root,update,rest:REST,clasp:null,stance,reseat,uniformFor,stand:1,inward:0,short:0,squat:0,bow:0,loose:false,pelvis:null,releasePoint,release,body,hips,face,helmet,club,glove,sides,build,shoulder,hollow,trail:0,streak:[1,.9,.7],detail,get grip(){return grip?.hand},get guarded(){return cage.visible}}
  update()
  return api
}

// Umpires have their own kit and skeleton. Sharing the construction tools
// keeps their scale, light response and ground contact consistent with the teams.
const umpireKit = { main: 0x192534, dark: 0x0c121d, light: 0x97d3e9, letter: 'U' }
const slate = 0x697282
function polo(p,skin,plate) {
  const {main,dark,light}=umpireKit
  p.add(slate,loft([[-.085,.06,.056],[-.05,.13,.098],[.035,.158,.116],[.086,.155,.118]],20))
  p.band(dark,.082,.16,.044,.122)
  p.bar(0xb8bbbf,0,.082,.125,.052,.032,.006)
  p.bar(dark,0,.082,.128,.04,.021,.007)
  p.add(main,loft([
    [.093,.152,.12],[.129,.168,.134],[.158,.163,.126],[.186,.168,.13],
    [.29,.172,.135],[.41,.195,.132],[.49,.201,.122],[.545,.186,.106],
    [.58,.132,.092],[.60,.076,.069],[.606,.058,.058]
  ],24,(v,a)=>.96+.044*sin(7*a+v.y*14)+.032*cos(14*a-v.y*12)))
  p.band(skin,.624,.058,.114)
  p.band(dark,.592,.096,.042,.088)
  p.band(white,.609,.092,.005,.088)
  for(const s of [-1,1]) {
    p.bar(dark,.06*s,.54,.096,.064,.112,.02,.36,.21*s,-s*.45)
    p.bar(light,.04*s,.535,.114,.008,.118,.007,.36,.21*s,-s*.45)
    if(plate) {
      // Ball bags sit outside the hips, clear of the crouching knees.
      p.bar(dark,.168*s,.008,-.03,.072,.17,.178,0,-s*.11,-s*.11)
      p.bar(main,.17*s,.065,-.03,.08,.052,.188)
    }
  }
  p.bar(dark,0,.435,.131,.031,.106,.01)
  for(const y of [.405,.452,.496])p.oval(white,0,y,.137,.005,.005,.0035)
  p.bar(white,.088,.439,.122,.06,.056,.011,0,.28)
  p.bar(dark,.089,.439,.125,.052,.049,.012,0,.28)
  p.bar(light,.091,.439,.132,.029,.028,.01,0,.28,.785)
}
function trousers(p,upper){
  const rows=upper?
    [[-.477,.03],[-.442,.067],[-.416,.072],[-.37,.07],[-.279,.078],[-.126,.081],[-.064,.086],[.015,.079],[.071,.038]]:
    [[-.431,.066,.066],[-.41,.072,.078],[-.394,.068,.075],[-.364,.073,.074],[-.301,.066,.067],[-.168,.071],[-.06,.072],[.014,.067],[.046,.04]]
  p.add(slate,loft(rows,16,(v,a)=>.93+.046*sin(7*a+v.y*23)+.036*cos(12*a-v.y*7)))
  p.bar(0x828996,0,-.227,.072,.005,.323,.005)
}
function umpireArm(p,skin,upper){
  if(upper){
    p.add(umpireKit.main,loft([[-.254,.056],[-.232,.063],[-.12,.067],[.006,.07],[.056,.052],[.074,.013]],16))
    p.band(white,-.217,.065,.016)
    p.band(umpireKit.light,-.238,.063,.008)
    p.add(skin,loft([[-.36,.033],[-.33,.043],[-.246,.05]],14))
  }else{
    p.add(skin,loft([[-.314,.031],[-.254,.034],[-.116,.042],[-.057,.048],[.014,.042],[.04,.02]],14))
    p.band(ink,-.262,.037,.044)
  }
}

export function makeUmpire(base){
  const plate=base===4
  const profile=faces[(base+4)%faces.length],skin=profile.tone
  const root=new THREE.Group()
  root.name=plate?'Home plate umpire':'Base umpire '+base
  const body=attach(root,'official'+base,p=>polo(p,skin,plate),cloth)
  const face=attach(root,'umpireHead'+base,p=>head(p,profile,0x221a1b,base),complexion)
  face.scale.setScalar(.96)
  attach(face,'umpCap',p=>cap(p,umpireKit,false),printedKit(umpireKit))
  const cage=plate?attach(face,'cage',mask,metal,false):null
  const shade=contact.clone()
  shade.position.y=.017
  root.add(shade)
  const sides=[-1,1].map(side=>({
    side,palm:new V(),
    upper:attach(root,'umpSleeve'+skin,p=>umpireArm(p,skin,true)),
    lower:attach(root,'umpArm'+skin,p=>umpireArm(p,skin,false)),
    hand:attach(root,'umpPalm'+skin+side,p=>fingers(p,skin,null,side),palms,false),
    thigh:attach(root,'umpThigh',p=>trousers(p,true),cloth),
    shin:attach(root,'umpShin',p=>trousers(p,false),cloth),
    foot:attach(root,'umpShoe',p=>cleat(p,umpireKit),leather),
  }))
  const origin=new V(), pole=new V(), target=new V()
  // A called third strike and a swing-through use the same plate mechanic.
  // Drive from the back leg, reach with the left arm, snap the right elbow
  // behind the shoulder and keep the fist up for the second syllable.
  // All curves use the ruling clock, including a seek into a saved pitch.
  const elbow=new V(), forearm=new V()
  function strikeThree(time,age){
    const up=smooth(age,.06,.42)
    const step=smooth(age,.23,.49)
    const lift=sin(PI*step)
    const reach=smooth(age,.22,.55)
    const draw=smooth(age,.52,.736)
    const settle=smooth(age,.736,.86)
    const lower=smooth(age,1.06,1.49)
    const relax=smooth(age,1.16,1.57)
    const recoil=draw-.078*settle
    const tension=1-lower
    const set=1-up
    const x=.044*sin(PI*up)-.112*step+.062*relax
    const y=.636+.216*up-.054*step+.038*draw-.017*settle+.007*sin(time*2.74+base)
    const z=-.12*set-.048*step
    const twist=.31*reach-1.13*recoil
    body.position.set(x,y,z)
    body.rotation.set(.44-.36*up+.103*reach*tension-.142*recoil*tension,
      twist*(1-relax),(.044*reach-.14*recoil)*(1-relax),'YXZ')
    face.position.set(0,.751,.034).applyQuaternion(body.quaternion).add(body.position)
    face.rotation.set(-.029+.091*up-.087*draw+.079*lower,
      (.14*reach+.07*recoil)*(1-relax),-.032*recoil*tension,'YXZ')
    shade.position.x=x
    shade.scale.set(.55+.14*step,1,.37)
    for(const {side:s,palm,upper,lower:arm,hand,thigh,shin,foot} of sides){
      const right=s<0
      const advance=right?step:0
      // The left shoe is the pivot. The right shoe leaves the dirt only
      // during the lateral step, then braces before the pull.
      foot.position.set(s*(.364+.174*advance),.084+(right?.091*lift:0),.057*s-.107*advance)
      foot.rotation.set(right?.23*lift:0,s*.21-.37*advance,0)
      origin.set(x+s*.094,y,z)
      pole.set(s*(.7-.32*up),0,1)
      limb(thigh,shin,origin,foot.position,pole,.44)

      origin.set(s*.186,.486,0).applyQuaternion(body.quaternion).add(body.position)
      palm.set(x+s*(.308+.02*set),y-.113-.022*set,.104+.24*set)
      pole.set(s*.69,-.6,-.83)
      // Use the ordinary stance as both ends of the movement. Blend
      // directions instead of stretching the forearm between key poses.
      limb(upper,arm,origin,palm,pole,.326)
      const gather=smooth(age,.114,right?.43:.49)*tension
      if(gather>0){
        if(right){
          elbow.set(-.41,-.76,.51).lerp(target.set(-.16,-.32,.93),reach)
          forearm.set(.71,.58,.39).lerp(target.set(.75,.61,.27),reach)
          elbow.lerp(target.set(-.78,.07,-.62),recoil)
          forearm.lerp(target.set(.17,.962,.212),recoil)
        }else{
          elbow.set(.56,-.78,.26).lerp(target.set(.682,-.068,.731),reach)
          forearm.set(.18,.33,.928).lerp(target.set(.745,.127,.657),reach)
          elbow.y+=.113*draw
          forearm.y+=.069*draw
        }
        forearm.setLength(.326).lerp(target.subVectors(palm,arm.position),1-gather).setLength(.326)
        elbow.setLength(.326).lerp(target.subVectors(arm.position,origin),1-gather).setLength(.326).add(origin)
        palm.copy(elbow).add(forearm)
        aim(upper,origin,elbow,.326)
        aim(arm,elbow,palm,.326)
      }
      hand.position.copy(palm)
      hand.rotation.set(-.2+gather*(right?.44:-.1),-s*.42+gather*(right?.52:.81),
        -s*(.13+gather*(right?1.34:.24)))
      hand.scale.setScalar(1+(right?.17:.081)*gather)
    }
  }
  // age is game time since the ruling, independent of the animation rate.
  // steps, when the field supplies it, keeps the shoes planted between frames.
  const trunk={},want={x:0,y:0,z:0,yaw:0,pitch:0},shoes=[{},{}]
  function update(time,kind='',age=0,set=0,steps=null,turn=0){
    if(plate&&kind==='strikeout'){
      strikeThree(time,age)
      if(steps)for(const {side:s,foot:{position:f,rotation:r}} of sides)steps.place(s,Object.assign(want,{x:f.x,y:f.y,z:f.z,yaw:r.y,pitch:r.x}),body.position.y,true)
      return
    }
    shade.position.x=0
    const path=steps?.motion,gait=path?.weight||0
    const call=kind?smooth(age,.045,.215)*(1-smooth(age,.85,1.27)):0
    const punch=smooth(age,.17,.29)*(1-smooth(age,.45,.8))
    const crouch=max(0,set)*(1-call)*(1-gait)
    trunk.arm=trunk.yaw=trunk.hipYaw=0
    if(gait)trunkAt(path.gait,path.phase,trunk)
    let y=.925-(plate?.289:.149)*crouch+.01*sin(time*2.74+base)*(1-gait)
    if(gait)y+=(trunk.y-y)*gait
    const spread=.226+.138*crouch,z=-.12*crouch
    if(steps) {
      for(const [i,{side:s}] of sides.entries())Object.assign(shoes[i],steps.place(s,Object.assign(want,{x:s*spread,y:.084,z:.057*s,yaw:s*.21,pitch:0}),y))
      y=max(min(y,steps.ceiling(0,z,path.turn)),y-.17)
    }
    const lean=.07+crouch*.37+(gait?(trunk.lean-.07)*gait+.15*path.push:0)
    body.position.set(0,y,z)
    const open=path?.chest||0
    body.rotation.set(lean,trunk.yaw*gait+open-(kind==='strike'?.38:0)*call,0,'YXZ')
    face.position.set(0,.751,.034).applyQuaternion(body.quaternion).add(body.position)
    face.rotation.set(.041+crouch*(plate?-.07:.12),turn,0,'YXZ')
    shade.scale.set(.55,1,.37)
    if(cage)cage.visible=plate
    for(const {side:s,palm,upper,lower,hand,thigh,shin,foot} of sides){
      palm.set(s*(.308+.02*crouch),y-.113-.022*crouch,.104+.24*crouch)
      if(open)palm.applyAxisAngle(up,open)
      origin.set(s*.186,.486,0).applyQuaternion(body.quaternion).add(body.position)
      if(gait) {
        armAt(path.gait,s,trunk.arm,false,lean,elbow,forearm)
        elbow.applyQuaternion(body.quaternion)
        palm.lerp(target.copy(origin).addScaledVector(elbow,.326).addScaledVector(forearm.applyQuaternion(body.quaternion),.326),gait)
      }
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
      if(origin.distanceTo(palm)>.647)palm.sub(origin).setLength(.647).add(origin)
      hand.position.copy(palm)
      hand.rotation.set(-.2,-s*.42,-s*(.13+call*1.39))
      hand.scale.set(1,1+(kind==='safe'||kind==='foul'||kind==='ibb'?.72:0)*call,1)
      pole.set(s*.69,-.6,-.83)
      if(gait)pole.lerp(elbow,gait*(1-call))
      limb(upper,lower,origin,palm,pole,.326)
      const shoe=shoes[s<0?0:1]
      if(steps){foot.position.copy(shoe);foot.rotation.set(shoe.pitch,shoe.yaw,0,'YXZ')}
      else{foot.position.set(s*spread,.084,.057*s);foot.rotation.set(0,s*.21,0)}
      origin.set(s*.094,y,z)
      if(origin.distanceTo(foot.position)>.8795)foot.position.sub(origin).setLength(.8795).add(origin)
      const facing=path?path.turn+.65*wrapAngle(shoe.yaw-s*.21-path.turn):0
      pole.set(s*(.24+.46*crouch)*(1-.6*gait)+sin(facing),0,cos(facing))
      limb(thigh,shin,origin,foot.position,pole,.44)
    }
  }
  update(0)
  return {root,base,body,face,cage,sides,update}
}
