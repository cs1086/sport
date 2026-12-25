import * as THREE from 'three'
import { POLE, WALL_HEIGHT, SIDE_HEIGHT } from './physics.mjs?v=sport50'
import { Scenery, Cards, boundary, ground, sign } from './stadium.js?v=sport50'
import { crowdAtlas, texture } from './venue.js?v=sport50'
import { DISTANCE, HEAD_METRES, HEAD_ROWS, RIBBON_METRES, SEAT_TONES, domeAds, domeBackstop, domeDirt, domeField, domeScreen, headsMap, lampGlow, ribbonMap, seatAtlas, shellMap, suiteMap } from './dome-art.js?v=sport50'

const { PI, abs, atan2, cos, hypot, max, min, sin, sqrt } = Math
const CONCRETE = 0x9f9c93, PALE = 0xb6b3a9, LEDGE = 0x8e8b82, DARK = 0x1a1d1f, PADDING = 0x82766e
const smooth = (a, b, x) => { const t = max(0, min(1, (x-a)/(b-a))); return t*t*(3-2*t) }

// The roof spans the whole bowl on a single shell, 76 m up at the crown. The
// highest fly in the physics tops out at 69 m, so no ball ever meets the steel.
// Its rim rides high over home and centre field and dips beside the poles.
const ROOF = { z:-38.5, a:105, b:87, n:2.25, crown:76, base:33, k:.86 }
const rim = t => (abs(sin(t)/ROOF.a)**ROOF.n + abs(cos(t)/ROOF.b)**ROOF.n) ** (-1/ROOF.n)
const rimHeight = t => {
  t = abs(atan2(sin(t), cos(t)))
  return t<1 ? 26.6+4.6*smooth(1,0,t) : 26.6+9.6*smooth(1,2.35,t)
}
const rimAt = (t, inward=0, y=0) => {
  const r = rim(t)-inward
  return [r*sin(t), rimHeight(t)+y, ROOF.z-r*cos(t)]
}
const cap = p => (sqrt(max(0,1-(ROOF.k*p)**2))-sqrt(1-ROOF.k**2))/(1-sqrt(1-ROOF.k**2))
function roofAt(x, z) {
  const t = atan2(x, ROOF.z-z), p = hypot(x, z-ROOF.z)/rim(t)
  const base = ROOF.base+(rimHeight(t)-ROOF.base)*p*p
  return { p, y:base+(ROOF.crown-ROOF.base)*cap(min(1,p)) }
}

// The lobby looks down on the park from above the roof. Every face keeps the
// plane of the shell it belongs to and disappears once the lens is outside.
class Steel extends Scenery {
  planes = []
  under(x, z) {
    const { y } = roofAt(x, z), e = .5
    const nx = (roofAt(x+e,z).y-roofAt(x-e,z).y)/(2*e), nz = (roofAt(x,z+e).y-roofAt(x,z-e).y)/(2*e)
    const l = hypot(nx, 1, nz)
    this.plane = [nx/l, -1/l, nz/l, (nx*x-y+nz*z)/l]
  }
  face(color, ...points) {
    super.face(color, ...points)
    for (let i=0;i<(points.length>3?6:3);i++) this.planes.push(...this.plane)
  }
  // The underside and both flanks of a chord. Nothing looks down on its top.
  beam(a, b, w, h, color, side=color) {
    const dx = b[0]-a[0], dz = b[2]-a[2], l = hypot(dx, dz)||1, u = -dz/l*w/2, v = dx/l*w/2
    const q = (p, s, y) => [p[0]+u*s, p[1]+y, p[2]+v*s]
    this.face(color, q(a,-1,0), q(b,-1,0), q(b,1,0), q(a,1,0))
    for (const s of [-1,1]) this.face(side, q(a,s,0), q(b,s,0), q(b,s,h), q(a,s,h))
  }
  finish(group, name, show) {
    const mesh = super.finish(group, name, false, true)
    mesh.geometry.setAttribute('inward', new THREE.Float32BufferAttribute(this.planes, 4))
    mesh.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, show)
      shader.vertexShader = 'attribute vec4 inward; varying vec3 steel;\n'+shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        steel = position;
        if (dot(inward.xyz, cameraPosition) < inward.w) gl_Position = vec4(0., 0., 2., 1.);`)
      // A home run sends rings of the club's colour from centre field across the ribs.
      shader.fragmentShader = 'uniform vec3 showTint; uniform vec2 show; varying vec3 steel;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float ring = distance(steel, vec3(0., 24., -118.)) - show.x * 74.;
        float glow = exp(-.0032*ring*ring) + exp(-.0032*(ring+74.)*(ring+74.)) + exp(-.0032*(ring+148.)*(ring+148.));
        diffuseColor.rgb = diffuseColor.rgb*(1.-.45*show.y) + showTint * glow * show.y;`)
    }
    return mesh
  }
}

// Bands with a repeating picture: LED ribbons, lit suites, the outer shell.
class Band {
  xyz = []
  uv = []
  rgb = []
  // Bottom left, bottom right, top right, top left, seen from the field.
  quad(a, b, c, d, u0, u1, v0=0, v1=1, shade=1) {
    this.xyz.push(...a, ...b, ...c, ...a, ...c, ...d)
    this.uv.push(u0,v0, u1,v0, u1,v1, u0,v0, u1,v1, u0,v1)
    for (let i=0;i<18;i++) this.rgb.push(shade)
  }
  finish(group, name, map, options) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3))
    map.wrapS = THREE.RepeatWrapping
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map, vertexColors:true, ...options}))
    mesh.name = name
    group.add(mesh)
    return mesh
  }
}

