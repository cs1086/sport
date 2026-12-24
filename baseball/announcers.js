import { hai, qing, xiang } from './voices.js?v=sport42'

// The booth. Everyone reads the same calls, with several takes of the busy
// ones, on a track of their own. Only the voice that was picked is downloaded.
export const ANNOUNCERS = {
  hai:{ name:'海叔', style:'沉穩老練', note:'資深主播，嗓音低沉溫暖，節奏穩', track:'./sound/hai.mp3?v=sport42', lines:hai },
  qing:{ name:'小晴', style:'甜美熱情', note:'年輕女聲，全壘打喊得最投入', track:'./sound/qing.mp3?v=sport42', lines:qing },
  xiang:{ name:'阿翔', style:'熱血清亮', note:'年輕男聲，越到關鍵越熱血', track:'./sound/xiang.mp3?v=sport42', lines:xiang },
}
export const ANNOUNCER_KEY = 'baseball.announcer'
export const isAnnouncer = id => Object.hasOwn(ANNOUNCERS, id)
