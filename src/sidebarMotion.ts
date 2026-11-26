import { useLayoutEffect, useRef } from 'react'
import { clamp, morphLead, morphTrail, snap, spring, springLoop, type Spring } from './spring'

type Label = { node: HTMLElement; value: Spring; start: number; painted: number }

// Keep DesignBookmark's width, label and indicator springs. Derive the
// cascade from the presented width so a reversal never queues a new delay.
export function useSidebarMotion(collapsed: boolean, active: string) {
  const sidebar = useRef<HTMLElement>(null)
  const controller = useRef<{ toggle: (closed: boolean) => void; select: () => void }>(null)
  const initial = useRef(collapsed)

  useLayoutEffect(() => {
    const side = sidebar.current!
    const highlight = side.querySelector<HTMLElement>('.nav-highlight')!
    const nav = highlight.parentElement!
    const tokens = getComputedStyle(side)
    const rail = parseFloat(tokens.getPropertyValue('--sidebar-closed'))
    const open = parseFloat(tokens.getPropertyValue('--sidebar-open'))
    const width = spring(initial.current ? rail : open, 260, 24)
    const top = spring(0, morphLead.k, morphLead.c)
    const bottom = spring(32, morphLead.k, morphLead.c)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let closed = initial.current
    let current: HTMLElement | null = null
    let hovered: HTMLElement | null = null
    let focused: HTMLElement | null = null
    let labels: Label[] = []
    let values = [width, top, bottom]
    let paintedWidth = ''
    let paintedY = ''
    let paintedHeight = ''

    const progress = () => clamp((width.x - rail) / (open - rail), 0, 1)
    function syncLabels() {
      const previous = new Map(labels.map(label => [label.node, label]))
      labels = [...side.querySelectorAll<HTMLElement>('[data-sidebar-label]')].map((node, index) => {
        const start = .16 + Math.min(index, 10) * .054
        const existing = previous.get(node)
        if (existing) return { ...existing, start }
        return { node, value: spring(closed ? 0 : clamp((progress() - start) / .24, 0, 1), 300, 26), start, painted: -1 }
      })
      values = [width, top, bottom, ...labels.map(label => label.value)]
    }

    function render() {
      const nextWidth = clamp(width.x, rail, open).toFixed(2)
      if (nextWidth !== paintedWidth) {
        side.style.width = `${nextWidth}px`
        paintedWidth = nextWidth
      }
      if (width.x === width.t && width.v === 0) side.removeAttribute('data-resizing')
      const upper = Math.min(top.x, bottom.x - 20)
      const nextY = upper.toFixed(2)
      const nextHeight = (bottom.x - upper).toFixed(2)
      if (nextY !== paintedY) {
        highlight.style.transform = `translateY(${nextY}px)`
        paintedY = nextY
      }
      if (nextHeight !== paintedHeight) {
        highlight.style.height = `${nextHeight}px`
        paintedHeight = nextHeight
      }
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

    function select() {
      const next = hovered ?? focused ?? nav.querySelector<HTMLElement>('.nav-active')
      if (next === current) { highlight.hidden = !next; return }
      highlight.hidden = !next
      if (next) {
        const y = next.offsetTop
        const down = y >= top.t
        Object.assign(top, down ? morphTrail : morphLead)
        Object.assign(bottom, down ? morphLead : morphTrail)
        top.t = y
        bottom.t = y + next.offsetHeight
        if (!current) { snap(top); snap(bottom) }
      }
      current = next
      loop.wake()
    }

    function row(target: EventTarget | null) {
      return target instanceof Element ? target.closest<HTMLElement>('.nav-item') : null
    }
    function follow(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      const item = row(event.target)
      if (item) { hovered = item; select() }
    }
    function leave() { hovered = null; select() }
    function focus(event: FocusEvent) {
      const item = row(event.target)
      focused = item?.matches(':focus-visible') ? item : null
      if (focused) hovered = null
      select()
    }
    function blur(event: FocusEvent) {
      if (event.relatedTarget instanceof Node && nav.contains(event.relatedTarget)) return
      focused = null
      select()
    }

    nav.addEventListener('pointerover', follow)
    nav.addEventListener('pointerleave', leave)
    nav.addEventListener('focusin', focus)
    nav.addEventListener('focusout', blur)
    syncLabels()
    select()
    render()
    controller.current = {
      select,
      toggle(next) {
        if (closed === next) return
        syncLabels()
        closed = next
        width.t = closed ? rail : open
        if (width.x !== width.t || width.v !== 0) side.setAttribute('data-resizing', '')
        loop.wake()
      },
    }
    return () => {
      nav.removeEventListener('pointerover', follow)
      nav.removeEventListener('pointerleave', leave)
      nav.removeEventListener('focusin', focus)
      nav.removeEventListener('focusout', blur)
      loop.dispose()
      controller.current = null
    }
  }, [])

  useLayoutEffect(() => controller.current?.toggle(collapsed), [collapsed])
  useLayoutEffect(() => controller.current?.select(), [active])
  return sidebar
}
