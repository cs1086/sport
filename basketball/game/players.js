import * as T from 'three'
import { buildAthlete, buildBall, materials, radius } from './athletes.js?v=sport11'
import { SHOOT_HOLD, FAKE_DURATION } from './sim.js?v=sport11'

const { sin, cos, PI, min, max, abs, sqrt, atan2, exp } = Math
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const down=vec(0,-1,0)
const clamp=(x,lo=0,hi=1)=>min(hi,max(lo,x))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=x=>{const u=clamp(x); return u*u*(3-2*u)}
const turn=x=>atan2(sin(x),cos(x))
const damp=(from,to,speed,dt)=>mix(from,to,1-exp(-speed*dt))

// A two-link chain with an explicit knee or elbow bending plane. Keep the
// end effector on the ball or court, with a little reach for the shoulder.
const axis=vec(), joint=vec(), segment=vec()
function aim(bone,start,end,length) {
  segment.subVectors(end,start)
  bone.position.copy(start)
  bone.scale.y=segment.length()/length
  bone.quaternion.setFromUnitVectors(down,segment.normalize())
}
function solve(first,second,start,end,pole,a,b) {
  axis.subVectors(end,start)
  const reach=max(.001,axis.length())
  axis.normalize()
  const along=(a*a-b*b+reach*reach)/(2*reach)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  joint.copy(start).addScaledVector(axis,along).addScaledVector(pole,sqrt(max(0,a*a-along*along)))
  aim(first,start,joint,a)
  aim(second,joint,end,b)
}

function shadowTexture() {
  const pixels=new Uint8Array(64*64*4)
  for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
    const d=((x-31.5)**2+(y-31.5)**2)/1024
    pixels[4*(y*64+x)+3]=255*clamp(1-d)**2.65
  }
  const texture=new T.DataTexture(pixels,64,64)
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}
function shadow(scene,map,width,depth) {
  const plane=new T.Mesh(new T.PlaneGeometry(width,depth),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  plane.rotation.order='YXZ'
  plane.rotation.x=-PI/2
  scene.add(plane)
  return plane
}

// A screen-facing ribbon behind the reaching hand on dunks and blocks. All
// buffers are allocated once; samples are stamped with simulation time, so
// a paused frame (dt=0) neither adds samples nor changes their fade.
const trailLength=18, trailLife=.24
function handTrail(scene) {
  const ring=new Float32Array(trailLength*3), times=new Float32Array(trailLength).fill(-1)
  const position=new Float32Array(trailLength*6), heading=new Float32Array(trailLength*6)
  const side=new Float32Array(trailLength*2), fade=new Float32Array(trailLength*2)
  const index=[]
  for(let i=0;i<trailLength;i++) { side[2*i]=-1; side[2*i+1]=1 }
  for(let i=0;i<trailLength-1;i++) index.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2)
  const geometry=new T.BufferGeometry()
  const dynamic=(array,size)=>new T.BufferAttribute(array,size).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',dynamic(position,3))
  geometry.setAttribute('heading',dynamic(heading,3))
  geometry.setAttribute('side',new T.BufferAttribute(side,1))
  geometry.setAttribute('fade',dynamic(fade,1))
  geometry.setIndex(index)
  const material=new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color()}},
    vertexShader:`attribute vec3 heading; attribute float side, fade; varying float vFade, vSide;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        vec3 along=(modelViewMatrix*vec4(heading,0.)).xyz;
        vec3 across=cross(along,normalize(-view.xyz));
        float span=length(across);
        view.xyz+=(span>1e-6 ? across/span : vec3(0.,1.,0.))*side*.075*fade;
        vFade=fade;
        vSide=side;
        gl_Position=projectionMatrix*view;
      }`,
    // Bright core, soft edges: the ribbon reads as a light streak, not a band.
    fragmentShader:`uniform vec3 tint; varying float vFade, vSide;
      void main(){ gl_FragColor=vec4(tint*vFade*(1.-vSide*vSide)*1.35,1.); }`,
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide, toneMapped:false
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.renderOrder=2
  scene.add(mesh)
  let head=0, count=0
  const at=k=>(head-k+trailLength)%trailLength
  return {
    tint:material.uniforms.tint.value,
    clear(){ count=0; times.fill(-1); mesh.visible=false },
    push(x,y,z,t){
      head=(head+1)%trailLength
      times[head]=t
      ring[3*head]=x; ring[3*head+1]=y; ring[3*head+2]=z
      count=Math.min(trailLength,count+1)
    },
    // Unroll the ring from the newest sample to the oldest.
    draw(t){
      let live=false
      for(let k=0;k<trailLength;k++) {
        const i=at(k), age=t-times[i]
        const f=k<count && times[i]>=0 && age>=0 && age<=trailLife ? (1-age/trailLife)*(1-k/trailLength) : 0
        if(f>0) live=true
        const newer=at(max(0,k-1)), older=at(min(count-1,k+1))
        for(let v=2*k;v<2*k+2;v++) {
          for(let c=0;c<3;c++) {
            position[3*v+c]=ring[3*i+c]
            heading[3*v+c]=ring[3*newer+c]-ring[3*older+c]
          }
          fade[v]=f
        }
      }
      mesh.visible=live
      if(!live) return
      geometry.attributes.position.needsUpdate=true
      geometry.attributes.heading.needsUpdate=true
      geometry.attributes.fade.needsUpdate=true
    }
  }
}

