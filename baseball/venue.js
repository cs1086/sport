import * as THREE from 'three'

const { PI, sin, cos } = Math
export function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function oval(c, x, y, w, h, fill, angle = 0) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, w, h, angle, 0, 2*PI)
  c.fill()
}
export function wash(c, x, y, r, rgb, alpha) {
  const g = c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0, 'rgba('+rgb+','+alpha+')')
  g.addColorStop(1, 'rgba('+rgb+',0)')
  oval(c,x,y,r,r,g)
}
export function stroke(c, color, width, ...points) {
  c.beginPath()
  c.strokeStyle = color
  c.lineWidth = width
  for (const [x,y] of points) c.lineTo(x,y)
  c.stroke()
}
export function lettering(c, value, font, fill, x, y, width) {
  c.font = font
  c.fillStyle = fill
  c.textAlign = 'center'
  c.fillText(String(value), x, y, width)
}

// World-scale markings and wear sit beneath the two tiled detail materials.
// Plane UV spans 160 metres with home plate 30 metres south of its centre.
export function fieldMap(outline, rand) {
  const size = 2048
  return texture(size,size,c=>{
    c.scale(size/160,size/160)
    c.translate(80,110)
    const rim = new Path2D()
    for (const [x,z] of outline) rim.lineTo(x,z)
    rim.closePath()
    c.lineJoin = 'round'
    c.save()
    c.clip(rim)
    const grass = c.createLinearGradient(0,-100,0,10)
    grass.addColorStop(0, '#3f753e')
    grass.addColorStop(.58, '#498446')
    grass.addColorStop(1, '#568d50')
    c.fillStyle = grass
    c.fillRect(-80,-110,160,160)
    for (const flip of [-1,1]) {
      c.save()
      c.translate(0,-19.4)
      c.rotate(PI/4*flip)
      for(let i=-12;i<=12;i++) {
        const x = i*7.86-3.93
        c.fillStyle = i%2 ? 'rgba(11,59,29,.104)' : 'rgba(167,209,125,.047)'
        c.fillRect(x,-130,7.86,260)
        c.fillStyle = 'rgba(19,48,19,.09)'
        c.fillRect(x,-130,.095,260)
        for (let j=0;j<4;j++) {
          c.fillStyle = 'rgba(23,62,14,'+(rand()*.04)+')'
          c.fillRect(x+j*1.965,-130,1.9,260)
        }
      }
      c.restore()
    }
    for(let i=0;i<250;i++) {
      wash(c,rand()*140-70,rand()*120-106,2+rand()*11,i%2?'213,225,120':'22,47,17',.08)
    }
    const earth = '#b9734d'
    const clay = new Path2D()
    // Clay infield apron, with rounded transitions at first and third.
    clay.moveTo(-20,-18)
    clay.lineTo(-27.23,-25.23)
    clay.arc(0,-18.44,28.1,-PI+.244,-.244)
    clay.lineTo(20,-18)
    clay.lineTo(0,-36.83)
    clay.closePath()
    const lanes = new Path2D()
    lanes.moveTo(-19.4,-19.4)
    lanes.lineTo(0,0)
    lanes.lineTo(19.4,-19.4)
    const bases = [[19.4,-19.4,3.87],[-19.4,-19.4,3.87],[0,-38.8,2.84],[0,-18.44,2.87],[0,0,4.21],[8.5,3,1.57],[-8.5,3,1.57]]
    for (const [width,tone,fill] of [[.37,'#596a35','#596a35'],[.17,'#735939','#735939'],[0,earth,earth]]) {
      c.lineWidth = 2.83+width
      c.strokeStyle = tone
      c.stroke(lanes)
      c.fillStyle = fill
      c.fill(clay)
      if (width) { c.lineWidth=width; c.stroke(clay) }
      for (const [x,z,r] of bases) oval(c,x,z,r+width*.5,r+width*.5,tone)
    }
    // Drag marks follow the rake around the infield.
    for(let i=0;i<140;i++) {
      c.beginPath()
      c.arc(0,-18.44,20.65+rand()*7.37,-PI+.31+rand()*.5,-.31-rand()*.5)
      c.lineWidth = .05+rand()*.09
      c.strokeStyle = i%2 ? '#653a2716' : '#ffc68119'
      c.stroke()
    }
    for (const side of [-1,1]) {
      for (let i=0;i<110;i++) {
        const u=rand()*19.4, v=rand()*18
        wash(c,side*u+rand()-.5,-u+rand()-.5,.3+rand()*.68,'248,202,162',.075)
        wash(c,side*v+rand()-.5,v-38.8,.4+rand()*.81,'248,202,162',.059)
      }
      c.save()
      c.translate(side*21.5,-8.32)
      c.rotate(-side*PI/4)
      c.globalAlpha = .78
      lettering(c,'MAO GE','italic 900 2.37px Arial, sans-serif','#faffee',0,.43,10.12)
      lettering(c,'B A S E B A L L','bold .72px Arial, sans-serif','#faffee',0,1.26,7.6)
      for (const s of [-1,1]) c.fillRect(s*3.82-.92,.86,1.84,.13)
      c.restore()
    }
    for (const [x,z,r] of bases) {
      wash(c,x,z,r*.83,'99,58,32',.38)
      wash(c,x,z,.85,'69,41,26',.46)
      for (let j=0;j<170;j++) {
        const a = rand()*PI*2, d = rand()*(r*.7)
        oval(c,x+sin(a)*d,z+cos(a)*d,.04,.09+rand()*.21,j%2?'#70372525':'#eeb27838',rand()*PI)
      }
    }
    for (const [width,color] of [[8.4,'#536333'],[7.9,'#70432c'],[7.57,'#9d5c3c'],[2.8,'#7a4731'],[.95,'#563425']]) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke(rim)
    }
    c.restore()
  })
}

