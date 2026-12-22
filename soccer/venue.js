import * as T from 'three'
import { FIELD } from './sim.js'

const X = FIELD.width/2, Z = FIELD.depth/2, G = FIELD.goalWidth/2, H = FIELD.goalHeight
const navy = '#11253c', ink = '#0b1c31', white = '#f6ffff', yellow = '#ffdc4c'
const uniforms = ['#00c489','#ff5d30']
// Late-afternoon light: a low warm sun from the west, a cool sky fill and a
// pale gold back light from the far stand that rims players against grass.
const sunFrom = new T.Vector3(-17,13.5,7)
const sky = { top:'#4a7fcb', east:'#f2c3ae', west:'#ffd193', ground:'#c9a98a' }
function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed/4294967296
  }
}
function artwork(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'),width,height)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d'), fade = c.createRadialGradient(32,32,0,32,32,32)
  fade.addColorStop(0,'#ffffffff')
  fade.addColorStop(.22,'#ffffff88')
  fade.addColorStop(1,'#ffffff00')
  c.fillStyle = fade
  c.fillRect(0,0,64,64)
  return new T.CanvasTexture(canvas)
}

// A gradient dome follows the view direction, so the horizon stays put as the
// broadcast camera pans. Warm to the west, a soft rose band to the east.
function heaven(sun) {
  return new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    uniforms:{
      top:{value:new T.Color(sky.top)}, east:{value:new T.Color(sky.east)},
      west:{value:new T.Color(sky.west)}, ground:{value:new T.Color(sky.ground)}, sun:{value:sun}
    },
    vertexShader:`varying vec3 vDir;
      void main(){
        vDir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`uniform vec3 top,east,west,ground,sun;varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        float toward=dot(normalize(d.xz+1e-4),normalize(sun.xz))*.5+.5;
        vec3 horizon=mix(east,west,smoothstep(.15,.95,toward));
        vec3 color=mix(horizon,top,smoothstep(-.02,.58,d.y));
        color=mix(color,ground,smoothstep(0.,-.14,d.y));
        color+=west*pow(max(dot(d,sun),0.),6.)*.35;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Layered ridges give the stadium its name; fog fades the far layers.
function ridges(scene) {
  const position = [], color = [], shade = new T.Color(), lit = new T.Color()
  const layers = [[132,'#5b7a86',44,1.1],[112,'#46705e',34,1.7],[94,'#355a43',24,2.6]]
  layers.forEach(([r,base,peak,freq],k) => {
    const n = 180, from = -Math.PI*1.16, span = Math.PI*1.32
    const top = a => peak*(.48+.26*Math.sin(a*freq*3.1+k)+.16*Math.sin(a*freq*7.3+2*k)+.07*Math.sin(a*freq*19+5*k))
    shade.set(base)
    lit.set(base).lerp(new T.Color('#e8c79a'),.22)
    for (let i=0;i<n;i++) {
      const a = from+span*i/n, b = from+span*(i+1)/n
      const p = (t,y) => [r*Math.cos(t),y,r*Math.sin(t)]
      const quad = [p(a,-4),p(b,-4),p(b,top(b)),p(a,-4),p(b,top(b)),p(a,top(a))]
      quad.forEach(([x,y,z]) => {
        position.push(x,y,z)
        const c = y>0 ? lit : shade
        color.push(c.r,c.g,c.b)
      })
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
  scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true})))
  const land = new T.Mesh(new T.CircleGeometry(170,48),new T.MeshLambertMaterial({color:'#566b3d'}))
  land.rotation.x = -Math.PI/2
  land.position.y = -.06
  scene.add(land)
}

