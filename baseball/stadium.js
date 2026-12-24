import * as THREE from 'three'
import { POLE, WALL, WALL_HEIGHT, SIDE_HEIGHT, SIDELINES } from './physics.mjs?v=sport43'
import { texture, fieldMap, plateMap, fieldMaterial, crowdAtlas, adAtlas, boardDisplay, backstopMap } from './venue.js?v=sport43'

const { PI, sin, cos, hypot } = Math
const CREAM = 0xfff3d7
const BLUE = 0x156ec9
const ORANGE = 0xff6e32
const NAVY = 0x12324b
const GOLD = 0xffcb36

// Each bay has its own coordinate frame. +x runs along the wall, +z faces the field.
// Bake the fixed geometry together so the fans, seats and railings cost very few draws.
export class Scenery {
  constructor() {
    this.xyz = []
    this.rgb = []
    this.tint = new THREE.Color()
    this.frame()
  }
  frame(x = 0, z = 0, angle = 0) {
    this.x = x
    this.z = z
    this.c = cos(angle)
    this.s = sin(angle)
  }
  face(color, a, b, c, d) {
    const { r, g, b: blue } = this.tint.set(color)
    for (const [x,y,z] of d ? [a,b,c,a,c,d] : [a,b,c]) {
      this.xyz.push(this.x + x*this.c - z*this.s, y, this.z + x*this.s + z*this.c)
      this.rgb.push(r,g,blue)
    }
  }
  // Rail faces, mullions and distant lit windows are only seen from the field.
  panel(x,y,z,w,h,color) {
    this.face(color,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z])
  }
  box(x,y,z,w,h,l,color) {
    const x0=x-w/2, x1=x+w/2, y0=y-h/2, y1=y+h/2, z0=z-l/2, z1=z+l/2
    const a=[x0,y0,z1], b=[x1,y0,z1], c=[x1,y1,z1], d=[x0,y1,z1]
    const e=[x0,y0,z0], f=[x1,y0,z0], g=[x1,y1,z0], i=[x0,y1,z0]
    this.face(color,a,b,c,d)
    this.face(color,b,f,g,c)
    this.face(color,f,e,i,g)
    this.face(color,e,a,d,i)
    this.face(color,d,c,g,i)
    this.face(color,a,e,f,b)
  }
  // Tapered posts, or low-poly cones. Both radii are measured in metres.
  post(x,y,z,r,h,color,top=r,n=8) {
    let a=[x+r,y,z], b=[x+top,y+h,z]
    for(let i=1;i<=n;i++) {
      const t=2*PI*i/n
      const c=[x+r*cos(t),y,z+r*sin(t)]
      const d=[x+top*cos(t),y+h,z+top*sin(t)]
      if (top) {
        this.face(color,a,b,d,c)
        this.face(color,b,[x,y+h,z],d)
      } else this.face(color,a,b,c)
      a=c
      b=d
    }
  }
  finish(group,name,shadows=false,unlit=false) {
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3))
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3))
    const options={vertexColors:true,side:THREE.DoubleSide}
    if (!unlit) geometry.computeVertexNormals()
    const mesh=new THREE.Mesh(geometry, unlit ? new THREE.MeshBasicMaterial(options) : new THREE.MeshLambertMaterial(options))
    mesh.name=name
    mesh.receiveShadow=mesh.castShadow=shadows
    group.add(mesh)
    this.xyz.length=this.rgb.length=0
    return mesh
  }
}

