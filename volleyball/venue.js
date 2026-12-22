import * as T from 'three'

const TAU=Math.PI*2
const ink='#0c1632', white='#fffdf2', aqua='#50f7e1'
function texture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
function word(ctx,text,x,y,size,color,maxWidth){
  ctx.save()
  ctx.translate(x,y)
  ctx.transform(1,0,-.16,1,0,0)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='900 '+size+'px "Arial Black", Arial, sans-serif'
  ctx.fillStyle=color
  ctx.fillText(text,0,0,maxWidth)
  ctx.restore()
}
function court(random){
  // Canvas units are centimetres. Fine grain runs along each individual plank.
  return texture(2496,1536,(c,w,h)=>{
    c.scale(.96,.96)
    c.translate(1300,800)
    const edge=c.createLinearGradient(0,-800,0,800)
    edge.addColorStop(0,'#057b92')
    edge.addColorStop(.46,'#1ec6c6')
    edge.addColorStop(1,'#087a93')
    c.fillStyle=edge
    c.fillRect(-1300,-800,2600,1600)
    for(const s of [-1,1]){
      c.save()
      c.scale(s,s)
      c.globalAlpha=.2
      c.fillStyle='#064c7d'
      for(let i=0;i<9;i++){
        const x=200+i*105
        c.beginPath()
        c.moveTo(x,755)
        c.lineTo(x+220,450)
        c.lineTo(x+247,450)
        c.lineTo(x+27,755)
        c.fill()
      }
      c.restore()
    }
    c.save()
    c.beginPath()
    c.rect(-900,-450,1800,900)
    c.clip()
    c.fillStyle='#9d6234'
    c.fillRect(-900,-450,1800,900)
    for(let y=-450;y<450;y+=15){
      for(let x=-900-random()*180;x<900;){
        const len=118+random()*105
        c.fillStyle='hsl('+(28+random()*7)+' 77% '+(64+random()*12)+'%)'
        c.fillRect(x,y,len-.43,14.6)
        for(let line=0;line<16;line++){
          const at=x+random()*.72*len
          c.fillStyle=random()>.44?'#fff4cf25':'#6c2b1115'
          c.fillRect(at,y+random()*14,len*.28*random(),random()*1.3)
        }
        x+=len
      }
    }
    c.fillStyle='#fa833531'
    c.fillRect(-300,-450,600,900)
    for(const x of [-620,-120,310,736]){
      const fade=c.createRadialGradient(x,-50,0,x,-50,550)
      fade.addColorStop(0,'#fff4e090')
      fade.addColorStop(1,'#fff4e000')
      c.fillStyle=fade
      c.fillRect(-900,-450,1800,900)
    }
    // Long reflected banks of light, interrupted at the plank seams.
    for(let x=-770;x<=770;x+=385){
      for(let j=0;j<6;j++){
        for(let y=-448;y<380;y+=15){
          const alpha=Math.max(0,1-Math.abs(y+285)/700)
          c.fillStyle='rgba(255,251,246,'+(.34*random()*alpha)+')'
          c.fillRect(x+j*22+random()*6,y,16+random()*6,14)
        }
      }
    }
    c.restore()
    c.lineWidth=6
    c.strokeStyle=white
    c.strokeRect(-897,-447,1794,894)
    c.fillStyle=white
    for(const n of [-300,0,300])c.fillRect(n-3,-450,6,900)
    for(const s of [-1,1])for(const end of [-1,1]){
      for(let n=0;n<5;n++)c.fillRect(300*s-3,(473+n*34)*end,6,14*end)
      c.fillRect(923*s,444*end,16*s,6*end)
    }
    for(const x of [-1080,1080]){
      c.save()
      c.translate(x,0)
      c.rotate(x<0?-Math.PI/2:Math.PI/2)
      word(c,'TAIPEI',0,0,84,white,520)
      word(c,'NOVA   ARENA',0,72,29,aqua,540)
      c.restore()
    }
    word(c,'MAO GE',-530,568,89,white,565)
    word(c,'VOLLEYBALL',530,568,80,white,560)
    for(const x of [-605,605]){
      word(c,'貓哥排球',x,-554,70,white,378)
      for(const s of [-1,1]){
        c.save()
        c.translate(x+220*s,-553)
        c.transform(1,0,-.28,1,0,0)
        for(let i=-1;i<=1;i++)c.fillRect(19*i-6,-24,11,48)
        c.restore()
      }
    }
    const shade=c.createRadialGradient(0,0,420,0,0,1440)
    shade.addColorStop(0,'#10003800')
    shade.addColorStop(.58,'#10003808')
    shade.addColorStop(1,'#100038b0')
    c.fillStyle=shade
    c.fillRect(-1300,-800,2600,1600)
  })
}
function ribbon(){
  return texture(2048,144,(c,w,h)=>{
    const gradient=c.createLinearGradient(0,0,w,0)
    gradient.addColorStop(0,'#311b85')
    gradient.addColorStop(.24,'#7224ea')
    gradient.addColorStop(.52,'#301e85')
    gradient.addColorStop(.76,'#19246a')
    gradient.addColorStop(1,'#311b85')
    c.fillStyle=gradient
    c.fillRect(0,0,w,h)
    c.fillStyle=aqua
    c.fillRect(0,0,w,5)
    c.fillRect(0,h-5,w,5)
    word(c,'MAO GE',310,78,97,'#ffdc48',460)
    word(c,'VOLLEYBALL',770,78,79,white,450)
    word(c,'貓 哥 排 球',1490,72,93,white,685)
    c.transform(1,0,-.4,1,0,0)
    for(const x of [80,1090,1950]){
      for(let i=0;i<3;i++)c.fillRect(x+27*i,29,17,86)
    }
    c.fillStyle='#0002'
    for(let i=0;i<h;i+=4)c.fillRect(0,i,w,1)
  })
}
function glowTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const c=canvas.getContext('2d'),fade=c.createRadialGradient(32,32,0,32,32,32)
  fade.addColorStop(0,'#ffffffff')
  fade.addColorStop(.2,'#ffffff80')
  fade.addColorStop(1,'#ffffff00')
  c.fillStyle=fade
  c.fillRect(0,0,64,64)
  return new T.CanvasTexture(canvas)
}
// Static equipment and rails are collected into a handful of draws; the
// crowd is a single instanced draw of camera-facing cut-outs.
function fixtures(scene){
  const cube=new T.BoxGeometry()
  const cylinder=new T.CylinderGeometry(1,1,1,12)
  const lit=new T.MeshLambertMaterial()
  const litMetal=new T.MeshStandardMaterial({roughness:.35,metalness:.2})
  const bright=new T.MeshBasicMaterial({toneMapped:false})
  const groups=new Map()
  const tmp=new T.Object3D()
  const axis=new T.Vector3(0,1,0)
  function add(shape,material,color){
    const key=shape.id+':'+material.id
    if(!groups.has(key))groups.set(key,{shape,material,parts:[]})
    tmp.updateMatrix()
    groups.get(key).parts.push([tmp.matrix.clone(),new T.Color(color)])
  }
  function box(x,y,z,w,h,d,color,glow=false){
    tmp.position.set(x,y,z)
    tmp.scale.set(w,h,d)
    tmp.rotation.set(0,0,0)
    add(cube,glow?bright:lit,color)
  }
  function rod(a,b,r,color){
    const from=new T.Vector3(...a),delta=new T.Vector3(...b).sub(from)
    tmp.position.copy(from).addScaledVector(delta,.5)
    tmp.scale.set(r,delta.length(),r)
    tmp.quaternion.setFromUnitVectors(axis,delta.normalize())
    add(cylinder,litMetal,color)
  }
  function flush(){
    for(const {shape,material,parts} of groups.values()){
      const mesh=new T.InstancedMesh(shape,material,parts.length)
      parts.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
      mesh.castShadow=mesh.receiveShadow=material===litMetal
      scene.add(mesh)
    }
  }
  return {box,rod,flush}
}