// One world-space texture keeps the markings and mowing bands stable at a
// distance. It now runs under the stands and the open south side.
const W = 48, D = 36, south = 20
function pitch(c,w,h) {
  const rand = rng(9034)
  c.setTransform(w/W,0,0,h/D,w/2,h*(D-south)/D)
  for (let i=-10;i<10;i++) {
    c.fillStyle=i%2 ? '#5aa64b' : '#4b9743'
    c.fillRect(i*2.5,-16,2.52,D)
  }
  // Fine cross-mowing reads as a subtle checkerboard up close.
  for (let j=-6;j<8;j++) if (j%2) {
    c.fillStyle='#fff8d50b'
    c.fillRect(-24,j*2.5,48,2.5)
  }
  for (let i=0;i<14000;i++) {
    c.fillStyle = rand() < .5 ? '#d2d77a14' : '#11331c0e'
    c.fillRect(rand()*W-W/2,rand()*D-16,.014+rand()*.04,.25+rand()*1.1)
  }
  // Worn six-yard boxes, primarily along the goalkeeper's lateral route.
  for (const sign of [-1,1]) {
    c.save()
    c.translate(sign*14.25,0)
    c.scale(1,2.5)
    const wear = c.createRadialGradient(0,0,0,0,0,1.4)
    wear.addColorStop(0,'#c9ad6c96')
    wear.addColorStop(1,'#c8be6c00')
    c.fillStyle=wear
    c.fillRect(-2,-2,4,4)
    c.restore()
  }
  // Grass between the touchlines and the boards is cut longer and darker.
  c.fillStyle='#0f2a1a2a'
  c.beginPath()
  c.rect(-24,-16,48,D)
  c.rect(-X-1.6,-Z-1.6,X*2+3.2,Z*2+3.2)
  c.fill('evenodd')
  c.lineWidth=.12
  c.strokeStyle=c.fillStyle='#f8fbea'
  const arc=(x,z,r,a=0,b=2*Math.PI,fill=false)=>{
    c.beginPath()
    c.arc(x,z,r,a,b)
    if (fill) c.fill()
    else c.stroke()
  }
  c.strokeRect(-X,-Z,X*2,Z*2)
  c.fillRect(-.06,-Z,.12,Z*2)
  arc(0,0,3)
  arc(0,0,.15,0,2*Math.PI,true)
  for (const sign of [-1,1]) {
    c.save()
    c.scale(sign,1)
    c.strokeRect(-X,-5.95,5.5,11.9)
    c.strokeRect(-X,-3.78,1.95,7.56)
    arc(-X+4.2,0,.14,0,2*Math.PI,true)
    const theta = Math.acos(1.3/2.5)
    arc(-X+4.2,0,2.5,-theta,theta)
    arc(-X,-Z,.64,0,Math.PI/2)
    arc(-X,Z,.64,-Math.PI/2,0)
    c.restore()
  }
  // Soft occlusion where the boards meet the grass.
  const edge=(x,z,w,d,from,to)=>{
    const fade=c.createLinearGradient(...from,...to)
    fade.addColorStop(0,'#06150c55')
    fade.addColorStop(1,'#06150c00')
    c.fillStyle=fade
    c.fillRect(x,z,w,d)
  }
  edge(-24,-11.6,48,1.4,[0,-11.6],[0,-10.2])
  for (const s of [-1,1]) edge(s>0?17.4:-18.9,-12,1.5,26,[s*18.9,0],[s*17.4,0])
  const image=c.getImageData(0,0,w,h), data=image.data
  for (let i=0; i<data.length; i+=4) {
    const shade = (rand()+rand()-1)*22
    data[i]+=shade; data[i+1]+=shade; data[i+2]+=shade*.8
  }
  c.putImageData(image,0,0)
}

// Close up the lawn gets blade-scale value noise; it fades out with the
// pixel footprint so the distant pitch never shimmers.
function grass(map) {
  const material = new T.MeshLambertMaterial({map})
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 vLawn;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvLawn=(modelMatrix*vec4(transformed,1.)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 vLawn;
        float lawnHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float lawnNoise(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(lawnHash(i),lawnHash(i+vec2(1,0)),f.x),mix(lawnHash(i+vec2(0,1)),lawnHash(i+vec2(1,1)),f.x),f.y);
        }`)
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 lawnStep=fwidth(vLawn);
        float lawnFade=1.-smoothstep(.015,.07,max(lawnStep.x,lawnStep.y));
        float blades=lawnNoise(vLawn*vec2(38.,11.))*.55+lawnNoise(vLawn*vec2(13.,57.))*.45;
        float clumps=lawnNoise(vLawn*1.4+7.);
        diffuseColor.rgb*=mix(1.,.84+.3*blades,lawnFade)*(.95+.1*clumps);`)
  }
  return material
}

