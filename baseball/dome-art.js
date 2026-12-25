import { oval, stroke, texture, wash } from './venue.js?v=sport45'
import { HOME_CIRCLE, MOUND_CIRCLE, PITS } from './venues.mjs?v=sport45'

const { PI, sin, cos } = Math
const HAN = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'
const LATIN = 'Barlow,"Arial Narrow",Arial,sans-serif'
const WORDS = '大巨蛋貓哥野球體育港灣藍隊烈日橘茶飲便當夜市魂全壘打滿貫三振雙殺得分熱血應援開打局上下終場'

// Paint now with whatever the device has, then once more in the headline type
// when it arrives. Nothing waits for a font.
function printed(w, h, paint) {
  const map = texture(w, h, paint)
  const c = map.image.getContext('2d')
  const again = () => { c.clearRect(0, 0, w, h); paint(c); map.needsUpdate = true }
  if (typeof document !== 'undefined' && document.fonts?.load) {
    const fonts = ['900 64px "Noto Sans TC"', 'italic 900 64px Barlow']
    if (!fonts.every(f => document.fonts.check(f, WORDS)))
      Promise.all(fonts.map(f => document.fonts.load(f, WORDS))).then(again).catch(() => {})
  }
  return map
}
function print(c, value, font, fill, x, y, width, align = 'center') {
  c.font = font
  c.fillStyle = fill
  c.textAlign = align
  c.fillText(String(value), x, y, width)
}

// One colour of turf from wall to wall, laid in rolls. The track is red turf,
// wide behind home and along the lines and thin in the outfield.
export function domeField(outline, rand) {
  const size = 2048
  return printed(size, size, c => {
    c.save()
    c.scale(size/160, size/160)
    c.translate(80, 110)
    const rim = new Path2D()
    for (const [x,z] of outline) rim.lineTo(x, z)
    rim.closePath()
    c.lineJoin = c.lineCap = 'round'
    c.save()
    c.clip(rim)
    c.fillStyle = '#bd5f41'
    c.fillRect(-80, -110, 160, 160)
    for (let i=0;i<260;i++) wash(c, rand()*150-75, rand()*122-104, 2+rand()*9, i%2?'240,160,120':'96,34,20', .06)
    // Padding for a catcher chasing a pop-up into the backstop.
    stroke(c, '#1d4b3e', 3.1, [12,9.71], [6,14], [-6,14], [-12,9.71])

    const turf = new Path2D()
    turf.arc(0, 0, 9.75, PI*.25, PI*.75)
    turf.arcTo(-65.3, -51.5, -65.3, -70, 9)
    turf.arc(0, 0, 96.1, -2.3177, -.8239)
    turf.arcTo(65.3, -51.5, 6.894, 6.894, 9)
    turf.closePath()
    c.fillStyle = '#889b5c'
    c.fill(turf)
    c.save()
    c.clip(turf)
    for (let i=-11;i<30;i++) {
      // Neighbouring rolls lean slightly different ways and catch the lamps.
      c.fillStyle = i%2 ? 'rgba(240,250,205,.03)' : 'rgba(34,50,20,.03)'
      c.fillRect(-80, 12-i*4.57, 160, 4.57)
      c.fillStyle = 'rgba(30,48,12,.13)'
      c.fillRect(-80, 12-i*4.57, 160, .055)
    }
    for (let i=0;i<330;i++) wash(c, rand()*140-70, rand()*116-104, 2+rand()*12, i%2?'214,222,160':'48,62,30', .05)
    // Black infill worked up by cleats in front of the bases and the outfielders.
    for (const [x,z,r] of [[27,-23,7],[-27,-23,7],[13,-37,8],[-13,-37,8],[0,-83,10],[-46,-66,10],[46,-66,10],[0,-28,9]])
      for (let i=0;i<9;i++) wash(c, x+(rand()-.5)*r*1.5, z+(rand()-.5)*r*1.2, r*(.3+rand()*.5), '30,42,16', .05)
    c.restore()
    c.lineWidth = .13
    c.strokeStyle = '#5d3a1d'
    c.stroke(turf)

    // Dirt only where a player slides, pitches or digs in.
    const pits = PITS.map(shape => {
      const path = new Path2D()
      for (const [x,y] of shape) path.lineTo(x, -y)
      path.closePath()
      return path
    })
    for (const [grow, fill] of [[.42,'#5f6a40'],[.2,'#7b6049'],[0,'#ad7c5e']]) {
      c.fillStyle = c.strokeStyle = fill
      c.lineWidth = .5+grow
      for (const path of pits) { c.fill(path); c.stroke(path) }
      for (const [z,r] of [[0,HOME_CIRCLE],[-18.44,MOUND_CIRCLE]]) oval(c, 0, z, r+grow*.5, r+grow*.5, fill)
    }
    for (const path of pits) {
      c.save()
      c.clip(path)
      for (const shape of PITS) for (let i=0;i<150;i++) {
        const [x,y] = shape[i%5], [u,v] = shape[(i+2)%5], t = rand()
        wash(c, x+(u-x)*t+rand()-.5, -(y+(v-y)*t)+rand()-.5, .2+rand()*.8, i%2?'240,206,176':'86,56,40', .1)
      }
      c.restore()
    }
    for (const [z,r] of [[0,HOME_CIRCLE],[-18.44,MOUND_CIRCLE]]) {
      wash(c, 0, z, r*.85, '92,62,44', .3)
      for (let j=0;j<240;j++) {
        const a = rand()*PI*2, d = rand()*r*.9
        oval(c, sin(a)*d, z+cos(a)*d, .04, .08+rand()*.2, j%2?'#6330202a':'#ecb48830', rand()*PI)
      }
    }
    for (const side of [-1,1]) {
      oval(c, side*8.5, 3, 1.27, 1.27, '#2f6d47')
      c.save()
      c.translate(side*20.1, -9.9)
      c.rotate(-side*PI/4)
      c.globalAlpha = .86
      if (side<0) print(c, '大巨蛋', '900 2.5px '+HAN, '#fbfff0', 0, .62, 12)
      else print(c, 'TAIPEI DOME', 'italic 900 2.5px '+LATIN, '#fbfff0', 0, .55, 12)
      for (const s of [-1,1]) c.fillRect(s*3.9-1.1, 1.13, 2.2, .15)
      c.restore()
    }
    c.restore()
    c.restore()
  })
}