function bowl(group, outline, rand, lights, quiet) {
  const m = new Scenery(), trim = new Scenery(), glow = new Scenery()
  const crowd = new Cards(), seats = new Cards(), ads = new Cards()
  const ribbon = new Band(), suites = new Band(), shell = new Band(), heads = new Band()
  const n = outline.length
  const angles = outline.map(([x,z],i) => { const [u,v] = outline[(i+1)%n]; return atan2(v-z, u-x) })
  let ribbonAt = 0, suiteAt = 0, shellAt = 0
  for (let i=0;i<n;i++) {
    const [x0,z0] = outline[i], [x1,z1] = outline[(i+1)%n]
    const x = (x0+x1)/2, z = (z0+z1)/2, len = hypot(x1-x0, z1-z0), angle = angles[i]
    const arc = i<16, pole = i===16||i===22, line = i===17||i===21, eye = i===7||i===8
    for (const part of [m,trim,glow,crowd,seats,ads]) part.frame(x, z, angle)
    const L = Math.tan((angle-angles[(i+n-1)%n])*.5), R = Math.tan((angles[(i+1)%n]-angle)*.5)
    const left = d => -len/2-L*d, right = d => len/2+R*d
    const along = (d, f) => left(d)+(right(d)-left(d))*f
    const at = (d, f, y) => { const u = along(d, f); return [x+u*cos(angle)+d*sin(angle), y, z+u*sin(angle)-d*cos(angle)] }
    const span = (mesh, d1, y1, d2, y2, color, a=0, b=1) =>
      mesh.face(color, [along(d1,a),y1,-d1], [along(d1,b),y1,-d1], [along(d2,b),y2,-d2], [along(d2,a),y2,-d2])
    const wall = arc ? WALL_HEIGHT : SIDE_HEIGHT
    const bays = max(1, Math.round(len/11.5))
    // The dugouts open into the side walls, clear of the bases.
    const bench = line ? (i===17 ? [.66,.86] : [.14,.34]) : null

    function rail(d, y, a=0, b=1, tone=0x9aa0a0) {
      const u0 = along(d,a), u1 = along(d,b)
      for (const h of [.32,.66,1]) trim.panel((u0+u1)/2, y+h, -d+.03, u1-u0, .05, tone)
      for (let u=u0;u<u1;u+=2.1) trim.panel(u, y+.5, -d+.035, .055, 1, tone)
    }
    // Padded wall with a bright cap, the white parapet and the first step.
    for (const [a,b] of bench ? [[0,bench[0]],[bench[1],1]] : [[0,1]]) {
      span(m, 0, -.23, 0, wall, PADDING, a, b)
      const w = (b-a)*len, pads = max(1, Math.round(w/2.44))
      for (let j=0;j<pads;j++) {
        const u = -len/2+a*len+(j+.5)*w/pads
        trim.panel(u, wall/2, .046, w/pads-.03, wall, j%2 ? 0x867a72 : 0x7e726a)
        trim.panel(u+w/pads/2, wall/2, .062, .04, wall, 0x4a403a)
      }
    }
    span(trim, -.05, 0, -.05, .16, 0x2b2522, 0, bench?bench[0]:1)
    if (bench) span(trim, -.05, 0, -.05, .16, 0x2b2522, bench[1], 1)
    m.box(0, wall, -.11, len+.12, .15, .36, arc ? 0xf0b41e : 0xcfa52c)
    span(m, .1, wall-.1, 1.1, wall-.1, CONCRETE)
    if (!eye) span(m, .52, wall, .52, wall+.46, PALE)

    if (bench) dugout(i===17 ? 2 : 0, along(0,bench[0]), along(0,bench[1]))
    function dugout(club, a, b) {
      const mid = (a+b)/2, w = b-a, deep = -2.35
      trim.face(0x2b2624, [a,-.75,deep], [b,-.75,deep], [b,2.14,deep], [a,2.14,deep])
      trim.face(0x55504b, [a,-.75,.02], [b,-.75,.02], [b,-.75,deep], [a,-.75,deep])
      trim.face(0x1d1a19, [a,2.14,.02], [b,2.14,.02], [b,2.14,deep], [a,2.14,deep])
      for (const u of [a,b]) trim.face(0x393330, [u,-.75,.02], [u,-.75,deep], [u,2.14,deep], [u,2.14,.02])
      trim.box(mid, -.32, deep+.42, w-1, .12, .5, 0x8a6b48)
      trim.box(mid, .05, deep+.2, w-1, .5, .08, 0x8a6b48)
      glow.panel(mid, 1.98, deep+.03, w-1.4, .1, 0xffe6bd)
      m.box(mid, .4, .0, w, .92, .16, PADDING)
      m.box(mid, 1.02, 0, w, .07, .1, 0xd8d6cf)
      for (let u=a+2.4;u<b-1;u+=2.6) m.box(u, 1.5, 0, .1, 1.5, .1, 0xd8d6cf)
      m.box(mid, 2.22, -.02, w+.3, .2, .3, PALE)
      for (let u=a+1;u<b-.8;u+=.74+rand()*.62) crowd.place(u, -.5, -1.05-rand()*.7, 1.2, 1.5+rand()*.12, Math.floor(rand()*7)*8+club+Math.floor(rand()*2), 8, 8, .72, .1)
    }

    if (eye) {
      // Matte black, so the pitch stands out against it.
      span(m, .3, wall, .3, 8.9, 0x151817)
      span(m, .3, 8.9, 10.6, 9.05, 0x1c1f1e)
      for (let j=0;j<9;j++) trim.panel(left(.3)+(j+.5)*len/9, 6.15, -.26, .05, 5.5, 0x202423)
    }
    // Boards alternate with bare padding. The distance is painted at the poles.
    if (i===19) lights.backstop = sign(group, domeBackstop(), len, wall-.05, x, wall*.5, z-.085, angle).material
    else if (!eye) {
      const slots = max(1, Math.round(len/10.5))
      for (let k=0;k<slots;k++) {
        const u = (k+.5)*len/slots-len/2, marker = i===0||i===15||i===4||i===11
        if (bench && u>along(0,bench[0])-3.6 && u<along(0,bench[1])+3.6 || !arc && !line && !pole && i!==18 && i!==20) continue
        const h = marker ? 1.72 : arc ? 1.95 : 1.42
        ads.place(u, (wall-h)/2-.02, .1, h*3.2, h, marker ? DISTANCE : [0,1,4,3,2,5,6][(i*3+k*2)%7], 2, 4)
      }
    }

    function tier({ from, level, rows, rise, run, full, light, club=.16, a=0, b=1, blocks=bays, gates=false }) {
      for (let row=0;row<rows;row++) {
        const d = from+row*run, h = level+row*rise
        const u0 = along(d,a), w = along(d,b)-u0, section = w/blocks
        span(trim, d, h-rise-.026, d, h, 0x6f6d68, a, b)
        span(trim, d, h, d+run, h, 0x8d8a83, a, b)
        for (let k=0;k<blocks;k++) {
          const start = u0+k*section, gate = gates && row<3 && (k+i)%2===0
          if (gate) {
            trim.box(start+1.5, h+.34, -d-.4, 3, .72, .84, 0xb4aa95)
            if (row===1) trim.panel(start+1.5, h+.1, -d+.03, 1.5, 1.1, DARK)
          }
          const aisle = gate ? start+2.5 : start+.36, y = h+.022
          trim.face(0xb9b5aa, [aisle-.5,y,-d+.012], [aisle+.5,y,-d+.012], [aisle+.5,y,-d-run], [aisle-.5,y,-d-run])
          trim.face(0x8f8c84, [aisle-.5,h-rise,-d+.004], [aisle+.5,h-rise,-d+.004], [aisle+.5,y,-d+.004], [aisle-.5,y,-d+.004])
          if (row%2===0) trim.panel(aisle, h+.4, -d, .05, .8, 0xa9aeac)
          const room = section-(gate ? 3.3 : 1.24), count = Math.floor(room/.595)
          // One picture of heads a row, facing up. From the field only its
          // underside would show, and that is never drawn.
          const f0 = (start+section-.3-room-left(d))/(right(d)-left(d)), f1 = (start+section-.3-left(d))/(right(d)-left(d))
          const v = HEAD_ROWS.findIndex(share => share<=full+.03), pick = v<0 ? HEAD_ROWS.length-1 : v, from0 = Math.floor(rand()*32)/32
          heads.quad(at(d+.05,f0,h+.8), at(d+.05,f1,h+.8), at(d+run-.03,f1,h+.8), at(d+run-.03,f0,h+.8), from0, from0+count*.595/HEAD_METRES, 1-(pick+1)/4+.004, 1-pick/4-.004, light*.9)
          for (let s=0;s<count;s++) {
            const u = start+section-.3-(s+.5)*room/count
            const shade = light*(row>rows-5 && !arc ? .8 : 1)
            if (rand()<full) {
              const home = x>0 ? 2 : 0
              const fan = rand()<club, col = fan ? home+Math.floor(rand()*2) : rand()<.12 ? Math.floor(rand()*4) : 4+Math.floor(rand()*4)
              // The last row of the plain columns holds the harbor's empty blue seats.
              crowd.place(u, h-.05, -d-.52, 1.185, 1.37+rand()*.24+.065*sin(u), Math.floor(rand()*(col>3?7:8))*8+col, 8, 8, shade*(.72+rand()*.42), .45)
            } else {
              const pick = rand(), tone = pick<.56 ? 0 : pick<.74 ? 1 : pick<.84 ? 2 : 3
              seats.place(u, h+.02, -d-.42, .57, .86, tone, SEAT_TONES, 1, shade*(.86+rand()*.16), .2)
            }
          }
        }
      }
      return { end:from+rows*run, top:level+rows*rise }
    }
    // A pale parapet with an LED ribbon along the front of a deck.
    function fascia(d, y0, y1, led, a=0, b=1) {
      span(m, d, y0, d, y1, CONCRETE, a, b)
      span(m, d, y1, d+1.2, y1, LEDGE, a, b)
      span(trim, d+.02, y0-.02, d+3.4, y0-.02, 0x2c2e2f, a, b)
      const size = hypot(...[0,2].map(k => at(d,b,0)[k]-at(d,a,0)[k]))
      if (led) {
        const lo = y0+(y1-y0-.94)/2, u = ribbonAt/RIBBON_METRES
        ribbonAt += size
        span(trim, d-.05, lo-.07, d-.05, lo+1.01, 0x0a0d10, a, b)
        ribbon.quad(at(d-.09,a,lo), at(d-.09,b,lo), at(d-.09,b,lo+.94), at(d-.09,a,lo+.94), u, ribbonAt/RIBBON_METRES, .5, 1)
      }
      rail(d+.25, y1-.06, a, b)
    }
    // Small lamps under a deck, and the coloured columns that carry it.
    function concourse(d, y0, y1, column, a=0, b=1) {
      span(trim, d, y0, d, y1, 0x141719, a, b)
      const w = along(d,b)-along(d,a), count = max(2, Math.round(w/3.1))
      for (let j=0;j<count;j++) {
        const u = along(d,a)+(j+.5)*w/count
        trim.panel(u, (y0+y1)/2-.2, -d+.05, w/count-.5, y1-y0-1, j%3 ? 0x22282b : 0x2c3336)
        glow.panel(u, y1-.4, -d+.35, .34, .2, j%4===1 ? 0xffd79a : 0xf2f6ff)
      }
      for (let k=0;k<=bays;k++) {
        const f = k/bays
        if (f>=a-.001 && f<=b+.001) trim.box(along(d-.8,f), (y0+y1)/2, -d+.8, .46, y1-y0, .46, column)
      }
    }
    function boxes(d, y0, y1, a=0, b=1) {
      const size = hypot(...[0,2].map(k => at(d,b,0)[k]-at(d,a,0)[k])), u = suiteAt/36
      suiteAt += size
      suites.quad(at(d,a,y0), at(d,b,y0), at(d,b,y1), at(d,a,y1), u, suiteAt/36)
    }
    // The curved outer shell, from the deck below it up to the rim of the roof.
    function outer(d, y0, a=0, b=1) {
      const steps = max(1, Math.round((b-a)*len/3.4)), rows = 7
      let last
      for (let s=0;s<=steps;s++) {
        const [px,,pz] = at(d, a+(b-a)*s/steps, 0), t = atan2(px, ROOF.z-pz), [tx,ty,tz] = rimAt(t, .4)
        const column = Array.from({length:rows+1}, (_, j) => {
          const v = j/rows, out = v**1.7
          return [px+(tx-px)*out, y0+(ty-y0)*v, pz+(tz-pz)*out]
        })
        if (last) {
          const u = shellAt/5.2
          shellAt += hypot(px-last.x, pz-last.z)
          for (let j=0;j<rows;j++) shell.quad(last.column[j], column[j], column[j+1], last.column[j+1], u, shellAt/5.2, 1-j/rows, 1-(j+1)/rows)
        }
        last = { x:px, z:pz, column }
      }
    }

    // The lower bowl keeps the rake that physics.mjs drops balls onto.
    if (!eye) tier({ from:1, level:wall+.36, rows:arc?11:14, rise:.405, run:.815, full:arc?.86:.975, light:.92, club:arc?.12:.2 })
    if (arc) {
      const screen = i===6||i===9
      if (!eye) {
        fascia(10.35, 8.55, 10.4, true)
        const { end, top } = tier({ from:11.5, level:10.25, rows:8, rise:.44, run:.82, full:.6, light:.9, club:.08, gates:!screen })
        concourse(end+1.5, top-.3, top+2.1, 0x93a83d)
      } else span(trim, 11.5, 8.6, 19.6, 16, DARK)
      boxes(18.6, 15.6, 17.5)
      span(m, 18.1, 17.4, 18.1, 19.2, PALE)
      span(m, 18.1, 19.2, 20.4, 19.2, CONCRETE)
      span(trim, 18.1, 17.4, 19.6, 17.4, 0x3a3936)
      outer(20.2, 19)
      continue
    }

    concourse(13.5, 8.2, 11.9, 0x2c62b8)
    fascia(10.88, 11.6, 13.06, true)
    const second = tier({ from:12.25, level:13.41, rows:11, rise:.46, run:.782, full:.86, light:.9, club:.14, gates:false })
    // The upper decks stop short of the poles, where the shell comes down.
    const cut = line ? (i===17 ? [3/7,1] : [0,4/7]) : pole ? null : [0,1]
    const open = line ? (i===17 ? [0,3/7] : [4/7,1]) : pole ? [0,1] : null
    if (open) {
      const [a,b] = open, d = second.end+.5
      span(m, d, second.top-.4, d, second.top+3, PALE, a, b)
      const count = Math.round((b-a)*len/5.6)
      for (let k=0;k<=count;k++) trim.box(along(d,a+(b-a)*k/count), second.top+1.3, -d+.14, .62, 3.3, .3, 0xa19d92)
      span(m, d-.25, second.top+3, d+1.4, second.top+3, LEDGE, a, b)
      outer(d+.6, second.top+2.9, a, b)
    }
    if (cut) {
      const [a,b] = cut, blocks = max(1, Math.round((b-a)*bays))
      concourse(second.end+.9, second.top-.2, second.top+2.5, 0x5d6468, a, b)
      fascia(19.1, second.top+2.4, second.top+3.7, false, a, b)
      const club = tier({ from:20.1, level:second.top+3.3, rows:4, rise:.5, run:.84, full:.72, light:.86, a, b, blocks })
      boxes(club.end+.5, club.top-.3, club.top+2.6, a, b)
      fascia(21.4, club.top+2.6, club.top+4, true, a, b)
      const top = tier({ from:22.4, level:club.top+3.6, rows:9, rise:.55, run:.77, full:.52, light:.82, club:.1, a, b, blocks })
      // Raked steel carries the back of the upper deck to the rim.
      const steps = blocks*2
      let last
      for (let s=0;s<=steps;s++) {
        const f = a+(b-a)*s/steps, foot = at(top.end+.3, f, top.top-.4), t = atan2(foot[0], ROOF.z-foot[2]), head = rimAt(t, .2)
        if (last) {
          trim.frame()
          trim.face(0x24272a, last.foot, foot, head, last.head)
          const ease = (p, q, k) => p.map((v,j) => v+(q[j]-v)*k)
          for (const [p,q] of [[last.foot,head],[foot,last.head],[foot,head]]) {
            const w = .2, inner = v => [v[0]*.992, v[1]-.25, ROOF.z+(v[2]-ROOF.z)*.992]
            const e = inner(p), g = inner(q)
            trim.face(0x8f9088, [e[0]-w,e[1],e[2]], [e[0]+w,e[1],e[2]], [g[0]+w,g[1],g[2]], [g[0]-w,g[1],g[2]])
            trim.face(0x8f9088, [e[0],e[1],e[2]-w], [e[0],e[1],e[2]+w], [g[0],g[1],g[2]+w], [g[0],g[1],g[2]-w])
          }
          const girt = [ease(last.foot,last.head,.5), ease(foot,head,.5)]
          trim.face(0x777972, girt[0], girt[1], [girt[1][0],girt[1][1]+.3,girt[1][2]], [girt[0][0],girt[0][1]+.3,girt[0][2]])
          trim.frame(x, z, angle)
        }
        last = { foot, head }
      }
      // A tall fin closes off the cut end of the decks.
      if (line) {
        const f = i===17 ? a : b, side = i===17 ? -.1 : .1, d0 = 18.6, foot = second.top-.4
        const u = d => along(d,f)+side
        const [hx,hy,hz] = rimAt(atan2(at(31,f,0)[0], ROOF.z-at(31,f,0)[2]), 1)
        m.face(CONCRETE, [u(d0),foot,-d0], [u(31),foot,-31], [u(31),hy-1,-31], [u(21),club.top+4.1,-21], [u(d0),foot+4.2,-d0])
        m.face(CONCRETE, [u(d0),foot,-d0], [u(31),hy-1,-31], [u(d0),foot+4.2,-d0])
        m.face(CONCRETE, [u(d0),foot+4.2,-d0], [u(31),hy-1,-31], [u(21),club.top+4.1,-21])
        m.frame()
        m.face(0x8f8c82, at(31,f,foot), [hx,hy-1,hz], at(31,f,hy-1))
        m.frame(x, z, angle)
      }
    }
  }

  // Pale towers at the poles, each with its own screen, and the yellow poles.
  for (const part of [m,trim,glow]) part.frame()
  for (const side of [-1,1]) {
    const px = side*(POLE+12.2), pz = -POLE-6.4, turn = atan2(px, -22-pz)
    m.frame(px, pz, turn)
    trim.frame(px, pz, turn)
    glow.frame(px, pz, turn)
    m.box(0, 13.6, -1.4, 9.4, 19.6, 7.4, PALE)
    trim.panel(0, 21.4, 2.36, 7.6, 2.6, 0x23282a)
    for (let k=-3;k<=3;k++) trim.panel(k*1.18, 21.4, 2.4, .09, 2.6, 0x8b8d86)
    for (const y of [10.2,19.6]) trim.panel(0, y, 2.35, 9.4, .1, 0x9f9b8f)
    trim.box(0, 14.9, 2.5, 8.5, 4.4, .5, 0x14181b)
    glow.panel(0, 23.55, 2.4, 8.8, .14, 0xf4f8ff)
    m.frame()
    m.post(POLE*side, 0, -POLE, .15, 22.6, 0xf6a81c)
    m.frame(POLE*side, -POLE, side*PI/4)
    m.box(-side*.85, 12.9, 0, .085, 19, .08, 0xf6a81c)
    for (let y=4;y<=22.3;y+=.47) m.panel(-side*.46, y, 0, .9, .05, 0xf0a01c)
    m.frame()
    lights.towers = [...lights.towers||[], [px, pz, turn]]
  }

  m.finish(group, 'Grandstand structure')
  trim.finish(group, 'Decks, dugouts and trim')
  lights.concourse = glow.finish(group, 'Concourse lamps', false, true).material
  lights.crowd = crowd.batch(group, 'Dome crowd', crowdAtlas(rand), .34)
  lights.seats = seats.batch(group, 'Seat mosaic', seatAtlas(), .5, true)
  lights.ads = ads.batch(group, 'Padded wall sponsors', domeAds(), .5, true)
  lights.ribbon = ribbon.finish(group, 'LED ribbon', ribbonMap()).material
  lights.heads = heads.finish(group, 'Crowd from above', headsMap(rand)).material
  lights.suites = suites.finish(group, 'Hospitality suites', suiteMap(rand)).material
  const wall = shellMap(rand)
  wall.wrapS = THREE.RepeatWrapping
  wall.anisotropy = 8
  // The picture starts at the top. The shell is laid from the bottom.
  wall.flipY = false
  lights.shell = shell.finish(group, 'Outer shell', wall, {side:THREE.DoubleSide}).material
  lights.ribbon.map.anisotropy = lights.suites.map.anisotropy = 8
  if (typeof Image!=='undefined') quiet.then(() => new THREE.TextureLoader().load(new URL('./venue/crowd.webp', import.meta.url).href, map => {
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    lights.crowd.map.dispose()
    lights.crowd.map = map
    lights.crowd.needsUpdate = true
  }))
}

