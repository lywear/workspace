import { useLayoutEffect, useRef } from 'react'
import { clamp, snap, spring, springLoop, type Spring } from './spring'

// DesignBookmark sidebar-collapse/side.js spring coefficients and label cascade.
export function useSidebarMotion(collapsed: boolean, active: string) {
  const sidebar = useRef<HTMLElement>(null)
  const controller = useRef<{ toggle: (closed: boolean) => void; select: () => void }>(null)
  const initial = useRef(collapsed)
  useLayoutEffect(() => {
    const side = sidebar.current!
    const shell = side.parentElement!
    const highlight = side.querySelector<HTMLElement>('.nav-highlight')!
    const chevron = side.querySelector<SVGElement>('.collapse-chevron')!
    const width = spring(side.offsetWidth, 260, 24)
    const rotation = spring(initial.current ? 1 : 0, 300, 22)
    const y = spring(0, 380, 28)
    let closed = initial.current
    let hasSelection = false
    const labels = new Map<HTMLElement, Spring>()
    let timers: number[] = []
    const loop = springLoop(() => [width, rotation, y, ...labels.values()], () => {
      side.style.width = `${width.x.toFixed(2)}px`
      chevron.style.transform = `rotate(${(180 * rotation.x).toFixed(2)}deg)`
      highlight.style.transform = `translateY(${y.x.toFixed(2)}px)`
      labels.forEach((value, label) => {
        const opacity = clamp(value.x, 0, 1)
        label.style.opacity = opacity.toFixed(3)
        label.style.transform = `translateX(${((1 - opacity) * -10).toFixed(2)}px)`
      })
    })
    const clearTimers = () => { timers.forEach(window.clearTimeout); timers = [] }
    const measure = () => {
      const tokens = getComputedStyle(shell)
      width.t = parseFloat(tokens.getPropertyValue(closed ? '--sidebar-closed' : '--sidebar-open'))
    }
    const select = () => {
      const current = side.querySelector<HTMLElement>('.nav-active')
      highlight.hidden = !current
      if (current) {
        y.t = current.offsetTop
        if (!hasSelection) snap(y)
      }
      hasSelection = Boolean(current)
      loop.wake()
    }
    select()
    const observer = new ResizeObserver(() => { measure(); loop.wake() })
    observer.observe(document.documentElement)
    controller.current = {
      select,
      toggle(next) {
        clearTimers()
        closed = next
        measure()
        rotation.t = closed ? 1 : 0
        const elements = [...side.querySelectorAll<HTMLElement>('[data-sidebar-label]')]
        for (const label of labels.keys()) if (!elements.includes(label)) labels.delete(label)
        elements.forEach((label, index) => {
          const value = labels.get(label) ?? spring(closed ? 1 : 0, 300, 26)
          labels.set(label, value)
          if (closed || loop.reduced()) value.t = closed ? 0 : 1
          else timers.push(window.setTimeout(() => { value.t = 1; loop.wake() }, 60 + index * 40))
        })
        loop.wake()
      },
    }
    return () => { clearTimers(); observer.disconnect(); loop.dispose(); controller.current = null }
  }, [])

  const previous = useRef(collapsed)
  useLayoutEffect(() => {
    if (previous.current !== collapsed) controller.current?.toggle(collapsed)
    previous.current = collapsed
  }, [collapsed])
  useLayoutEffect(() => controller.current?.select(), [active])
  return sidebar
}