// Textured quads use a single indexed draw per atlas. The spectator
// sections have thousands of silhouettes, but no per-seat draw overhead.
export class Cards extends Scenery {
  uv = []
  indices = []
  place(x,y,z,width,height,index,columnCount,rowCount,shade=1,lean=0) {
    const i=this.xyz.length/3
    const u=index%columnCount, v=rowCount-1-Math.floor(index/columnCount)
    for(const [du,dv] of [[0,0],[1,0],[1,1],[0,1]]){
      const a=x+(du-.5)*width, b=z+lean*(1-dv)
      this.xyz.push(this.x+a*this.c-b*this.s,y+height*dv,this.z+a*this.s+b*this.c)
      const l = dv ? shade : shade*.79
      this.rgb.push(l,l,l)
      this.uv.push((u+.009+.982*du)/columnCount,(v+.009+.982*dv)/rowCount)
    }
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  batch(parent,name,map,alphaTest=0,still=false) {
    const g=new THREE.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3))
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2))
    const mat=new THREE.MeshBasicMaterial({map,vertexColors:true,alphaTest,side:THREE.DoubleSide})
    if(alphaTest&&!still){
      // The four vertices of a fan share a seed. Keep their feet on the
      // step and move the shoulders in staggered, section-wide waves.
      const seeds=new Float32Array(this.xyz.length/3*2)
      for(let q=0;q<this.xyz.length/12;q++){
        const phase=(Math.sin(q*73.137)*9121)%6.28
        for(let k=0;k<4;k++){
          seeds[q*8+k*2]=phase
          seeds[q*8+k*2+1]=k<2?0:1
        }
      }
      g.setAttribute('spectator',new THREE.BufferAttribute(seeds,2))
      const crowdBeat={value:new THREE.Vector2()}
      mat.onBeforeCompile=shader=>{
        shader.uniforms.crowdBeat=crowdBeat
        shader.vertexShader='uniform vec2 crowdBeat; attribute vec2 spectator;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float wave = 0.5 + 0.5 * sin(crowdBeat.x * 3.4 + position.x * .21 + position.z * .07);
          float up = sin(crowdBeat.x * 5.8 + spectator.x);
          float cheer = crowdBeat.y * (wave * .50 + .50);
          transformed.y += spectator.y * (.019 * up + cheer * (.215 + .155 * up));
          transformed.x += spectator.y * (.015 + cheer*.032) * sin(crowdBeat.x*3.7+spectator.x);
        `)
      }
      let reactivity=0
      parent.userData.cheer=(time,energy,dt)=>{
        reactivity+=(energy-reactivity)*(1-Math.exp(-Math.max(0,dt)*(energy>reactivity?8:2.6)))
        crowdBeat.value.set(time,reactivity)
      }
    }
    const model=new THREE.Mesh(g,mat)
    model.name=name
    parent.add(model)
    return mat
  }
}

export function boundary() {
  const path=[]
  for(let i=-8;i<=8;i++) {
    const t=i*PI/32
    path.push([WALL*sin(t),-WALL*cos(t)])
  }
  for (const [x,y] of SIDELINES.slice(1,-1)) path.push([x,-y])
  return path
}

// `look` swaps the painted map for another park. The chalk, bases, mound and
// tiled close-up textures are the same everywhere.
export function ground(group,outline,rand,anisotropy,quiet,look={}) {
  const loader = new THREE.ImageLoader()
  // Keep the painted field usable until all four asynchronous textures arrive.
  const detail = { value: 0 }
  let loaded = 0
  const tile = (file,color=false)=>{
    const map=new THREE.Texture()
    quiet.then(()=>loader.load(new URL('./venue/'+file+'.webp',import.meta.url).href,image=>{
      map.image=image
      map.needsUpdate=true
      if (++loaded===4) detail.value=1
    }))
    map.wrapS=map.wrapT=THREE.RepeatWrapping
    map.anisotropy=anisotropy
    if(color)map.colorSpace=THREE.SRGBColorSpace
    return map
  }
  const tiles={detail,grass:tile('grass',true),clay:tile('clay',true),grassNR:tile('grass-nr'),clayNR:tile('clay-nr')}
  function patch(name,geometry,map,span,center,height) {
    const material=fieldMaterial(map,span,new THREE.Vector2(0,center-30),tiles,look.synthetic&&!height)
    if (height) Object.assign(material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
    const ground = new THREE.Mesh(geometry,material)
    ground.name = name
    ground.rotation.x = -PI/2
    ground.position.set(0,height,-center)
    ground.receiveShadow = true
    group.add(ground)
  }
  const field=(look.field||fieldMap)(outline,rand), plate=plateMap(rand)
  look.dirt?.(plate)
  field.anisotropy=plate.anisotropy=anisotropy
  patch('Diamond',new THREE.PlaneGeometry(160,160),field,160,30,0)
  patch('Batter boxes',new THREE.CircleGeometry(4,80),plate,8,0,.004)
  const hill = new THREE.RingGeometry(0,2.84,64,6)
  const v = hill.attributes.position
  for(let i=0;i<v.count;i++) {
    const r=hypot(v.getX(i),v.getY(i))
    v.setZ(i,.188*Math.min(1,(2.84-r)/1.52))
  }
  hill.computeVertexNormals()
  const mound = texture(256,256,c=>{
    c.fillStyle='#b67451'
    c.fillRect(0,0,256,256)
    for (let k=0;k<350;k++) {
      c.fillStyle = k%2 ? '#672e1829' : '#dcb5912c'
      c.beginPath()
      c.ellipse(128+(rand()-.5)*53,136+(rand()-.3)*66,9*rand(),2*rand(),rand()*1.1,0,2*PI)
      c.fill()
    }
  })
  look.dirt?.(mound)
  patch('Pitching mound',hill,mound,5.68,18.44,.004)

  const chalk=new Scenery(), white=0xfff8e2
  chalk.box(0,.201,-18.44,.61,.022,.152,white)
  for(const side of [-1,1]) {
    chalk.frame(0,0,-side*PI/4)
    chalk.box(52*side,.009,0,96,.011,.117,white)
    chalk.box(side*33,.009,3,6,.012,.105,white)
    for (const end of [30,36]) chalk.box(side*end,.009,3.53,.11,.012,1.15,white)
    chalk.frame()
    for(let i=0;i<40;i++) {
      const t=i*PI/20
      chalk.frame(side*8.5+1.27*sin(t),3-1.27*cos(t),t)
      chalk.box(0,.01,0,.209,.012,.084,white)
    }
  }
  chalk.frame()
  for (const [half,y,color] of [[.242,.015,0x463728],[.224,.024,0xeae0ce],[.209,.025,0xfff8e2]]){
    chalk.face(color,[-half,y,-half],[-half,y,0],[half,y,0],[half,y,-half])
    chalk.face(color,[-half,y,0],[0,y,half],[half,y,0])
  }
  for(const [x,z] of [[19.4,-19.4],[-19.4,-19.4],[0,-38.8]]) {
    chalk.frame(x,z,PI/4)
    chalk.box(0,.041,0,.536,.082,.536,0xd3b599)
    chalk.box(0,.086,0,.523,.027,.523,0xe3d4ba)
    chalk.box(0,.098,0,.49,.024,.49,white)
  }
  chalk.finish(group,'Chalk and bases',true)
}

export function sign(group,map,w,h,x,y,z,angle=0) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map}))
  mesh.position.set(x,y,z)
  mesh.rotation.y=-angle
  mesh.name='Ballpark sign'
  group.add(mesh)
  return mesh
}

function pennant(m,x,y,z,color) {
  m.box(x,y+2,z,.075,4,.075,0xf3eee8)
  const a=[x,y+4,z], b=[x,y+2.78,z], c=[x+1.25,y+2.7,z+.24], d=[x+1.25,y+3.92,z+.24]
  m.face(color,a,b,c,d)
  m.face(color,d,c,[x+2.96,y+3.4,z-.13])
  m.face(CREAM,a,b,[x+.35,y+2.76,z+.077],[x+.35,y+3.99,z+.077])
}

function stands(group,outline,rand,lights,quiet) {
  const m = new Scenery(), crowd = new Cards(), ads = new Cards()
  const lamps = new Scenery(), shade = new Scenery()
  const n = outline.length
  const angles = outline.map(([x,z],i)=>{
    const [u,v]=outline[(i+1)%n]
    return Math.atan2(v-z,u-x)
  })
  for(let i=0;i<n;i++) {
    const [x0,z0] = outline[i], [x1,z1] = outline[(i+1)%n]
    const x=(x0+x1)/2, z=(z0+z1)/2, len=hypot(x1-x0,z1-z0)
    const angle=angles[i], arc=i<16, back=i>=18 && i<=20
    const center = i===7 || i===8
    const second = !arc || i<4 || i>11
    for (const part of [m,lamps,crowd,ads,shade]) part.frame(x,z,angle)
    const L=Math.tan((angle-angles[(i+n-1)%n])*.5)
    const R=Math.tan((angles[(i+1)%n]-angle)*.5)
    const left=d=>-len/2-L*d, right=d=>len/2+R*d
    const wall=arc ? WALL_HEIGHT : SIDE_HEIGHT
    const bays=Math.max(1,Math.round(len/12))
    // Loft the decks along the angle bisectors to keep stair treads
    // continuous even at the steep corners near each foul pole.
    function span(mesh, d1,y1, d2,y2, color) {
      mesh.face(color,[left(d1),y1,-d1],[right(d1),y1,-d1],
        [right(d2),y2,-d2],[left(d2),y2,-d2])
    }
    function rail(d,y) {
      const a=left(d), b=right(d)
      for (const h of [.18,.56,.92]) m.panel((a+b)/2,y+h,-d+.03,b-a,.057,0x778d92)
      for(let u=a;u<b;u+=1.94)m.panel(u,y+.46,-d+.03,.065,1,0x536676)
    }
    span(m,0,-.23,0,wall,0x184254)
    span(m,-.045,0,-.045,.24,0x102836)
    const pads = Math.floor(len/1.64)
    for(let j=0;j<pads;j++) {
      const px = (j+.5)*len/pads-len/2
      shade.panel(px,wall/2,.046,len/pads-.019,wall,j%2?0x184356:0x184255)
      shade.panel(px+len/pads*.5,wall/2,.066,.026,wall,0x0d283a)
    }
    m.box(0,wall,-.11,len+.12,.135,.35,arc?0xe2ac39:0x84979c)
    span(m,0,wall-.13,1.1,wall-.13,0x1e333e)
    if (center) {
      span(m,.3,wall,.3,8.9,0x172f35)
      span(m,.3,8.9,9.4,9.08,0x22313c)
      for(let j=0;j<8;j++) shade.panel(left(.3)+j*1.24,6,-.27,.036,5.58,0x1a3339)
      continue
    }
    if(i===19)lights.backstop=sign(group,backstopMap(),len,wall-.05,x,wall*.5,z-.083,angle).material
    const bs = Math.max(1,Math.round(len/10))
    const adIndices = [5,1,0,3,4,2,7,0,0,1,6,0,4,7,2,5]
    for(let k=0;k<bs;k++) {
      const bx=(k+.5)*len/bs-len/2
      const sponsor = arc ? adIndices[i] : [1,0,2,3,4,7][(i+k+1)%6]
      if (i !== 19 && (arc || back || k%3!==0)) {
        const w=Math.min(len/bs*.862,wall*2.68)
        shade.panel(bx,wall*.52,.142,w+.155,w*.25+.155,0x0f2733)
        ads.place(bx,wall*.52-w/8,.188,w,w/4,sponsor,2,4)
      }
    }

    function bank(d0, level, rows, rise, run, upper) {
      const blocks = bays
      const across = index => index/blocks
      for(let row=0; row<rows; row++) {
        const d = d0 + row*run, h = level + row*rise
        const a=left(d), b=right(d), section=(b-a)/blocks
        span(shade,d,h-rise-.026,d,h,upper?0x203543:0x163444)
        span(shade,d,h,d+run,h,0x132935)
        for(let k=0;k<blocks;k++) {
          const start = a+across(k)*(b-a)
          const gate = upper && row<5 && (k+i)%2===0
          if (gate) {
            shade.box(start+1.35,h+.29,-d-.39,2.68,.6,.82,0x12232d)
            if (row===4) lamps.panel(start+1.35,h+.67,-d,1.22,.09,0x89c9ae)
          }
          const lx=gate ? start+2.12 : start+.29
          // Alternate low steps with a dark riser and a white stair edge.
          const stepY = h+.021
          const a1=[lx-.45,stepY,-d+.012], b1=[lx+.45,stepY,-d+.012]
          const a2=[lx-.45,stepY,-d-run], b2=[lx+.45,stepY,-d-run]
          shade.face(0x8d9493,a1,b1,b2,a2)
          shade.face(0x596c73,[lx-.45,h-rise,-d],[lx+.45,h-rise,-d],b1,a1)
          if(row%2===0) {
            const next = lx + 2*run*(across(k)*R-(1-across(k))*L)
            shade.face(0xaab5ad,[lx,h+.61,-d],[next,h+.61+2*rise,-d-2*run],
              [next,h+.66+2*rise,-d-2*run],[lx,h+.66,-d])
            shade.panel(lx,h+.315,-d,.046,.63,0x7c8582)
          }
          const avail=section-(gate?3.04:1.16)
          const seats=Math.floor(avail/.595)
          for(let s=0;s<seats;s++) {
            const px = start+section-.27-(s+.5)*avail/seats
            const tone = (upper ? .71 : .8)*(row>rows-5 && !arc ? .73 : 1)*(.73+rand()*.45)
            const bank = x>0?2:0
            const col = rand()<.25 ? bank+Math.floor(rand()*2) : Math.floor(rand()*8)
            const choice = Math.floor(rand()*8)*8+col
            const height = 1.37+rand()*.24+.065*sin(px)
            crowd.place(px,h-.05,-d-.52,1.185,height,choice,8,8,tone,.45)
          }
        }
      }
      const end=d0+rows*run, top=level+rows*rise
      span(m,end,upper?level-2:-1,end,top+.39,0x354957)
      span(m,end-.1,top+.43,end+1.19,top+.43,0xabb2aa)
      rail(end+.7,top+.41)
      return {end,top}
    }
    span(m,.76,wall,.76,wall+.42,0x142e3c)
    rail(.35,wall-.13)
    const { end,top } = bank(1,wall+.36,arc?11:14,.405,.815,false)
    if (!second) {
      if (i===4) pennant(m,(left(end)+right(end))/2,top+.42,-end,i%4?ORANGE:BLUE)
      continue
    }
    // Glazed press and hospitality suites at the back of the lower bowl.
    const glass = end+1.14
    span(m,glass,top-.46,glass,top+3.62,0x263c47)
    span(m,glass-.1,top+.63,glass-.1,top+2.8,0x315064)
    const panes = Math.ceil((right(glass)-left(glass))/2.1)
    const pane = (right(glass)-left(glass))/panes
    for(let j=0;j<panes;j++) {
      const bx=left(glass)+(j+.5)*pane
      shade.panel(bx,top+1.73,-glass+.168,pane-.08,2.09,j%3?0x2a424d:0x374e5c)
      shade.panel(bx,top+1.78,-glass+.223,pane-.09,.055,0x55646b)
      if (rand()<.67) lamps.panel(bx,top+2.57,-glass+.226,pane*.76,.095,0xffd6a1)
      if (j%3===0) m.box(bx-.5*pane,top+1.64,-glass+.15,.22,3.32,.41,0x879499)
    }
    const d=glass-2.67, h=top+3.85
    span(m,d,h-.49,glass,h-.49,0x4b5559)
    span(m,d,h-.43,d,h+.9,0xabb6b5)
    span(m,d-.06,h-.23,d-.06,h+.69,i%2===0?0x234c69:0x214759)
    span(lamps,d-.096,h-.175,d-.096,h-.115,0x73cbc7)
    span(m,d+.1,h+.92,d+1.4,h+.92,0xbcc4c0)
    rail(d+.22,h+.9)
    const upper=bank(d+1.37,h+1.25,arc?7:11,.46,.782,true)
    if (arc) continue

    // Wing roofs cantilever over the upper tier. Keep the centre field
    // horizon open to the harbor and the lighthouse.
    const depth=upper.end+.81, height=upper.top+4.18
    const lip=d+3.3
    span(m,lip,height,depth,height-.48,0x637484)
    span(m,lip,height+.36,depth,height-.08,0x1d3542)
    const panels=Math.ceil((right(depth)-left(depth))/.77)
    const panelPoint=(k,d)=>left(d)+(right(d)-left(d))*k/panels
    for (let k=0;k<panels;k++) {
      const a=panelPoint(k,lip), b=panelPoint(k,depth)
      const w1=panelPoint(k+.89,lip)-a, w2=panelPoint(k+.89,depth)-b
      shade.face(k%3===0?0x334c5b:0x2d4656,
        [a,height+.425,-lip],[a+w1,height+.425,-lip],
        [b+w2,height-.005,-depth],[b,height-.005,-depth])
      if(k%6===0){
        m.face(0x59717d,[a,height+.53,-lip],[a+.117,height+.53,-lip],
          [b+.117,height+.092,-depth],[b,height+.092,-depth])
      }
    }
    for(let j=0;j<4;j++){
      const t=j/3, dist=lip+(depth-lip)*t
      m.box((left(dist)+right(dist))/2,height+.485-.43*t,-dist,right(dist)-left(dist),.088,.13,0x1f3747)
    }
    span(m,lip,height,lip,height+.36,0x86989e)
    span(lamps,lip-.085,height+.065,lip-.085,height+.15,0xaccde0)
    for(let k=0;k<=bays*2;k++) {
      const f=k/(bays*2)
      const post=left(depth)+(right(depth)-left(depth))*f
      const tip=left(lip)+(right(lip)-left(lip))*f
      m.box(post,upper.top+1.59,-depth,.22,4.2,.32,0x697780)
      m.face(0x576a78,[post,height-1.64,-depth],[tip,height-.19,-lip],
        [tip,height+.125,-lip],[post,height-.3,-depth])
      m.face(0x74858c,[post,height+1.39,-depth],[tip,height+.29,-lip],
        [tip,height+.33,-lip],[post,height+1.51,-depth])
      m.box(post,height+.39,-depth,.18,2.28,.204,0xa9b2b4)
    }
  }
  m.frame()
  for(const side of [-1,1]) {
    m.post(POLE*side,0,-POLE,.143,22,0xf4c341)
    m.frame(POLE*side,-POLE,side*PI/4)
    m.box(-side*.85,12.67,0,.081,18.6,.08,GOLD)
    for(let y=4;y<=21.98;y+=.47) m.panel(-side*.46,y,0,.9,.047,0xe6ab26)
    m.frame()
  }
  m.finish(group,'Grandstand structure',true)
  shade.finish(group,'Stadium seats and press suites')
  lights.crowd = crowd.batch(group,'Sunport crowd',crowdAtlas(rand),.34)
  // The painted fans hold the seats until the photographed ones arrive.
  if(typeof Image!=='undefined')quiet.then(()=>new THREE.TextureLoader().load(new URL('./venue/crowd.webp',import.meta.url).href,map=>{
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=8
    lights.crowd.map.dispose()
    lights.crowd.map=map
    lights.crowd.needsUpdate=true
  }))
  lights.ads = ads.batch(group,'Padded wall sponsors',adAtlas())
  lights.trim = lamps.finish(group,'Concourse lighting',false,true).material
}

function floodlights(m,lamps,glows,x,z) {
  const angle=Math.atan2(x,-28-z)
  for(const part of [m,lamps,glows]) part.frame(x,z,angle)
  const h = z<-80 ? 21.33 : 29.3
  m.post(0,-1,0,.7,h+1,0x536272,.365)
  m.box(0,h,0,10.9,.24,2,0x445666)
  m.box(0,h+2.18,0,10.8,4.14,.44,0x273542)
  m.box(0,h+4.26,0,10.96,.14,.58,0x92a1a8)
  for (const dx of [-5.32,-2.64,0,2.64,5.32]) m.panel(dx,h+2.17,.26,.074,4.14,0x65707b)
  for(let row=0;row<4;row++) for(let col=0;col<12;col++) {
    const px=(col-5.5)*.88, py=h+.669+row*.986
    m.panel(px,py,.342,.76,.85,0x566779)
    lamps.face(0xfff9ed,[px-.31,py-.35,.407],[px+.31,py-.35,.407],[px+.31,py+.35,.407],[px-.31,py+.35,.407])
  }
  glows.place(0,h-6.1,.73,24,16.5,0,1,1)
  for(const side of [-1,1]) {
    for (let k=0;k<3;k++) {
      const bx=side*(2.2+1.49*k), y=h-4.2+1.5*k
      m.face(0x596b78,[0,y,0],[bx,h,0],[bx-side*.24,h,0],[0,y+.25,0])
    }
    for (let i=0;i<5;i++) m.box(5.21*side,h+.66+i*.836,-.491,.14,.1,.62,0x617689)
  }
}

function videoboard(group,m,lights) {
  m.frame(0,-111.83)
  const width=27.2, cy=15.05
  for(const x of [-10,10]) {
    m.box(x,4.04,0,1.16,9.59,1.49,0x243746)
    for(let y=1;y<=8;y+=2) m.box(x,y,0,1.36,.21,1.94,0x506172)
  }
  m.box(0,cy,0,width+1.3,12.29,1.1,0x142431)
  for(const side of [-1,1]){
    m.box(0,cy+6.15*side,0,width+1.54,.182,1.57,0x657682)
    m.box(0,cy+6*side,.707,width+.91,.055,.06,0x95a7ab)
    m.box(14*side,cy,.603,.23,12,.24,0x374854)
    for(let y=9.55;y<20.91;y+=.43)m.panel(14.47*side,y,.24,.67,.04,0x253744)
  }
  m.box(0,21.29,-.12,width+1.06,.14,1.6,0x6b7988)
  for (const x of [-11.5,0,11.5]) pennant(m,x,21.31,0,x===0?GOLD:x>0?ORANGE:BLUE)
  lights.display=sign(group,boardDisplay(group),width,width/2.4,0,cy,-111.035).material
}

function setLighting(group,lights) {
  const presets = {
    day:    [0xffffff,0xe4edf3,.17,.44,0,.96],
    sunset: [0xf1cbb3,0xe0bda1,.84,1.39,.26,1.04],
    night:  [0x979fbc,0xacbdd5,1.87,3.6,.56,1.18],
  }
  group.userData.setTime = (mode='day')=>{
    const [crowd,ads,trim,power,glow,board]=presets[mode]||presets.day
    lights.water.color.set(({day:0xb9eaf2,sunset:0xffbd8d,night:0x304779})[mode] || 0xffffff)
    lights.windows.color.setScalar(trim*.89)
    lights.crowd.color.set(crowd)
    lights.ads.color.set(ads)
    lights.backstop.color.set(ads)
    lights.trim.color.setScalar(trim)
    lights.lamps.color.setScalar(power)
    lights.bloom.opacity=glow
    lights.bloom.visible=glow>0
    lights.display.color.setScalar(board)
  }
  group.userData.setTime('day')
}

function palm(m,x,z,h,rand) {
  m.frame(x,z,rand()*PI)
  m.post(0,-1,0,.195,h+1,0x745439,.12,6)
  m.post(0,h-.81,0,.205,.82,0x60472f,.353,6)
  for(let i=0;i<15;i++) {
    const t = i*2.4
    const len = h*(.238+.139*rand()) * (i<5 ? .76 : 1)
    const rise = .58 + rand()*1.52 + (i<5 ? .95 : 0)
    const fall = (i<5?1.3:2.7)+rand()*1.87
    const point = (r,w=0) => {
      const y = h + rise*3*r - (fall+rise)*r*r - Math.abs(w)*.27
      return [len*r*cos(t)-w*sin(t),y,len*r*sin(t)+w*cos(t)]
    }
    const hue = [0x5c834c,0x405f39,0x426443,0x395b34,0x2a5539][i%5]
    for(let j=1;j<=6;j++) {
      const u = j/6, p=u-1/6
      const w=sin(PI*u)*.47,v=sin(PI*p)*.47
      m.face(hue,point(p,-v),point(u,-w),point(u,w),point(p,v))
      if(j>1 && j<6) for(const s of [-1,1]) {
        m.face(hue,point(p,s*v*.88),point(u,s*w*.87),point(u+.076,s*w*1.44))
      }
    }
  }
}

function island(m,x,z,r,h,color) {
  m.frame(x,z)
  // Several overlapping tapered ridges break up the silhouettes beyond the port.
  const summit = .14*r*sin(x)
  let last
  for (let i=0;i<=30;i++){
    const t=i*2*PI/30, w=cos(7*t+x)+.67*sin(4*t-z)+.38*cos(9*t+x)
    const tiers = [
      [cos(t)*r,-2,r*.72*sin(t)],
      [cos(t)*r*.61,h*(.44+.066*w),r*.53*sin(t)],
      [cos(t)*r*.36+summit,h*(.77+.083*w),r*.34*sin(t)],
      [summit,h,0],
    ]
    if(last) for(let j=0;j<3;j++)m.face(color,last[j],tiers[j],tiers[j+1],last[j+1])
    last=tiers
  }
}

function lighthouse(m,windows,x,z) {
  m.frame(x,z)
  windows.frame(x,z)
  m.post(0,-2,0,11,3,0x858077,9,16)
  m.post(0,.7,0,9.7,.55,0x677343,9.4,20)
  m.post(0,1,0,3,8,0xece2cf,2.42,16)
  m.post(0,9,0,2.42,5,0xc14832,2.06,16)
  m.post(0,14,0,2.06,3,0xe9e1d4,1.84,16)
  m.post(0,16.35,0,1.84,.81,0xddd4c3,2.8,16)
  m.post(0,17,0,2.84,.43,NAVY)
  windows.post(0,17.4,0,1.46,2.72,0xffd889)
  m.post(0,20.1,0,2.13,.247,NAVY)
  m.post(0,20.3,0,2.13,2.32,0xb94430,0,14)
  for(let i=0;i<12;i++) {
    const a = i*PI/6, b = a+PI/6
    m.box(1.4*sin(a),18.8,1.4*cos(a),.124,2.8,.124,NAVY)
    m.box(2.65*sin(a),18,2.65*cos(a),.077,1.2,.077,NAVY)
    for (const y of [18.02,18.59])m.face(NAVY,[2.65*sin(a),y,2.65*cos(a)],[2.65*sin(b),y,2.65*cos(b)],
      [2.65*sin(b),y+.096,2.65*cos(b)],[2.65*sin(a),y+.096,2.65*cos(a)])
  }
  for(let y=5;y<16;y+=5) m.box(0,y,3.1-y*.072,.68,1.25,.16,NAVY)
  m.box(0,23,0,.12,2.5,.12,NAVY)
  windows.box(0,24.3,0,.181,.187,.181,0xff4d24)
  m.box(5,2.7,1,5,3.4,4.4,CREAM)
  m.box(5,4.5,1,5.4,.5,4.9,0xa04632)
}

function sailboat(m,x,z,s) {
  m.frame(x,z,.15)
  const y=-1.1
  m.box(0,y+.21*s,0,6*s,.7*s,1.7*s,0x284b6e)
  m.box(0,y+.6*s,0,6.2*s,.3*s,1.9*s,0xfaf6ed)
  m.box(0,y+4*s,0,.09*s,8*s,.1*s,0xfaf6ed)
  m.face(0xfff9eb,[.18*s,y+8*s,0],[.18*s,y+s,0],[3.61*s,y+1.5*s,0])
  m.face(0xfdd75a,[-.32*s,y+6*s,0],[-.32*s,y+s,0],[-2.9*s,y+s,0])
}

function harbor(group,rand,lights) {
  const land = new Scenery(), windows = new Scenery()
  const swells = texture(512,512,c=>{
    c.fillStyle='#6894a5'
    c.fillRect(0,0,512,512)
    for(let k=0;k<23500;k++){
      const x=rand()*512, y=rand()*512
      c.fillStyle=k%4===0?'#e3fcff41':'#264d682f'
      c.fillRect(x,y,1+rand()*19,.4+rand()*1.8)
    }
  })
  swells.wrapS=swells.wrapT=THREE.RepeatWrapping
  swells.repeat.set(13.1,21.3)
  lights.water=new THREE.MeshBasicMaterial({map:swells})
  const water=new THREE.Mesh(new THREE.PlaneGeometry(1000,1000),lights.water)
  water.rotation.x=-PI/2
  water.position.y=-1.2
  water.name='Pacific Ocean'
  group.add(water)
  // A narrow strip of beach and a breakwater beneath the stands.
  land.post(0,-1.35,-37,104,1.02,0xaa916c,99,42)
  land.post(0,-.35,-37,92,.25,0x5e7c45,91,42)
  for(let i=0;i<16;i++) {
    const x=(i-7.5)*35
    island(land,x,-258-rand()*38,38+rand()*55,10+rand()*21,0x455668)
  }
  for(const side of [-1,1]) {
    for(let i=0;i<8;i++) {
      const x=side*(105+rand()*140)
      island(land,x,-284+rand()*89,34+rand()*48,12+rand()*17,0x385864)
    }
    for(let i=0;i<5;i++) {
      island(land,side*(198+rand()*50),i*59-118,68,15+rand()*25,0x335962)
    }
  }
  // Glass-fronted port towers catch the last light above the crane gantries.
  land.frame(-117,-170)
  windows.frame(-117,-170)
  land.box(0,0,0,116,3,31,0x415765)
  for(let i=0;i<25;i++) {
    const x=i*4.3-54, z=rand()*20-10, h=5+rand()*15, w=5+rand()*4
    const color=[0x8b9fa9,0x6c8596,0x748d9e,0xc4b497][i%4]
    land.box(x,h/2,z,w,h,w,color)
    land.box(x,h+.41,z,w*.67,.85,w*.63,0x566979)
    for(let y=3;y<h-1;y+=1.8) {
      land.panel(x,y,z+w/2+.066,w*.81,.68,0x344c66)
      for(let k=0;k<4;k++) if(rand()<.38) windows.panel(x+(k-1.5)*w*.21,y,z+w/2+.17,.86,.49,k%2?0xffbd78:0xcaddff)
    }
  }
  for(const side of [-1,1]) {
    land.box(-10+side*5,14,4,7,29,11,0x3d5769)
    land.box(-10+side*5,27,4,7.5,.56,11.45,0x838d9c)
  }
  land.box(-10,34,4,9,23,11,0x335068)
  land.box(-10,46,4,6,2.8,8,0x385976)
  land.box(-10,50,4,.42,8,.42,CREAM)
  for(let y=8;y<45;y+=2.1) {
    land.panel(-10,y,9.616,y<23?16:8,.23,0x648292)
    if(rand()<.42) windows.panel(-10,y+.61,9.67,7.8,.36,0xf6bf75)
  }
  for(let k=0;k<2;k++) {
    const x=33+k*17, h=25-k*5, steel=0xb34a2d
    for(const s of [-1,1]) {
      land.box(x+s*2.5,h/2-4,11,.79,h-8,1.2,steel)
      land.face(steel,[x,h,11],[x+s*2.6,h-8,11],[x+s*2.11,h-8,11],[x,h-.81,11])
    }
    land.box(x+4.82,h-8,11,27,1.1,1.8,steel)
    land.box(x-5,h-6.5,11,5,2.28,2,CREAM)
    for (const a of [9,17.15,-7.4])land.face(0x3f4242,[x,h,11],[x+a,h-8,11],[x+a-.34,h-8,11],[x,h-.11,11])
    land.box(x+13,h-11,11,.18,6,.18,NAVY)
    land.box(x+13,h-15,11,3.98,2.35,2.23,0xac472b)
    windows.box(x,h+.15,11,.33,.35,.33,0xff2a12)
  }
  lighthouse(land,windows,42,-142)
  for(const boat of [[-39,-189,1.27],[30,-209,1.25],[78,-137,.91],[-51,-254,1.42],[95,-61,1.4]]) sailboat(land,...boat)
  for(const side of [-1,1]) {
    for(let i=0;i<9;i++) {
      const t=side*(.178+i*.042+rand()*.022)
      if (side>0 && t>.24 && t<.342) continue
      const radius=116+rand()*5
      palm(land,sin(t)*radius,-cos(t)*radius,9+rand()*6,rand)
    }
    for(let i=0;i<6;i++) palm(land,side*(84+rand()*4),-55+i*8,12+rand()*8,rand)
  }
  land.finish(group,'Sunport harbor')
  lights.windows=windows.finish(group,'Lighthouse and port windows',false,true).material
}

// The painted turf and fans fill in for two megabytes of photographs. `quiet`
// settles once nothing more urgent is downloading.
export function buildStadium(scene,anisotropy=8,quiet=Promise.resolve()) {
  let seed=15939
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const park=new THREE.Group()
  park.name='Sunport Park'
  const outline=boundary()
  ground(park,outline,rand,Math.min(16,anisotropy),quiet)
  const lights={}
  stands(park,outline,rand,lights,quiet)
  const m=new Scenery(), lamps=new Scenery(), glows=new Cards()
  videoboard(park,m,lights)
  for(const side of [-1,1]) {
    floodlights(m,lamps,glows,side*47,-106)
    floodlights(m,lamps,glows,side*86,-38)
    floodlights(m,lamps,glows,side*43,23)
  }
  const halo=texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,1,64,64,64)
    g.addColorStop(0,'#fffddb')
    g.addColorStop(.38,'#b8d9ffa0')
    g.addColorStop(.97,'#a1c3f700')
    c.fillStyle=g
    c.fillRect(0,0,128,128)
  })
  lights.bloom = glows.batch(park,'Floodlight halos',halo)
  Object.assign(lights.bloom,{transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,forceSinglePass:true})
  lights.lamps=lamps.finish(park,'Floodlight panels',false,true).material
  m.finish(park,'Scoreboard and floodlights')
  harbor(park,rand,lights)
  setLighting(park,lights)
  scene.add(park)
  return park
}