// A cleaner, paler brown than the harbor's clay. Chalk has no colour to lose.
export function domeDirt(map) {
  const c = map.image.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalCompositeOperation = 'saturation'
  c.globalAlpha = .4
  c.fillStyle = '#808080'
  c.fillRect(0, 0, map.image.width, map.image.height)
  map.needsUpdate = true
}

// White, two greys and black, scattered at random over whole decks.
export const SEAT_TONES = 4
export function seatAtlas() {
  return texture(512, 192, c => {
    for (const [i, [face, edge, pan]] of [['#f1f2ef','#c9ccca','#b9bcba'],['#c2c5c4','#9a9e9d','#8b8f8e'],
      ['#7e8382','#5d6261','#515655'],['#33373a','#1f2224','#191b1d']].entries()) {
      c.save()
      c.translate(i*128, 0)
      c.fillStyle = '#4b4f50'
      c.fillRect(24, 140, 9, 52)
      c.fillRect(95, 140, 9, 52)
      c.beginPath(); c.roundRect(13, 8, 102, 104, 20)
      const back = c.createLinearGradient(0, 8, 0, 112)
      back.addColorStop(0, face); back.addColorStop(.72, face); back.addColorStop(1, edge)
      c.fillStyle = back
      c.fill()
      c.lineWidth = 5; c.strokeStyle = edge; c.stroke()
      c.beginPath(); c.roundRect(17, 96, 94, 58, 13)
      const seat = c.createLinearGradient(0, 96, 0, 154)
      seat.addColorStop(0, edge); seat.addColorStop(1, pan)
      c.fillStyle = seat
      c.fill()
      c.fillStyle = 'rgba(10,14,16,.35)'
      c.fillRect(17, 92, 94, 7)
      c.restore()
    }
  })
}