function roof(group, show) {
  // The skin, almost black, a little lighter where the lamps catch it.
  const skin = new THREE.BufferGeometry(), xyz = [], rgb = [], index = [], tone = new THREE.Color()
  const around = 72, rings = 12
  for (let j=0;j<=rings;j++) for (let i=0;i<=around;i++) {
    const t = i*2*PI/around, p = sin(j/rings*PI/2), r = rim(t)*p, x = r*sin(t), z = ROOF.z-r*cos(t)
    xyz.push(x, roofAt(x,z).y+3.4*(1-p*p), z)
    tone.set(0x0c0e10).lerp(new THREE.Color(0x34383a), p**7)
    rgb.push(tone.r, tone.g, tone.b)
    if (i<around&&j<rings) { const q = j*(around+1)+i; index.push(q, q+around+2, q+1, q, q+around+1, q+around+2) }
  }
  skin.setIndex(index)
  skin.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  skin.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  const lining = new THREE.Mesh(skin, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.FrontSide}))
  lining.name = 'Roof skin'
  group.add(lining)

  // Two families of arches cross on the diagonal. A lighter upper layer and
  // short webs behind them give the lattice its depth.
  const steel = new Steel(), S = 8.7, D = Math.SQRT1_2
  const point = (i, j, lift=0) => {
    const x = (i+j)*S*D, z = ROOF.z+(i-j)*S*D, { p, y } = roofAt(x, z)
    return { p, at:[x, y+lift, z] }
  }
  const paint = (p, dim=1) => tone.set(0xc3c4b6).multiplyScalar(dim*(.2+.62*p**3)).clone()
  const last = (a, b) => {
    // Cut the chord where it meets the rim.
    let lo = 0, hi = 1
    for (let k=0;k<12;k++) {
      const u = (lo+hi)/2, x = a.at[0]+(b.at[0]-a.at[0])*u, z = a.at[2]+(b.at[2]-a.at[2])*u
      if (roofAt(x,z).p<1) lo = u; else hi = u
    }
    const x = a.at[0]+(b.at[0]-a.at[0])*lo, z = a.at[2]+(b.at[2]-a.at[2])*lo
    return { p:1, at:[x, roofAt(x,z).y, z] }
  }
  const reach = Math.ceil(120/S)
  for (let i=-reach;i<=reach;i++) for (let j=-reach;j<=reach;j++) {
    const node = point(i, j)
    for (const [di,dj] of [[1,0],[0,1]]) {
      let from = node, to = point(i+di, j+dj)
      if (from.p>=1 && to.p>=1) continue
      if (from.p>=1) from = last(to, from)
      else if (to.p>=1) to = last(from, to)
      // Three pieces a bay keep the arches round.
      let previous = from.at
      for (let k=1;k<=3;k++) {
        const x = from.at[0]+(to.at[0]-from.at[0])*k/3, z = from.at[2]+(to.at[2]-from.at[2])*k/3
        const next = [x, roofAt(x,z).y, z], mx = (previous[0]+x)/2, mz = (previous[2]+z)/2, p = roofAt(mx,mz).p
        steel.under(mx, mz)
        steel.beam(previous, next, .5, .42, paint(p), paint(p,.62))
        const up = v => [v[0], v[1]+2.7*(1-p**8), v[2]]
        steel.beam(up(previous), up(next), .3, .2, paint(p,.4), paint(p,.27))
        if (k===2&&p<.97) for (const end of [previous,next]) {
          const top = up([(previous[0]+x)/2, (previous[1]+next[1])/2, (previous[2]+z)/2])
          steel.beam(end, top, .16, .14, paint(p,.52), paint(p,.36))
        }
        previous = next
      }
    }
    if (node.p<.985) {
      const [x,y,z] = node.at, c = paint(node.p,.55), h = 2.7*(1-node.p**8)
      steel.under(x, z)
      steel.face(c, [x-.11,y,z], [x+.11,y,z], [x+.11,y+h,z], [x-.11,y+h,z])
      steel.face(c, [x,y,z-.11], [x,y,z+.11], [x,y+h,z+.11], [x,y+h,z-.11])
      // Bolted hubs catch a little more light.
      steel.face(paint(node.p,1.12), [x-.42,y-.03,z-.42], [x+.42,y-.03,z-.42], [x+.42,y-.03,z+.42], [x-.42,y-.03,z+.42])
    }
  }
  steel.finish(group, 'Roof lattice', show)
}

