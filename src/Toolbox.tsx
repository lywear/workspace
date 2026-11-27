import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react'
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  Columns3,
  Gauge,
  Pin,
  PinOff,
  Timer,
  Wrench,
} from 'lucide-react'
import { readLanguage } from './language'
import { useSidebarMotion } from './sidebarMotion'
import { widgetKinds, type WidgetKind } from './widgets'
import './toolbox.css'

const icons = {
  progress: Gauge,
  focus: Timer,
  planner: CalendarDays,
  analytics: BarChart3,
  habits: CheckSquare,
  kanban: Columns3,
}
const labels: Record<WidgetKind, [string, string]> = {
  progress: ['Progress', 'Прогресс'],
  focus: ['Focus timer', 'Таймер фокуса'],
  planner: ['Planner', 'Планировщик'],
  analytics: ['Analytics', 'Аналитика'],
  habits: ['Habits', 'Привычки'],
  kanban: ['Kanban', 'Канбан'],
}

export function Toolbox({
  create,
}: {
  create: (kind: WidgetKind, point?: { x: number; y: number }) => void
}) {
  const [hovered, setHovered] = useState(false)
  const [focus, setFocus] = useState(false)
  const [tapped, setTapped] = useState(false)
  const [pinned, setPinned] = useState(false)
  const expanded = hovered || focus || tapped || pinned
  const panel = useSidebarMotion(!expanded, '')
  const timer = useRef<number | undefined>(undefined)
  const trigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<{
    id: number
    x: number
    y: number
    kind: WidgetKind
    moved: boolean
  } | null>(null)
  const suppressClick = useRef(false)
  const english = readLanguage() === 'en'
  const title = english ? 'Widgets' : 'Виджеты'

  useLayoutEffect(() => {
    const element = panel.current!
    const sidebar = element
      .closest('.shell')
      ?.querySelector<HTMLElement>('.sidebar')
    if (!sidebar) return
    const place = () => {
      const top = sidebar.getBoundingClientRect().bottom + 12
      element.style.top = `${top}px`
      element.style.maxHeight = `${Math.max(0, window.innerHeight - top - 88)}px`
    }
    const observer = new ResizeObserver(place)
    observer.observe(sidebar)
    window.addEventListener('resize', place)
    place()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [panel])
  useEffect(() => {
    const dismiss = (event: globalThis.PointerEvent) => {
      if (
        event.target instanceof Node &&
        !panel.current?.contains(event.target)
      )
        setTapped(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      window.clearTimeout(timer.current)
    }
  }, [panel])
  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    drag.current = null
    if (!current.moved) return
    suppressClick.current = true
    const box = panel.current?.getBoundingClientRect()
    if (
      !cancelled &&
      box &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    )
      create(current.kind, { x: event.clientX, y: event.clientY })
  }
  return (
    <aside
      ref={panel}
      className={`widget-toolbox${expanded ? '' : ' collapsed'}`}
      aria-label={title}
      data-overlay
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') {
          window.clearTimeout(timer.current)
          setHovered(true)
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') {
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setHovered(false), 200)
        }
      }}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) setFocus(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pinned) {
          event.stopPropagation()
          setFocus(false)
          setHovered(false)
          setTapped(false)
          trigger.current?.blur()
        }
      }}
    >
      <header className="widget-toolbox-header">
        <button
          ref={trigger}
          type="button"
          className="widget-toolbox-trigger"
          aria-label={title}
          aria-expanded={expanded}
          onClick={() => setTapped(!expanded)}
        >
          <span className="widget-toolbox-icon">
            <Wrench size={17} />
          </span>
          <span data-sidebar-label>{title}</span>
        </button>
        <button
          type="button"
          className="icon-button widget-toolbox-pin"
          aria-label={
            pinned
              ? english
                ? 'Unpin toolbox'
                : 'Открепить панель'
              : english
                ? 'Pin toolbox'
                : 'Закрепить панель'
          }
          aria-pressed={pinned}
          onClick={() => {
            setPinned(!pinned)
            setTapped(false)
          }}
        >
          {pinned ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
      </header>
      <div className="widget-toolbox-list">
        <div className="nav-highlight" data-morph-marker aria-hidden="true" />
        {widgetKinds.map((kind) => {
          const Icon = icons[kind]
          const label = labels[kind][english ? 0 : 1]
          return (
            <button
              key={kind}
              className="nav-item widget-toolbox-row"
              type="button"
              title={label}
              aria-label={label}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return
                drag.current = {
                  id: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                  kind,
                  moved: false,
                }
                suppressClick.current = false
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={(event) => {
                const current = drag.current
                if (
                  current?.id === event.pointerId &&
                  Math.hypot(
                    event.clientX - current.x,
                    event.clientY - current.y,
                  ) >= 5
                )
                  current.moved = true
              }}
              onPointerUp={(event) => finish(event)}
              onPointerCancel={(event) => finish(event, true)}
              onLostPointerCapture={(event) => finish(event, true)}
              onClick={() => {
                if (suppressClick.current) {
                  suppressClick.current = false
                  return
                }
                create(kind)
              }}
            >
              <Icon size={17} strokeWidth={1.7} />
              <span data-sidebar-label>{label}</span>
            </button>
          )
        })}
      </div>
    </aside>
  )
}