// The same rows from above, for the lobby and the overview: caps, hair and
// shoulders on a mosaic of seats. Fuller rows are nearer the top.
export const HEAD_ROWS = [.97,.86,.72,.52]
export const HEAD_METRES = 32*.595
export function headsMap(rand) {
  const seats = ['#e8e9e6','#e8e9e6','#e8e9e6','#b9bcbb','#767b7a','#2c3033']
  const shirts = ['#c9ccd0','#5b6470','#20242c','#7d8894','#3c5d86','#6d2f38','#4d6b5e','#a9a08e','#2456b8','#d9532a']
  const hair = ['#171416','#201a19','#2a211d','#171416','#4a3323','#1d2f55','#c3492a','#d8dbdc']
  const pick = list => list[Math.floor(rand()*list.length)]
  return texture(2048, 384, c => {
    c.fillStyle = '#4b4b48'
    c.fillRect(0, 0, 2048, 384)
    HEAD_ROWS.forEach((full, row) => {
      for (let i=0;i<32;i++) {
        c.save()
        c.translate(i*64+32, row*96+48)
        c.fillStyle = pick(seats)
        c.beginPath(); c.roundRect(-28, -44, 56, 30, 9); c.fill()
        c.beginPath(); c.roundRect(-25, -14, 50, 38, 9); c.fill()
        if (rand()<full) {
          const x = (rand()-.5)*7
          c.fillStyle = 'rgba(0,0,0,.3)'
          c.fillRect(-30, 8, 60, 34)
          oval(c, x, -8, 29, 17, pick(shirts))
          oval(c, x-9, 18, 7, 16, '#2b2f38')
          oval(c, x+9, 18, 7, 16, '#2b2f38')
          oval(c, x+2, -6, 13, 14, 'rgba(0,0,0,.35)')
          oval(c, x, -9, 12, 13, pick(hair))
        }
        c.restore()
      }
    })
  })
}

// The smooth shell above the outfield, one panel wide. It repeats sideways.
export function shellMap(rand) {
  return texture(256, 1024, c => {
    const g = c.createLinearGradient(0, 0, 0, 1024)
    for (const [at, tone] of [[0,'#6c6a62'],[.12,'#7c7a71'],[.5,'#8f8d83'],[.85,'#a09e93'],[1,'#a9a79b']]) g.addColorStop(at, tone)
    c.fillStyle = g
    c.fillRect(0, 0, 256, 1024)
    // Sprayed fireproofing: soft clouds, no streaks.
    for (let i=0;i<46;i++) wash(c, 40+rand()*176, rand()*1024, 40+rand()*60, i%2?'255,250,236':'40,38,30', .035)
    for (const [x, tone, w] of [[0,'rgba(38,36,30,.62)',3],[3,'rgba(255,250,235,.12)',2],[254,'rgba(38,36,30,.3)',2]]) {
      c.fillStyle = tone
      c.fillRect(x, 0, w, 1024)
    }
  })
}

// A row of lit boxes with guests at the glass.
export function suiteMap(rand) {
  return texture(2048, 256, c => {
    c.fillStyle = '#15181b'
    c.fillRect(0, 0, 2048, 256)
    for (let i=0;i<14;i++) {
      const x = i*2048/14, w = 2048/14, warm = rand()
      const room = c.createLinearGradient(0, 24, 0, 236)
      room.addColorStop(0, warm<.3?'#f1e6d2':'#ffd9a0')
      room.addColorStop(.34, warm<.3?'#a9a295':'#b9834c')
      room.addColorStop(1, '#2c2622')
      c.fillStyle = room
      c.fillRect(x+7, 24, w-14, 208)
      c.fillStyle = '#fff6dd'
      for (let k=0;k<3;k++) c.fillRect(x+22+k*40, 32, 24, 7)
      c.fillStyle = 'rgba(48,32,22,.5)'
      c.fillRect(x+16, 92, w*.36, 62)
      for (let k=0;k<4;k++) if (rand()<.8) {
        const px = x+24+k*(w-44)/3+rand()*8, tall = 118+rand()*26
        oval(c, px, tall, 10, 12, '#1c1512')
        c.fillStyle = ['#2c2a30','#4a3428','#1f2733','#5a5148'][Math.floor(rand()*4)]
        c.beginPath(); c.roundRect(px-17, tall+10, 34, 110, 12); c.fill()
      }
      c.fillStyle = 'rgba(210,228,240,.07)'
      c.beginPath(); c.moveTo(x+w*.5,24); c.lineTo(x+w*.78,24); c.lineTo(x+w*.46,232); c.lineTo(x+w*.18,232); c.fill()
      c.fillStyle = '#6b6f70'
      c.fillRect(x-4, 0, 8, 256)
      c.fillRect(x, 232, w, 8)
    }
    c.fillStyle = '#c9c6bc'
    c.fillRect(0, 0, 2048, 14)
    c.fillStyle = '#24282a'
    c.fillRect(0, 240, 2048, 16)
  })
}