function lamps(group, lights) {
  const rig = new Scenery(), bulbs = new Scenery(), halos = new Cards()
  const steps = 120
  for (let i=0;i<steps;i++) {
    const a = rimAt(i*2*PI/steps, 1.1, -.9), b = rimAt((i+1)*2*PI/steps, 1.1, -.9), up = v => [v[0], v[1]+1.5, v[2]]
    const lift = (v, y) => [v[0], v[1]+y, v[2]]
    rig.face(0x8d8f89, a, b, lift(b,.28), lift(a,.28))
    rig.face(0x7d7f7a, up(a), up(b), lift(up(b),.24), lift(up(a),.24))
    rig.face(0x6d6f6a, a, lift(a,.24), up(b), lift(up(b),-.24))
    // A cove of light where the shell meets the roof.
    bulbs.face(0xffffff, lift(a,-.36), lift(b,-.36), lift(b,-.2), lift(a,-.2))
  }
  const banks = 36
  for (let i=0;i<banks;i++) {
    const t = (i+.5)*2*PI/banks, [x,y,z] = rimAt(t, 1.9, -.75), turn = atan2(x, -40-z)
    for (const part of [rig,bulbs,halos]) part.frame(x, z, turn)
    rig.box(0, y+.36, -.42, 5.2, 1.9, .5, 0x2c2f31)
    for (let k=0;k<5;k++) {
      const u = (k-2)*1.02
      bulbs.face(0xfbfdff, [u-.485,y-.42,-.1], [u+.485,y-.42,-.1], [u+.485,y+1.3,.42], [u-.485,y+1.3,.42])
    }
    halos.place(0, y-8.3, .8, 25, 17.5, 0, 1, 1)
  }
  rig.finish(group, 'Lighting ring', false, true).material.side = THREE.FrontSide
  const bright = bulbs.finish(group, 'Floodlight panels', false, true)
  bright.material.side = THREE.FrontSide
  lights.lamps = bright.material
  const haze = halos.batch(group, 'Floodlight halos', lampGlow())
  Object.assign(haze, {transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, forceSinglePass:true, side:THREE.FrontSide, fog:false})
  lights.halo = haze
}