// A separate close-up tile keeps chalk and individual cleat divots sharp.
export function plateMap(rand) {
  return texture(1024,1024,c=>{
    c.scale(128,128)
    c.translate(4,4)
    c.fillStyle='#b9734d'
    c.fillRect(-4,-4,8,8)
    for(let j=0;j<360;j++) {
      const x = rand()*6-3, y = rand()*6-3
      if (Math.hypot(x,y)<3.3) wash(c,x,y,.2+rand()*.56,j%2?'99,47,29':'230,168,103',.15)
    }
    for (const side of [-1,1]) {
      const x = .89*side
      for(let j=0;j<60;j++) {
        const d = rand()-.5
        stroke(c, j%2?'#ffc79113':'#75342411',.012+rand()*.047,[x+d,-1.82-rand()*.64],[x+d+.03,1.74+rand()*.28])
      }
      for(const s of [-1,1]) {
        const y = s*.39
        wash(c,x,y,.63,'81,40,24',.46)
        for(let i=0;i<22;i++){
          c.save()
          c.translate(x+(rand()-.5)*.52,y+(rand()-.5)*.49)
          c.rotate(-side*1.26+(rand()-.5)*1.26)
          oval(c,0,0,.066,.144,'#61342030')
          for(let k=0;k<7;k++){
            const dx = .043*sin(k*.9), dy = .102*cos(k*.9)
            oval(c,dx,dy,.012,.02,'#f3ac7979')
            oval(c,dx,dy+.009,.011,.017,'#552817ab')
          }
          c.restore()
        }
      }
      const chalk='#f0e7ce'
      c.strokeStyle=chalk
      c.lineWidth=.064
      c.strokeRect(x-.6,-.94,1.2,1.88)
      stroke(c,chalk,.114,[side*.968,-.968],[side*3,-3])
      for(let j=0;j<2500;j++){
        const dx=(rand()-.5)*.21, dy=(rand()-.5)*.21, edge=rand()>.5?-1:1
        const vertical=rand()<.62
        const u=vertical?x+edge*.6:x+1.2*rand()-.6
        const v=vertical?1.88*rand()-.94:.94*edge
        oval(c,u+dx,v+dy,rand()*.015,.008+rand()*.014,j%4?'#e9dcc3aa':'#b5644288')
      }
      for(let i=0;i<95;i++){
        const y=rand()*1.65-.83
        const d=x+(rand()-.5)*1.16
        oval(c,d,y,.06+rand()*.19,.01+rand()*.021,i%2?'#57301f22':'#ec975b4f',side*(rand()-.5))
      }
    }
    wash(c,0,0,.58,'44,24,18',.65)
    for(let i=0;i<7100;i++) {
      const x=rand()*6-3,y=rand()*6-3
      if(x*x+y*y<10) oval(c,x,y,.005+rand()*.009,.007,i%2?'#45180961':'#fec69183')
    }
  })
}

