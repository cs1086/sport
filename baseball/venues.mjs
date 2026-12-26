import { onClay as harborClay, BASE_OFFSET } from './physics.mjs?v=sport51'

// Both parks have the same walls and seats, so a ball flies, bounces and lands
// the same in either and one home run list stays fair. The choice changes what
// the players see, hear and kick up.
export const VENUES = {
  harbor: { name:'港灣球場', english:'SUNPORT PARK', note:'海風、棕櫚與燈塔', greeting:'open' },
  dome: { name:'大巨蛋', english:'TAIPEI DOME', note:'室內恆溫，鋼構穹頂', greeting:'openDome', indoors:true },
}
export const VENUE_KEY = 'baseball.venue'
export const isVenue = id => Object.hasOwn(VENUES, id)
let current = 'harbor'
export const venue = () => current
export const setCurrentVenue = id => { current = isVenue(id) ? id : 'harbor' }

// Turf runs right up to the bases in the dome. Each bag keeps a cut-out of dirt
// for the slide in and the turn out. Field metres, y towards centre field.
const R = Math.SQRT1_2
const PIT = [[-3.7,-1], [1.35,-1], [1.35,4.1], [-.9,4.1], [-3.7,1.5]]
export const PITS = [
  [BASE_OFFSET, BASE_OFFSET, R, R], [0, 2*BASE_OFFSET, -R, R], [-BASE_OFFSET, BASE_OFFSET, -R, -R],
].map(([x, y, ux, uy]) => PIT.map(([u, v]) => [x + u*ux - v*uy, y + u*uy + v*ux]))
export const HOME_CIRCLE = 4.21
export const MOUND_CIRCLE = 2.87

function inside(shape, x, y) {
  let odd = false
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, ay] = shape[i], [bx, by] = shape[j]
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd
  }
  return odd
}
const domeClay = (x, y) => x*x + y*y < HOME_CIRCLE**2 || x*x + (y - 18.44)**2 < MOUND_CIRCLE**2 ||
  PITS.some(shape => inside(shape, x, y))

// For dust and sound only. The rulings and every bounce keep using physics.mjs.
export const onClay = (x, y) => current === 'dome' ? domeClay(x, y) : harborClay(x, y)
export const surfaceOf = impact => current !== 'dome' || impact.surface === 'wall' ? impact.surface :
  domeClay(impact.x, impact.y) ? 'clay' : 'grass'
