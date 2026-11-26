import { useLayoutEffect, useRef } from 'react'
import { clamp, spring, springLoop } from './spring'

export function useSpringSurface(shown: boolean, onHidden?: (node: HTMLDivElement) => void) {
  const ref = useRef<HTMLDivElement>(null)
  const hidden = useRef(onHidden)
  hidden.current = onHidden
  const controller = useRef<(shown: boolean) => void>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    const phase = spring(0, 320, 28)
    const loop = springLoop(() => [phase], () => {
      const opacity = clamp(phase.x, 0, 1)
      node.style.opacity = String(opacity)
      node.style.transform = `translateY(${(1 - opacity) * 5}px) scale(${.94 + opacity * .06})`
      node.style.visibility = opacity === 0 && phase.t === 0 ? 'hidden' : 'visible'
      if (node.style.visibility === 'hidden') hidden.current?.(node)
    })
    controller.current = open => {
      if (open) node.style.visibility = 'visible'
      phase.t = open ? 1 : 0
      loop.wake()
    }
    return () => { loop.dispose(); controller.current = null }
  }, [])
  useLayoutEffect(() => controller.current?.(shown), [shown])
  return ref
}