function advertising(c,w,h) {
  const panels = [
    [ink,white,'MAO GE   FC'], [uniforms[0],ink,'FOR THE GAME'],
    [yellow,ink,'MAO GE SPORTS'], [navy,white,'GREEN RIDGE'],
    [uniforms[1],white,'PLAY  TO  WIN'], [ink,white,'MAO GE   FC']
  ]
  const panel=w/panels.length
  c.font='italic 900 36px Arial, sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  panels.forEach(([bg,fg,label],i)=>{
    const x=i*panel
    c.fillStyle=bg
    c.fillRect(x,0,panel+1,h)
    c.fillStyle=fg
    c.fillText(label,x+panel/2,h/2+2,panel*.81)
    for (let n=0;n<3;n++) {
      c.save()
      c.translate(x+18+n*7,h*.25)
      c.transform(1,0,-.3,1,0,0)
      c.fillRect(0,0,3,h*.5)
      c.restore()
    }
  })
  c.fillStyle='#0509192e'
  for (let y=0;y<h;y+=3) c.fillRect(0,y,w,1)
}

// Static fixtures share geometry and materials. Building the stands should
// not add a draw call per seat or a shadow pass for thousands of them.
function fixtures(scene) {
  const obj = new T.Object3D(), axis = new T.Vector3(0,1,0)
  const shapes = { box:new T.BoxGeometry(), post:new T.CylinderGeometry(1,1,1,12) }
  const batches = new Map()
  function stamp(shape,color,mode='plain') {
    obj.updateMatrix()
    const key=shape+mode
    if (!batches.has(key)) batches.set(key,{shape,mode,items:[]})
    batches.get(key).items.push([obj.matrix.clone(),new T.Color(color)])
  }
  function box(x,y,z,w,h,d,color,yaw=0,mode='plain') {
    obj.position.set(x,y,z)
    obj.scale.set(w,h,d)
    obj.rotation.set(0,yaw,0)
    stamp('box',color,mode)
  }
  function pole(a,b,r,color,mode='plain') {
    const from=new T.Vector3(...a), v=new T.Vector3(...b).sub(from)
    obj.position.copy(from).addScaledVector(v,.5)
    obj.scale.set(r,v.length(),r)
    obj.quaternion.setFromUnitVectors(axis,v.normalize())
    stamp('post',color,mode)
  }
  function finish() {
    const mats = {
      plain:new T.MeshLambertMaterial(),
      frame:new T.MeshStandardMaterial({roughness:.32,metalness:.05}),
      glow:new T.MeshBasicMaterial({toneMapped:false})
    }
    for (const {shape,mode,items} of batches.values()) {
      const mesh=new T.InstancedMesh(shapes[shape],mats[mode],items.length)
      items.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      mesh.instanceColor.needsUpdate=true
      mesh.instanceMatrix.needsUpdate=true
      mesh.castShadow=mesh.receiveShadow=mode==='frame'
      scene.add(mesh)
    }
  }
  return {box,pole,finish}
}