function net(scene,{box,rod}){
  // Square mesh with a darker selvedge; the top tape stays crisp white.
  const cord=texture(2048,208,(c,w,h)=>{
    c.fillStyle='#101634'
    for(let i=0;i<=96;i++)c.fillRect(i*w/96-1.4,0,2.8,h)
    for(let j=0;j<=10;j++)c.fillRect(0,j*h/10-1.4,w,2.8)
    c.fillStyle='#0b1028'
    c.fillRect(0,h-10,w,10)
  })
  cord.anisotropy=8
  const mesh=new T.Mesh(new T.PlaneGeometry(9.6,1),new T.MeshBasicMaterial({
    map:cord,transparent:true,opacity:.86,side:T.DoubleSide,depthWrite:false,forceSinglePass:true
  }))
  mesh.rotation.y=Math.PI/2
  mesh.position.set(0,1.93,0)
  scene.add(mesh)
  box(0,2.40,0,.045,.074,10.16,white)
  box(0,1.43,0,.035,.048,9.6,white)
  for(const s of [-1,1]){
    const z=s*5.13
    rod([0,0,z],[0,2.62,z],.064,'#abc7e1')
    rod([0,0,z],[0,2.05,z],.16,'#312778')
    for(const y of [.18,1.68,1.83])rod([0,y,z],[0,y+.055,z],.167,aqua)
    rod([0,1.43,z],[0,1.43,s*4.76],.016,'#d9efff')
    rod([0,1.43,4.5*s],[0,2.43,4.5*s],.027,white)
    for(let n=0;n<8;n++)rod([0,2.43+n*.1,4.5*s],[0,2.53+n*.1,4.5*s],.022,n%2?white:'#ff3143')
  }
}