function animateAthlete(actor,index,scene,shadowMap) {
  const {root,style,pelvis,body,head,sides}=actor
  const scale=style.height
  for(const limb of sides) {
    limb.shadow=shadow(scene,shadowMap,.34,.63)
    limb.plant=vec()
    limb.grip=vec()
    limb.orientation=new T.Quaternion()
  }
  const ankle=vec(), hip=vec(), pole=vec(), shoulder=vec(), wrist=vec(), localBall=vec()
  const normal=vec(), fingers=vec(), handX=vec(), basis=new T.Matrix4(), gripQ=new T.Quaternion()
  const tmp=vec(), pocket=vec(), trail=handTrail(scene)
  let stride=index*.137, bounce=0, dribbleHand=-1, previousAction, yaw, run=0
  let lean=0, tilt=0, chest=0, height=.9, lastTime, lastX, lastZ, catchAge=0
  let lagX=0, lagZ=0, brace=0, hairLag=0, hairSwing=0, wasAirborne=false, landing=0
  let crouch=0

  return function pose(state,dt,ball) {
    const p=state.players[index], b=state.ball
    const {x,y,z,action,actionTime:remain}=p
    const t=state.t, has=b.owner===index, defense=index%2!==state.offense
    const reset=lastTime==null || t<lastTime || t-lastTime>.32 || Math.hypot(x-lastX,z-lastZ)>1.6
    const fake=action==='fake', aiming=action==='aim'||fake
    const dash=action==='dash', guarding=action==='guard'
    const shot=action==='shoot', dunk=action==='dunk', block=action==='block'
    const board=action==='rebound', jump=shot||dunk||block||board
    const pass=b.kind==='pass' && b.passer===index
    const receive=b.kind==='pass' && b.target===index
    const target=pass ? state.players[b.target] : null
    const heading=target ? atan2(target.x-x,target.z-z) : p.yaw
    const speed=Math.hypot(p.vx,p.vz)
    const drive=clamp(speed/4.1)
    if(reset) {
      yaw=heading
      run=drive
      lagX=p.vx
      lagZ=p.vz
      dribbleHand=-1
      catchAge=has?1:0
      previousAction=null
      landing=0
      crouch=guarding?1:0
      hairSwing=hairLag=brace=0
      trail.clear()
    }
    const held=fake?FAKE_DURATION-remain:SHOOT_HOLD-remain
    crouch=damp(crouch,guarding?1:0,24,dt)
    const active=jump||has?0:crouch
    lastTime=t; lastX=x; lastZ=z
    if(has && !catchAge) bounce=.5
    catchAge=has?catchAge+dt:0
    if(has && dash && previousAction!==action) dribbleHand*=-1
    if(!jump && wasAirborne && !reset) landing=.18
    wasAirborne=jump
    landing=max(0,landing-dt)
    const adjust=reset?1:1-exp(-dt*25)
    const yawDelta=turn(heading-yaw)
    yaw+=yawDelta*(1-exp(-dt*(shot||dunk||pass?44:dash||aiming||guarding?27:15)))
    root.position.set(x,y,z)
    root.rotation.y=yaw
    const sx=sin(yaw),cz=cos(yaw)
    const forward=speed>.01?(sx*p.vx+cz*p.vz)/speed:1
    const lateral=speed>.01?(cz*p.vx-sx*p.vz)/speed:0
    lagX=damp(lagX,p.vx,9,dt)
    lagZ=damp(lagZ,p.vz,9,dt)
    const accel=clamp(((p.vx-lagX)*sx+(p.vz-lagZ)*cz)/5,-1,1)
    const bank=clamp(((p.vx-lagX)*cz-(p.vz-lagZ)*sx)/5,-1,1)

    // Brace through shoulder contact and turn the ball away from pressure.
    let pressure=0
    for(const q of state.players) {
      if(p===q) continue
      const dx=q.x-x, dz=q.z-z
      pressure+=clamp((1.12-Math.hypot(dx,dz))/.39)*clamp((dx*cz-dz*sx)*2,-1,1)
    }
    brace=damp(brace,clamp(pressure,-1,1),14,dt)
    const swipe=action==='steal'?clamp(1-remain/.42):0
    const take=has && state.event?.type==='steal' && state.event.player===index
      ? 1-smooth((t-state.event.time)/.24) : 0
    const steal=max(take,smooth(swipe/.23)*(1-smooth((swipe-.38)/.62)))
    const stunned=action==='stun'?sin(PI*clamp(remain/.38)):0
    // Both motions pick up the dribble. A fake raises the ball to the
    // brow and brings it back down without leaving the court.
    const pump=fake?sin(PI*clamp(held/FAKE_DURATION)):0
    const dip=fake?.66*pump:aiming?smooth(held/.113):0
    const elapsed=jump?(dunk ? .70 : shot ? .56 : .58)-remain:0
    const air=jump?smooth(remain/.165)*smooth(elapsed/.091):0
    const cross=dash?smooth(1-remain/.27):0
    const stretch=dunk?smooth((elapsed-.07)/.30):0
    const cock=dunk?sin(PI*smooth(elapsed/.34)):0
    const sweep=block?smooth((elapsed-.13)/.235):0
    const contest=block?sin(PI*clamp(elapsed/.58)):0
    const gather=fake?pump:aiming?smooth(held/SHOOT_HOLD):(shot||dunk?1:0)
    const dribbling=has && !aiming && !jump
    run=damp(run,jump||aiming?0:drive,19,dt)
    const cadence=1.44+min(speed,7)*.153
    stride=(stride+dt*cadence)%1
    if(catchAge>=.127) bounce=(bounce+dt*(1.98+run*.63))%1
    const dribble=dash?abs(cos(PI*cross)):1-(2*bounce-1)**2
    const phase=2*PI*stride
    const guard=defense && !jump ? mix(.58*(1-.62*run),1,active) : 0
    const sway=sin(phase)*run
    const shift=.017*sin(3.7*t+index)
    const guardShift=sin(2.47*t+index*1.48)*guard
    const impact=sin(PI*landing/.18)
    const neutral=.929-.114*guard-.074*run-.09*steal-.07*impact-.034*abs(brace)
    const loaded=neutral-.112*dip-.073*active-.064*(dash?1:0)
    const stance=loaded+.017*run*cos(2*phase)+.58*shift
    height=mix(height,mix(stance,.975,air),adjust)
    const forwardLean=.145+.165*run*forward+.16*accel+.274*steal+.111*guard+.055*impact
    const windup=forwardLean+.221*(dash?1:0)+.118*dip-.36*stunned-.152*gather
    const airborne=dunk ? .213*stretch-.173*cock : shot?-.049:.04+.137*contest
    lean=mix(lean,mix(windup,airborne,air),adjust)
    tilt=mix(tilt,-.13*bank-.118*run*lateral+.083*brace+.036*sway-.083*steal-.105*contest-.156*stretch*air,adjust)
    const twist=.18*sway*forward+.14*brace+(dribbling ? .14*dribbleHand : 0)
    chest=mix(chest,twist-.391*steal+.294*contest+(.31*stretch-.42*cock)*air,adjust)
    pelvis.position.set(-.032*sway-.043*brace+(.026+.05*active)*guardShift,height,.082*steal)
    pelvis.rotation.set(.066,-.083*sway*forward,.021*sway)
    // Breathing depends on the simulation clock alone, so a paused frame
    // (dt=0) poses exactly as before. It fades out with effort and flight.
    const rest=(1-run)*(1-air)
    const breath=sin(2.3*t+1.7*index)*rest
    body.position.copy(pelvis.position)
    body.position.y+=.004*breath
    body.rotation.set(lean-.014*breath,chest,tilt,'YXZ')
    const look=has||shot||dunk ? atan2(-x,1.575-z) : atan2(b.x-x,b.z-z)
    const lookY=clamp(turn(look-yaw),-.51,.51)
    const eyeLift=has ? -.097 : clamp((1.22-b.y)*.118,-.48,.127)
    head.rotation.set(-lean*.82+eyeLift-.152*gather+.012*breath,-chest*.7+lookY,-tilt*.71)
    const blink=(t+.731*index)%3.84
    head.eyes.scale.y=1-.94*clamp(1-abs(blink-.079)/.061)
    if(head.braid) {
      hairLag=damp(hairLag,.61*run+.29*air+.21*accel+.12*sin(phase*2)*run,10,dt)
      hairSwing=damp(hairSwing,clamp(.4*yawDelta+.231*sway-.39*bank,-.7,.7),8,dt)
      head.braid.rotation.set(hairLag+.038*sin(4*t),0,hairSwing)
    }

    // The release coordinates match sim.js in metres, regardless of height.
    const r=radius/scale
    if(shot || dunk || aiming) {
      const transition=action!==previousAction
      if(reset)pocket.set(0,0,0)
      else if(transition)pocket.copy(localBall)
      const lift=shot?smooth(elapsed/.16):stretch
      const release=(dunk?3.25-.92:2.06)/scale
      localBall.set(mix(dribbleHand*.146,-.076,gather)*(1-lift)-.294*cock,
        mix(1.075-.125*dip,1.638+.44*shift,gather),.394)
      localBall.y=mix(localBall.y,release,lift)+.179*cock
      localBall.z=mix(localBall.z,(dunk ? .55 : .49)/scale,lift)-.376*cock
      // Preserve the bounce into the pickup, including a quick tap from
      // below the knee. A replay beginning mid-shot has no prior pocket.
      if(fake) {
        const raised=tmp.set(-.074,1.77,.37)
        if(pocket.y>0 && !reset)localBall.copy(pocket)
        localBall.lerp(raised,smooth(held/(FAKE_DURATION*.48)))
        localBall.lerp(tmp.set(dribbleHand*.445,r+dribble*(.97-r),.304),smooth(1-remain/(FAKE_DURATION*.5)))
      } else if(pocket.y>0 && !reset) {
        const gatherTime=aiming ? held : elapsed
        localBall.lerp(pocket,1-smooth(gatherTime/(aiming ? .169:.124)))
      }
    } else if(has && jump) {
      localBall.set(0,1.31+.685*air,.387)
    } else {
      const side=dash?dribbleHand*(2*cross-1):dribbleHand
      const peak=.97-.154*run-.075*abs(brace)
      localBall.set(side*(.445+.073*abs(brace)),r+dribble*(peak-r),.304+run*.189)
      if(has && catchAge<.127) localBall.lerp(tmp.set(0,1.29,.389),1-smooth(catchAge/.127))
      if(take)localBall.lerp(tmp.set(.166,.903,.788),take)
    }
    if(has) {
      ball.position.set(x+scale*(localBall.x*cz+localBall.z*sx),y+scale*localBall.y,
        z+scale*(localBall.z*cz-localBall.x*sx))
    }

    for(const l of sides) {
      const {s,upper,fore,hand,thigh,calf,shoe}=l
      const foot=(stride+(s>0 ? .5 : 0))%1
      const stanceEnd=.49-.162*run
      const swing=clamp((foot-stanceEnd)/(1-stanceEnd))
      const lift=sin(PI*swing)**1.55*run
      const excursion=min(.411,speed*stanceEnd/(cadence*2*scale))
      const legMove=foot<stanceEnd?1-2*foot/stanceEnd:2*smooth(swing)-1-.31*sin(2*PI*swing)
      // Side shuffles have a wider base and shorter steps than a sprint.
      // Keep a gap even when a defender suddenly changes direction.
      const spread=mix(.234+.113*guard,.109+.187*abs(lateral),run)+active*(.113+.127*run)
      const shuffle=clamp(lateral*excursion,-.192,.192)
      const roll=jump ? (.359+.211*cock-.135*contest)*air : lift*(.57+.47*cos(PI*swing))
      hip.set(s*.092*style.build,0,0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      ankle.set(s*spread+shuffle*legMove, .102+.235*lift,
        .088*s*(1-run)+excursion*legMove*forward-.073*lift+.289*s*steal)
      if(jump) {
        ankle.x=s*(.211-.068*air)
        ankle.y=.102+air*(dunk&&s===1 ? .36+.101*cock : .056+.107*contest)
        ankle.z=air*((dunk ? .314+.135*cock : .067+.092*contest)*s-(dunk ? .18 : .076+.127*contest))
      }
      // The raised toe and heel follow the shoe's local pitch. Clear the
      // hardwood, including the frame before the jump starts to rise.
      ankle.y=max(ankle.y,.102*cos(roll)+.186*sin(roll)-y/scale)
      // Lock a planted foot in world space until toe-off. Release the lock
      // during a pivot, snap, or collision that would overextend the ankle.
      const contact=!jump && !dash && foot<stanceEnd && run>.47
      if(contact && l.planted && !reset) {
        const dx=(l.plant.x-x)/scale, dz=(l.plant.z-z)/scale
        const px=dx*cz-dz*sx, pz=dz*cz+dx*sx
        if(Math.hypot(px-ankle.x,pz-ankle.z)<.21) {
          ankle.x=px; ankle.z=pz
        }
      }
      ankle.x=s*max(.09,s*ankle.x)
      l.plant.set(x+scale*(ankle.x*cz+ankle.z*sx),0,z+scale*(ankle.z*cz-ankle.x*sx))
      l.planted=contact
      const extension=ankle.distanceTo(hip)
      if(extension>.918) {
        const dy=hip.y-ankle.y
        const shorten=sqrt(max(0,.918**2-dy*dy)/max(.001,extension**2-dy*dy))
        ankle.x=mix(hip.x,ankle.x,shorten)
        ankle.z=mix(hip.z,ankle.z,shorten)
      }
      solve(thigh,calf,hip,ankle,pole.set((.248+.28*active)*s+.205*lateral*run,0,1),.46,.444)
      shoe.position.copy(ankle)
      const footYaw=s*(.133+.138*guard+.154*active)+lateral*.43*run
      shoe.rotation.set(roll,footYaw,0,'YXZ')
      const shadowYaw=yaw+footYaw
      l.shadow.position.set(x+scale*(ankle.x*cz+ankle.z*sx+.066*sin(shadowYaw)),.016,
        z+scale*(ankle.z*cz-ankle.x*sx+.066*cos(shadowYaw)))
      l.shadow.rotation.y=shadowYaw
      l.shadow.material.opacity=.73*exp(-12*(y+max(0,ankle.y-.102)))

      // Each hand targets the surface with its palm, then the elbow is
      // solved behind it. Finger direction remains independent of the elbow.
      shoulder.set(s*.202*style.build,.538+.034*air,0)
        .applyQuaternion(body.quaternion).add(body.position)
      if(dunk && s===-1) {
        const reach=max(0,1-scale)
        shoulder.addScaledVector(tmp.set(.029,.051+reach,.046+.46*reach),stretch*air)
      }
      if(block && s===-1) shoulder.addScaledVector(tmp.set(.024,.047,.034),contest)
      if(steal && s===1) shoulder.z+=.048*steal
      const armCycle=legMove*forward
      const lead=s*guardShift
      wrist.set(s*(mix(.262,.674,guard)-.058*lead),height+mix(-.012+.006*breath,.28,guard)+shift*s+.146*lead,
        mix(.105,.32,guard)+.125*lead)
      const shuffleArm=abs(lateral)*guard
      wrist.lerp(tmp.set(s*(.291+shuffleArm*.551),height+.287-.219*armCycle,
        .148-.374*armCycle+.292*shuffleArm),run)
      pole.set(s*.53,-.721,-.86)
      let oriented=false
      if((aiming || shot || dunk) && localBall.y<.93) {
        if(s===dribbleHand) {
          wrist.copy(localBall)
          wrist.y=max(localBall.y+r+.04,.818)
          wrist.z-=.085
          normal.set(-.166*s,-1,.159)
          fingers.set(.139*s,-.073,1)
          oriented=true
        }
      } else if(aiming || shot || dunk || (has && jump)) {
        if(dunk && s===1) {
          // The free arm counterbalances the windmill, then sweeps out
          // behind the hips while the shooting wrist rolls over the rim.
          wrist.lerp(tmp.set(.526+.173*cock,height+.238+.236*cock,-.311*stretch+.393*cock),air)
          normal.set(-.29,-.843,.432)
          fingers.set(.776,-.219,-.597)
          oriented=true
        } else {
          oriented=true
          const follow=shot?smooth((.4-remain)/.127):0
          if(s===-1 && !board) {
            normal.set(.18, .56+.41*gather,.84-.36*gather).normalize()
            fingers.set(.031,.594-.844*gather,1)
            if(dunk) {
              normal.set(.29+.391*cock,.829,.417-.194*cock).normalize()
              fingers.set(-.133*cock,-.313,.918)
            }
          } else {
            normal.set(-s,.138,.145).normalize()
            fingers.set(0,.69,.71)
          }
          // Position the palm along its actual tangent. Subtracting a
          // finger vector skewed into the ball would leave a visible gap.
          fingers.addScaledVector(normal,-normal.dot(fingers)).normalize()
          wrist.copy(localBall).addScaledVector(normal,-r-.021).addScaledVector(fingers,-.071)
          if(follow) {
            wrist.lerp(tmp.set(s<0?-.147:.459,s<0?2.082:1.76,.399),follow)
            normal.set(.08,1,0).normalize()
            fingers.set(0,-.61,1)
          }
          if(dunk && !has) {
            const slam=smooth((.33-remain)/.104)
            wrist.lerp(tmp.set(-.084,2.127,.434),slam)
            normal.lerp(tmp.set(.09,-.735,-.679),slam)
            fingers.set(.163,-.918*slam,.938)
          }
          if(jump && !has) wrist.lerp(tmp.set(.438*s,1.056,.274),1-air)
          pole.set(s*.311,-1,.51)
        }
      } else if(dribbling) {
        if(take) {
          wrist.copy(localBall).add(tmp.set(.166*s,.066,-.093))
          normal.set(-s,-.389,.521)
          fingers.set(-.224*s,-.126,.971)
          if(s===-1) wrist.lerp(tmp.set(-.556,height+.227,-.095),take)
          oriented=true
        } else if(catchAge<.127) {
          const primary=s===dribbleHand
          const tuck=smooth(catchAge/.127)
          normal.set(-s,.08,.217)
          if(primary) normal.lerp(tmp.set(-.166*s,-1,.159),tuck)
          normal.normalize()
          fingers.set(0,.27-.34*tuck,1)
          wrist.copy(localBall).addScaledVector(normal,-r-.036).addScaledVector(fingers,-.083)
          if(!primary) wrist.lerp(tmp.set(s*.498,height+.34,.419),tuck)
          oriented=true
        } else if(s*localBall.x>=0) {
          wrist.copy(localBall)
          wrist.y=max(localBall.y+r+.039,.726+.281*dribble-.115*run)
          wrist.z-=.085
          normal.set(-.166*s,-1,.159)
          fingers.set(.139*s,-.073,1)
          oriented=true
        } else {
          wrist.set(s*(.498-.072*abs(brace)),height+.296+.044*dribble,.419)
          fingers.set(.73*s,-.36,.51)
          normal.set(-s*.54,.06,.74)
          oriented=true
        }
      } else if(pass || receive) {
        wrist.set(s*.166,pass?1.297:1.35,pass ? .37+.271*smooth(b.age/.074) : .557)
        normal.set(-s*.6,.04,.88)
        fingers.set(s*.33,.714,.45)
        oriented=true
      } else if(block) {
        // Reach vertically first, then swat across the shot line at the
        // apex. The other arm and both feet trail the shoulder rotation.
        if(s===-1) {
          wrist.lerp(tmp.set(-.413+.478*sweep,2.154-.208*sweep,.173+.438*sweep),air)
          normal.set(.39,-.135-.57*sweep,1)
          fingers.set(.168+.255*sweep,1,.152+.473*sweep)
        } else {
          wrist.lerp(tmp.set(.743,1.8-.497*sweep,.166-.437*sweep),air)
          normal.set(-.249,-.413,1)
          fingers.set(.886,.431-.748*sweep,.059)
        }
        oriented=true
      } else if(board) {
        wrist.lerp(tmp.set(s*.274,2.115,.359),air)
        normal.set(-s*.26,.133,1)
        fingers.set(0,1,.157)
        oriented=true
      } else if(steal) {
        if(s===1) {
          const rake=smooth((swipe-.073)/.445)
          wrist.lerp(tmp.set(.511-.803*rake,clamp(b.y,.741,1.32)-.091*rake,.908),steal)
          normal.set(-.72,.273,.21)
          fingers.set(-.097,-.173,1)
        } else {
          wrist.lerp(tmp.set(-.661,height+.391,-.286),steal)
          normal.set(-.13,-.859,.45)
          fingers.set(-.872,-.23,-.377)
        }
        oriented=true
      } else if(guarding) {
        // Wide stance, one hand cutting off the passing lane and the
        // other tracking the low dribble. Keep both up during a shuffle.
        wrist.set(s*(.792-.041*lead),height+.54+.188*lead+shift,.293+.092*lead)
        normal.set(-.112*s,.019-.189*lead,1)
        fingers.set(.93*s,.279+.452*lead,.16)
        pole.set(.21*s,-1,-.35)
        oriented=true
      } else if(p.callTime>0 && s===1) {
        wrist.set(.402+.126*sin(t*21),1.985,.114)
      } else if(defense && run<.7) {
        normal.set(-s*.611,.156,.745); fingers.set(.814*s,.17+.424*lead,.31)
        oriented=true
      } else if(run<.63 && !stunned && !steal) {
        normal.set(-s,.12,.24); fingers.set(.16*s,-1,.3)
        oriented=true
      }
      if(stunned)wrist.lerp(tmp.set(.642*s,1.283,-.324),stunned)
      l.grip.lerp(wrist,jump||has||reset?1:adjust)
      wrist.copy(l.grip)
      // Clavicle: the shoulder girdle elevates and protracts towards a hand
      // raised overhead, so the arm is not hinged from a fixed socket.
      const overhead=smooth((wrist.y-shoulder.y+.12)/.5)
      shoulder.y+=.021*overhead+.003*breath
      shoulder.z+=.012*overhead*clamp((wrist.z-shoulder.z)*3,-1,1)
      const reach=wrist.distanceTo(shoulder)
      const followShoulder=has && jump ? min(.039,max(0,reach-.649)) : 0
      if(followShoulder)shoulder.lerp(wrist,followShoulder/reach)
      if(reach-followShoulder>.668) wrist.lerp(shoulder,1-.668/(reach-followShoulder))
      solve(upper,fore,shoulder,wrist,pole,.33,.303)
      hand.position.copy(wrist)
      if(oriented) {
        // Preserve the shooting follow-through by rotating the palm down.
        if(shot && !has && s===-1) {
          fingers.normalize()
          normal.set(0,-fingers.z,fingers.y)
        }
        normal.normalize()
        fingers.addScaledVector(normal,-normal.dot(fingers)).normalize().negate()
        handX.crossVectors(fingers,normal).normalize()
        gripQ.setFromRotationMatrix(basis.makeBasis(handX,fingers,normal))
      } else gripQ.copy(fore.quaternion)
      l.orientation.slerp(gripQ,reset||has?1:1-exp(-dt*27))
      hand.quaternion.copy(l.orientation)
    }
    // Streak the reaching hand through the top of a dunk or a block.
    const reach=sides[0].hand.position
    if(dt>0 && (dunk||block) && air>.08) {
      if(dunk) trail.tint.setRGB(1,.6,.2)
      else trail.tint.setRGB(.42,.74,1)
      trail.push(x+scale*(reach.x*cz+reach.z*sx),y+scale*reach.y,z+scale*(reach.z*cz-reach.x*sx),t)
    }
    trail.draw(t)
    previousAction=action
  }
}

// The player's own avatar rides the same joints. Its outfit replaces the
// stock athlete, whose meshes stay in place as an invisible skeleton.
const ghost=new T.MeshBasicMaterial({visible:false})
function wear(actor,avatar,scene) {
  const {root,style,body,pelvis,head,sides}=actor
  const hidden=[]
  root.traverse(node=>{if(node.isMesh)hidden.push(node)})
  for(const node of hidden)node.material=ghost
  actor.avatar=avatar
  actor.dress=()=>avatar.mount({
    root,world:scene,torso:body,hips:pelvis,head,
    sides:sides.map(l=>({s:l.s,upper:l.upper,fore:l.fore,thigh:l.thigh,shin:l.calf,foot:l.shoe})),
    shoulder:.202*style.build,lengths:{upper:.33,fore:.303,thigh:.46,shin:.444},
    fit:{torso:[1,1.09,1],hips:[1,1.05,1],head:[1.12,1.12,1.12],headAt:[0,.01,-.02],foot:[1.1,1.1,1.1],footAt:-.011}
  })
}

export function createPlayers(scene,characters,avatars=[]) {
  const mat=materials(), shadowMap=shadowTexture()
  const ball=buildBall(scene,mat), ballShadow=shadow(scene,shadowMap,.51,.51)
  const rigs=characters.map((id,index)=>buildAthlete(scene,mat,id,index))
  avatars.forEach((avatar,i)=>{if(avatar)wear(rigs[i],avatar,scene)})
  const poses=rigs.map((actor,i)=>animateAthlete(actor,i,scene,shadowMap))
  const height=scene.userData
  let spin=0
  function update(state,dt=1/60) {
    const delta=clamp(dt,0,.08), b=state.ball
    if(b.owner<0)ball.position.set(b.x,max(radius,b.y),b.z)
    for(const pose of poses)pose(state,delta,ball)
    rigs.forEach(({avatar},i)=>{
      if(!avatar)return
      const won=state.phase==='over'&&state.winner===i%2, scored=state.event?.type==='score'&&state.event.player===i&&state.t-state.event.time<1.6
      avatar.mood(won||scored?'happy':'calm')
      avatar.update(state.t,delta,{height:height.pixels})
    })
    // Pass simulation connects player centres. Start and end at their hands
    // while preserving the trajectory and timing between those contacts.
    if(b.kind==='pass') {
      const q=state.players[b.target]
      const dx=q.x-b.startX, dz=q.z-b.startZ
      const length=Math.hypot(dx,dz)
      if(length>.001) {
        const reach=min(.48,length*.3)
        const from=smooth(1-b.age/.09)
        const to=smooth(1-(b.duration-b.age)/.09)
        const offset=(from-to)*reach/length
        ball.position.x+=offset*dx
        ball.position.z+=offset*dz
      }
    }
    spin+=delta*(b.owner<0 ? 10.1 : b.kind==='held' && !['aim','fake'].includes(state.players[b.owner].action) ? 1.6 : 0)
    ball.rotation.set(spin,.33,spin*.231)
    ballShadow.position.set(ball.position.x,.018,ball.position.z)
    ballShadow.scale.setScalar(1+ball.position.y*.32)
    ballShadow.material.opacity=.64/(1+ball.position.y*.91)
  }
  update.roots=rigs.map(actor=>actor.root)
  update.ball=ball
  // Clear the floor for a walk-in and put every avatar back on its rig after.
  update.show=on=>{
    for(const {root,sides} of rigs){root.visible=on;for(const l of sides)l.shadow.visible=on}
    ball.visible=ballShadow.visible=on
  }
  update.dress=()=>{for(const actor of rigs)actor.dress?.()}
  // An avatar whose model finished downloading after tip-off steps in.
  update.wear=(i,avatar)=>{wear(rigs[i],avatar,scene);rigs[i].dress()}
  return update
}
