import * as T from 'three'
import { crest, lettering, paint, randomSequence } from './timber.js?v=sport11'

const navy = '#071129'
const metal = '#343d4a'
const tau = Math.PI*2

export function ledArtwork() {
  return paint(1536,160,(c,w,h) => {
    const g = c.createLinearGradient(0,0,w,0)
    g.addColorStop(0,'#061328')
    g.addColorStop(.24,'#0e387c')
    g.addColorStop(.47,'#051633')
    g.addColorStop(.71,'#142550')
    g.addColorStop(1,'#040f21')
    c.fillStyle = g
    c.fillRect(0,0,w,h)
    c.save()
    c.transform(1,0,-.42,1,0,0)
    for (const x of [49,760,1508]) {
      for (const [n, color] of ['#b9812e','#ffce6f','#fff0c7'].entries()) {
        c.fillStyle = color
        c.fillRect(x+n*21,0,12,h)
      }
    }
    c.restore()
    crest(c,209,80,65)
    lettering(c,'貓哥籃球',488,80,376,86,'#fffefa')
    lettering(c,'MAOGE',1002,80,290,76,'#ffce63')
    lettering(c,'BASKETBALL',1318,80,305,54,'#fffefa')
    c.fillStyle = '#0000003c'
    for(let j=0;j<h;j+=4) c.fillRect(0,j,w,1)
    for(let i=0;i<w;i+=4) c.fillRect(i,0,1,h)
  })
}

function ribbonArtwork() {
  const map = paint(1536,96,(c,w,h) => {
    c.fillStyle = '#04244e'
    c.fillRect(0,0,w,h)
    c.fillStyle = '#b07b2a'
    c.fillRect(0,0,w,3)
    c.fillRect(0,h-3,w,3)
    c.fillStyle = '#154797'
    for (let i=0;i<w;i+=8) c.fillRect(i,5,4,h-10)
    lettering(c,'TAIPEI',234,48,320,53,'#dcefff')
    crest(c,465,48,38)
    lettering(c,'貓哥籃球',770,48,370,62,'#fff6df')
    crest(c,1071,48,38)
    lettering(c,'MAOGE',1302,48,320,53,'#ffd363')
  })
  map.wrapS = T.RepeatWrapping
  return map
}

// Each deck is a steep, continuous bank angled away from the floor. The
// courtside spectators below are separate meshes with real camera parallax.
function grandstand(rig, audience, ribbon) {
  const {box,panel} = rig
  const panels = [
    {yaw:0, x:0, z:-5.39, width:40},
    {yaw:-Math.PI/2, x:11.91, z:4.15, width:40},
    {yaw:Math.PI/2, x:-11.91, z:4.15, width:40}
  ]
  for (const {yaw,x,z,width} of panels) {
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw)
    function deck(start, floor, depth, rise, span, sections, color) {
      const offset = start + depth/2
      // Rake the side seating toward the basket. This keeps audience faces
      // upright, even when the camera is looking down a sideline.
      const angle = yaw*.54
      const bank = panel(audience, span, Math.hypot(depth,rise),
        x+dx*(yaw ? 3.87 : 0)-Math.sin(angle)*offset, floor+rise/2,
        z+dz*offset-(yaw ? 1.48+Math.cos(angle)*offset : 0),angle,{color})
      bank.rotation.order = 'YXZ'
      bank.rotation.x = -Math.atan2(depth,rise)
      const uv = bank.geometry.attributes.uv
      for (let i=0;i<uv.count;i++) {
        const u = (uv.getX(i)-.5)*sections + .5 + yaw*.49
        uv.setXY(i, u, .305+uv.getY(i)*.69)
      }
    }
    // Filmic tone mapping compresses the mid tones of these unlit banks;
    // lift them so the crowd keeps its pre-ACES presence behind the play.
    deck(0,.62,8.24,5.06,width,1.66,yaw ? 0x9aa3ba : 0xb6bece)
    deck(8.5,6.58,10.9,6.9,61,2.85,0x8792ac)
    box(x,.25,z,width,1,.13,navy,'lit',0,yaw)
    box(x+dx*8.27,6.13,z+dz*8.27,width,1.23,.52,navy,'lit',0,yaw)
    const strip = panel(ribbon,width,.8,x+dx*7.95,6.16,z+dz*7.95,yaw)
    const uv = strip.geometry.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*3)
    for (const y of [5.55,6.68]) {
      box(x+dx*7.96,y,z+dz*7.96,width,.042,.042,'#538be2','light',0,yaw)
    }
    for (let n=-9;n<=9;n++) {
      const px = x+dx*7.98+n*2.1*Math.cos(yaw)
      const pz = z+dz*7.98-n*2.1*Math.sin(yaw)
      box(px,6.97,pz,.035,.61,.035,metal)
    }
    box(x+dx*7.98,7.28,z+dz*7.98,width,.038,.038,metal,'lit',0,yaw)
  }
}

