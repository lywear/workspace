import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ChevronDown, Hand, Link2, Maximize, Minus, MousePointer2, Plus, Redo2, ScanLine, Undo2, X } from 'lucide-react'
import { CanvasCard, CardEditor } from './Cards'
import { bounds, edgePath, fit } from './geometry'
import { kindIcons } from './icons'
import { kinds, newCard, uid, type Board, type Camera, type Card, type Kind } from './model'

function mergeCards(cards: Card[], changed: Card[]) {
  const byId = new Map(changed.map(card => [card.id, card]))
  return cards.map(card => byId.get(card.id) ?? card)
}

function getEdges(cards: Card[], connections: Board['connections']) {
  const byId = new Map(cards.map(card => [card.id, card]))
  return connections.flatMap(line => {
    const from = byId.get(line.from)
    const to = byId.get(line.to)
    return from && to ? [{ id: line.id, label: `Связь: ${from.title} — ${to.title}`, ...edgePath(from, to) }] : []
  })
}

type Edges = ReturnType<typeof getEdges>
type Point = { x: number; y: number }
type Gesture =
  | { type: 'pan'; start: Point; camera: Camera }
  | { type: 'select'; start: Point }
  | { type: 'move' | 'resize'; start: Point; cards: Card[] }

type Props = {
  board: Board; apply: (board: Board) => void; storeCamera: (camera: Camera) => void
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean
}

const ico = 18