function goal(scene, fixtures, sign) {
  const {pole} = fixtures, x = X * sign
  for (const z of [-G,G]) {
    pole([x,0,z],[x,H,z],.069,white,'frame')
    pole([x,0,z],[x+1.5*sign,0,z],.05,white,'frame')
    pole([x+1.5*sign,0,z],[x+.9*sign,H,z],.037,white,'frame')
    pole([x,H,z],[x+.9*sign,H,z],.037,white,'frame')
  }
  pole([x,H,-G],[x,H,G],.073,white,'frame')
  pole([x+.9*sign,H,-G],[x+.9*sign,H,G],.028,white,'frame')
  pole([x+1.5*sign,0,-G],[x+1.5*sign,0,G],.05,white,'frame')
  // The back net yields at the point where the ball strikes it.
  const vertices = []
  function segment(a,b) {
    vertices.push(...a,...b)
  }
  function grid(cols,rows,point) {
    for (let i=0; i<=cols; i++) for (let j=0; j<=rows; j++) {
      const p=point(i/cols,j/rows)
      if (i<cols) segment(p,point((i+1)/cols,j/rows))
      if (j<rows) segment(p,point(i/cols,(j+1)/rows))
    }
  }
  grid(36,14,(u,v)=>[x+sign*(1.5-.6*v),H*v,(u*2-1)*G])
  const backEnd=vertices.length
  grid(36,6,(u,v)=>[x+sign*v*.9,H-.04*Math.sin(v*Math.PI),(u*2-1)*G])
  for (const z of [-G,G]) grid(8,14,(u,v)=>[x+sign*u*(1.5-.6*v),H*v,z])
  const net = new T.BufferGeometry()
  const position = new T.Float32BufferAttribute(vertices,3)
  net.setAttribute('position',position)
  scene.add(new T.LineSegments(net,new T.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.58,depthWrite:false})))
  let waving=false
  return g=>{
    const active=g?.phase==='point' && Math.sign(g.ball.x)===sign
    if (!active && !waving) return
    waving=active
    const t=active?2-g.timer:0, amp=Math.sin(15*t)*Math.exp(-3*t)*.9
    for (let k=0;k<backEnd;k+=3) {
      const dy=vertices[k+1] - .88, dz=vertices[k+2]-g.ball.z
      position.array[k]=vertices[k]+sign*amp*Math.exp(-dy*dy-dz*dz)
    }
    position.needsUpdate=true
  }
}