// White-framed boards for the brown padding. The last cell is the distance,
// painted on the wall itself, so it has no board behind it.
export const DISTANCE = 7
export function domeAds() {
  const boards = [['貓哥體育','#12382f'],['HARBOR','#15396e',1],['貓哥茶飲','#1b3f2a'],['SOLAR','#a5401f',1],
    ['貓哥便當','#5b1f24'],['野球魂','#1a2d2c'],['貓哥夜市','#2d2148']]
  return printed(1024, 640, c => {
    boards.forEach(([text,bg,latin], i) => {
      c.save()
      c.translate(i%2*512, Math.floor(i/2)*160)
      c.fillStyle = '#eef0ea'
      c.fillRect(0, 0, 512, 160)
      c.fillStyle = bg
      c.fillRect(9, 9, 494, 142)
      print(c, text, (latin?'italic 900 124px '+LATIN:'900 98px '+HAN), '#f5f7f1', 256, latin?123:114, 452)
      c.restore()
    })
    c.save()
    c.translate(512, 480)
    print(c, '100', '900 italic 158px '+LATIN, '#ffc62e', 256, 134, 300)
    c.restore()
  })
}

// Two programmes on one strip: the running message and the home run show.
export const RIBBON_METRES = 48
export function ribbonMap() {
  return printed(4096, 128, c => {
    c.fillStyle = '#070d16'
    c.fillRect(0, 0, 4096, 64)
    const show = c.createLinearGradient(0, 0, 4096, 0)
    for (let i=0;i<=16;i++) show.addColorStop(i/16, i%2 ? '#ff3d1f' : '#ffb400')
    c.fillStyle = show
    c.fillRect(0, 64, 4096, 64)
    const items = [['大巨蛋','#ffd74a',HAN],['TAIPEI DOME','#e9f7ff',LATIN,1],['貓哥野球','#57e0ff',HAN],['HARBOR','#4aa8ff',LATIN,1],
      ['VS','#ffffff',LATIN,1],['SOLAR','#ff8245',LATIN,1],['熱血應援','#ffd74a',HAN],['MAO GE BASEBALL','#e9f7ff',LATIN,1]]
    let x = 120
    for (const [text, fill, family, latin] of items) {
      c.font = (latin?'italic 900 56px ':'900 46px ')+family
      c.textAlign = 'left'
      c.fillStyle = fill
      const w = c.measureText(text).width
      c.fillText(text, x, latin?51:48)
      x += w+70
      c.fillStyle = '#ff5a36'
      if (text!=='HARBOR'&&text!=='VS') { c.beginPath(); c.moveTo(x-1,20); c.lineTo(x+13,32); c.lineTo(x-1,44); c.lineTo(x-15,32); c.fill() }
      x += (4096-3350)/items.length
    }
    for (let k=0;k<6;k++) {
      print(c, k%2?'HOME RUN!':'全壘打！', k%2?'italic 900 60px '+LATIN:'900 50px '+HAN, k%2?'#fffbe6':'#1c0a05', 341+k*683, k%2?117:113, 560)
    }
    c.fillStyle = 'rgba(0,0,0,.2)'
    for (let y=0;y<128;y+=4) c.fillRect(0, y, 4096, 1)
  })
}