// The world and close-up overlays share the same shader and UV scale.
// Blending is driven by the green/red dominance of the painted terrain map.
// A synthetic field has shorter, more even blades, and its red warning track
// is turf as well.
export function fieldMaterial(map, span, offset, tiles, synthetic = false) {
  const material = new THREE.MeshStandardMaterial({map, roughness:.93, alphaTest:.44})
  // Only the shader knows these four. Whoever takes the park down needs them too.
  material.userData.tiles = [tiles.grass, tiles.clay, tiles.grassNR, tiles.clayNR]
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      detailReady:tiles.detail, groundSpan:{value:span}, groundOffset:{value:offset},
      grassColor:{value:tiles.grass}, clayColor:{value:tiles.clay},
      grassNR:{value:tiles.grassNR}, clayNR:{value:tiles.clayNR},
    })
    shader.fragmentShader = `
      uniform float groundSpan, detailReady;
      uniform vec2 groundOffset;
      uniform sampler2D grassColor, clayColor, grassNR, clayNR;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec2 metre = (vMapUv - .5) * groundSpan + groundOffset;
        vec2 turfUV = metre / ${synthetic ? '1.43' : '2.51'};
        vec2 clayUV = metre / 2.07;
        float turf = smoothstep(-.06,.04,diffuseColor.g-diffuseColor.r);
        ${synthetic ? 'turf = max(turf, smoothstep(.27,.34,diffuseColor.r-diffuseColor.g));' : ''}
        vec3 tc = texture2D(grassColor,turfUV).rgb;
        vec3 cc = texture2D(clayColor,clayUV).rgb;
        vec3 grain = mix(texture2D(clayNR,clayUV).rgb,texture2D(grassNR,turfUV).rgb,turf);
        float variation = mix(dot(cc,vec3(.33,.5,.17))/.308,dot(tc,vec3(.33,.5,.17))/.124,turf);
        diffuseColor.rgb *= clamp(mix(1.,variation,${synthetic ? '.46' : '.79'}*detailReady),.37,1.85);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.68,.99,grain.b);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec2 slope = (grain.rg * 2. - 1.) * mix(.41,${synthetic ? '.3' : '.65'},turf)*detailReady;
        normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x,0.,-slope.y));
      `)
  }
  return material
}

// 64 separately dressed spectators in a single atlas. Silhouette changes,
// sunlit shoulders and deep seat shadows stay legible at outfield distances.
export function crowdAtlas(rand) {
  const shirts = ['#ebedf1','#ece1cb','#f6f6ef','#d0d8df','#a8bfd9','#5691df','#f36339',
    '#506c86','#cb5452','#657786','#2355a0','#283358','#b0d9e3','#ffca58','#366987','#526876']
  const complexions = ['#d28c64','#e2a576','#e6b494','#f9c192','#a46240','#814830']
  const sample = colors => colors[Math.floor(rand()*colors.length)]
  return texture(1024,1024,c=>{
    c.lineJoin = c.lineCap = 'round'
    for(let i=0;i<64;i++) {
      c.save()
      c.translate(i%8*128,Math.floor(i/8)*128)
      const kit = i%8<2 ? '#2666c4' : i%8<4 ? '#e4572d' : sample(shirts)
      const skin = sample(complexions)
      const hair = sample(['#251e20','#231f29','#493126','#20262a','#312221','#6d4932'])
      const x = 64+(rand()-.5)*10, y=35+rand()*12
      const h = y+22
      const cap = sample([kit,kit,'#1d3145','#24354a','#d4ddd9'])
      const cheer = rand()
      c.beginPath()
      c.roundRect(31,76,66,50,10)
      c.fillStyle='#1d4356'
      c.fill()
      if (i<59) {
        oval(c,62,108,28,14,'#1b2939')
        for(const s of [-1,1]) {
          stroke(c,'#283246',17,[60+s*15,103],[64+s*15,123])
          oval(c,64+s*15,102,10,11,'#37495a')
        }
        stroke(c,skin,13,[x,y],[x,h+7])
        stroke(c,kit,39,[64,86],[x,h+11])
        stroke(c,kit,14,[x-18,h+8],[x+18,h+8])
        for(const s of [-1,1]) {
          const up = cheer>.8 || (cheer>.6 && s>0)
          const elbow = [x+s*29,h+(up?-9:26)]
          const hand = [x+s*(up?39:14),up?12+rand()*18:h+12+rand()*20]
          stroke(c,skin,8,[x+s*18,h+7],elbow,hand)
          oval(c,...hand,5,7,skin)
          stroke(c,kit,15,[x+s*15,h+8],[x+s*24,h+(up?1:16)])
          if(rand()<.6) stroke(c,'#ffffff85',3,[x+s*9,h+3],[x+s*22,h+7])
        }
        if (cheer>.92) stroke(c, sample(['#ff733f','#1643c0','#dee1e8']),9,[x-39,16],[x+39,15])
        if(i%3===0) lettering(c, i, '900 14px Arial','#ffffffae',x,h+22,24)
        else if(i%3===1) stroke(c,'#ffffff77',4,[x-13,h+18],[x+13,h+14])
        oval(c,x,y+1,14,16,hair)
        oval(c,x+1,y+4,12,14,skin)
        oval(c,x-3,y+4,9,14,'#55221942')
        oval(c,x-10,y+7,3,5,skin)
        oval(c,x+11,y+7,3,5,skin)
        oval(c,x-4,y+4,1.5,2,hair)
        oval(c,x+6,y+4,1.5,2,hair)
        stroke(c,'#853c30',1.7,[x-3,y+12],[x+4,y+12])
        if(rand()<.68) {
          oval(c,x,y-7,16,11,cap)
          oval(c,x+2,y-1,18,4,'#152031a0')
          oval(c,x+3,y-4,17,3,cap)
          oval(c,x+3,y-10,3,3,'#ffffffbb')
        } else oval(c,x-3,y-6,13,7,hair,-.25)
      }
      c.globalCompositeOperation='source-atop'
      const shade = c.createLinearGradient(43,45,57,125)
      shade.addColorStop(0,'#09213112')
      shade.addColorStop(.59,'#0f233878')
      shade.addColorStop(1,'#071329d7')
      c.fillStyle=shade
      c.fillRect(0,0,128,128)
      c.restore()
    }
  })
}