function arena(scene,{box,rod},fans,lamps,random){
  const map=ribbon()
  const shirt=['#d9d4c3','#c43a5c','#252b45','#1fa89c','#7c8296','#e6e1d6','#3a3f58','#c9773a','#4b4fa8']
  const skin=['#efb28d','#b27155','#db9465','#936551','#f4c0a3']
  const hair=['#17131a','#2b1d16','#4a3021','#0d0d14','#6b4628']
  const pick=colors=>colors[Math.floor(random()*colors.length)]
  for(const s of [-1,0,1]){
    // Seating wraps around the far baseline and both ends; the TV camera
    // occupies the empty fourth side.
    const point=(u,y,d)=>s ? [s*(13+d),y,u] : [u,y,-7.7-d]
    const deck=(u,y,d,w,h,b,color,glow)=>box(...point(u,y,d),s?b:w,h,s?w:b,color,glow)
    const panel=(u,y,d,width,height)=>{
      const sign=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map,toneMapped:false}))
      sign.position.set(...point(u,y,d))
      sign.rotation.y=-s*Math.PI/2
      scene.add(sign)
    }
    deck(0,.42,0,s?16:26,.84,.3,ink)
    for(const u of [-1,1])panel(u*(s?4:6.5),.42,-.154,s?7.95:12.93,.73)
    deck(0,7,11,44,15,.25,'#080d1f')
    for(let row=0;row<12;row++){
      const d=.85+row*.79,y=.64+row*.52
      const half=s?7.6+d:12.7+d
      deck(0,y-.29,d,half*2,.55,.84,'#141f3a')
      deck(0,y-.03,d-.38,half*2,.04,.065,row%3?'#33476a':'#5f8a98')
      for(let n=-Math.floor(half/.65);n<=Math.floor(half/.65);n++){
        const u=n*.65
        if(n%13===0){
          deck(u,y+.08,d,.72,.14,.56,'#43536e')
          deck(u,y+.11,d-.285,.42,.05,.01,aqua,true)
          continue
        }
        deck(u,y+.43,d+.23,.54,.72,.125,n%3?'#20245f':'#291f66')
        if(random()<.12)continue
        const [x,,z]=point(u,0,d-.05)
        const team=random()<.32?(x+z*.3>0?'#ffbd20':'#943af5'):pick(shirt)
        fans.add(x,y+.33+random()*.06,z,team,pick(skin),pick(hair),.95+random()*.1)
      }
    }
    deck(0,7.43,10,44,1.16,.33,ink)
    for(const u of [-14,0,14])panel(u,7.42,9.82,13.92,.88)
    deck(0,8.22,10,44,.085,.36,aqua,true)
    for(const y of [9.25,10.2])deck(0,y,6,38,.16,.18,'#3d4a6c')
    for(let u=-18;u<18;u+=1){
      rod(point(u,9.24,6),point(u+1,10.21,6),.063,'#4e5b86')
      if(u%4!==0)deck(u,9.55,5.84,.88,.32,.22,'#eaf8ff',true)
    }
  }
  // Ceiling: trusses with long light banks; their halos and soft beams make
  // the space read as a lit arena rather than a flat dark backdrop.
  for(let i=-15;i<=15;i+=3){
    box(i,12.5,-5,.16,.2,31,'#262a47')
    box(i,12.38,-5,.11,.04,25,'#e9f8ff',true)
    if(Math.abs(i)<=9)for(const z of [-9,-3,3])lamps.push([i,12.3,z,3.4])
  }
}

