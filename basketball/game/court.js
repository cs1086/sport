import * as T from 'three'
import { crest, hardwood, lettering, paint } from './timber.js?v=sport12'
import { buildStands, ledArtwork } from './stands.js?v=sport12'

const tau = Math.PI * 2
const ink = '#091326'
const chrome = '#b8c3c9'
const steel = '#536078'
const padding = '#12233e'
const gold = '#f9b543'
const orange = '#ff4805'

// Pack the arena's small solids into instanced draws by shape and finish.
// Only the basket rig and nearby equipment need the expensive shadow pass.
function fixtures(parent, crowdMotion) {
  const batches = new Map()
  const obj = new T.Object3D()
  const axis = new T.Vector3(0,1,0)
  const shapes = {
    box: new T.BoxGeometry(),
    pole: new T.CylinderGeometry(1,1,1,9),
    ball: new T.SphereGeometry(1,10,7),
    crowd: new T.SphereGeometry(1,6,4)
  }
  function stamp(type, color, finish) {
    obj.updateMatrix()
    const key = type + finish
    if (!batches.has(key)) batches.set(key, { type, finish, parts: [] })
    batches.get(key).parts.push([obj.matrix.clone(), new T.Color(color)])
  }
  function box(x,y,z,w,h,d,color,finish='lit',pitch=0,yaw=0) {
    obj.position.set(x,y,z)
    obj.scale.set(w,h,d)
    obj.rotation.set(pitch,yaw,0,'YXZ')
    stamp('box', color, finish)
  }
  function rod(a,b,r,color,finish='lit') {
    const from = new T.Vector3(...a)
    const delta = new T.Vector3(...b).sub(from)
    obj.position.copy(from).addScaledVector(delta, .5)
    obj.scale.set(r,delta.length(),r)
    obj.quaternion.setFromUnitVectors(axis,delta.normalize())
    stamp('pole', color, finish)
  }
  function oval(x,y,z,w,h,d,color,finish='lit',pitch=0,yaw=0) {
    obj.position.set(x,y,z)
    obj.scale.set(w,h,d)
    obj.rotation.set(pitch,yaw,0,'YXZ')
    stamp(finish==='fan' ? 'crowd' : 'ball', color, finish)
  }
  function panel(map,w,h,x,y,z,yaw=0,options={}) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w,h), new T.MeshBasicMaterial({map,...options}))
    mesh.position.set(x,y,z)
    mesh.rotation.y = yaw
    parent.add(mesh)
    return mesh
  }
  function finish() {
    const materials = {
      lit: new T.MeshLambertMaterial(),
      metal: new T.MeshPhongMaterial({specular:0x616568, shininess:32}),
      pad: new T.MeshPhongMaterial({specular:0x21252e, shininess:17}),
      light: new T.MeshBasicMaterial(),
      fan: new T.MeshLambertMaterial({color:0x737a90}),
      net: new T.MeshLambertMaterial({emissive:0x70747c})
    }
    if (crowdMotion) {
      materials.fan.onBeforeCompile = crowdMotion
      materials.fan.customProgramCacheKey = () => 'moving-fans'
    }
    for (const {type,finish,parts} of batches.values()) {
      const mesh = new T.InstancedMesh(shapes[type],materials[finish],parts.length)
      parts.forEach(([matrix,color],i) => {
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      mesh.castShadow = finish==='pad' || finish==='metal'
      mesh.receiveShadow = mesh.castShadow || finish==='lit'
      parent.add(mesh)
    }
  }
  return {box,rod,oval,panel,finish}
}

// Fit an orthographic shadow frustum around the playable volume only, so the
// 2048 map spends its texels on players, rim and stanchion.
function fitShadow(light, min, max) {
  const view = new T.Matrix4().lookAt(light.position, light.target.position, new T.Vector3(0,1,0))
  view.setPosition(light.position).invert()
  const lo = new T.Vector3(Infinity,Infinity,Infinity), hi = lo.clone().negate()
  const corner = new T.Vector3()
  for (let i=0;i<8;i++) {
    corner.set(i&1?max.x:min.x, i&2?max.y:min.y, i&4?max.z:min.z).applyMatrix4(view)
    lo.min(corner)
    hi.max(corner)
  }
  Object.assign(light.shadow.camera,{left:lo.x,right:hi.x,bottom:lo.y,top:hi.y,near:-hi.z-1,far:-lo.z+1})
  light.shadow.camera.updateProjectionMatrix()
}

// Warm broadcast key with a cool back light from the basket end. The camera
// faces the basket, so the back light separates shoulders and hair from the
// maple. A low warm kicker models faces turned toward the sideline.
function lights(scene) {
  const key = new T.DirectionalLight(0xffe4c4, 2.3)
  key.position.set(-5.5,14,12.5)
  key.target.position.set(0,0,6)
  key.castShadow = true
  key.shadow.mapSize.set(2048,2048)
  key.shadow.radius = 3.2
  key.shadow.bias = -.00042
  key.shadow.normalBias = .021
  fitShadow(key, new T.Vector3(-8.2,0,-2.4), new T.Vector3(8.2,4.6,14))
  const rim = new T.DirectionalLight(0xb3cdff, 2.1)
  rim.position.set(4.5,9,-11)
  const kicker = new T.DirectionalLight(0xffcf9e, .62)
  kicker.position.set(10,3.4,8)
  scene.add(key, key.target, rim, kicker, new T.HemisphereLight(0xaebfde,0x6a4628,.62))
  scene.background = new T.Color(0x04070d)
}

// A wheeled, counterweighted pro stanchion. Leave both sides of the glass
// unobstructed to keep the net and rim legible from oblique replay cameras.
function support({box,rod,oval,panel}) {
  box(0,.17,-2.19,1.38,.23,1.96,ink,'metal')
  box(0,.6,-2.19,1.32,.7,1.94,padding,'pad')
  box(0,1.1,-1.31,.91,2.15,.63,padding,'pad',-.137)
  box(0,1.1,-.986,.87,2.1,.03,ink,'pad',-.137)
  for (const side of [-1,1]) {
    const x = side*.539
    for (const z of [-1.6,-2.88]) {
      rod([x-.065,.12,z],[x+.065,.12,z],.12,'#16181e','metal')
      rod([x-.07,.12,z],[x+.07,.12,z],.056,steel)
    }
    box(side*.405,1.1,-.959,.025,2.08,.012,gold,'lit',-.137)
    box(side*.657,.48,-2.17,.026,.048,1.92,gold)
    rod([side*.25,.8,-2.61],[side*.25,3.47,-1.43],.079,chrome,'metal')
    rod([side*.25,.8,-2.61],[side*.25,2.4,-1.91],.108,ink,'metal')
    rod([side*.26,1.04,-1.35],[side*.26,3.56,-1.58],.105,padding,'pad')
    rod([side*.21,3.49,-1.48],[side*.21,3.49,.92],.077,chrome,'metal')
    rod([side*.19,3.36,-.8],[side*.7,3.87,1.046],.034,steel,'metal')
    rod([side*.18,3.47,-.88],[side*.73,3.07,1.046],.031,steel,'metal')
    for (const y of [3.09,3.88]) {
      box(side*.714,y,1.059,.135,.097,.067,steel,'metal')
      oval(side*.714,y,1.158,.024,.024,.014,chrome,'metal')
    }
  }
  box(0,2.65,-1.5,.69,1.4,.38,padding,'pad',-.1)
  box(0,3.39,-.24,.48,.23,2.69,ink,'pad')
  box(0,3.155,.95,.33,.47,.24,steel,'metal')
  const logo = paint(256,512,(c,w,h) => {
    c.fillStyle = ink
    c.fillRect(0,0,w,h)
    crest(c,128,122,93)
    lettering(c,'貓哥',128,285,195,82,'#ffffff')
    lettering(c,'籃球',128,395,195,82,gold)
  })
  panel(logo,.65,1.38,0,1.14,-.95).rotation.x = -.137
}

function backboard({box,rod,panel}) {
  // Transparent tempered glass, edge tape, white target and bolt plates.
  const glass = paint(768,448,(c,w,h) => {
    const sheen = c.createLinearGradient(0,0,w*.8,h)
    sheen.addColorStop(0,'#aff4ff73')
    sheen.addColorStop(.34,'#93b4c62b')
    sheen.addColorStop(.59,'#89b7d44c')
    sheen.addColorStop(.93,'#729cad29')
    sheen.addColorStop(1,'#c6ecf865')
    c.fillStyle = sheen
    c.fillRect(0,0,w,h)
    c.save()
    c.transform(1,0,-.61,1,0,0)
    c.fillStyle = '#eafaff1a'
    for (const x of [230,325,815]) c.fillRect(x,0,x===230?82:11,h)
    c.restore()
    c.lineWidth = 4
    c.strokeStyle = '#9bc7d6'
    c.strokeRect(3,3,w-6,h-6)
    c.lineWidth = 18
    c.strokeStyle = '#e6f3fb'
    c.strokeRect(15,15,w-30,h-30)
    c.strokeRect(259,188,250,183)
  })
  panel(glass,1.89,1.11,0,3.425,1.15,0,{transparent:true,side:T.DoubleSide,depthWrite:false})
  for (const side of [-1,1]) {
    box(side*.956,3.426,1.123,.038,1.15,.064,chrome,'metal')
    box(side*.962,3.035,1.127,.056,.4,.092,padding,'pad')
    box(side*.177,4.06,1.025,.032,.24,.032,chrome,'metal')
  }
  box(0,3.997,1.124,1.95,.033,.064,chrome,'metal')
  box(0,2.871,1.13,1.99,.101,.133,ink,'pad')
  box(0,2.892,1.2,1.95,.011,.008,gold,'light')

  // Spring housing, bracing, hooks and high-visibility powder coat.
  box(0,3.002,1.19,.195,.157,.084,'#e4420e','metal')
  box(0,3.027,1.281,.202,.045,.155,orange,'metal')
  for (const s of [-1,1]) {
    rod([s*.066,2.945,1.227],[s*.148,3.04,1.389],.012,orange,'metal')
    rod([s*.073,2.984,1.206],[s*.073,2.984,1.251],.011,chrome)
  }
}

function clockDisplay({panel,box}) {
  box(0,4.307,1.041,.805,.513,.125,ink,'pad')
  const face = paint(256,156,()=>{})
  face.generateMipmaps = false
  face.minFilter = T.LinearFilter
  panel(face,.752,.463,0,4.31,1.106)
  const c = face.image.getContext('2d')
  const digits = ['1111110','0110000','1101101','1111001','0110011',
    '1011011','1011111','1110000','1111111','1111011']
  let last = ''
  return seconds => {
    const value = Number.isFinite(seconds) ? String(Math.max(0,Math.ceil(seconds))).padStart(2,'0') : '--'
    if (last===value) return
    last = value
    c.fillStyle = '#06080e'
    c.fillRect(0,0,256,156)
    for (let i=0;i<2;i++) {
      const bits = digits[value[i]] || '0000001'
      const x = 42 + i*97
      const segments = [[10,10,54,14],[62,21,14,48],[62,87,14,48],
        [10,132,54,14],[0,87,14,48],[0,21,14,48],[10,71,54,14]]
      segments.forEach(([a,b,w,h],j) => {
        c.fillStyle = bits[j]==='1' ? '#ff5026' : '#2a1618'
        c.shadowColor = '#ff2b08'
        c.shadowBlur = bits[j]==='1' ? 10 : 0
        c.fillRect(x+a,b,w,h)
      })
    }
    c.shadowBlur = 0
    face.needsUpdate = true
  }
}

function basket(scene, rig) {
  support(rig)
  backboard(rig)
  const updateClock = clockDisplay(rig)
  const ring = new T.Mesh(new T.TorusGeometry(.243,.0195,12,64),
    new T.MeshPhongMaterial({color:orange,emissive:0x9f1a02,specular:0x693527,shininess:26}))
  ring.position.set(0,3.05,1.575)
  ring.rotation.x = Math.PI/2
  ring.castShadow = true
  scene.add(ring)

  const net = new T.Group()
  net.position.set(0,3.038,1.575)
  scene.add(net)
  const cords = fixtures(net)
  const point = (a,r,y) => [Math.sin(a)*r,y,Math.cos(a)*r]
  const widths = [.234,.223,.187,.158,.138,.137,.148]
  const heights = [.0,-.057,-.139,-.234,-.322,-.393,-.448]
  for (let level=0; level<widths.length-1; level++) {
    for (let i=0; i<12; i++) {
      const a = (i + level%2*.5) * tau/12
      const start = point(a,widths[level],heights[level])
      if (!level) cords.rod(start,point(a,.242,.019),.009,orange,'lit')
      for (const dir of [-1,1]) {
        const end = point(a+dir*tau/24,widths[level+1],heights[level+1])
        cords.rod(start,end,.0074,'#ffffff','net')
      }
    }
  }
  cords.finish()
  let previousMade = false, start = -Infinity
  return (time, ball, clock) => {
    updateClock(clock)
    const made = ball?.kind === 'made'
    if (made && !previousMade) start = time
    previousMade = made
    const t = time-start
    const pull = t>=0 && t<1.35 ? Math.exp(-4*t)*Math.sin(14*t) : 0
    const flex = ball?.dunk ? .12*pull : 0
    ring.rotation.x = Math.PI/2 + flex
    ring.position.y = 3.05-.243*flex
    net.position.y = ring.position.y-.012
    net.scale.y = 1+.52*pull
    net.rotation.x = flex+.095*pull
    net.rotation.z = -.12*pull
  }
}

export function createCourt(scene, reflection) {
  lights(scene)
  // Move the 3D audience in small independent groups and lift the lower rows
  // on a basket. Shared uniforms avoid rewriting per-seat matrices each frame.
  const crowdTime = { value: 0 }, cheer = { value: 0 }
  const crowdMotion = shader => {
    shader.uniforms.crowdTime = crowdTime
    shader.uniforms.cheer = cheer
    const project = T.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', `
      mvPosition = instanceMatrix * mvPosition;
      float phase = dot(instanceMatrix[3].xz, vec2(1.48,1.75));
      float move = smoothstep(.47, 1.25, mvPosition.y);
      mvPosition.y += move * (.023*sin(crowdTime*2.1 + phase) +
        cheer * (.127 + .08 * cos(phase + crowdTime*4.8)));
      mvPosition.x += move * .021 * cos(phase + crowdTime*1.7);
    `)
    shader.vertexShader = 'uniform float crowdTime, cheer;\n' +
      shader.vertexShader.replace('#include <project_vertex>', project)
  }
  const rig = fixtures(scene, crowdMotion)
  const led = ledArtwork()
  hardwood(scene, led, reflection)
  const hoop = basket(scene, rig)
  const crowd = buildStands(scene,rig,led,crowdMotion)
  rig.finish()
  let reaction = -Infinity, made = false
  return (time, ball, clock) => {
    hoop(time, ball, clock)
    if (!made && ball?.kind==='made') reaction = time
    made = ball?.kind==='made'
    crowdTime.value = time
    const elapsed = time-reaction
    cheer.value = elapsed>0 && elapsed<1.48 ? Math.sin(Math.PI*elapsed/1.48) : 0
    crowd(time, ball)
  }
}