export function adAtlas() {
  const labels = [
    ['HARBOR', '#183b69', '#f4f9ff'], ['MAO GE', '#eedcb1', '#24344a'],
    ['SOLAR','#b74a30','#fff3da'], ['PACIFIC','#165760','#f8edce'],
    ['SUNPORT','#1d2d46','#eec165'], ['100 m','#133539','#edbc66'],
    ['BASEBALL','#4c2930','#f7dfc3'], ['SEASIDE','#284059','#bad8d6']
  ]
  return texture(1024,512,c=>{
    labels.forEach(([text,bg,fg],i)=>{
      c.save()
      c.translate(i%2*512,Math.floor(i/2)*128)
      c.fillStyle=bg
      c.fillRect(0,0,512,128)
      c.fillStyle=fg
      if(i===5) lettering(c,text,'bold 81px Arial',fg,256,91,225)
      else {
        for (let j=0;j<3;j++) {
          const x = 47+j*17
          stroke(c,fg,11,[x,92],[x+26,36])
        }
        lettering(c,text,'italic 1000 76px Arial, sans-serif',fg,295,92,342)
      }
      c.restore()
    })
  })
}

export function boardDisplay(group) {
  const display = texture(1536,640,()=>{})
  const c = display.image.getContext('2d')
  const bg = c.createLinearGradient(0,0,1536,0)
  for(const [x,tone] of [[0,'#143766'],[.38,'#0c233f'],[.5,'#10202b'],[.62,'#2b2029'],[1,'#612d2a']]) bg.addColorStop(x,tone)
  let last
  group.userData.setScore = (home=0,away=0,inning=1,g={})=>{
    const key = [home,away,inning,g.batting,g.balls,g.strikes,g.outs,g.phase==='over',g.clubs?.join(',')].join('/')
    if(key===last) return
    last=key
    c.fillStyle=bg
    c.fillRect(0,0,1536,640)
    c.fillStyle='#0b1724'
    c.fillRect(0,0,1536,104)
    c.fillRect(0,505,1536,135)
    c.fillStyle='#0f1b27'
    c.fillRect(604,104,328,401)
    c.fillStyle='#eab85a'
    c.fillRect(0,99,1536,5)
    c.fillRect(0,502,1536,5)
    lettering(c,'S U N P O R T    P A R K','900 63px Arial, sans-serif','#f4e1b9',768,72,965)
    for (const side of [-1,1]) {
      const blue = side<0, x = 768+side*466
      const id=g.clubs?.[blue?1:0]??(blue?1:0)
      const color=['#ff8868','#62c5f4','#61edcc','#dda1ff'][id]
      c.fillStyle = color
      c.fillRect(x-286,116,572,8)
      c.fillRect(x+side*215-56,44,112,9)
      c.fillRect(x+side*121-29,44,58,9)
      lettering(c,['SOLAR','HARBOR','FALCONS','THUNDER'][id],'italic 1000 94px Arial, sans-serif',color,x,220,458)
      lettering(c,blue?home:away,'1000 276px Arial, sans-serif','#f4f0df',x,465,441)
    }
    lettering(c,g.phase==='over'?'FINAL':g.batting===1?'BOT':'TOP','900 64px Arial','#f1c169',768,226,285)
    lettering(c,inning,'900 191px Arial','#f4e4c1',768,423,222)
    for (const [x,letter,num,max,tone] of [[103,'B',g.balls,3,'#63eda8'],[640,'S',g.strikes,2,'#f6ce5f'],[1125,'O',g.outs,2,'#fd755d']]) {
      lettering(c,letter,'bold 75px Arial','#bfd1e0',x,600,98)
      for(let k=0;k<max;k++) {
        const active = num>k
        oval(c,x+110+k*92,572,31,31,active?tone:'#293c50')
        if (active) wash(c,x+110+k*92,572,54,'254,235,176',.22)
      }
    }
    c.fillStyle='#06152946'
    for(let y=0;y<640;y+=6)c.fillRect(0,y,1536,1)
    display.needsUpdate=true
  }
  group.userData.setScore()
  return display
}

