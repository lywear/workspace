// Integration from DesignBookmark motion-src/shared/motion.js.
// Four substeps retain the source's response at different refresh rates.
export const spring = (x: number, k: number, c: number) => ({ x, v: 0, t: x, k, c })
export type Spring = ReturnType<typeof spring>
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
export function snap(s: Spring) { s.x = s.t; s.v = 0 }

export function springLoop(springs: () => Spring[], render: () => void) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let last = 0
  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }
  function tick(now: number) {
    frame = 0
    const dt = Math.min((now - last) / 1000, 1 / 30) / 4
    last = now
    const values = springs()
    for (let i = 0; i < 4; i++) {
      for (const s of values) {
        s.v += (-s.k * (s.x - s.t) - s.c * s.v) * dt
        s.x += s.v * dt
      }
    }
    let moving = false
    for (const s of values) {
      if (Math.abs(s.x - s.t) < .001 && Math.abs(s.v) < .01) snap(s)
      else moving = true
    }
    render()
    if (moving) frame = requestAnimationFrame(tick)
  }
  function wake() {
    if (preference.matches) {
      stop()
      springs().forEach(snap)
      render()
    } else if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  preference.addEventListener('change', wake)
  return { wake, reduced: () => preference.matches, dispose() { stop(); preference.removeEventListener('change', wake) } }
}

// DesignBookmark Morph Tooltip uses these pairs on its leading and trailing edges.
export const morphLead = { k: 620, c: 36 }
export const morphTrail = { k: 190, c: 19 }
