import * as T from 'three'
import { FIELD } from './sim.js'

const X = FIELD.width/2, Z = FIELD.depth/2, G = FIELD.goalWidth/2, H = FIELD.goalHeight
const navy = '#11253c', ink = '#0b1c31', white = '#f6ffff', yellow = '#ffdc4c'
const uniforms = ['#00c489','#ff5d30']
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

// One world-space texture keeps the markings and mowing bands stable at a distance.
function pitch(c,w,h) {
  const rand = rng(9034)
  c.setTransform(w/44,0,0,h/28,w/2,h/2)
  c.fillStyle='#11685b'
  c.fillRect(-22,-14,44,28)
  for (let i=-8;i<8;i++) {
    c.fillStyle=i%2 ? '#539f48' : '#449340'
    c.fillRect(i*2.5,-11,2.52,22)
  }
  for (let i=0;i<6700;i++) {
    c.fillStyle = rand() < .5 ? '#bacc7012' : '#1434230a'
    c.fillRect(rand()*39-19.5,rand()*21-10.5,.014+rand()*.045,.3+rand()*1.2)
  }
  // Worn six-yard boxes, primarily along the goalkeeper's lateral route.
  for (const sign of [-1,1]) {
    c.save()
    c.translate(sign*14.25,0)
    c.scale(1,2.5)
    const wear = c.createRadialGradient(0,0,0,0,0,1.4)
    wear.addColorStop(0,'#ccad69a4')
    wear.addColorStop(1,'#c8be6c00')
    c.fillStyle=wear
    c.fillRect(-2,-2,4,4)
    c.restore()
  }
  c.lineWidth=.115
  c.strokeStyle=c.fillStyle='#f7ffdf'
  const arc=(x,z,r,a=0,b=2*Math.PI,fill=false)=>{
    c.beginPath()
    c.arc(x,z,r,a,b)
    if (fill) c.fill()
    else c.stroke()
  }
  c.strokeRect(-X,-Z,X*2,Z*2)
  c.fillRect(-.057,-Z,.114,Z*2)
  arc(0,0,3)
  arc(0,0,.145,0,2*Math.PI,true)
  for (const sign of [-1,1]) {
    c.save()
    c.scale(sign,1)
    c.strokeRect(-X,-5.95,5.5,11.9)
    c.strokeRect(-X,-3.78,1.95,7.56)
    arc(-X+4.2,0,.138,0,2*Math.PI,true)
    const theta = Math.acos(1.3/2.5)
    arc(-X+4.2,0,2.5,-theta,theta)
    arc(-X,-Z,.64,0,Math.PI/2)
    arc(-X,Z,.64,-Math.PI/2,0)
    c.restore()
  }
  c.fillStyle = '#082e3e27'
  c.beginPath()
  c.moveTo(-22,-14)
  c.lineTo(22,-14)
  c.lineTo(22,4)
  c.lineTo(13,-6.7)
  c.lineTo(-22,-10.2)
  c.fill()
  // The roof edge and support beams fall across the opposite touchline.
  c.transform(1,.10,.73,1,0,0)
  c.fillStyle='#082e3e1d'
  c.fillRect(-17,-8,38,.17)
  for(let i=-3;i<=5;i++) c.fillRect(i*4,-10,.12,2.2)
  const image=c.getImageData(0,0,w,h), data=image.data
  for (let i=0; i<data.length; i+=4) {
    const shade = (rand()+rand()-1)*29
    data[i]+=shade; data[i+1]+=shade; data[i+2]+=shade*.8
  }
  c.putImageData(image,0,0)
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
  c.fillStyle='#0509193a'
  for (let y=0;y<h;y+=3) c.fillRect(0,y,w,1)
}