// The backstop fills the frame through the long centre-field lens.
// Leave the middle dark so neither a logo nor a bright stripe hides a pitch.
export function backstopMap() {
  return texture(2048,384,c=>{
    const pad=c.createLinearGradient(0,0,0,384)
    for(const [p,color] of [[0,'#061824'],[.08,'#163849'],[.22,'#183e53'],[.86,'#0a243a'],[1,'#071925']])pad.addColorStop(p,color)
    c.fillStyle=pad
    c.fillRect(0,0,2048,384)
    for(let i=0;i<8;i++){
      const x=i*256
      const seam=c.createLinearGradient(x,0,x+256,0)
      for(const [p,col] of [[0,'#041326ef'],[.015,'#f1fafe15'],[.04,'#d0fff800'],[.96,'#d0fff800'],[1,'#07101ec7']])seam.addColorStop(p,col)
      c.fillStyle=seam
      c.fillRect(x,0,256,384)
      for(const d of [10,246])stroke(c,'#09202dcc',1,[x+d,3],[x+d,381])
    }
    for(const s of [-1,1]){
      c.save()
      c.translate(1024+s*619,192)
      c.fillStyle='#081726'
      c.beginPath();c.roundRect(-315,-116,630,232,17);c.fill()
      c.strokeStyle='#305267';c.lineWidth=4;c.stroke()
      const inner=c.createLinearGradient(0,-107,0,107)
      inner.addColorStop(0,s>0?'#193557':'#0b3e4b')
      inner.addColorStop(1,s>0?'#0e2442':'#0d2b37')
      c.fillStyle=inner
      c.fillRect(-305,-106,610,212)
      c.save()
      c.beginPath();c.rect(-305,-106,610,212);c.clip()
      for(let i=-350;i<=370;i+=27)stroke(c,'#5da7b41a',10,[i-40,126],[i+40,-126])
      c.restore()
      for(const x of [-309,309])for(const y of [-109,109])oval(c,x,y,3,3,'#647780')
      c.fillStyle='#fabd5d'
      c.fillRect(-276,61,60,5);c.fillRect(216,61,60,5)
      if(s<0){
        c.beginPath();c.arc(-211,-15,53,Math.PI,Math.PI*2);c.fill()
        for(let i=0;i<3;i++)stroke(c,'#77bec7',6,[-265+i*10,i*12],[-239+i*10,-3+i*12],[-182-i*10,4+i*12],[-156-i*10,i*12])
      }else{
        c.save()
        c.translate(-218,-18); c.rotate(.18)
        oval(c,0,0,52,52,'#f6c46d')
        for(const d of [-1,1]){
          c.beginPath();c.arc(d*55,0,41,d===1?2.12:-1.02,d===1?4.16:1.02);c.lineWidth=5
          c.strokeStyle='#894135';c.stroke()
          for(let j=-2;j<=2;j++)stroke(c,'#894135',3,[d*(7+j*j*4),j*13],[d*(20+j*j*4),j*13-5])
        }
        c.restore()
      }
      lettering(c,s<0?'SUNPORT':'MAO GE','italic 900 85px Arial','#d5e4e4',63,14,393)
      lettering(c,s<0?'S E A S I D E    P A R K':'B A S E B A L L    C L U B','bold 29px Arial','#93b7cd',0,73,386)
      for(let y=-103;y<106;y+=5)stroke(c,'#0117212a',1.5,[-304,y],[304,y])
      c.restore()
    }
    for(let j=0;j<2048;j+=15)for(const y of [14,369])stroke(c,'#a4b2bc31',1,[j,y],[j+9,y])
    stroke(c,'#04151e',6,[0,361],[2048,361])
  })
}
