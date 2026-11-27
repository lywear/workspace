import { t } from './language'
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Grip, PanelRight, PanelTop, PanelBottom } from 'lucide-react'
import { clamp, snap, spring, springLoop } from './spring'

export type DockEdge = 'bottom' | 'top' | 'right'
const key = 'workspace:tool-settings-dock'
const dockChange = 'workspace:tool-dock-changed'
export const dockEdges = [
  { edge: 'bottom', label: 'aboveTheDock', Icon: PanelBottom },
  { edge: 'top', label: 'belowTheTopBar', Icon: PanelTop },
  { edge: 'right', label: 'right', Icon: PanelRight },
] as const

export function readDockEdge(): DockEdge {
  try {
    const edge = localStorage.getItem(key)
    if (edge === 'left') {
      try { localStorage.setItem(key, 'right') } catch { /* Retain the migrated value for this session. */ }
      return 'right'
    }
    if (edge === 'top' || edge === 'right') return edge
  } catch { /* Keep the default when local preferences are unavailable. */ }
  return 'bottom'
}

export function writeDockEdge(edge: DockEdge) {
  try { localStorage.setItem(key, edge) } catch { /* The current session still retains the choice. */ }
  window.dispatchEvent(new CustomEvent<DockEdge>(dockChange, { detail: edge }))
}

