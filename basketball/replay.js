// Interpolate poses between consecutive snapshots, never across a reset.
export function sample(a, b, t) {
  if (!a || t >= 1 || t < 0 || a.phase !== b.phase && b.ball.kind !== 'made') return b
  const mix = (u, v) => u + (v - u) * t
  const pose = (before, p) => ({
    ...p, x: mix(before.x, p.x), y: mix(before.y, p.y), z: mix(before.z, p.z)
  })
  return {
    ...b, t: mix(a.t, b.t),
    players: b.players.map((p, i) => {
      const before = a.players[i], player = pose(before, p)
      if (before.action === p.action) {
        player.actionTime = mix(before.actionTime, p.actionTime)
        player.charge = mix(before.charge, p.charge)
      }
      return player
    }),
    ball: a.ball.kind === b.ball.kind || b.ball.kind === 'made' ? pose(a.ball, b.ball) : b.ball
  }
}

// Keep only the last scoring play. The camera reads copies of actual poses,
// leaving the simulation, its clock and incoming network updates untouched.
export function highlights() {
  const frames = []
  let clip
  function record(s) {
    if (s.phase === 'play') {
      if (clip) frames.length = 0
      clip = null
    } else {
      if (s.event?.type !== 'score') {
        frames.length = 0
        clip = null
        return
      }
      if (!clip && frames.length >= 3) {
        const before = s.ball.dunk ? .70 : Math.min(1.16, s.ball.duration + .12)
        clip = {
          start: Math.max(frames[0].t, s.event.time - before),
          end: s.event.time + (s.phase === 'over' ? 0 : .18)
        }
      }
      if (!clip || frames.at(-1).t >= clip.end) return
    }
    if (frames.at(-1)?.t === s.t) return
    frames.push({ ...s, scores: [...s.scores], players: s.players.map(p => ({ ...p })), ball: { ...s.ball } })
    while (frames.length > 100 || s.t - frames[0].t > 1.55) frames.shift()
  }

  function frame(s, sinceUpdate) {
    if (!clip || s.phase === 'play' || s.event?.type !== 'score') return null
    const progress = (s.t - s.event.time + sinceUpdate) / 1.5
    if (progress >= 1) return null
    const time = clip.start + progress * (clip.end - clip.start)
    const i = frames.findIndex(f => f.t >= time)
    const a = frames[i - 1], b = i < 0 ? frames.at(-1) : frames[i]
    const state = a ? sample(a, b, (time - a.t) / (b.t - a.t)) : b
    return { state, progress }
  }
  return { record, frame }
}