// Static fixtures share geometry and materials. Building the crowd should not
// add a draw call per spectator or a shadow pass for thousands of seats.
function fixtures(scene) {
  const obj = new T.Object3D(), axis = new T.Vector3(0,1,0)
  const shapes = {
    box:new T.BoxGeometry(), post:new T.CylinderGeometry(1,1,1,9),
    torso:new T.CylinderGeometry(.85,1,1,5), head:new T.SphereGeometry(1,6,4)
  }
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
  function fan(x,y,z,kit,skin,hat,side) {
    obj.rotation.set(0,side*Math.PI*.5,0)
    obj.position.set(x,y+.21,z)
    obj.scale.set(.24,.46,.166)
    stamp('torso',kit)
    obj.position.y=y+.54
    obj.scale.set(.128,.15,.13)
    stamp('head',skin)
    obj.position.y+=.096
    obj.scale.set(.145,.093,.147)
    stamp('head',hat)
  }
  function finish() {
    const mats = {
      plain:new T.MeshLambertMaterial(),
      frame:new T.MeshPhongMaterial({shininess:45}),
      glow:new T.MeshBasicMaterial()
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
  return {box,pole,fan,finish}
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
  scene.add(new T.LineSegments(net,new T.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.64,depthWrite:false})))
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

function grounds(scene, fixtures) {
  const {box,pole,fan} = fixtures
  const rand=rng(721), ads=artwork(3072,76,advertising)
  function board(x,z,w,yaw,side) {
    box(x,.48,z,w,1,.11,ink,yaw)
    box(x,1.01,z,w,.045,.135,'#d2dee5',yaw)
    const plane = new T.Mesh(new T.PlaneGeometry(w,.89),new T.MeshBasicMaterial({map:ads}))
    plane.position.set(x+.06*Math.sin(yaw),.49,z+.06*Math.cos(yaw))
    plane.rotation.y=yaw
    scene.add(plane)
    // Broadcast camera is on the open south side, with three occupied stands.
    for (let row=0;row<11;row++) {
      const r=1.2+row*.75, y=1.25+row*.44
      const xx=x-r*Math.sin(yaw), zz=z-r*Math.cos(yaw)
      box(xx,y-.34,zz,w,.65,.82,row%2?'#455966':'#627485',yaw)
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
        const kit=rand()<.41 ? primary : [white,'#123462','#47b5ff','#e5c63f','#502c4f','#8996c2'][Math.floor(rand()*6)]
        const skin=['#bb7249','#915b43','#e7b485','#f8d2a1'][Math.floor(rand()*4)]
        fan(px,y+.33+rand()*.11,pz,kit,skin,rand()<.21?primary:ink,side)
      }
    }
    const at = (t,r,h) => [x+t*Math.cos(yaw)-r*Math.sin(yaw),h,z-t*Math.sin(yaw)-r*Math.cos(yaw)]
    box(...at(0,9,3.5),w,7,.42,navy,yaw)
    box(...at(0,6.1,8.4),w+.5,.3,6.6,'#778ba4',yaw)
    box(...at(0,2.78,8.4),w+.6,.55,.16,white,yaw)
    box(...at(0,2.68,8.28),w+.6,.12,.1,uniforms[Number(x>0)],yaw,'glow')
    for (let t=-w/2+.4;t<=w/2;t+=3.5) {
      pole(at(t,8.9,5),at(t,8.9,9.2),.11,ink)
      pole(at(t,8.9,9.2),at(t,2.85,8.4),.09,ink)
      pole(at(t,8.9,6.3),at(t,4.7,8.4),.07,ink)
      for(let j=0;j<4;j++) box(...at(t+j*.27,2.8,7.96),.19,.19,.07,white,yaw,'glow')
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
        box(px,y-.34,pz,.67,.66,.88,'#344456',yaw)
        box(px,y+.15,pz,.46,.32,.46,navy,yaw)
        if(rand()<.09) continue
        const color=rand()<.6 ? uniforms[Number(s>0)] : rand()<.6 ? white : '#416598'
        fan(px,y+.34+rand()*.1,pz,color,rand()<.6?'#d1946d':'#8f6450',ink,s)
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
  board(0,-11.45,37.6,0,0)
  for (const s of [-1,1]) {
    board(18.8*s,-.4,21.95,-s*Math.PI/2,s)
    corner(s)
    for (const d of [-1,1]) {
      const x=s*(X+.10), z=d*(Z+.10)
      pole([x,0,z],[x,1.43,z],.025,white,'frame')
      box(x+.24*s,1.24,z,.48,.35,.025,yellow,-.28)
      box(x+.24*s,1.11,z,.48,.09,.031,uniforms[1],-.28)
    }
    // Floodlight towers above the corners, with individual white lamps.
    const x=17*s
    pole([x,0,-16.7],[x,13,-16.7],.17,'#38485a')
    box(x,12.6,-16.5,4,1.65,.23,ink)
    for(let a=0;a<10;a++) for(let b=0;b<4;b++) {
      box(x+(a-4.5)*.385,12.6+(b-1.5)*.38,-16.33,.27,.27,.13,white,0,'glow')
    }
  }
  // A distant skyline through the gap above the roof.
  for (let i=0;i<36;i++) {
    const height=4+rand()*13, x=i*2.4-43, z=-31-rand()*8
    box(x,height/2,z,2+rand(),height,3,'#66849e')
    for (let j=2;j<height-.2;j+=.8) box(x,j,z+1.515,1.8,.32,.04,'#a9c5d5')
  }
}

export function buildVenue(scene,renderer) {
  scene.background=new T.Color('#a7dcff')
  scene.fog=new T.Fog('#b8dcee',36,75)
  const sun=new T.DirectionalLight(0xfff4d8,2.24)
  sun.position.set(-13,23,11)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:.1,far:62})
  sun.shadow.bias=-.00022
  sun.shadow.normalBias=.019
  sun.shadow.radius=2
  const rim=new T.DirectionalLight(0x9dc9ff,.7)
  rim.position.set(2,4,-6)
  scene.add(sun,new T.HemisphereLight(0xe7f5ff,0xcfca94,1.26),rim)
  const surface=artwork(2048,1344,pitch)
  surface.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const lawn = new T.Mesh(new T.PlaneGeometry(44,28),new T.MeshLambertMaterial({map:surface}))
  lawn.rotation.x=-Math.PI/2
  lawn.receiveShadow=true
  scene.add(lawn)
  const batch=fixtures(scene)
  grounds(scene,batch)
  const nets=[goal(scene,batch,-1),goal(scene,batch,1)]
  batch.finish()
  return {update(t,g){for (const net of nets) net(g)}}
}