export function ToolSettingsDock({ dock, children }: { dock: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const [preferred, setPreferred] = useState(readDockEdge)
  const [preview, setPreview] = useState<DockEdge>()
  const node = useRef<HTMLDivElement>(null)
  const preference = useRef(preferred)
  const drag = useRef<{ id: number; x: number; y: number; baseX: number; baseY: number; moved: boolean; edge?: DockEdge }>(undefined)
  const pointerFrame = useRef(0)
  const skipClick = useRef(false)
  const movePanel = useRef<((x: number, y: number) => void) | null>(null)
  const placePanel = useRef<((edge: DockEdge) => void) | null>(null)
  const pickEdge = useRef<((x: number, y: number) => DockEdge) | null>(null)
  preference.current = preferred

  useLayoutEffect(() => {
    const panel = node.current!
    const toolbar = dock.current!
    const canvas = toolbar.parentElement!
    const shell = canvas.closest<HTMLElement>('.shell')!
    const sidebar = shell.querySelector<HTMLElement>('.sidebar')!
    const bar = shell.querySelector<HTMLElement>('.topbar')!
    const nav = canvas.querySelector<HTMLElement>('.navigation-controls')!
    const x = spring(0, 510, 43)
    const y = spring(0, 510, 43)
    let ready = false
    const paint = () => { panel.style.transform = `translate(${x.x}px, ${y.x}px)` }
    const motion = springLoop(() => [x, y], paint)
    const spacing = 8
    const inset = 12
    const canDockRight = () => canvas.clientHeight >= 555 && canvas.clientWidth >= 480
    const effective = (edge: DockEdge) => edge === 'right' && !canDockRight() || edge === 'top' && canvas.clientWidth < 510 ? 'bottom' : edge

    function place(request: DockEdge) {
      if (drag.current?.moved) return
      const edge = effective(request)
      const viewport = canvas.getBoundingClientRect()
      const barBox = bar.getBoundingClientRect()
      const toolBox = toolbar.getBoundingClientRect()
      const navBox = nav.getBoundingClientRect()
      const narrow = viewport.width < 510
      panel.dataset.edge = edge
      const leftOfNavigation = navBox.left - viewport.left - spacing
      const besideNavigation = edge === 'bottom' && leftOfNavigation >= 245
      const right = besideNavigation ? leftOfNavigation : viewport.width - inset
      const bottomAnchor = besideNavigation ? toolBox.top : Math.min(toolBox.top, navBox.top)
      const safeLeft = edge === 'top' ? 256 : inset
      panel.style.maxWidth = edge === 'right' ? '' : `${Math.max(110, right - safeLeft)}px`
      panel.style.maxHeight = `${Math.max(66, viewport.height - (edge === 'right' ? 220 : 110))}px`
      const width = panel.offsetWidth
      const height = panel.offsetHeight
      const reserve = narrow && edge === 'bottom' ? height + viewport.bottom - bottomAnchor + spacing : 0
      const reserveText = `${reserve}px`
      if (shell.style.getPropertyValue('--tool-settings-reserve') !== reserveText) shell.style.setProperty('--tool-settings-reserve', reserveText)
      if (edge === 'right') {
        x.t = viewport.width - width - inset
        y.t = Math.max(inset, (viewport.height - height) / 2)
      } else {
        x.t = clamp((viewport.width - width) / 2, safeLeft, Math.max(safeLeft, right - width))
        y.t = edge === 'top' ? barBox.bottom - viewport.top + spacing : Math.max(inset, bottomAnchor - viewport.top - height - spacing)
      }
      if (!ready) { snap(x); snap(y); paint(); ready = true }
      else motion.wake()
    }

    const update = () => place(preference.current)
    movePanel.current = (left, top) => {
      x.t = clamp(left, inset, Math.max(inset, canvas.clientWidth - panel.offsetWidth - inset))
      y.t = clamp(top, inset, Math.max(inset, canvas.clientHeight - panel.offsetHeight - inset))
      snap(x); snap(y); paint()
    }
    placePanel.current = place
    pickEdge.current = (clientX, clientY) => {
      const viewport = canvas.getBoundingClientRect()
      const px = clientX - viewport.left
      const py = clientY - viewport.top
      if (canDockRight() && px > viewport.width - Math.min(255, viewport.width * .3) && py > 108 && py < viewport.height - 98) return 'right'
      return effective(py < viewport.height / 2 ? 'top' : 'bottom')
    }
    const observer = new ResizeObserver(update)
    for (const target of [canvas, sidebar, toolbar, panel, bar, nav]) observer.observe(target)
    const sync = (event: Event) => {
      const edge = (event as CustomEvent<DockEdge>).detail
      preference.current = edge
      setPreferred(edge)
      place(edge)
    }
    window.addEventListener(dockChange, sync)
    update()
    return () => {
      observer.disconnect(); motion.dispose(); cancelAnimationFrame(pointerFrame.current)
      window.removeEventListener(dockChange, sync)
      shell.style.removeProperty('--tool-settings-reserve')
      movePanel.current = placePanel.current = pickEdge.current = null
    }
  }, [dock])

  function choose(edge: DockEdge) {
    preference.current = edge
    setPreferred(edge)
    writeDockEdge(edge)
    placePanel.current?.(edge)
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    const root = node.current!.parentElement!.getBoundingClientRect()
    const box = node.current!.getBoundingClientRect()
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, baseX: box.left - root.left, baseY: box.top - root.top, moved: false }
    skipClick.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.moved && Math.hypot(dx, dy) < 5) return
    current.moved = true
    const edge = pickEdge.current?.(event.clientX, event.clientY)
    if (edge !== current.edge) { current.edge = edge; setPreview(edge) }
    cancelAnimationFrame(pointerFrame.current)
    pointerFrame.current = requestAnimationFrame(() => movePanel.current?.(current.baseX + dx, current.baseY + dy))
  }

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    drag.current = undefined
    cancelAnimationFrame(pointerFrame.current)
    setPreview(undefined)
    if (!current.moved) return
    skipClick.current = true
    const edge = cancelled ? undefined : pickEdge.current?.(event.clientX, event.clientY)
    if (edge) choose(edge)
    else placePanel.current?.(preference.current)
  }

  const destination = dockEdges.find(item => item.edge === preview)
  return <>
    {destination && <div className="tool-settings-target" data-edge={destination.edge} aria-hidden="true"><destination.Icon size={15} />{t(destination.label)}</div>}
    <div ref={node} className="tool-settings" data-overlay data-dragging={Boolean(preview)}>
      <button type="button" className="icon-button tool-settings-grip" title={t('dragOrClickToChangePlacement')} aria-label={t('moveToolSettings')}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
        onClick={() => {
          if (skipClick.current) { skipClick.current = false; return }
          const allowRight = window.innerHeight >= 555 && window.innerWidth >= 480
          const choices = (allowRight ? ['bottom', 'top', 'right'] : window.innerWidth >= 510 ? ['bottom', 'top'] : ['bottom']) as DockEdge[]
          choose(choices[(choices.indexOf(preferred) + 1) % choices.length])
        }}><Grip size={16} /></button>
      {children}
    </div>
  </>
}
