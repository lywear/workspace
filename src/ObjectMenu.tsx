import { t } from './language'
import { useEffect, useLayoutEffect, type ReactNode } from 'react'
import { useSpringSurface } from './springSurface'
import { useVerticalMorph } from './verticalMorph'

export type ObjectAction = { title: string; action: () => void; icon?: ReactNode; danger?: boolean; checked?: boolean }

export function ObjectMenu({ position, actions, close }: {
  position?: { x: number; y: number }; actions: ObjectAction[]; close: (focus?: boolean) => void
}) {
  const panel = useSpringSurface(Boolean(position))
  useVerticalMorph(panel, '.object-menu-item', '[data-no-default]', Boolean(position))
  useLayoutEffect(() => {
    if (!position) return
    const list = panel.current!
    function place() {
      list.style.left = `${Math.max(8, Math.min(position!.x, innerWidth - list.offsetWidth - 8))}px`
      list.style.top = `${Math.max(8, Math.min(position!.y, innerHeight - list.offsetHeight - 8))}px`
    }
    place()
    list.querySelector('button')?.focus({ preventScroll: true })
    const observer = new ResizeObserver(place)
    observer.observe(list)
    window.addEventListener('resize', place)
    return () => { observer.disconnect(); window.removeEventListener('resize', place) }
  }, [position, panel])

  useEffect(() => {
    if (!position) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !panel.current?.contains(event.target)) close(false)
    }
    window.addEventListener('pointerdown', dismiss, true)
    return () => window.removeEventListener('pointerdown', dismiss, true)
  }, [position, panel, close])

  return <div ref={panel} className="popover spring-surface canvas-object-menu" role="menu" aria-label={t('objectActions')} data-overlay
    aria-hidden={!position} inert={!position} onContextMenu={event => event.preventDefault()}
    onKeyDown={event => {
      if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); close(true); return }
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
      const controls = [...event.currentTarget.querySelectorAll('button')]
      const index = controls.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1
        : (index + (event.key === 'ArrowUp' ? controls.length - 1 : 1)) % controls.length
      event.preventDefault(); event.stopPropagation()
      controls[next]?.focus()
    }}>
    <div className="menu-highlight" data-morph-marker aria-hidden="true" hidden />
    {actions.map(item => <button type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked} className={`object-menu-item${item.danger ? ' danger-text' : ''}`} key={item.title} onClick={() => {
      close(true); item.action()
    }}>{item.icon}{item.title}</button>)}
  </div>
}
