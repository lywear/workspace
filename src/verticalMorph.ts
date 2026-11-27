import { useLayoutEffect, useRef, type RefObject } from 'react'
import { morphLead, morphTrail, snap, spring, springLoop } from './spring'

export function useVerticalMorph(
  host: RefObject<HTMLElement | null>, itemSelector: string, activeSelector: string, active: string | boolean, axis: 'vertical' | 'horizontal' = 'vertical',
) {
  const refresh = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    const root = host.current!
    const marker = root.querySelector<HTMLElement>('[data-morph-marker]')!
    const list = marker.parentElement!
    const top = spring(0, morphLead.k, morphLead.c)
    const bottom = spring(32, morphLead.k, morphLead.c)
    const springs = [top, bottom]
    let hovered: HTMLElement | null = null
    let focused: HTMLElement | null = null
    let target: HTMLElement | null = null
    let positions = new Map<HTMLElement, { top: number; height: number }>()

    const loop = springLoop(() => springs, () => {
      const start = Math.max(0, Math.min(top.x, bottom.x - 16))
      marker.style.transform = axis === 'vertical' ? `translateY(${start}px)` : `translateX(${start}px)`
      marker.style[axis === 'vertical' ? 'height' : 'width'] = `${Math.max(16, bottom.x - start)}px`
    })

    function select(force = false) {
      const next = hovered ?? focused ?? list.querySelector<HTMLElement>(activeSelector)
      if (next === target && !force) return
      marker.hidden = !next
      if (next) {
        const geometry = positions.get(next)
        if (!geometry) return
        const down = geometry.top >= top.x
        Object.assign(top, down ? morphTrail : morphLead)
        Object.assign(bottom, down ? morphLead : morphTrail)
        top.t = geometry.top
        bottom.t = geometry.top + geometry.height
        if (!target) { snap(top); snap(bottom) }
        loop.wake()
      }
      target = next
    }

    const row = (node: EventTarget | null) => node instanceof Element ? node.closest<HTMLElement>(itemSelector) : null
    const over = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const item = row(event.target)
      if (item && item !== hovered) { hovered = item; select() }
    }
    const leave = () => { hovered = null; select() }
    const focus = (event: FocusEvent) => {
      const item = row(event.target)
      focused = item?.matches(':focus-visible') ? item : null
      if (focused) hovered = null
      select()
    }
    const blur = (event: FocusEvent) => {
      if (row(event.relatedTarget)) return
      focused = null
      select()
    }
    const measure = () => {
      const bounds = list.getBoundingClientRect()
      const scale = (axis === 'vertical' ? bounds.height / list.offsetHeight : bounds.width / list.offsetWidth) || 1
      positions = new Map([...list.querySelectorAll<HTMLElement>(itemSelector)].map(el => {
        const rect = el.getBoundingClientRect()
        const top = axis === 'vertical'
          ? (rect.top - bounds.top) / scale + list.scrollTop - list.clientTop
          : (rect.left - bounds.left) / scale + list.scrollLeft - list.clientLeft
        return [el, { top, height: axis === 'vertical' ? el.offsetHeight : el.offsetWidth }]
      }))
      if (hovered && !positions.has(hovered)) hovered = null
      if (focused && !positions.has(focused)) focused = null
    }
    const update = () => {
      measure()
      select(true)
    }
    const observer = new ResizeObserver(update)
    observer.observe(list)
    const mutations = new MutationObserver(update)
    mutations.observe(list, { childList: true, subtree: true })
    list.addEventListener('scroll', update, true)
    refresh.current = () => {
      measure()
      if (list.closest('[inert]')) { hovered = null; focused = null }
      marker.hidden = true
      select(true)
      if (target) marker.hidden = false
    }
    list.addEventListener('pointerover', over)
    list.addEventListener('pointerleave', leave)
    list.addEventListener('focusin', focus)
    list.addEventListener('focusout', blur)
    return () => {
      refresh.current = null
      observer.disconnect()
      mutations.disconnect()
      list.removeEventListener('scroll', update, true)
      loop.dispose()
      list.removeEventListener('pointerover', over)
      list.removeEventListener('pointerleave', leave)
      list.removeEventListener('focusin', focus)
      list.removeEventListener('focusout', blur)
    }
  }, [host, itemSelector, activeSelector, axis])

  useLayoutEffect(() => refresh.current?.(), [active])
}