// Soft additive shafts under the main light banks, one merged draw.
function beams(scene){
  const shape=new T.CylinderGeometry(.55,2.6,11.6,24,1,true)
  shape.translate(0,-5.8,0)
  const parts=[]
  for(const x of [-6,0,6])for(const z of [-2.2,2.2]){
    const g=shape.clone()
    g.translate(x,12.3,z)
    parts.push(g)
  }
  const merged=new T.BufferGeometry()
  const count=parts.reduce((n,g)=>n+g.attributes.position.count,0)
  const position=new Float32Array(count*3),uv=new Float32Array(count*2),index=[]
  let offset=0
  for(const g of parts){
    position.set(g.attributes.position.array,offset*3)
    uv.set(g.attributes.uv.array,offset*2)
    for(const i of g.index.array)index.push(i+offset)
    offset+=g.attributes.position.count
    g.dispose()
  }
  shape.dispose()
  merged.setAttribute('position',new T.BufferAttribute(position,3))
  merged.setAttribute('uv',new T.BufferAttribute(uv,2))
  merged.setIndex(index)
  merged.computeVertexNormals()
  const material=new T.ShaderMaterial({
    uniforms:{color:{value:new T.Color('#c9d8ff')}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`varying float vFade;varying vec3 vNormal;varying vec3 vView;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vNormal=normalize(normalMatrix*normal);
        vView=normalize(-mv.xyz);
        vFade=uv.y;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`uniform vec3 color;varying float vFade;varying vec3 vNormal;varying vec3 vView;
      void main(){
        float edge=pow(abs(dot(normalize(vNormal),normalize(vView))),2.);
        gl_FragColor=vec4(color*edge*vFade*vFade*.055,1.);
      }`
  })
  const mesh=new T.Mesh(merged,material)
  mesh.renderOrder=3
  scene.add(mesh)
}
function halos(scene,lamps,map){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(lamps.flatMap(([x,y,z])=>[x,y,z]),3))
  geometry.setAttribute('size',new T.Float32BufferAttribute(lamps.map(l=>l[3]),1))
  const material=new T.ShaderMaterial({
    uniforms:{map:{value:map},color:{value:new T.Color('#dfe8ff')},scale:{value:1}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float size;uniform float scale;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=size*scale/-mv.z;
      }`,
    fragmentShader:`uniform sampler2D map;uniform vec3 color;
      void main(){gl_FragColor=vec4(color*texture2D(map,gl_PointCoord).a*.7,1.);}`
  })
  const points=new T.Points(geometry,material),size=new T.Vector2()
  points.frustumCulled=false
  points.onBeforeRender=(renderer,scene,camera)=>{
    material.uniforms.scale.value=renderer.getDrawingBufferSize(size).y*.5*camera.projectionMatrix.elements[5]
  }
  scene.add(points)
}
// A small procedural room stands in for an HDRI: dark bowl, bright ceiling
// banks and violet LED ribbons give the floor and players real reflections.
function environment(scene,renderer){
  const room=new T.Scene()
  room.background=new T.Color('#0b1022')
  const lamp=new T.MeshBasicMaterial({color:new T.Color('#ffffff').multiplyScalar(3.2)})
  const ribbonGlow=new T.MeshBasicMaterial({color:new T.Color('#7a4dff').multiplyScalar(2)})
  const aquaGlow=new T.MeshBasicMaterial({color:new T.Color(aqua).multiplyScalar(1.2)})
  const floor=new T.MeshBasicMaterial({color:'#6b4a33'})
  const bank=new T.BoxGeometry(1,1,1)
  const add=(material,x,y,z,w,h,d)=>{
    const mesh=new T.Mesh(bank,material)
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    room.add(mesh)
  }
  for(let i=-15;i<=15;i+=3)add(lamp,i,12.3,-5,.4,.1,22)
  for(const s of [-1,1]){add(ribbonGlow,s*13,7.4,0,.2,1,30);add(aquaGlow,s*13,8.2,0,.2,.15,30)}
  add(ribbonGlow,0,7.4,-17.7,44,1,.2)
  add(floor,0,-.05,0,26,.1,16)
  const pmrem=new T.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(room,.03,.1,80).texture
  scene.environmentIntensity=.5
  pmrem.dispose()
  bank.dispose()
  for(const m of [lamp,ribbonGlow,aquaGlow,floor])m.dispose()
}

export function buildVenue(scene,renderer,{crowd,mobile}={}){
  let seed=2711
  const random=()=> (seed=(Math.imul(seed,16807)>>>0))/4294967296
  scene.background=new T.Color('#070b1a')
  scene.fog=new T.Fog('#0a1026',24,58)
  const key=new T.DirectionalLight('#fff2e4',2.7)
  key.position.set(-5,15,6)
  key.castShadow=true
  key.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048)
  Object.assign(key.shadow.camera,{left:-11,right:11,top:8,bottom:-8,near:4,far:32})
  key.shadow.normalBias=.02
  key.shadow.bias=-.0003
  key.shadow.radius=3
  const rim=new T.DirectionalLight('#b59bff',1.7)
  rim.position.set(6,7,-10)
  scene.add(key,rim,new T.HemisphereLight('#c8d4ff','#3b2c46',.62))
  environment(scene,renderer)
  const art=court(random)
  art.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
  const maple=new T.MeshStandardMaterial({map:art,color:'#dcccbf',roughness:.48,metalness:0,envMapIntensity:.42})
  // Broad sun-sized highlights from the directional lights bleach the maple
  // under ACES; the lacquer sheen comes from the lamp reflections instead.
  maple.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.25;')
  }
  const floor=new T.Mesh(new T.PlaneGeometry(26,16),maple)
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(floor)
  // Dark polished apron beyond the court so tall screens never see a void.
  const apron=new T.Mesh(new T.PlaneGeometry(60,44),new T.MeshStandardMaterial({color:'#0b1124',roughness:.55,metalness:0}))
  apron.rotation.x=-Math.PI/2
  apron.position.set(0,-.01,8)
  apron.receiveShadow=true
  scene.add(apron)
  const rig=fixtures(scene),lamps=[]
  const fans=crowd(scene,{banner:'sign',tint:'#8f8ca6',size:[.66,1.14],saturation:.72})
  net(scene,rig)
  arena(scene,rig,fans,lamps,random)
  rig.flush()
  const cheer=fans.finish()
  beams(scene)
  halos(scene,lamps,glowTexture())
  return {
    exposure:1.05,
    rim:'#9d7dff',
    shade:'#05040d',
    contact:.62,
    update(t,g,dt){
      // Fans lift during long rallies and celebrate every point.
      const rally=g?.phase==='play'?Math.min(1,(g.rally||0)/8)*.35:0
      cheer.update(t,g?.phase==='point'||g?.phase==='over'?1:.05+rally,dt)
    }
  }
}