export default function Canvas({ board, apply, storeCamera, undo, redo, canUndo, canRedo }: Props) {
  const surface = useRef<HTMLDivElement>(null)
  const [camera, setCamera] = useState<Camera>(board.camera ?? { x: 0, y: 0, scale: 1 })
  const cameraRef = useRef(camera)
  const cameraTimer = useRef<number | undefined>(undefined)
  const storeRef = useRef(storeCamera)
  storeRef.current = storeCamera
  const pendingCamera = useRef<Camera | undefined>(undefined)
  const [tool, setTool] = useState<'select' | 'pan' | 'connect'>('select')
  const [space, setSpace] = useState(false)
  const [selection, setSelection] = useState<string[]>([])
  const [edge, setEdge] = useState('')
  const [connectFrom, setConnectFrom] = useState('')
  const [editor, setEditor] = useState<{ card: Card; fresh: boolean }>()
  const [menu, setMenu] = useState(false)
  const [moving, setMoving] = useState(false)
  const [preview, setPreview] = useState<Card[]>()
  const previewRef = useRef<Card[] | undefined>(undefined)
  const movementFrame = useRef<number | undefined>(undefined)
  const pendingPointer = useRef<{ clientX: number; clientY: number } | undefined>(undefined)
  const didMove = useRef(false)
  const gesture = useRef<Gesture | undefined>(undefined)
  const [marquee, setMarquee] = useState<{ start: Point; end: Point }>()
  const [size, setSize] = useState({ w: 0, h: 0 })

  const flushCamera = useCallback(() => {
    window.clearTimeout(cameraTimer.current)
    if (pendingCamera.current) {
      storeRef.current(pendingCamera.current)
      pendingCamera.current = undefined
    }
  }, [])

  const updateCamera = useCallback((value: Camera, persist = true) => {
    cameraRef.current = value
    setCamera(value)
    if (persist) {
      pendingCamera.current = value
      window.clearTimeout(cameraTimer.current)
      cameraTimer.current = window.setTimeout(flushCamera, 120)
    }
  }, [flushCamera])

  useLayoutEffect(() => {
    const node = surface.current!
    const measure = () => ({ w: node.clientWidth, h: node.clientHeight })
    const { w, h } = measure()
    setSize({ w, h })
    if (!board.camera) updateCamera(fit(board.cards, w, h), false)
    const observer = new ResizeObserver(() => {
      const next = measure()
      setSize(previous => {
        if (next.w === previous.w && next.h === previous.h) return previous
        return next
      })
    })
    observer.observe(node)
    const onHide = () => { if (document.visibilityState === 'hidden') flushCamera() }
    document.addEventListener('visibilitychange', onHide)
    return () => { observer.disconnect(); window.cancelAnimationFrame(movementFrame.current ?? 0); document.removeEventListener('visibilitychange', onHide); flushCamera() }
    // Canvas mounts for each board.
  }, [])

  function relative(event: { clientX: number; clientY: number }): Point {
    const box = surface.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const zoom = useCallback((factor: number, point: Point) => {
    const previous = cameraRef.current
    const scale = Math.max(.12, Math.min(3, previous.scale * factor))
    const ratio = scale / previous.scale
    updateCamera({ x: point.x - (point.x - previous.x) * ratio, y: point.y - (point.y - previous.y) * ratio, scale })
  }, [updateCamera])

  useEffect(() => {
    const node = surface.current!
    const scroll = (event: WheelEvent) => {
      if ((event.target as Element).closest('[data-overlay]')) return
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) zoom(Math.exp(-event.deltaY * .005), relative(event))
      else {
        const previous = cameraRef.current
        const factor = event.deltaMode === 1 ? 16 : 1
        updateCamera({ ...previous, x: previous.x - (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * factor, y: previous.y - (event.shiftKey ? 0 : event.deltaY) * factor })
      }
    }
    node.addEventListener('wheel', scroll, { passive: false })
    return () => node.removeEventListener('wheel', scroll)
  }, [updateCamera, zoom])

  function chooseTool(next: typeof tool) {
    setTool(next)
    setConnectFrom('')
    setMenu(false)
  }

  function remove(ids: string[], edgeId = '') {
    if (!ids.length && !edgeId) return
    apply({
      ...board, cards: board.cards.filter(card => !ids.includes(card.id)),
      connections: board.connections.filter(line => line.id !== edgeId && !ids.includes(line.from) && !ids.includes(line.to)),
    })
    setSelection([])
    setEdge('')
  }

  function goToFit() {
    updateCamera(fit(board.cards, size.w, size.h))
  }

  useEffect(() => {
    const release = (event: KeyboardEvent) => { if (event.code === 'Space') setSpace(false) }
    const blur = () => setSpace(false)
    const key = (event: KeyboardEvent) => {
      if (editor || event.defaultPrevented || document.querySelector('dialog[open]')) return
      const target = event.target as Element
      if (target.closest('input, textarea, [contenteditable]')) return
      const letter = event.code
      const modifier = event.ctrlKey || event.metaKey
      if (modifier && (letter === 'KeyZ' || letter === 'KeyY')) {
        event.preventDefault()
        if (event.shiftKey || letter === 'KeyY') redo()
        else undo()
      } else if (letter === 'Space' && !modifier && !target.closest('button, a, [role=button]')) {
        event.preventDefault()
        setSpace(true)
      } else if (letter === 'Escape') {
        setSelection([])
        setEdge('')
        chooseTool('select')
      } else if (letter === 'Delete' || letter === 'Backspace') {
        event.preventDefault()
        remove(selection, edge)
      } else if (!modifier && !event.altKey) {
        if (letter === 'KeyV') chooseTool('select')
        if (letter === 'KeyH') chooseTool('pan')
        if (letter === 'KeyC') chooseTool('connect')
        if (letter === 'Digit0') goToFit()
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', blur)
    }
  })

  function begin(event: PointerEvent, next: Gesture) {
    if (gesture.current || !event.isPrimary) return
    event.preventDefault()
    surface.current?.focus({ preventScroll: true })
    didMove.current = false
    gesture.current = next
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function canvasPointer(event: PointerEvent) {
    if ((event.target as Element).closest('[data-overlay]')) return
    const start = relative(event)
    if (event.button === 1 || (event.button === 0 && (tool === 'pan' || space))) {
      begin(event, { type: 'pan', start, camera: cameraRef.current })
      setMoving(true)
    } else if (event.button === 0) {
      setSelection([]); setEdge(''); setConnectFrom('')
      if (tool === 'select') begin(event, { type: 'select', start })
    }
  }

  function cardPointer(event: PointerEvent, card: Card) {
    if (event.button !== 0 || space || tool === 'pan') return
    if ((event.target as Element).closest('a,button,input,label') && tool !== 'connect') { event.stopPropagation(); return }
    event.stopPropagation()
    setEdge('')
    if (tool === 'connect') {
      event.preventDefault()
      if (!connectFrom || connectFrom === card.id) { setConnectFrom(card.id); return }
      const exists = board.connections.some(line => (line.from === connectFrom && line.to === card.id) || (line.to === connectFrom && line.from === card.id))
      if (!exists) apply({ ...board, connections: [...board.connections, { id: uid(), from: connectFrom, to: card.id }] })
      setSelection([card.id])
      chooseTool('select')
      return
    }
    const next = event.shiftKey
      ? selection.includes(card.id) ? selection.filter(id => id !== card.id) : [...selection, card.id]
      : selection.includes(card.id) ? selection : [card.id]
    setSelection(next)
    if (next.includes(card.id)) begin(event, { type: 'move', start: relative(event), cards: board.cards.filter(item => next.includes(item.id)) })
  }

  function move(event: PointerEvent) {
    if (!gesture.current || !event.isPrimary) return
    pendingPointer.current = { clientX: event.clientX, clientY: event.clientY }
    if (movementFrame.current !== undefined) return
    movementFrame.current = window.requestAnimationFrame(() => {
      movementFrame.current = undefined
      if (pendingPointer.current) updateGesture(pendingPointer.current)
      pendingPointer.current = undefined
    })
  }

  function updateGesture(event: { clientX: number; clientY: number }) {
    const active = gesture.current
    if (!active) return
    const current = relative(event)
    const dx = current.x - active.start.x
    const dy = current.y - active.start.y
    if (!didMove.current && Math.hypot(dx, dy) < 3) return
    didMove.current = true
    if (active.type === 'pan') updateCamera({ ...active.camera, x: active.camera.x + dx, y: active.camera.y + dy })
    else if (active.type === 'select') setMarquee({ start: active.start, end: current })
    else {
      const scale = cameraRef.current.scale
      const next = active.cards.map(card => active.type === 'resize'
        ? { ...card, w: Math.max(170, card.w + dx / scale), h: Math.max(122, card.h + dy / scale) }
        : { ...card, x: card.x + dx / scale, y: card.y + dy / scale })
      previewRef.current = next
      setPreview(next)
    }
  }

  function finish(event: PointerEvent, cancelled = false) {
    const active = gesture.current
    if (!active || !event.isPrimary) return
    window.cancelAnimationFrame(movementFrame.current ?? 0)
    movementFrame.current = undefined
    pendingPointer.current = undefined
    if (!cancelled) updateGesture(event)
    gesture.current = undefined
    if (!cancelled && didMove.current && active.type === 'select') {
      const current = relative(event)
      const view = cameraRef.current
      const left = (Math.min(active.start.x, current.x) - view.x) / view.scale
      const right = (Math.max(active.start.x, current.x) - view.x) / view.scale
      const top = (Math.min(active.start.y, current.y) - view.y) / view.scale
      const bottom = (Math.max(active.start.y, current.y) - view.y) / view.scale
      setSelection(board.cards.filter(card => card.x < right && card.x + card.w > left && card.y < bottom && card.y + card.h > top).map(card => card.id))
    }
    const changed = previewRef.current
    if (!cancelled && changed) apply({ ...board, cards: mergeCards(board.cards, changed) })
    previewRef.current = undefined
    setPreview(undefined)
    setMarquee(undefined)
    setMoving(false)
  }

  function create(kind: Kind) {
    const view = cameraRef.current
    const offset = (board.cards.length % 5) * 16
    setEditor({ card: newCard(kind, (size.w / 2 + offset - view.x) / view.scale, (size.h / 2 + offset - view.y) / view.scale), fresh: true })
    chooseTool('select')
  }

  function edit(card: Card) {
    if (tool === 'select' && !space) setEditor({ card, fresh: false })
  }

  const cards = useMemo(() => preview ? mergeCards(board.cards, preview) : board.cards, [board.cards, preview])
  const edges = useMemo(() => getEdges(cards, board.connections), [cards, board.connections])
  const gridSize = 22 * camera.scale * (camera.scale < .45 ? 3 : 1)
  const center = { x: size.w / 2, y: size.h / 2 }

  // Camera changes move the world as a whole. Its contents only change with board or tool state.
  const worldContent = useMemo(() => <>
      <svg className="connections" aria-label="Связи между карточками">
        {edges.map(({ id, label, path, start, end }) => (
          <g key={id} className={edge === id ? 'active-edge' : ''}>
            <path className="edge-path" d={path} />
            <circle cx={start.x} cy={start.y} r={3.2} /><circle cx={end.x} cy={end.y} r={3.2} />
            <path className="edge-hit" d={path} aria-label={label} role="button" tabIndex={0}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setEdge(id); setSelection([]) }
              }}
              onPointerDown={event => {
                if (tool !== 'select' || space || event.button !== 0) return
                event.stopPropagation()
                surface.current?.focus({ preventScroll: true })
                setEdge(id); setSelection([])
              }} />
          </g>
        ))}
      </svg>
      {cards.map(card => <CanvasCard key={card.id} card={card} selected={selection.includes(card.id) || connectFrom === card.id} connecting={tool === 'connect'}
        onPointer={event => cardPointer(event, card)}
        onResize={event => {
          if (event.button !== 0) return
          event.stopPropagation()
          begin(event, { type: 'resize', start: relative(event), cards: [card] })
        }}
        onEdit={() => edit(card)} onRemove={() => remove([card.id])}
        onCheck={id => {
          if (tool === 'connect') return
          apply({ ...board, cards: board.cards.map(item => item.id === card.id ? { ...item, tasks: item.tasks?.map(task => task.id === id ? { ...task, done: !task.done } : task) } : item) })
        }} />)}
  </>, [edges, edge, tool, space, cards, selection, connectFrom, board, apply])

  return <div className={`canvas${tool === 'pan' || space ? ' pan' : ''}${moving ? ' panning' : ''}${tool === 'connect' ? ' linking' : ''}`}
    ref={surface} tabIndex={0} aria-label="Полотно доски" onPointerDown={canvasPointer}
    onPointerMove={move} onPointerUp={event => finish(event)} onPointerCancel={event => finish(event, true)}
    style={{ backgroundSize: `${gridSize}px ${gridSize}px`, backgroundPosition: `${camera.x}px ${camera.y}px` }}>
    <div className="board-heading" data-overlay>
      <div className="board-eyebrow"><span style={{ background: board.color }} /> Доска</div>
      <h1>{board.name}</h1>
      <p>{board.id === 'creative-lab' ? 'Пространство для идей, референсов и экспериментов.' : 'Перетащите карточки, чтобы организовать идеи.'}</p>
    </div>
    <div className="world" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
      {worldContent}
    </div>
    {marquee && <div className="marquee" style={{
      left: Math.min(marquee.start.x, marquee.end.x), top: Math.min(marquee.start.y, marquee.end.y),
      width: Math.abs(marquee.start.x - marquee.end.x), height: Math.abs(marquee.start.y - marquee.end.y),
    }} />}
    {!board.cards.length && <div className="empty-canvas" data-overlay>
      <ScanLine size={30} /><h2>Доска пока пуста</h2><p>Начните с заметки или добавьте изображение.</p>
      <button onClick={() => create('note')} className="button primary"><Plus size={16} /> Создать заметку</button>
    </div>}
    {edge && <div className="mode-hint" data-overlay><button className="button" onClick={() => remove([], edge)}>Удалить связь</button></div>}
    {tool === 'connect' && <div className="mode-hint connection-hint" data-overlay>
      {connectFrom ? 'Выберите вторую карточку' : 'Выберите первую карточку'}
      <button className="icon-button" title="Выйти из режима связи" aria-label="Выйти из режима связи" onClick={() => chooseTool('select')}><X size={15} /></button>
    </div>}
    <div className="canvas-controls" data-overlay>
      {menu && <><button className="dismiss-menu" aria-label="Закрыть меню" onClick={() => setMenu(false)} /><div className="create-menu popover">
        {Object.entries(kinds).map(([key, label]) => {
          const Icon = kindIcons[key as Kind]
          return <button key={key} onClick={() => create(key as Kind)}><Icon size={17} />{label}</button>
        })}
      </div></>}
      <div className="tools" aria-label="Инструменты полотна">
        <button className="add-tool" onClick={() => setMenu(!menu)} aria-label="Добавить карточку" aria-expanded={menu} title="Добавить карточку"><Plus size={20} /><ChevronDown size={13} /></button>
        <i />
        <button className={tool === 'select' ? 'active-tool' : ''} onClick={() => chooseTool('select')} aria-label="Выделение" aria-pressed={tool === 'select'} title="Выделение (V)"><MousePointer2 size={ico} /></button>
        <button className={tool === 'pan' || space ? 'active-tool' : ''} onClick={() => chooseTool('pan')} aria-label="Перемещение полотна" aria-pressed={tool === 'pan'} title="Перемещение полотна (H или пробел)"><Hand size={ico} /></button>
        <button className={tool === 'connect' ? 'active-tool' : ''} onClick={() => chooseTool('connect')} aria-label="Связать карточки" aria-pressed={tool === 'connect'} title="Связать карточки (C)"><Link2 size={19} /></button>
        <i />
        <button onClick={undo} disabled={!canUndo} aria-label="Отменить" title="Отменить (Ctrl+Z)"><Undo2 size={ico} /></button>
        <button onClick={redo} disabled={!canRedo} aria-label="Повторить" title="Повторить (Ctrl+Shift+Z)"><Redo2 size={ico} /></button>
      </div>
    </div>
    <div className="navigation-controls" data-overlay>
      {cards.length > 0 && <MiniMap cards={cards} edges={edges} camera={camera} size={size} onMove={point => updateCamera({ ...camera, x: center.x - point.x * camera.scale, y: center.y - point.y * camera.scale })} />}
      <div className="zoom">
        <button onClick={() => zoom(1 / 1.2, center)} aria-label="Уменьшить масштаб" title="Уменьшить"><Minus size={15} /></button>
        <button className="zoom-number" onClick={() => zoom(1 / camera.scale, center)} aria-label="Масштаб 100%" title="Масштаб 100%">{Math.round(camera.scale * 100)}%</button>
        <button onClick={() => zoom(1.2, center)} aria-label="Увеличить масштаб" title="Увеличить"><Plus size={15} /></button>
        <i />
        <button onClick={goToFit} aria-label="Показать всю доску" title="Показать всю доску (0)"><Maximize size={15} /></button>
      </div>
    </div>
    <div className="canvas-hint" data-overlay><kbd>Пробел</kbd><span>Перемещение</span><span className="hint-divider" /><kbd>Ctrl</kbd><span>+ колесо</span><span>Масштаб</span></div>
    {editor && <CardEditor card={editor.card} onClose={() => setEditor(undefined)} onSave={card => {
      apply({ ...board, cards: editor.fresh ? [...board.cards, card] : board.cards.map(item => item.id === card.id ? card : item) })
      setSelection([card.id]); setEditor(undefined)
    }} />}
  </div>
}

