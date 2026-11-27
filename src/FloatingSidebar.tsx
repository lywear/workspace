import { t } from './language'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Layers3, Pin, PinOff } from 'lucide-react'
import { useSidebarMotion } from './sidebarMotion'

function canHover(event: ReactPointerEvent) {
  return event.pointerType === 'mouse' || (event.pointerType === 'pen' && matchMedia('(any-hover: hover)').matches)
}

export function FloatingSidebar({ active, menuOpen, children }: {
  active: string
  menuOpen: boolean
  children: ReactNode
}) {
  const [hovered, setHovered] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const [tapped, setTapped] = useState(false)
  const [pinned, setPinned] = useState(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const pointerInside = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const expanded = hovered || keyboardFocus || tapped || pinned || menuOpen
  const sidebar = useSidebarMotion(!expanded, active)

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])
  useEffect(() => {
    if (!tapped) return
    const dismiss = (event: PointerEvent) => {
      if (!menuOpen && event.target instanceof Node && !sidebar.current?.contains(event.target)) setTapped(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menuOpen, sidebar, tapped])

  function close() {
    window.clearTimeout(closeTimer.current)
    pointerInside.current = false
    setHovered(false)
    setKeyboardFocus(false)
    setTapped(false)
  }

  return <aside ref={sidebar} className={`sidebar${expanded ? '' : ' collapsed'}`} aria-label={t('workspaceNavigation')}
    onPointerEnter={event => {
      if (!canHover(event)) return
      pointerInside.current = true
      window.clearTimeout(closeTimer.current)
      setHovered(true)
    }}
    onPointerLeave={event => {
      if (!canHover(event)) return
      pointerInside.current = false
      window.clearTimeout(closeTimer.current)
      closeTimer.current = window.setTimeout(() => {
        if (!pointerInside.current) setHovered(false)
      }, 200)
    }}
    onFocus={event => {
      if (event.target.matches(':focus-visible')) setKeyboardFocus(true)
    }}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false)
    }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !expanded || pinned || menuOpen) return
      event.preventDefault()
      event.stopPropagation()
      trigger.current?.focus()
      close()
    }}>
    <header className="sidebar-header">
      <button ref={trigger} className="brand" aria-label={t('navigation')} aria-expanded={expanded} aria-controls="workspace-navigation"
        onClick={() => {
          if (pinned) return
          if (expanded) close()
          else setTapped(true)
        }}>
        <span className="brand-icon"><Layers3 size={18} strokeWidth={2} /></span>
        <span data-sidebar-label>Workspace</span>
      </button>
      <button className="icon-button sidebar-pin" type="button" aria-label={t('pinSidebar')} aria-pressed={pinned}
        title={pinned ? t('unpinSidebar') : t('pinSidebar')} onClick={() => {
          setPinned(!pinned)
          setTapped(false)
        }}>
        {pinned ? <PinOff size={15} /> : <Pin size={15} />}
      </button>
    </header>
    <div id="workspace-navigation" className="sidebar-inner">
      <div className="nav-highlight" data-morph-marker aria-hidden="true" />
      {children}
    </div>
  </aside>
}