function grounds(scene, fixtures, fans, lamps) {
  const {box,pole} = fixtures
  const rand=rng(721), ads=artwork(3072,76,advertising)
  const hair=['#1b1410','#2c1d14','#4a2f1f','#111018','#6d4a2b','#b88a52']
  const skins=['#bb7249','#915b43','#e7b485','#f8d2a1','#d49a6a']
  const shirts=[white,'#123462','#47b5ff','#e5c63f','#502c4f','#8996c2','#1d2433']
  const pick=list=>list[Math.floor(rand()*list.length)]
  function face(x,z,w,yaw,y=.49) {
    const plane = new T.Mesh(new T.PlaneGeometry(w,.89),new T.MeshBasicMaterial({map:ads,toneMapped:false,color:'#e6e6e6'}))
    plane.position.set(x+.06*Math.sin(yaw),y,z+.06*Math.cos(yaw))
    plane.rotation.y=yaw
    scene.add(plane)
  }
  function board(x,z,w,yaw) {
    box(x,.48,z,w,1,.11,ink,yaw)
    box(x,1.01,z,w,.045,.135,'#d2dee5',yaw)
    face(x,z,w,yaw)
    // Broadcast camera is on the open south side, with three occupied stands.
    for (let row=0;row<11;row++) {
      const r=1.2+row*.75, y=1.25+row*.44
      const xx=x-r*Math.sin(yaw), zz=z-r*Math.cos(yaw)
      box(xx,y-.34,zz,w,.65,.82,row%2?'#3d4f5c':'#586a7a',yaw)
      for (let j=0;j<Math.floor(w/.54);j++) {
        const offset=-w*.5+.3+j*.54
        const px=xx+offset*Math.cos(yaw), pz=zz-offset*Math.sin(yaw)
        if (j%17<=1) {
          box(px,y,pz,.54,.06,.77,'#dda847',yaw)
          continue
        }
        const primary=uniforms[Number(px>0)]
        box(px,y+.15,pz,.47,.32,.45,'#1f3858',yaw)
        if(rand()<.09) continue
        const kit=rand()<.45 ? primary : pick(shirts)
        fans.add(px,y+.31+rand()*.06,pz,kit,pick(skins),rand()<.18?primary:pick(hair),.94+rand()*.12)
      }
    }
    const at = (t,r,h) => [x+t*Math.cos(yaw)-r*Math.sin(yaw),h,z-t*Math.sin(yaw)-r*Math.cos(yaw)]
    box(...at(0,9,3.5),w,7,.42,navy,yaw)
    box(...at(0,6.1,8.4),w+.5,.3,6.6,'#6f8299',yaw)
    box(...at(0,2.78,8.4),w+.6,.55,.16,white,yaw)
    box(...at(0,2.68,8.28),w+.6,.12,.1,uniforms[Number(x>0)],yaw,'glow')
    for (let t=-w/2+.4;t<=w/2;t+=3.5) {
      pole(at(t,8.9,5),at(t,8.9,9.2),.11,ink)
      pole(at(t,8.9,9.2),at(t,2.85,8.4),.09,ink)
      pole(at(t,8.9,6.3),at(t,4.7,8.4),.07,ink)
      for(let j=0;j<4;j++) {
        box(...at(t+j*.27,2.8,7.96),.19,.19,.07,'#fff3dc',yaw,'glow')
      }
      lamps.push([...at(t+.4,2.95,7.9),.55])
    }
  }
  // Rounded return sections link the west and east bleachers to the main tier.
  function corner(s) {
    const centerX = 18.8*s
    for (let row=0;row<11;row++) {
      const r=1.2+row*.75, y=1.25+row*.44
      const count=Math.ceil(r*Math.PI/.98)
      for (let n=0;n<count;n++) {
        const theta=(n+.5)/count*Math.PI*.5, yaw=-s*theta
        const px=centerX+s*r*Math.sin(theta), pz=-11.45-r*Math.cos(theta)
        box(px,y-.34,pz,.67,.66,.88,'#304050',yaw)
        box(px,y+.15,pz,.46,.32,.46,navy,yaw)
        if(rand()<.09) continue
        const color=rand()<.6 ? uniforms[Number(s>0)] : rand()<.6 ? white : '#416598'
        fans.add(px,y+.32+rand()*.06,pz,color,pick(skins),pick(hair),.94+rand()*.12)
      }
    }
    for(let n=0;n<14;n++) {
      const theta=(n+.5)/14*Math.PI*.5, yaw=-s*theta
      box(centerX+s*9*Math.sin(theta),3.5,-11.45-9*Math.cos(theta),1.16,7,.44,navy,yaw)
    }
    // Close the concourse below the seating so a steep overhead camera never
    // sees through the stadium to the sky below.
    box(centerX+5*s,-.25,-16.45,10,.22,10,ink)
  }
  board(0,-11.45,37.6,0)
  // Low boards on the open camera side: short enough never to cover play.
  box(0,.45,Z+3.3,31,.9,.1,ink)
  face(0,Z+3.3,31,Math.PI,.45)
  face(0,Z+3.3,31,0,.45)
  for (const s of [-1,1]) {
    board(18.8*s,-.4,21.95,-s*Math.PI/2)
    corner(s)
    for (const d of [-1,1]) {
      const x=s*(X+.10), z=d*(Z+.10)
      pole([x,0,z],[x,1.43,z],.025,white,'frame')
      box(x+.24*s,1.24,z,.48,.35,.025,yellow,-.28)
      box(x+.24*s,1.11,z,.48,.09,.031,uniforms[1],-.28)
    }
    // Floodlight towers above the corners, already lit for the evening.
    const x=17*s
    pole([x,0,-16.7],[x,13,-16.7],.17,'#38485a')
    box(x,12.6,-16.5,4,1.65,.23,ink)
    for(let a=0;a<10;a++) for(let b=0;b<4;b++) {
      box(x+(a-4.5)*.385,12.6+(b-1.5)*.38,-16.33,.27,.27,.13,'#fff6e2',0,'glow')
    }
    lamps.push([x,12.6,-16.1,4.2])
  }
}