// The centre screen. It keeps score in the same way as the harbor board and
// cuts to a splash for a home run, a strikeout or a double play.
const CLUBS = [['SOLAR','烈日','#ff7a3d','#7c2410'],['HARBOR','港灣','#3fa4ff','#123f86'],['FALCONS','飛隼','#4fe6c4','#0f5a4e'],['THUNDER','雷霆','#c792ff','#472078']]
const SPLASH = [['滿貫','滿貫砲！','GRAND SLAM'],['全壘打','全壘打！','HOME RUN'],['三殺','三殺！','TRIPLE PLAY'],['雙殺','雙殺！','DOUBLE PLAY'],['三振','三振！','STRIKEOUT']]
export function splashOf(g) {
  if (g?.phase !== 'result') return null
  const text = g.message || ''
  if (g.ballPath?.homeRun || text.includes('全壘打')) return (g.homerTrot?.length === 4 || g.grandSlam) ? SPLASH[0] : SPLASH[1]
  return SPLASH.slice(2).find(([word]) => text.includes(word)) || null
}
export function domeScreen(group) {
  const W = 1664, H = 728
  const map = texture(W, H, () => {})
  const c = map.image.getContext('2d')
  let last, state = [0,0,1,{}]
  function board(home, away, inning, g) {
    c.fillStyle = '#04080f'
    c.fillRect(0, 0, W, H)
    const top = c.createLinearGradient(0, 0, W, 0)
    top.addColorStop(0, '#0d7f93'); top.addColorStop(.5, '#17b3c4'); top.addColorStop(1, '#0d7f93')
    c.fillStyle = top
    c.fillRect(0, 0, W, 104)
    print(c, '大巨蛋', '900 76px '+HAN, '#ffffff', 44, 79, 300, 'left')
    print(c, 'TAIPEI DOME', 'italic 900 78px '+LATIN, '#eafcff', W-44, 80, 420, 'right')
    print(c, g.phase==='over' ? '終場' : inning+'局'+(g.batting===1?'下':'上'), '900 76px '+HAN, '#fff36b', W/2, 80, 360)
    for (const side of [0,1]) {
      const id = g.clubs?.[side?0:1] ?? (side?0:1), [name, han, light, dark] = CLUBS[id]
      const x = side ? W/2+150 : 0, w = W/2-150
      const panel = c.createLinearGradient(x, 104, x, 568)
      panel.addColorStop(0, dark); panel.addColorStop(1, '#070d18')
      c.fillStyle = panel
      c.fillRect(x, 104, w, 464)
      c.fillStyle = light
      c.fillRect(x, 104, w, 10)
      print(c, name, 'italic 900 118px '+LATIN, light, x+w/2, 226, w-60)
      print(c, side?away:home, '900 330px '+LATIN, '#ffffff', x+w/2, 520, w-60)
    }
    c.fillStyle = '#0a111c'
    c.fillRect(W/2-150, 104, 300, 464)
    // Runners on a diamond, then the out lamps.
    const bases = g.bases || []
    for (const [i,[bx,by]] of [[88,300],[0,212],[-88,300]].entries()) {
      c.save()
      c.translate(W/2+bx, by)
      c.rotate(PI/4)
      c.fillStyle = bases[i] ? '#ffd23c' : '#26364a'
      c.fillRect(-42, -42, 84, 84)
      c.restore()
    }
    print(c, 'OUT', '900 74px '+LATIN, '#9db4c8', W/2, 446)
    for (let k=0;k<2;k++) oval(c, W/2-45+k*90, 506, 31, 31, g.outs>k ? '#ff4f3f' : '#26364a')
    c.fillStyle = '#0e1a5c'
    c.fillRect(0, 568, W, H-568)
    c.fillStyle = '#ffffff24'
    c.fillRect(0, 568, W, 5)
    for (const [x, letter, count, most, tone] of [[330,'B',g.balls,3,'#49ea95'],[1030,'S',g.strikes,2,'#ffd23c']]) {
      print(c, letter, '900 128px '+LATIN, '#dfe9ff', x, 694)
      for (let k=0;k<most;k++) {
        oval(c, x+120+k*112, 648, 40, 40, count>k ? tone : '#26364a')
        if (count>k) wash(c, x+120+k*112, 648, 66, '255,255,235', .25)
      }
    }
  }
  function splash([, han, english], g, beat) {
    const id = g.clubs?.[g.batting ?? 0] ?? (g.batting ?? 0)
    const defence = /PLAY|OUT/.test(english)
    const [, , light, dark] = CLUBS[defence ? g.clubs?.[1-(g.batting??0)] ?? 1-(g.batting??0) : id]
    c.fillStyle = beat ? light : dark
    c.fillRect(0, 0, W, H)
    c.save()
    c.translate(W/2, H/2)
    for (let i=0;i<24;i+=2) {
      c.fillStyle = beat ? dark+'aa' : light+'66'
      c.beginPath(); c.moveTo(0,0)
      c.arc(0, 0, W, (i+(beat?.5:0))*PI/12, (i+1+(beat?.5:0))*PI/12)
      c.fill()
    }
    c.restore()
    c.fillStyle = 'rgba(2,6,12,.62)'
    c.fillRect(0, 150, W, 428)
    print(c, han, '900 300px '+HAN, beat ? '#fff36b' : '#ffffff', W/2+18, 452, W-160)
    print(c, english, 'italic 900 118px '+LATIN, '#ffffff', W/2, 556, W-200)
  }
  function draw(beat = 0) {
    const [home, away, inning, g] = state, news = splashOf(g)
    const key = news ? news[1]+beat+g.batting : [home,away,inning,g.batting,g.balls,g.strikes,g.outs,g.bases?.map(b=>b?1:0).join(''),g.phase==='over',g.clubs?.join(',')].join('/')
    if (key === last) return
    last = key
    if (news) splash(news, g, beat)
    else board(home, away, inning, g)
    // Rows of diodes. Fine enough to disappear from the plate.
    c.fillStyle = 'rgba(0,4,10,.22)'
    for (let y=0;y<H;y+=6) c.fillRect(0, y, W, 1.5)
    map.needsUpdate = true
  }
  group.userData.setScore = (home=0, away=0, inning=1, g={}) => { state = [home,away,inning,g]; draw(state.beat) }
  draw()
  if (typeof document !== 'undefined') document.fonts?.load('900 64px "Noto Sans TC"', WORDS).then(() => { last = null; draw() }).catch(() => {})
  return { map, beat: n => draw(n), news: () => splashOf(state[3]) }
}

