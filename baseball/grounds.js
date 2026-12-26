import { buildStadium } from './stadium.js?v=sport52'
import { buildDome } from './dome.js?v=sport52'
import { setCurrentVenue, venue, VENUES } from './venues.mjs?v=sport52'

const builders = { harbor:buildStadium, dome:buildDome }

// Free a park's geometry, canvases and photographs. Two parks at once would
// cost a phone more texture memory than the players do.
function dispose(park) {
  park.traverse(object => {
    object.geometry?.dispose()
    for (const material of [object.material].flat()) {
      if (!material) continue
      for (const value of [...Object.values(material), ...material.userData.tiles ?? []]) if (value?.isTexture) value.dispose()
      material.dispose()
    }
  })
}

// The ballpark, the lights and the scoreboard keep talking to this one object.
// It passes everything on to whichever park is up.
export function createGrounds(scene, anisotropy, quiet, id) {
  let park, time = 'day', score = [0, 0, 1]
  const grounds = { userData:{
    setTime(mode) { time = mode; park?.userData.setTime?.(mode) },
    setScore(...values) { score = values; park?.userData.setScore?.(...values) },
    cheer(...values) { park?.userData.cheer?.(...values) },
  } }
  // Nothing is drawn between the two builds, so the swap happens in one frame.
  grounds.show = id => {
    setCurrentVenue(id)
    if (park?.userData.venue === venue()) return false
    if (park) { park.removeFromParent(); dispose(park) }
    park = builders[venue()](scene, anisotropy, quiet)
    park.userData.venue = venue()
    park.userData.setTime?.(time)
    park.userData.setScore?.(...score)
    return true
  }
  Object.defineProperties(grounds, {
    indoors:{ get:() => !!VENUES[venue()].indoors },
    lobby:{ get:() => park?.userData.lobby },
  })
  grounds.show(id)
  return grounds
}
