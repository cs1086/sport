// What a player can do on the field: five abilities and six pitches, each from
// level 1 to 10. This is the one place that turns a level into metres, seconds
// and km/h, for people and for the computer's players alike.
export const TOP=10
export const ABILITIES=['power','speed','flex','stamina','control']
export const PITCH_KEYS=['fast','curve','change','slider','sinker','split']

// Every level adds the same share to the one before, so the last ones are worth
// the most. Clubs give half levels, which work just as well.
const grow=(first,top)=>level=>first*(top/first)**((level-1)/(TOP-1))

// Strength: the ball off the bat, the throw, and how fast a pitch can be.
export const topSpeed=grow(130,170)          // km/h, a fastball with a full bar
const hit=grow(.83,1.13)                     // speed off the bat on a full swing
const arm=grow(.85,1.18)                     // speed of a throw
// Speed: the legs.
const run=grow(6.9,8.7)                      // m/s between the bases
const field=grow(8.3,10.6)                   // m/s after a ball
const jump=grow(.55,1.15)                    // metres off the ground
// Being supple: reach of the bat, clean throws, and being back on one's feet.
const contact=grow(1.2,2)
const steady=grow(.75,1.7)                   // room for the second press on a throw
const stiff=grow(2/1.4,.9/1.4)               // time after a dive, a jump or a turn
const hands=grow(1.25,.75)                   // time from the glove to the throw
const eye=grow(.85,1.35)                     // how well the computer meets the ball
// The pitcher.
const tank=grow(60,190)                      // effort there is in the arm
const command=grow(.0675,.145)               // half the green part of the bar
const scatter=grow(.13,.06)                  // metres the computer misses the sign by
const spread=grow(1.03,.97)                  // how far its own choice of spots is strewn
const ride=grow(.477,3.244)                  // a fastball's: 5 to 34 cm at 140 km/h
const bend=grow(.6,1.9)                      // movement of every other pitch

const fixed=(n,digits=4)=>+n.toFixed(digits)
export const spinFor=(type,level=1)=>fixed(type==='fast'?ride(level):bend(level))

// The computer runs on set speeds, made for a player in the middle.
const STRIDE=9.4
export function ratingsFor({power=1,speed=1,flex=1,stamina=1,control=1}={}){
  return {
    power:fixed(hit(power)),heat:fixed(topSpeed(power)/topSpeed(1)),arm:fixed(arm(power)),
    run:fixed(run(speed),3),field:fixed(field(speed),3),pace:fixed(field(speed)/STRIDE),jump:fixed(jump(speed),3),
    vision:fixed(contact(flex)),steady:fixed(steady(flex)),stiff:fixed(stiff(flex)),hands:fixed(hands(flex)),eye:fixed(eye(flex)),
    tank:fixed(tank(stamina),1),control:fixed(command(control)),scatter:fixed(scatter(control)),spread:fixed(spread(control)),reach:3.5,
  }
}
// How much of the strength is in a swing. The usual one only meets the ball.
export const effortOf=swing=>.4+.6*Math.min(1,Math.max(0,(swing-.45)/.55))

// ---------- Points ----------

// The highest level somebody may train to: four at first, one more every five
// player levels, everything from level 30.
export const capAt=level=>Math.min(TOP,4+Math.floor(level/5))
export const opensAt=level=>level<=4?1:5*(level-4)
export const pointsIn=(skills,pitches)=>ABILITIES.reduce((n,k)=>n+(skills?.[k]||1)-1,0)+
  PITCH_KEYS.reduce((n,k)=>n+Math.max(0,(pitches?.[k]||0)-1),0)
export const ALL_POINTS=(ABILITIES.length+PITCH_KEYS.length)*(TOP-1)

// The computer's players have as many points as the player they belong to, and
// spend them in turn on what their job asks for. Hitters think of the mound too.
const JOBS={
  P:['control','power','fast','slider','stamina','curve'],
  C:['flex','power','speed'],'1B':['power','flex','speed'],'2B':['flex','speed','power'],
  '3B':['power','flex','speed'],SS:['flex','speed','power'],LF:['power','speed','flex'],
  CF:['speed','flex','power'],RF:['power','speed','flex'],
}
const REST=['stamina','control','fast']
export function computerBuild(pos,level){
  const skills=Object.fromEntries(ABILITIES.map(k=>[k,1])),pitches=Object.fromEntries(PITCH_KEYS.map(k=>[k,1]))
  const job=JOBS[pos],plan=pos==='P'?job:[...job,...REST],cap=capAt(level)
  let left=level
  for(const list of [plan,[...PITCH_KEYS,...ABILITIES]])for(let more=true;left&&more;){
    more=false
    for(const k of list){
      const book=k in skills?skills:pitches
      if(!left||book[k]>=cap)continue
      book[k]++;left--;more=true
    }
  }
  return {level,skills,pitches}
}