// Fills the frame behind the batter on the centre-field lens. The middle stays
// plain so the ball never crosses a letter.
export function domeBackstop() {
  return printed(2048, 384, c => {
    const pad = c.createLinearGradient(0, 0, 0, 384)
    for (const [p, tone] of [[0,'#4a423d'],[.1,'#7d7168'],[.85,'#6b6058'],[1,'#403833']]) pad.addColorStop(p, tone)
    c.fillStyle = pad
    c.fillRect(0, 0, 2048, 384)
    for (let i=0;i<=10;i++) {
      stroke(c, '#3a312d', 5, [i*204.8, 0], [i*204.8, 384])
      stroke(c, '#7a6e6640', 2, [i*204.8+5, 0], [i*204.8+5, 384])
    }
    for (const s of [-1,1]) {
      c.save()
      c.translate(1024+s*640, 196)
      c.fillStyle = '#e8ebe4'
      c.fillRect(-318, -124, 636, 248)
      c.fillStyle = s<0 ? '#12382f' : '#14233f'
      c.fillRect(-306, -112, 612, 224)
      if (s<0) {
        print(c, '大巨蛋', '900 132px '+HAN, '#f6f8f2', 0, 32, 560)
        print(c, 'TAIPEI DOME', 'italic 900 60px '+LATIN, '#ffc62e', 0, 90, 520)
      } else {
        print(c, '貓哥野球', '900 122px '+HAN, '#f6f8f2', 0, 30, 560)
        print(c, 'MAO GE BASEBALL', 'italic 900 56px '+LATIN, '#57c8ff', 0, 90, 520)
      }
      c.restore()
    }
    c.fillStyle = '#e6b321'
    c.fillRect(0, 0, 2048, 10)
  })
}

// A lamp bank as the lens sees it, with a hard core and faint streaks.
export function lampGlow() {
  return texture(256, 256, c => {
    wash(c, 128, 128, 126, '226,238,255', .34)
    wash(c, 128, 128, 52, '255,253,244', .85)
    for (const [w, h, a] of [[124,3,.5],[3,92,.32],[88,7,.16]]) {
      c.save()
      c.translate(128, 128)
      c.scale(w/40, h/40)
      wash(c, 0, 0, 40, '240,247,255', a)
      c.restore()
    }
  })
}
