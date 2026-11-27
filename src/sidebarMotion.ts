import { useLayoutEffect, useRef } from 'react'
import { clamp, spring, springLoop, type Spring } from './spring'
import { useVerticalMorph } from './verticalMorph'

type Label = { node: HTMLElement; value: Spring; start: number; painted: number }

// Keep DesignBookmark's width, label and indicator springs. Derive the
// cascade from the presented width so a reversal never queues a new delay.
export function useSidebarMotion(collapsed: boolean, active: string) {
  const sidebar = useRef<HTMLElement>(null)
  const controller = useRef<{ toggle: (closed: boolean) => void }>(null)
  useVerticalMorph(sidebar, '.nav-item, .board-row', '.current-board, .nav-active', active)
  const initial = useRef(collapsed)

  useLayoutEffect(() => {
    const side = sidebar.current!
    const tokens = getComputedStyle(side)
    const rail = parseFloat(tokens.getPropertyValue('--sidebar-closed'))
    const open = parseFloat(tokens.getPropertyValue('--sidebar-open'))
    const width = spring(initial.current ? rail : open, 260, 24)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let closed = initial.current
    let labels: Label[] = []
    let values = [width]
    let paintedWidth = ''

    const progress = () => clamp((width.x - rail) / (open - rail), 0, 1)
    function syncLabels() {
      const previous = new Map(labels.map(label => [label.node, label]))
      labels = [...side.querySelectorAll<HTMLElement>('[data-sidebar-label]')].map((node, index) => {
        const start = .16 + Math.min(index, 10) * .054
        const existing = previous.get(node)
        if (existing) return { ...existing, start }
        return { node, value: spring(closed ? 0 : clamp((progress() - start) / .24, 0, 1), 300, 26), start, painted: -1 }
      })
      values = [width, ...labels.map(label => label.value)]
    }

    function render() {
      const nextWidth = clamp(width.x, rail, open).toFixed(2)
      if (nextWidth !== paintedWidth) {
        side.style.width = `${nextWidth}px`
        paintedWidth = nextWidth
      }
      if (width.x === width.t && width.v === 0) side.removeAttribute('data-resizing')
      for (const label of labels) {
        const opacity = Math.round(clamp(label.value.x, 0, 1) * 1000) / 1000
        if (opacity === label.painted) continue
        label.node.style.opacity = String(opacity)
        label.node.style.transform = `translateX(${(1 - opacity) * -10}px)`
        label.painted = opacity
      }
    }

    const loop = springLoop(() => {
      const position = progress()
      for (const { value, start } of labels) {
        value.t = closed ? 0 : reduced.matches ? 1 : Math.max(
          clamp(value.x, 0, 1), clamp((position - start) / .24, 0, 1),
        )
      }
      return values
    }, render)

    syncLabels()
    render()
    controller.current = {
      toggle(next) {
        if (closed === next) return
        syncLabels()
        closed = next
        width.t = closed ? rail : open
        if (width.x !== width.t || width.v !== 0) side.setAttribute('data-resizing', '')
        loop.wake()
      },
    }
    return () => { loop.dispose(); controller.current = null }
  }, [])

  useLayoutEffect(() => controller.current?.toggle(collapsed), [collapsed])
  return sidebar
}