// Pixel centres of individual faces in the arena's own spectator texture.
// Project each one onto a rounded head rather than using flat crowd cards.
const faceAreas = [
  [21,894,30,40], [126,897,28,37], [207,890,28,36], [286,889,27,38],
  [365,871,28,37], [458,844,27,35], [543,901,29,38], [657,863,25,34],
  [740,883,26,35], [838,900,28,37], [937,862,25,33], [1027,894,28,36],
  [1103,866,24,36], [1183,901,26,36], [1271,880,24,35], [1345,887,25,35],
  [1426,904,25,34], [1505,877,24,35], [1577,897,24,35], [1653,894,24,34],
  [176,818,24,32], [319,802,23,31], [411,790,21,30], [578,796,22,30],
  [809,801,21,30], [1142,808,21,30], [1289,793,22,30], [1512,802,20,29]
]

function frontRows(scene, {box,oval,rod}, audience, crowdMotion) {
  const rand = randomSequence(6557)
  const heads = [], areas = []
  const body = new T.Object3D()
  const shirts = ['#d19833','#717c9d','#314788','#202c3c','#BBC0C5',
    '#111525','#08335c','#373b43','#273255','#8b929b','#152342','#1e253c']
  function fan(x,y,z) {
    const index = Math.floor(rand()*faceAreas.length)
    const [u,v,du,dv] = faceAreas[index]
    areas.push(u/1672, 1-v/941, du/1672, dv/941)
    const shirt = shirts[Math.floor(rand()*shirts.length)]
    const skin = [0,2,7,9,10,13,16,23].includes(index) ? '#8b543a' : '#d4976c'
    const yaw = Math.atan2(-x, 3.7-z) + (rand()-.5)*.54
    const sn = Math.sin(yaw), cs = Math.cos(yaw)
    const h = 1.16 + (rand()-.5)*.155
    const tall = .91+rand()*.19
    const lean = rand()*.17
    const local = (a,b,c) => [x+a*cs+c*sn, y+b, z+c*cs-a*sn]
    const raised = rand() < .137
    body.position.set(...local(0,h,lean))
    body.rotation.set(-.12+rand()*.16,yaw,(rand()-.5)*.21)
    body.scale.set(.103*tall,.135*tall,.109*tall)
    body.updateMatrix()
    heads.push(body.matrix.clone())
    oval(...local(0,h-.139,lean*.92),.069,.104,.065,skin,'fan',0,yaw)
    oval(...local(0,h-.422,lean*.49),.221*tall,.368,.156,shirt,'fan',lean,yaw)
    for(const s of [-1,1]) {
      const elbow = local(s*.242,h-(raised?.097:.49),.15)
      const hand = raised ? local(s*.32,h+.18+rand()*.1,.21)
        : local(s*(.04+rand()*.11),h-.31+rand()*.13,.29)
      rod(local(s*.149,h-.25,lean),elbow,.071,shirt,'fan')
      rod(elbow,hand,.045,skin,'fan')
      oval(...hand,.048,.068,.052,skin,'fan',-.14,yaw)
    }
  }
  for (let j=0; j<2; j++) {
    const y = .06+j*.355, z = -3.81-j*.84
    box(0,y-.1,z,23.6,.35,.94,navy)
    for(let i=-20;i<=20;i++) fan(i*.555+(j-.5)*.22,y,z+rand()*.1)
    for(const s of [-1,1]) {
      const x = s*(10.55+j*.8)
      box(x,y-.1,7,.94,.35,21,navy)
      for(let i=0;i<31;i++) fan(x+s*rand()*.1,y,i*.56-2.92)
    }
  }
  const geo = new T.SphereGeometry(1,9,6)
  geo.setAttribute('faceArea',new T.InstancedBufferAttribute(new Float32Array(areas),4))
  const material = new T.MeshBasicMaterial({map:audience,color:0xa4a8b8})
  material.onBeforeCompile = shader => {
    crowdMotion(shader)
    shader.vertexShader = 'attribute vec4 faceArea;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = faceArea.xy + position.xy * faceArea.zw;')
  }
  material.customProgramCacheKey = () => 'arena-front-row'
  const mesh = new T.InstancedMesh(geo, material, heads.length)
  heads.forEach((matrix,i) => mesh.setMatrixAt(i,matrix))
  scene.add(mesh)
}