function MiniMap({ cards, edges, camera, size, onMove }: {
  cards: Card[]; edges: Edges; camera: Camera; size: { w: number; h: number }; onMove: (point: Point) => void
}) {
  const { scale, x, y } = useMemo(() => {
    const box = bounds(cards)
    const margin = Math.max(box.w, box.h) * .08
    const scale = Math.min(144 / (box.w + margin * 2), 84 / (box.h + margin * 2))
    return { scale, x: (144 - box.w * scale) / 2 - box.x * scale, y: (84 - box.h * scale) / 2 - box.y * scale }
  }, [cards])
  const mapContent = useMemo(() => <>
      {edges.map(({ id, path }) => <path key={id} d={path} transform={`translate(${x} ${y}) scale(${scale})`} fill="none" stroke="#625477" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
      {cards.map(card => <rect key={card.id} x={x + card.x * scale} y={y + card.y * scale} width={card.w * scale} height={card.h * scale} rx={2} className={card.kind === 'sticky' ? 'minimap-sticky' : 'minimap-card'} />)}
  </>, [cards, edges, scale, x, y])
  return <button className="minimap" aria-label="Мини-карта доски" title="Перейти к области на доске" onClick={event => {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.detail ? (event.clientX - rect.left) * 144 / rect.width : 72
    const py = event.detail ? (event.clientY - rect.top) * 84 / rect.height : 42
    onMove({ x: (px - x) / scale, y: (py - y) / scale })
  }}>
    <svg viewBox="0 0 144 84" aria-hidden="true">
      {mapContent}
      <rect x={x - camera.x / camera.scale * scale} y={y - camera.y / camera.scale * scale}
        width={size.w / camera.scale * scale} height={size.h / camera.scale * scale} rx={2} className="minimap-view" />
    </svg>
  </button>
}
