export const roster = [
  { id:'jet', num:'07', role:'後衛', pos:'PG', en:'POINT GUARD', style:'高速突破', skill:'快速變向，切入分球', color:'#ffd323' },
  { id:'nova', num:'23', role:'前鋒', pos:'SF', en:'SMALL FORWARD', style:'外線射手', skill:'拉開空間，精準遠投', color:'#ff5798' },
  { id:'king', num:'34', role:'中鋒', pos:'C', en:'CENTER', style:'禁區霸主', skill:'強攻籃下，壓制籃板', color:'#20e1de' }
]

export function lineup(slots) {
  const choices = slots.map(slot => slot?.character)
  return slots.map((slot, i) => {
    if (slot) return { name:slot.name, character:slot.character, ...(slot.look ? { look:slot.look } : {}) }
    const missing = [0, 1, 2].filter(c => !choices.some((v, j) => j%2 === i%2 && c === v))
    const character = choices[i] = slots.length === 2 ? (choices[i^1] + 1) % 3 : missing[0]
    return { name:roster[character].id.toUpperCase(), character, bot:true }
  })
}

export const cleanName = value => typeof value === 'string'
  ? [...value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim()].slice(0,12).join('') : ''