function courtside({box,rod,oval,panel}, led) {
  // Low LED housings hide the lower bodies of the courtside ticket holders.
  box(0,.47,-3.33,21.18,.94,.35,navy)
  for (const side of [-1,1]) {
    panel(led,9,.815,5.47*side,.474,-3.14)
    box(5.47*side,.925,-3.14,9.05,.039,.09,metal)
    box(side*10.14,.48,6.5,.36,.96,19.65,navy)
    for(const z of [2.01,11.07]) panel(led,9,.815,9.93*side,.49,z,-side*Math.PI/2)
    for(let i=-2;i<=2;i++) {
      box(side*5.47+i*1.79,.47,-3.128,.021,.83,.02,navy)
    }
    // Cushioned folding seats on crossed steel supports.
    const x = side * 9.36
    for(let i=0;i<11;i++) {
      const z = i*.639 + .42
      box(x,.456,z,.484,.089,.539,'#1e2b44','pad')
      box(x+side*.254,.75,z,.094,.411,.54,'#1e2b44','pad')
      box(x+side*.202,.87,z,.009,.028,.476,'#ab883c')
      for (const edge of [z-.216,z+.216]) {
        rod([x-.184,.016,edge],[x+.184,.432,edge],.018,metal)
        rod([x+.184,.016,edge],[x-.184,.432,edge],.018,metal)
      }
    }
    // Hydration trolley and coolers at the end of each bench.
    box(x,.39,7.93,.66,.77,1.47,navy,'pad')
    box(x,.805,7.93,.71,.057,1.51,'#b9b9b3')
    for(let j=0;j<2;j++) {
      const z = 7.65+j*.584
      rod([x,.845,z],[x,1.291,z],.227,'#eb4e19','pad')
      rod([x,1.29,z],[x,1.38,z],.233,'#f4f1e8','pad')
      rod([x+.12,.921,z],[x-.277*side,.921,z],.027,'#f7f6df')
    }
    for(let i=0;i<5;i++) {
      const z=6.94-.14*i
      rod([x-side*.55,0,z],[x-side*.55,.223,z],.044,'#8ab8d1')
      rod([x-side*.55,.223,z],[x-side*.55,.253,z],.027,'#ef5e26')
    }
    // Long-lens broadcast cameras, three-legged support and viewfinder.
    {
      const px = side*8.93, pz = -1.04
      const yaw = -side * Math.atan(8.93/4.5)
      const offset = (distance,y) => [px+Math.sin(yaw)*distance,y,pz+Math.cos(yaw)*distance]
      for(let i=0;i<3;i++) {
        rod([px,.81,pz],[px+Math.sin(i*tau/3)*.385,.018,pz+Math.cos(i*tau/3)*.385],.026,metal,'metal')
      }
      box(px,.922,pz,.39,.358,.51,'#181e27','pad',0,yaw)
      box(...offset(-.15,1.18),.28,.19,.095,metal,'metal',0,yaw)
      rod(offset(.18,.948),offset(.52,.948),.14,'#222731','metal')
      rod(offset(.452,.948),offset(.477,.948),.147,'#b2b4b5')
      rod(offset(.52,.948),offset(.532,.948),.118,'#0c1324')
      oval(...offset(.537,.948),.07,.07,.022,'#49627c','lit',0,yaw)
      box(px,1.14,pz,.064,.027,.036,'#ff3c17','light')
    }
  }
}

