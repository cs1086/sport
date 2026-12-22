import * as T from 'three'

const ink = '#07152a'
const gold = '#e9ae46'
const white = '#fff9eb'
const tau = Math.PI * 2

// Isolated seed so the same floor and seats are built for every player.
export function randomSequence(seed = 261) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
}

export function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function lettering(c, text, x, y, width, height, color) {
  c.save()
  const cjk = /[一-鿿]/.test(text)
  c.font = cjk ? '900 100px "Noto Sans TC", "PingFang TC", sans-serif'
    : '900 100px Barlow, "Arial Black", sans-serif'
  c.letterSpacing = cjk ? '12px' : '7px'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.translate(x, y)
  const m = c.measureText(text)
  c.scale(width / m.width, height / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 92))
  c.fillStyle = color
  c.fillText(text, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * .5 || 0)
  c.restore()
}

function disk(c, x, y, radius, color) {
  c.beginPath()
  c.arc(x, y, radius, 0, tau)
  c.fillStyle = color
  c.fill()
}

function stripe(c, color, x, y, w, h) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

// Cat ears frame the ball seams. The same crest appears on wood, LED boards
// and stanchion padding, at sizes ranging from a few pixels to court centre.
export function crest(c, x, y, r) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  const side = [[.36,-.59], [.93,-1], [.86,-.15], [1,.2], [.35,.84]]
  for (const [u,v] of side) c.lineTo(u,v)
  c.lineTo(0,1)
  for (const [u,v] of side.reverse()) c.lineTo(-u,v)
  c.closePath()
  c.fillStyle = ink
  c.fill()
  c.lineWidth = .054
  c.strokeStyle = gold
  c.stroke()
  disk(c, 0, .12, .695, gold)
  c.strokeStyle = ink
  c.lineWidth = .068
  c.beginPath()
  c.moveTo(0, -.59)
  c.lineTo(0, .83)
  c.moveTo(-.71, .12)
  c.lineTo(.71, .12)
  for (const s of [-1, 1]) {
    c.moveTo(s * .47, -.43)
    c.quadraticCurveTo(s * .14, .08, s * .47, .67)
  }
  c.stroke()
  for (const s of [-1, 1]) {
    c.beginPath()
    c.moveTo(s * .08, .22)
    c.lineTo(s * .81, -.1)
    c.lineTo(s * .64, .31)
    c.lineTo(s * .2, .39)
    c.closePath()
    c.fillStyle = ink
    c.fill()
    c.beginPath()
    c.moveTo(s * .15, .265)
    c.lineTo(s * .58, .13)
    c.lineTo(s * .45, .28)
    c.closePath()
    c.fillStyle = white
    c.fill()
  }
  c.restore()
}

function boards(c, rand, gloss) {
  // Long, staggered maple strips. Grain follows each individual board, and
  // every board keeps its own varnish sheen in a parallel gloss canvas.
  const step = .108
  for (let x = -10; x < 10; x += step) {
    for (let z = -4 - rand() * 1.9; z < 16;) {
      const len = .84 + rand() * 1.95
      const tone = Math.floor((rand() + rand() - 1) * 22)
      const tint = Math.round(rand() * 7)
      stripe(c, `rgb(${214+tone} ${166+tone+tint} ${109+tone+tint})`, x, z, step+.012, len+.012)
      const shine = Math.round(150 + rand() * 105)
      stripe(gloss, `rgb(${shine} ${shine} ${shine})`, x, z, step+.012, len+.012)
      stripe(gloss, '#5a5a5a', x, z, .006, len)
      const drift = (rand()-.5)*.03
      for (let g = 0; g < 7; g++) {
        const a = x + .006 + rand() * (step-.012)
        c.beginPath()
        c.moveTo(a, z)
        c.bezierCurveTo(a+drift, z+.24*len, a-drift, z+.74*len, a, z+len)
        c.strokeStyle = rand() > .47 ? '#9755191b' : '#fffbe41c'
        c.lineWidth = .001 + rand() * .007
        c.stroke()
      }
      stripe(c, '#72381149', x, z, .004, len)
      stripe(c, '#6f390e57', x, z, step, .005)
      stripe(c, '#ffffe640', x + .005, z, .004, len)
      z += len
    }
  }
}