// Additive halos around the lamps; one draw with per-point size.
function halos(scene, lamps, map) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(lamps.flatMap(([x,y,z])=>[x,y,z]),3))
  geometry.setAttribute('size',new T.Float32BufferAttribute(lamps.map(l=>l[3]),1))
  const material = new T.ShaderMaterial({
    uniforms:{map:{value:map},color:{value:new T.Color('#ffd9a0')},scale:{value:1}},
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`attribute float size;uniform float scale;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=size*scale/-mv.z;
      }`,
    fragmentShader:`uniform sampler2D map;uniform vec3 color;
      void main(){gl_FragColor=vec4(color*texture2D(map,gl_PointCoord).a*.6,1.);}`
  })
  const points = new T.Points(geometry,material), size = new T.Vector2()
  points.frustumCulled = false
  points.onBeforeRender = (renderer,scene,camera) => {
    material.uniforms.scale.value = renderer.getDrawingBufferSize(size).y*.5*camera.projectionMatrix.elements[5]
  }
  scene.add(points)
}

// Image-based light for athletes and the ball: the same sky over a grass
// floor, pre-filtered once at load.
function environment(scene, renderer, sun) {
  const room = new T.Scene()
  const dome = new T.Mesh(new T.SphereGeometry(40,32,16),heaven(sun))
  const floor = new T.Mesh(new T.CircleGeometry(30,32),new T.MeshBasicMaterial({color:'#3f6b34'}))
  floor.rotation.x = -Math.PI/2
  floor.position.y = -1.6
  room.add(dome,floor)
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room,.02,.1,100).texture
  scene.environmentIntensity = .55
  pmrem.dispose()
  dome.geometry.dispose()
  dome.material.dispose()
  floor.geometry.dispose()
  floor.material.dispose()
}

export function buildVenue(scene,renderer,{crowd,mobile}={}) {
  const sun=new T.DirectionalLight('#ffd7a1',3.3)
  sun.position.copy(sunFrom).normalize().multiplyScalar(34)
  const toward=sun.position.clone().normalize()
  scene.background=new T.Color(sky.east)
  scene.fog=new T.Fog('#e9c9a9',46,150)
  sun.castShadow=true
  sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048)
  Object.assign(sun.shadow.camera,{left:-20,right:20,top:15,bottom:-15,near:4,far:70})
  sun.shadow.bias=-.0004
  sun.shadow.normalBias=.022
  sun.shadow.radius=3
  const rim=new T.DirectionalLight('#ffe7c7',1.5)
  rim.position.set(6,10,-18)
  scene.add(sun,rim,new T.HemisphereLight('#aecbff','#5f7340',.95))
  const dome=new T.Mesh(new T.SphereGeometry(140,40,20),heaven(toward))
  dome.renderOrder=-1
  dome.frustumCulled=false
  scene.add(dome)
  ridges(scene)
  environment(scene,renderer,toward)
  const surface=artwork(2048,1536,pitch)
  surface.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
  const lawn = new T.Mesh(new T.PlaneGeometry(W,D),grass(surface))
  lawn.rotation.x=-Math.PI/2
  lawn.position.z=south-D/2
  lawn.receiveShadow=true
  scene.add(lawn)
  const batch=fixtures(scene), lamps=[]
  const fans=crowd(scene,{banner:'scarf',tint:'#cdc3b8',size:[.7,1.2],saturation:.85})
  grounds(scene,batch,fans,lamps)
  const nets=[goal(scene,batch,-1),goal(scene,batch,1)]
  batch.finish()
  const cheer=fans.finish()
  halos(scene,lamps,glowTexture())
  return {
    exposure:1,
    rim:'#ffd9a8',
    shade:'#0a1a0e',
    contact:.5,
    update(t,g,dt){
      for (const net of nets) net(g)
      // Supporters rise as an attack nears goal and erupt after a score.
      const threat=g?.phase==='play'?Math.max(0,Math.min(1,(Math.abs(g.ball.x)-8)/6))*.4:0
      cheer.update(t,g?.phase==='point'||g?.phase==='over'?1:.05+threat,dt)
    }
  }
}