function screens(group, lights) {
  const m = new Scenery(), screen = domeScreen(group)
  const width = 26, height = width*728/1664, cy = 15.2
  m.frame(0, -111.9)
  m.box(0, cy, 0, width+1.1, height+1, 1.2, 0x202427)
  for (const s of [-1,1]) {
    m.box(0, cy+s*(height/2+.42), .1, width+1.5, .24, 1.5, 0x8d8f89)
    m.box(s*(width/2+.45), cy, .1, .26, height+1, 1.4, 0x6f726e)
    m.box(s*8.6, 8.9, -.2, 1, 2.8, 1, 0x3b3f41)
  }
  m.finish(group, 'Screen frame')
  screen.map.anisotropy = 8
  lights.display = sign(group, screen.map, width, height, 0, cy, -111.24).material
  for (const [x,z,turn] of lights.towers) {
    const d = 2.78, face = sign(group, screen.map, 8.1, 8.1*728/1664, x-d*sin(turn), 14.9, z+d*cos(turn), turn)
    face.material = lights.display
  }
  return screen
}

// Beams from the rim, paper in the air and a wave of colour through the steel.
// Only a home run sets them off, and never for reduced motion. They last until
// the hitter has slapped hands with everybody behind the plate.
const PARTY = 7.2
function party(group, show, outline, rand) {
  const beam = new THREE.ConeGeometry(5.2, 62, 20, 1, true)
  beam.translate(0, -31, 0)
  const fade = texture(4, 128, c => {
    const g = c.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#ffffff'); g.addColorStop(.25, '#8d8d8d'); g.addColorStop(1, '#000000')
    c.fillStyle = g
    c.fillRect(0, 0, 4, 128)
  })
  const light = new THREE.MeshBasicMaterial({map:fade, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, opacity:.2, fog:false})
  const beams = Array.from({length:8}, (_, i) => {
    const mesh = new THREE.Mesh(beam, light), t = [-.95,-.62,-.34,-.12,.12,.34,.62,.95][i]
    mesh.position.set(...rimAt(t, 2.4, -1))
    mesh.visible = false
    group.add(mesh)
    return mesh
  })
  // Shot up from all along the wall, starting in centre field, with a little
  // let go above the infield. Paper loses its speed at once and tumbles down.
  const count = 2200, tint = new THREE.Color(), pieces = { position:[], color:[], shot:[], own:[] }
  const guns = new THREE.Path(outline.map(([x,z]) => new THREE.Vector2(x,z))).closePath().getSpacedPoints(22)
  for (let i=0;i<count;i++) {
    const a = rand()*PI*2, {x,y:z} = guns[i%22], far = hypot(x, z+40), up = 12+27*rand(), out = 26*sqrt(rand())
    if (i%9<5) {
      const lean = up*(.12+.3*rand()), turn = atan2(-40-z, -x)+(rand()-.5)*1.2
      pieces.position.push(x*(1-.8/far), 1, z-(z+40)*.8/far)
      pieces.shot.push(lean*cos(turn), up, lean*sin(turn), hypot(x, z+122)/170+.12*rand())
    } else {
      pieces.position.push(out*cos(a), 2.5+20*rand(), out*sin(a)-19)
      pieces.shot.push(0, 0, 0, .05+.3*rand())
    }
    tint.set(i%4===1?0xffcf3a:0xffffff).toArray(pieces.color, i*3)
    pieces.own.push(rand(), i%2?0:1)
  }
  const paper = new THREE.BufferGeometry()
  for (const [name, values] of Object.entries(pieces)) paper.setAttribute(name, new THREE.Float32BufferAttribute(values, values.length/count))
  const flakes = new THREE.Points(paper, new THREE.PointsMaterial({size:.15, vertexColors:true, fog:false}))
  flakes.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, show)
    shader.vertexShader = 'attribute vec4 shot; attribute vec2 own; uniform vec2 show; uniform vec3 showTint; varying vec3 leaf;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', `
        float k = own.x, t = max(0., show.x - shot.w), spent = (1. - exp(-2.1*t)) / 2.1;
        vec3 transformed = position + shot.xyz*spent;
        transformed.y -= (1.6 + 1.5*k) * (t - spent);
        transformed.xz += .6 * min(1., t) * vec2(sin(t*(1.7+k) + 40.*k), cos(t*(1.4+k) + 70.*k));
        bool landed = transformed.y < .04;
        transformed.y = t > 0. ? max(.04, transformed.y) : -9.;
        float roll = landed ? 0. : 44.*k + t*(2. + 4.*k);
        leaf = vec3(cos(roll), sin(roll), landed ? .16 : max(.1, abs(cos(t*(4. + 7.*k) + 90.*k))));
        vColor.rgb = mix(vColor.rgb, showTint*.7, own.y);`)
      // As large as paper is, but still a speck in the widest shot and never a
      // sheet in front of the lens.
      .replace('#include <logdepthbuf_vertex>', `
        gl_PointSize = max(gl_PointSize*projectionMatrix[1][1], 15.*size) * smoothstep(1.5, 7., -mvPosition.z) * min(1., 3.*show.y);
        #include <logdepthbuf_vertex>`)
    shader.fragmentShader = 'varying vec3 leaf;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 q = mat2(leaf.x, leaf.y, -leaf.y, leaf.x) * (gl_PointCoord - .5);
        if (abs(q.x) > .33 || abs(q.y) > .46*leaf.z) discard;
        diffuseColor.rgb *= .5 + .6*leaf.z;`)
  }
  flakes.frustumCulled = false
  flakes.visible = false
  flakes.name = 'Confetti'
  group.add(flakes)
  const down = new THREE.Vector3(0,-1,0), aim = new THREE.Vector3()
  return (age, tone) => {
    const on = age!=null && age<PARTY
    flakes.visible = on
    for (const mesh of beams) mesh.visible = on
    const power = on ? min(1, age*3)*min(1, (PARTY-age)/1.4) : 0
    show.show.value.set(age ?? 0, power)
    if (!on) return
    show.showTint.value.set(tone).multiplyScalar(1.5)
    light.color.set(tone).lerp(tint.set(0xffffff), .35)
    light.opacity = .24*power
    beams.forEach((mesh, i) => {
      aim.set(34*sin(age*1.1+i*1.7), 0, -46+30*cos(age*.9+i*2.3)).sub(mesh.position).normalize()
      mesh.quaternion.setFromUnitVectors(down, aim)
    })
  }
}

// The white arc that marks the edge of the infield, painted straight on turf.
function arc(group) {
  const chalk = new Scenery(), r = 28.96, edge = atan2(27.5-18.44, 27.5)
  for (let i=0;i<64;i++) {
    const a = edge+(PI-2*edge)*(i+.5)/64
    chalk.frame(r*cos(a), -18.44-r*sin(a), PI/2-a)
    chalk.box(0, .008, 0, r*(PI-2*edge)/64+.03, .008, .1, 0xf6f7ee)
  }
  const mesh = chalk.finish(group, 'Infield arc')
  mesh.receiveShadow = true
}

export function buildDome(scene, anisotropy=8, quiet=Promise.resolve()) {
  let seed = 20231118
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const park = new THREE.Group()
  park.name = 'Taipei Dome'
  const outline = boundary(), lights = {}
  const show = { show:{value:new THREE.Vector2()}, showTint:{value:new THREE.Color()} }
  ground(park, outline, rand, min(16,anisotropy), quiet, {field:domeField, dirt:domeDirt, synthetic:true})
  arc(park)
  bowl(park, outline, rand, lights, quiet)
  roof(park, show)
  lamps(park, lights)
  const screen = screens(park, lights), celebrate = party(park, show, outline, rand)

  const still = typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion:reduce)').matches
  const crowd = park.userData.cheer, score = park.userData.setScore
  const tones = [0xff7a3d, 0x3fa4ff, 0x4fe6c4, 0xc792ff]
  let game = {}, ribbonAt = 0
  park.userData.indoors = true
  // Behind the top row, just under the rim, so the lattice shows overhead.
  park.userData.lobby = { eye:[0,41,50], at:[0,0,-41], zoom:.93 }
  park.userData.setScore = (home, away, inning, g={}) => { game = g; score(home, away, inning, g) }
  park.userData.cheer = (time, energy, dt) => {
    crowd(time, energy, dt)
    const news = screen.news(), homer = news && /HOME|SLAM/.test(news[2])
    const age = homer ? game.elapsed ?? 0 : null
    if (!still) {
      if (news) screen.beat(Math.floor((game.elapsed ?? 0)*4)%2)
      ribbonAt = (ribbonAt+max(0,dt)*(homer?.32:.028))%1
      celebrate(age, tones[game.clubs?.[game.batting ?? 0] ?? game.batting ?? 0])
    }
    lights.ribbon.map.offset.set(ribbonAt, homer?-.5:0)
    const flash = homer && !still ? .8+.35*sin(age*13) : 1
    lights.ribbon.color.setScalar(1.18*(homer?1.25*flash:1))
    lights.lamps.color.setScalar(3.3*(homer && !still ? .62+.38*flash : 1))
    lights.halo.opacity = .3*(homer && !still ? .5+.5*flash : 1)
  }
  park.userData.setTime = () => {
    lights.crowd.color.set(0xd9dbe0)
    lights.seats.color.set(0xd4d6d6)
    lights.heads.color.set(0xb9bbbd)
    lights.ads.color.set(0xd6d6d2)
    lights.backstop.color.set(0xbdbab6)
    lights.shell.color.setScalar(.8)
    lights.suites.color.setScalar(.92)
    lights.concourse.color.setScalar(1.7)
    lights.display.color.setScalar(1.08)
  }
  park.userData.setTime()
  park.userData.cheer(0, 0, 0)
  scene.add(park)
  return park
}