function rafters(scene,{box,rod,panel}) {
  const halo = paint(256,256,(c,w,h) => {
    const g = c.createRadialGradient(128,128,0,128,128,128)
    g.addColorStop(0,'#e2f7ffb5')
    g.addColorStop(.23,'#86bdff48')
    g.addColorStop(.46,'#649ef41d')
    g.addColorStop(1,'#4985cc00')
    c.fillStyle = g
    c.fillRect(0,0,w,h)
  })
  box(0,17,3,68,.9,56,'#070d18')
  for (let i=-4; i<=4; i++) {
    box(0,15.45,4*i,51,.29,.22,'#212c37')
    box(i*5,15.1,2,.25,.29,42,'#273444')
  }
  for (const x of [-20,-12,-4,4,12,20]) {
    const y = 12.5 + Math.abs(x)*.12
    for(const side of [-1,1]) {
      rod([x+side*1.7,y,-16],[x+side*1.7,16,-16],.067,metal)
    }
    box(x,y,-16.28,4.07,1.28,.35,navy)
    for(let i=-2;i<=2;i++) {
      for(const h of [-.31,.31]) {
        rod([x+i*.82,y+h,-16.11],[x+i*.82,y+h-.27,-15.8],.286,metal)
        rod([x+i*.82,y+h-.27,-15.8],[x+i*.82,y+h-.302,-15.76],.244,'#f7fcff','light')
      }
    }
    panel(halo,10,6.8,x,y,-15.4,0,{transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  }
  // Small camera flashes in the gallery, sparse enough to avoid distracting
  // the player. The same flare texture is shared with the roof luminaires.
  const flashGeometry = new T.BufferGeometry()
  const pos = new T.Float32BufferAttribute([0,0,0],3)
  flashGeometry.setAttribute('position',pos)
  const flash = new T.Points(flashGeometry,new T.PointsMaterial({
    size:1.7, map:halo, transparent:true, depthWrite:false, blending:T.AdditiveBlending
  }))
  flash.frustumCulled = false
  scene.add(flash)
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return t => {
    const phase = t % 5.23
    flash.visible = !still && phase < .17 && t > 1
    if (!flash.visible) return
    const i = Math.floor(t / 5.23)
    const y = 2.7+Math.sin(i*5.18)
    pos.setXYZ(0, Math.cos(i*2.47)*9.7, y, -5.1-(y-.62)*1.62)
    pos.needsUpdate = true
    flash.material.opacity = Math.sin(phase/.17*Math.PI)
  }
}

export function buildStands(scene, rig, led, crowdMotion) {
  const audience = new T.TextureLoader().load(new URL('../art/stands.webp',import.meta.url).href)
  audience.colorSpace = T.SRGBColorSpace
  audience.wrapS = T.MirroredRepeatWrapping
  audience.anisotropy = 4
  const ribbon = ribbonArtwork()
  rig.box(0,-.32,9,26,.56,32,navy)
  rig.box(0,-.19,4,48,.33,30,'#030610')
  grandstand(rig,audience,ribbon)
  frontRows(scene,rig,audience,crowdMotion)
  courtside(rig,led)
  const flash = rafters(scene,rig)
  return time => {
    ribbon.offset.x = time*.024%1
    flash(time)
  }
}