function courtPaint(c, w, h) {
  const rand = randomSequence()
  const sheen = document.createElement('canvas')
  sheen.width = w / 4
  sheen.height = h / 4
  const gloss = sheen.getContext('2d', { willReadFrequently: true })
  gloss.scale(w / 80, h / 80)
  gloss.translate(10, 4)
  c.save()
  c.scale(w / 20, h / 20)
  c.translate(10, 4)
  boards(c, rand, gloss)
  // Dark apron around the playing area, slightly stained three-point wings.
  for (const s of [-1, 1]) stripe(c, '#0a1b38fb', s*7.5, -4, s*2.5, 20)
  stripe(c, '#0a1b38fc', -7.5, -4, 15, 4)
  stripe(c, '#97501220', -7.5, 0, 15, 16)

  const rim = 1.575, radius = 6.75
  const corner = Math.acos(6.6 / radius)
  c.beginPath()
  c.moveTo(6.6, 0)
  c.arc(0, rim, radius, corner, Math.PI - corner)
  c.lineTo(-6.6, 0)
  c.fillStyle = '#fff9df35'
  c.fill()
  c.strokeStyle = ink
  c.lineWidth = .062
  c.stroke()

  const arc = (z, r, color, from=0, to=Math.PI, width=.055) => {
    c.beginPath()
    c.arc(0, z, r, from, to)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  stripe(c, '#11295af2', -2.45, 0, 4.9, 5.8)
  c.strokeStyle = gold
  c.lineWidth = .072
  c.strokeRect(-2.45, 0, 4.9, 5.8)
  c.strokeStyle = white
  c.lineWidth = .024
  c.strokeRect(-2.38, 0, 4.76, 5.73)
  arc(5.8, 1.8, ink)
  c.setLineDash([.32, .246])
  arc(5.8, 1.8, white, Math.PI, tau)
  c.setLineDash([])
  arc(rim, 1.25, white)
  for (const s of [-1, 1]) {
    stripe(c, white, s * 1.25 - .027, 1.2, .054, rim - 1.2)
    for (const z of [1.75, 2.6, 3, 3.85, 4.7, 5.55]) {
      stripe(c, ink, s * 2.49, z, s * .165, z === 2.6 ? .135 : .052)
    }
    stripe(c, gold, s * 7.5, 0, s * .085, 16)
    stripe(c, ink, s * 7.44, 0, s * .06, 16)
    stripe(c, ink, s * 7.26, 8.325, s * .24, .06)
    stripe(c, gold, s * 7.65, -1.4, s * .051, 17.5)
    stripe(c, '#384253', s * 8.85, -3.6, s * .025, 19.6)
    lettering(c, '貓哥籃球', s*4.25, -.87, 4.8, .9, white)
    crest(c, s*7.45, -.87, .54)
    c.save()
    c.translate(s * 8.19, 6.9)
    c.rotate(s * Math.PI / 2)
    lettering(c, 'MAOGE  BASKETBALL', 0, 0, 5.6, .41, gold)
    c.restore()
  }
  stripe(c, gold, -7.59, -.087, 15.18, .087)
  stripe(c, white, -7.5, 0, 15, .055)
  stripe(c, gold, -10, -1.69, 20, .03)
  stripe(c, ink, -7.5, 13.47, 15, .06)
  disk(c, 0, 13.5, 1.8, ink)
  arc(13.5, 1.79, gold, 0, tau, .075)
  arc(13.5, 1.63, '#a67c39', 0, tau, .025)
  crest(c, 0, 13.5, 1.22)

  // Heel scuffs and fine finish scratches concentrate around the paint.
  for (let i = 0; i < 620; i++) {
    const x = (rand() + rand() - 1) * 8, z = rand() * 11
    const a = rand() * tau
    c.beginPath()
    c.arc(x, z, .07 + rand() * .16, a, a + rand() * 1.2)
    c.strokeStyle = rand() > .48 ? '#ffffee29' : '#45250a27'
    c.lineWidth = rand() * .014
    c.stroke()
  }
  c.restore()

  // Alpha stores each board's varnish gloss (200..240) plus fine waviness.
  // The shader reads it as roughness and as a tiny reflection offset.
  const pixels = c.getImageData(0, 0, w, h)
  const shine = gloss.getImageData(0, 0, w / 4, h / 4).data
  const data = pixels.data
  for (let i = 0; i < data.length; i += 4) {
    const noise = (rand() - .5) * 9
    const p = i / 4, x = (p % w) >> 2, y = (p / w) >> 2
    data[i] += noise
    data[i+1] += noise
    data[i+2] += noise
    data[i+3] = 200 + shine[(y * w / 4 + x) * 4] * .157 + noise * .45
  }
  c.putImageData(pixels, 0, 0)
}

// A blurred representation of one bank of stadium lights. The floor shader
// samples it at the reflected ray's actual intersection with the far wall.
function lightingCard(c, w, h) {
  const rand = randomSequence(2945)
  stripe(c, '#010307', 0, 0, w, h)
  c.save()
  c.scale(w / 48, -h / 24)
  c.translate(24, -24)
  function glow(x, y, rx, ry, color) {
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    stripe(c, g, -1, -1, 2, 2)
    c.restore()
  }
  for (let i = 0; i < 920; i++) {
    glow(rand()*48-24, rand()*10, .12+rand()*.48, .22+rand()*.53, rand()>.6 ? '#784728' : '#36589b')
  }
  for (let i = -24; i <= 24; i+=.24) {
    glow(i, 6.25, .75, 1.04, Math.cos(i*.7) < .3 ? '#285aad' : '#b6975a')
    if (Math.sin(i * 2.6) > 0) glow(i, 6.3, .27, .76, '#c9dafe')
  }
  for (let x = -20; x <= 20; x+=8) {
    const y = 12.5 + Math.abs(x) * .12
    glow(x, y, 5, 6, '#688ac5')
    glow(x, y, 3.8, 3.65, '#b3d6ff')
    for (let i = -2; i <= 2; i++) {
      glow(x+i*.82, y, .68, 2.5, '#c1dcff')
      glow(x+i*.82, y+.14, .49, .98, '#ffffff')
    }
  }
  c.restore()
}

const varnish = /* glsl */ `
  // Project from the eye reflected beneath the playing surface.
  vec3 p = floorPoint;
  vec3 ray = p - vec3(cameraPosition.x, -cameraPosition.y, cameraPosition.z);
  float sx = ray.x < 0. ? -1. : 1.;
  float tx = (20. - sx * p.x) / max(abs(ray.x), .01);
  float tz = (16. + p.z) / max(-ray.z, .01);
  vec3 hit = p + min(tx, tz) * ray;
  float across = tx < tz ? hit.z : hit.x;
  float ripple = (boardAlpha - .9) * .45 + .022 * sin(58.18 * p.x);
  vec2 wall = vec2(across, hit.y + ripple * 4.) / vec2(48., 24.) + vec2(.5, 0.);
  vec3 reflection = texture2D(arenaCard, clamp(wall, .001, .999)).rgb;
  float grazing = 1. - normalize(ray).y;
  float intensity = (.085 + .27 * grazing * grazing) * mix(.62, 1.18, boardGloss);
  outgoingLight += reflection * intensity * (1. + 2.4 * ripple);

  // Courtside signs are much closer than the spectator tiers. Bias the mip
  // level for frosted letters that soften as they stretch over the wood.
  tx = (9.93 - sx * p.x) / max(abs(ray.x), .01);
  tz = (3.12 + p.z) / max(-ray.z, .01);
  vec3 nearHit = p + min(tx, tz) * ray;
  vec2 led = vec2((tx < tz ? nearHit.z : nearHit.x) / 9. + .5, nearHit.y + ripple);
  float mask = smoothstep(-.15, .17, led.y) * (1. - smoothstep(.7, 1.12, led.y));
  vec3 signReflection = texture2D(ledMap, vec2(fract(led.x), clamp(led.y, .0, 1.)), 2.4).rgb;
  outgoingLight += signReflection * (.036 + .13 * grazing) * mask * mix(.7, 1.15, boardGloss);
  vec2 radius = (p.xz - vec2(.0, 5.4)) / vec2(11.2, 13.5);
  outgoingLight *= 1.045 - .21 * smoothstep(.15, .86, length(radius))
    - .42 * smoothstep(.8, 1.3, length(radius));
`

// The optional low-resolution, players-only camera pass contains premultiplied
// linear RGB over transparent black. Stretch its blur along the grain.
const playerImage = /* glsl */ `
  vec4 mirrorPos = mirrorMatrix * vec4(p, 1.);
  vec2 at = mirrorPos.xy / mirrorPos.w * .5 + .5;
  at.y += ripple * .034;
  vec2 dx = vec2(.0023, 0.);
  vec2 dy = vec2(0., .0064 + grazing * .003);
  vec4 people = texture2D(mirrorMap, at) * .32 +
    (texture2D(mirrorMap, at+dx) + texture2D(mirrorMap, at-dx) +
     texture2D(mirrorMap, at+dy) + texture2D(mirrorMap, at-dy)) * .17;
  vec2 edge = smoothstep(vec2(.0), vec2(.03), min(at, 1.-at));
  outgoingLight += (people.rgb - people.a * outgoingLight) * (.1 + .08*grazing) * edge.x * edge.y;
`

// Varnished maple: each board's gloss (texture alpha) drives roughness, so the
// back light leaves a broken, board-by-board sheen instead of a flat sheet.
const glossyBoards = /* glsl */ `
  #include <roughnessmap_fragment>
  float boardAlpha = diffuseColor.a;
  float boardGloss = clamp((boardAlpha * 255. - 214.) / 26., 0., 1.);
  roughnessFactor = mix(.5, .2, boardGloss);
`

export function hardwood(scene, ledMap, reflection) {
  const map = paint(2048, 2048, courtPaint)
  map.userData.sharp = true
  const surface = new T.MeshStandardMaterial({ map, roughness: .32, metalness: 0 })
  // The floor has its own reflection model below. Keep the athletes' IBL off it.
  surface.userData.ibl = 0
  // Retain the texture on the material so the arena's disposer owns it.
  surface.lightCard = paint(1024, 512, lightingCard)
  surface.onBeforeCompile = shader => {
    shader.uniforms.arenaCard = { value: surface.lightCard }
    shader.uniforms.ledMap = { value: ledMap }
    const worldVarying = 'varying vec3 floorPoint;\n'
    shader.vertexShader = worldVarying + shader.vertexShader.replace(
      '#include <project_vertex>', 'floorPoint = (modelMatrix * vec4(transformed,1.)).xyz;\n#include <project_vertex>')
    let uniforms = worldVarying + 'uniform sampler2D arenaCard, ledMap;\n'
    if (reflection) {
      uniforms += 'uniform sampler2D mirrorMap;\nuniform mat4 mirrorMatrix;\n'
      shader.uniforms.mirrorMap = { value: reflection.map }
      shader.uniforms.mirrorMatrix = { value: reflection.matrix }
    }
    const finish = varnish + (reflection ? playerImage : '')
    // Direct lights only leave a soft board-by-board sheen. The light card
    // and mirror pass below carry the sharp reflections of the roof rigs.
    shader.fragmentShader = uniforms + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', glossyBoards)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .2 + .22 * boardGloss;')
      .replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>')
  }
  surface.customProgramCacheKey = () => reflection ? 'maple-gloss-mirrored' : 'maple-gloss'
  const court = new T.Mesh(new T.PlaneGeometry(20, 20), surface)
  court.name = 'hardwood'
  court.receiveShadow = true
  court.position.z = 6
  court.rotation.x = -Math.PI/2
  scene.add(court)
  // A tall phone can see across half-court. Reuse the far side of the map
  // in reverse after the centre logo without allocating a second texture.
  const extension = new T.PlaneGeometry(20, 15)
  const uv = extension.attributes.uv
  for (let i=0;i<uv.count;i++) uv.setY(i, .25 + .75*uv.getY(i))
  const otherEnd = new T.Mesh(extension, surface)
  otherEnd.rotation.set(-Math.PI/2,0,Math.PI)
  otherEnd.position.z = 23.5
  scene.add(otherEnd)
}
