import { t } from './language'
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, Hand, Link2, MousePointer2, MoveUpRight, Pencil, Plus, Redo2, ScanLine, Shapes, Undo2 } from 'lucide-react'
import type { ArtTool } from './artwork'
import { kindLabel, type Kind } from './model'
import { kindIcons } from './icons'
import { clamp } from './spring'
import { useSpringSurface } from './springSurface'
import { MorphToolbar } from './MorphToolbar'
import { ToolSettingsDock } from './ToolSettingsDock'
import { useVerticalMorph } from './verticalMorph'

export type Tool = 'select' | 'pan' | 'connect' | 'section' | ArtTool

export function DynamicDock({ menu, setMenu, create, tool, temporaryPan, chooseTool, undo, redo, canUndo, canRedo, viewportWidth, artControls }: {
  artControls?: ReactNode
  menu: boolean; setMenu: (open: boolean) => void; create: (kind: Kind) => void
  tool: Tool; temporaryPan: boolean; chooseTool: (tool: Tool) => void
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; viewportWidth: number
}) {
  const dock = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useSpringSurface(menu)
  useVerticalMorph(panel, '.create-option', '[data-default-option]', menu)
  const focusMenu = useRef(false)

  useLayoutEffect(() => {
    if (!menu) return
    const space = dock.current!.parentElement!.getBoundingClientRect()
    const anchor = trigger.current!.getBoundingClientRect()
    const left = dock.current!.getBoundingClientRect().left
    const panelWidth = panel.current!.offsetWidth
    const center = anchor.left + anchor.width / 2
    const x = clamp(center - panelWidth / 2, space.left + 8, Math.max(space.left + 8, space.right - panelWidth - 8))
    panel.current!.style.left = `${x - left}px`
    panel.current!.style.transformOrigin = `${center - x}px bottom`
  }, [menu, viewportWidth, panel])

  useLayoutEffect(() => {
    if (menu && focusMenu.current) panel.current?.querySelector('button')?.focus()
    focusMenu.current = false
  }, [menu, panel])

  useEffect(() => {
    if (!menu) return
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !dock.current?.contains(event.target)) setMenu(false)
    }
    document.addEventListener('pointerdown', dismiss, true)
    return () => document.removeEventListener('pointerdown', dismiss, true)
  }, [menu, setMenu])

  function handleKey(event: KeyboardEvent) {
    if (!menu || event.key !== 'Escape') return
    event.preventDefault()
    setMenu(false)
    trigger.current?.focus({ preventScroll: true })
  }

  return <><div className="canvas-controls" ref={dock} data-overlay onKeyDown={handleKey}
    onKeyDownCapture={event => {
      if (!menu && event.target === trigger.current && (event.key === 'Enter' || event.key === ' ')) focusMenu.current = true
    }}>
    <div id="canvas-add-menu" className="create-menu popover spring-surface" ref={panel} aria-hidden={!menu} inert={!menu} aria-label={t('cardType')}>
      <div className="menu-highlight" data-morph-marker aria-hidden="true" hidden />
      {([{ label: t('notes'), items: ['note', 'sticky', 'checklist', 'document', 'table'] }, { label: t('materials'), items: ['image', 'video', 'audio', 'pdf', 'link', 'embed', 'file'] },
        { label: t('organization'), items: ['column', 'board'] }, { label: t('color'), items: ['palette'] }] satisfies { label: string; items: Kind[] }[]).map(group =>
        <div className="create-group" key={group.label}>
          <span>{group.label}</span>
          {group.items.map(kind => {
            const Icon = kindIcons[kind]
            return <button key={kind} className="create-option" onClick={() => create(kind)}><Icon size={17} />{kindLabel(kind)}</button>
          })}
        </div>)}
    </div>
    <MorphToolbar suppressText={Boolean(artControls) && !menu} tools={[
      { label: t('selection'), shortcut: 'V', pressed: tool === 'select' && !temporaryPan, icon: <MousePointer2 size={18} />, action: () => chooseTool('select') },
      { label: t('panCanvas'), shortcut: 'H', pressed: tool === 'pan' || temporaryPan, icon: <Hand size={18} />, action: () => chooseTool('pan') },
      { label: t('addCard'), primary: true, divider: true, expanded: menu, controls: 'canvas-add-menu', buttonRef: trigger, icon: <><Plus size={19} /><ChevronDown size={12} /></>, action: () => setMenu(!menu) },
      { label: t('draw'), shortcut: 'B', divider: true, pressed: tool === 'draw', icon: <Pencil size={18} />, action: () => chooseTool('draw') },
      { label: t('shapes'), shortcut: 'R', pressed: tool === 'shape', icon: <Shapes size={18} />, action: () => chooseTool('shape') },
      { label: t('linesAndArrows'), shortcut: 'L', pressed: tool === 'line', icon: <MoveUpRight size={18} />, action: () => chooseTool('line') },
      { label: t('drawSection'), shortcut: 'S', pressed: tool === 'section', icon: <ScanLine size={18} />, action: () => chooseTool('section') },
      { label: t('connectCards'), shortcut: 'C', pressed: tool === 'connect', icon: <Link2 size={19} />, action: () => chooseTool('connect') },
      { label: t('undo'), shortcut: 'Ctrl+Z', divider: true, disabled: !canUndo, icon: <Undo2 size={18} />, action: undo },
      { label: t('redo'), shortcut: 'Ctrl+Shift+Z', disabled: !canRedo, icon: <Redo2 size={18} />, action: redo },
    ]} />
  </div>{!menu && artControls && <ToolSettingsDock dock={dock}>{artControls}</ToolSettingsDock>}</>
}
