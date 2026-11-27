import { readLanguage, t, type MessageKey } from './language'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AlignHorizontalJustifyCenter, ArrowDownToLine, ArrowUpToLine, Copy, CopyPlus, Download, Expand, FolderInput, Group, Lock, Maximize, Minus, Pencil, Plus, ScanLine, Trash2, X } from 'lucide-react'
import { Toolbox } from './Toolbox'
import { isWidgetKind, type WidgetKind } from './widgets'
import { CanvasCard } from './Cards'
import { canGroupSelection, cloneObjects, destination, groupCards, indexCards, isContainer, placeCards, removeCards, rootsOf, visibleCards, withDescendants, type Placement } from './organization'
import { cloneBoardBranches } from './boardHierarchy'
import { ArtControls, Graphic } from './ArtworkView'
import { artworkCard, defaultInk, inkHit, isArtTool, type ArtSettings, type ArtTool } from './artwork'
import { DynamicDock, type Tool } from './DynamicDock'
import { CardActions } from './CardActions'
import { bounds, closestPort, edgePath, fit, portPath, portPoint } from './geometry'
import { newCard, safeUrl, uid, type Board, type Camera, type Card, type Kind, type PortSide } from './model'
import type { InlineEdit } from './InlineCardEditor'
import { DocumentEditor } from './DocumentEditor'
import { fileKind, mediaAccept, type ImportKind, type LocalMedia } from './mediaTypes'
import { MediaDialog } from './MediaDialog'
import { detectEmbed, embedHeight, type EmbedMetadata } from './embeds'
import { EmbedViewer } from './SmartEmbed'
import { ObjectMenu, type ObjectAction } from './ObjectMenu'
import { QuickPreview } from './QuickPreview'
import { TransferDialog } from './TransferDialog'
import { transferableCards, type TransferMode } from './boardTransfer'
import { GlassSelect } from './GlassSelect'
import { WorkspaceDialog } from './ProductivityDialogs'
import { noteContent, type NoteChange } from './sharedNotes'
import { alignCards, guideTargets, layoutItems, layouts, snappedMovement, type Guide, type Layout } from './selectionLayout'

const PdfViewer = lazy(() => import('./PdfViewer'))
const ExportDialog = lazy(() => import('./ExportDialog'))

function mergeCards(cards: Card[], changed: Card[]) {
  const byId = new Map(changed.map(card => [card.id, card]))
  return cards.map(card => byId.get(card.id) ?? card)
}

function getEdges(cards: Card[], connections: Board['connections']) {
  const byId = new Map(cards.map(card => [card.id, card]))
  return connections.flatMap(line => {
    const from = byId.get(line.from)
    const to = byId.get(line.to)
    return from && to ? [{ id: line.id, label: t('connectionBetween', from.title, to.title), ...edgePath(from, to, line.fromSide, line.toSide) }] : []
  })
}

type Edges = ReturnType<typeof getEdges>
type Point = { x: number; y: number }
type Wire = { type: 'wire'; start: Point; from: Card; side: PortSide }
type Session = { card: Card; fresh: boolean; focus: InlineEdit['focus'] }
const portLabels: Record<PortSide, MessageKey> = { top: 'top', right: 'right', bottom: 'bottom', left: 'left' }
const copyFormat = 'application/x-workspace-cards'
let clipboard: ({ mode: 'objects'; board: Board; boards: Map<string, Board>; ids: string[] } |
  { mode: 'linked'; id: string; card: Card }) & { token: string } | undefined
const ports = Object.keys(portLabels) as PortSide[]
type Gesture =
  | Wire
  | { type: 'art'; start: Point; tool: ArtTool; ink: ArtSettings; points: Point[]; erased: Set<string> }
  | { type: 'section'; start: Point; origin: Point }
  | { type: 'pan'; start: Point; camera: Camera }
  | { type: 'select'; start: Point }
  | { type: 'move' | 'resize'; start: Point; cards: Card[]; roots?: string[]
    snap?: { box: ReturnType<typeof bounds>; targets: ReturnType<typeof guideTargets> } }

type Props = {
  board: Board; boards: Map<string, Board>; openBoard: (id: string) => void; initialCamera?: Camera; apply: (change: (board: Board) => Board, additions?: Board[], note?: NoteChange) => void; storeCamera: (camera: Camera) => void
  snapObjects: boolean; focusRequest?: { cardId: string; revision: number }
  boardDestinations: Board[]; transferCards: (ids: string[], destination: string, mode: TransferMode) => void
  cacheEmbed: (id: string, url: string | undefined, metadata: EmbedMetadata) => void
  cameraReader: RefObject<(() => Camera) | null>; exportRequested: boolean; exportHandled: () => void; onExportClose?: () => void
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean
}

function zoomAt(previous: Camera, factor: number, point: Point): Camera {
  const scale = Math.max(.12, Math.min(3, previous.scale * factor))
  const ratio = scale / previous.scale
  return { ...previous, x: point.x - (point.x - previous.x) * ratio, y: point.y - (point.y - previous.y) * ratio, scale }
}

function sameCamera(a: Camera, b: Camera) {
  return a.x === b.x && a.y === b.y && a.scale === b.scale
}

export default function Canvas({ board, boards, openBoard, initialCamera, apply, storeCamera, snapObjects, focusRequest, boardDestinations, transferCards, cacheEmbed, cameraReader, exportRequested, exportHandled, onExportClose, undo, redo, canUndo, canRedo }: Props) {
  const surface = useRef<HTMLDivElement>(null)
  // The pre-0.4 transform started at the old rail (86, 58).
  const cameraRef = useRef<Camera>(initialCamera?.viewport === 'full' ? initialCamera : initialCamera
    ? { ...initialCamera, x: initialCamera.x + 86, y: initialCamera.y + 58, viewport: 'full' }
    : { x: 0, y: 0, scale: 1, viewport: 'full' })
  const world = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const lastGridSize = useRef(0)
  const zoomReadout = useRef<HTMLSpanElement>(null)
  const paintMiniMap = useRef<(camera: Camera) => void>(null)
  const paintCardActions = useRef<(camera: Camera) => void>(null)
  const cameraTimer = useRef<number | undefined>(undefined)
  const wheelFrame = useRef<number | undefined>(undefined)
  const wheelRect = useRef<DOMRect | undefined>(undefined)
  const storeRef = useRef(storeCamera)
  storeRef.current = storeCamera
  const pendingCamera = useRef<Camera | undefined>(undefined)
  const [tool, setTool] = useState<Tool>('select')
  const [ink, setInk] = useState(defaultInk)
  const [artDraft, setArtDraft] = useState<{ id: string; tool: ArtTool; ink: ArtSettings }>()
  const [artPreview, setArtPreview] = useState<Card>()
  const [erasing, setErasing] = useState<Set<string>>()
  const [space, setSpace] = useState(false)
  const [selection, setSelection] = useState<string[]>([])
  const [edge, setEdge] = useState('')
  const [connectFrom, setConnectFrom] = useState('')
  const [editor, setEditor] = useState<Session>()
  const saveEditor = useRef<(() => void) | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const mediaInput = useRef<HTMLInputElement>(null)
  const mediaMode = useRef<LocalMedia>('video')
  const [pdf, setPdf] = useState<{ file: File; full?: boolean }>()
  const [quick, setQuick] = useState<Card>()
  const [context, setContext] = useState<{ x: number; y: number; ids: string[] }>()
  const [transfer, setTransfer] = useState<{ ids: string[]; mode: TransferMode }>()
  const spacePress = useRef<{ start: number; used: boolean; card?: Card } | undefined>(undefined)
  const [embed, setEmbed] = useState<Card>()
  const [importError, setImportError] = useState('')
  const [copiedNote, setCopiedNote] = useState(false)
  const cursor = useRef<Point | undefined>(undefined)
  const copyLinked = useRef<Card | undefined>(undefined)
  const copyRef = useRef<(event: ClipboardEvent) => void>(null)
  const pasteRef = useRef<(event: ClipboardEvent) => void>(null)
  const wirePath = useRef<SVGPathElement>(null)
  const wireTarget = useRef<HTMLElement | null>(null)
  const wireHover = useRef<{ id: string; snapped: boolean } | null>(null)
  const wireTimer = useRef<number | undefined>(undefined)
  const wirePointer = useRef<{ clientX: number; clientY: number } | null>(null)
  const portLayer = useRef<HTMLDivElement>(null)
  const dragDepth = useRef(0)
  const [menu, setMenu] = useState(false)
  const [moving, setMoving] = useState(false)
  const [guides, setGuides] = useState<Guide[]>([])
  const [exportScope, setExportScope] = useState<'board' | 'selection'>()
  const focusRevision = useRef<number | undefined>(undefined)
  const contents = useMemo(() => indexCards(board.cards), [board.cards])
  const [dropTarget, setDropTarget] = useState<Placement>()
  const [preview, setPreview] = useState<Card[]>()
  const previewRef = useRef<Card[] | undefined>(undefined)
  const movementFrame = useRef<number | undefined>(undefined)
  const pendingPointer = useRef<{ clientX: number; clientY: number; altKey: boolean } | undefined>(undefined)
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

  const scheduleCameraSave = useCallback(() => {
    window.clearTimeout(cameraTimer.current)
    cameraTimer.current = window.setTimeout(flushCamera, 280)
  }, [flushCamera])

  // Camera gestures update presentation layers without rendering the board or dock.
  const paintCamera = useCallback((value: Camera) => {
    const step = 22 * value.scale * (value.scale < .45 ? 3 : 1)
    const offset = (coordinate: number) => ((coordinate % step) + step) % step - step
    world.current!.style.transform = `translate(${value.x}px, ${value.y}px) scale(${value.scale})`
    const layer = grid.current!.style
    if (lastGridSize.current !== step) {
      layer.right = layer.bottom = `${-step}px`
      layer.backgroundSize = `${step}px ${step}px`
      lastGridSize.current = step
    }
    layer.transform = `translate(${offset(value.x)}px, ${offset(value.y)}px)`
    const layerScale = portLayer.current?.style
    if (layerScale) {
      const scale = String(1 / value.scale)
      if (layerScale.getPropertyValue('--port-scale') !== scale) layerScale.setProperty('--port-scale', scale)
    }
    const zoom = `${Math.round(value.scale * 100)}%`
    if (zoomReadout.current?.textContent !== zoom) zoomReadout.current!.textContent = zoom
    paintMiniMap.current?.(value)
    paintCardActions.current?.(value)
  }, [])

  const updateCamera = useCallback((value: Camera) => {
    if (sameCamera(value, cameraRef.current)) return
    if (wheelFrame.current !== undefined) {
      window.cancelAnimationFrame(wheelFrame.current)
      wheelFrame.current = undefined
      wheelRect.current = undefined
    }
    cameraRef.current = value
    paintCamera(value)
    pendingCamera.current = value
    scheduleCameraSave()
  }, [paintCamera, scheduleCameraSave])

  useLayoutEffect(() => {
    const node = surface.current!
    cameraReader.current = () => cameraRef.current
    const measure = () => ({ w: node.clientWidth, h: node.clientHeight })
    const { w, h } = measure()
    setSize({ w, h })
    if (!initialCamera) cameraRef.current = { ...fit(visibleCards(board.cards), w, h), viewport: 'full' }
    paintCamera(cameraRef.current)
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
    return () => { cameraReader.current = null; observer.disconnect(); window.cancelAnimationFrame(movementFrame.current ?? 0); window.cancelAnimationFrame(wheelFrame.current ?? 0); document.removeEventListener('visibilitychange', onHide); window.clearTimeout(wireTimer.current); flushCamera() }
    // Canvas mounts for each board.
  }, [])

  useEffect(() => {
    if (exportRequested) { setExportScope('board'); exportHandled() }
  }, [exportRequested, exportHandled])

  useLayoutEffect(() => {
    if (!focusRequest || focusRevision.current === focusRequest.revision || !size.w) return
    focusRevision.current = focusRequest.revision
    const card = contents.byId.get(focusRequest.cardId)
    if (!card) return
    const parents = new Set<string>()
    for (let id = card.parentId; id && !parents.has(id); id = contents.byId.get(id)?.parentId) parents.add(id)
    if ([...parents].some(id => contents.byId.get(id)?.collapsed)) apply(current => ({
      ...current, cards: current.cards.map(item => parents.has(item.id) && item.collapsed ? { ...item, collapsed: false } : item),
    }))
    const scale = Math.max(.72, Math.min(1.2, cameraRef.current.scale))
    setSelection([card.id]); setMenu(false); setTool('select'); setEdge('')
    updateCamera({ x: size.w / 2 - (card.x + card.w / 2) * scale, y: size.h / 2 - (card.y + card.h / 2) * scale, scale, viewport: 'full' })
    queueMicrotask(() => surface.current?.focus({ preventScroll: true }))
  }, [apply, contents, focusRequest, size, updateCamera])

  function relative(event: { clientX: number; clientY: number }): Point {
    const box = surface.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const zoom = (factor: number, point: Point) => updateCamera(zoomAt(cameraRef.current, factor, point))

  useEffect(() => {
    const node = surface.current!
    const scroll = (event: WheelEvent) => {
      if ((event.target as Element).closest('[data-overlay], [data-wheel-local]')) return
      event.preventDefault()
      const previous = cameraRef.current
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1
      let next: Camera
      if (event.ctrlKey || event.metaKey) {
        const rect = wheelRect.current ??= node.getBoundingClientRect()
        next = zoomAt(previous, Math.exp(-event.deltaY * unit * .005), { x: event.clientX - rect.left, y: event.clientY - rect.top })
      } else next = {
        ...previous,
        x: previous.x - (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * unit,
        y: previous.y - (event.shiftKey ? 0 : event.deltaY) * unit,
      }
      if (sameCamera(previous, next)) return
      // Preserve every delta and zoom anchor, but paint the last camera of the frame.
      cameraRef.current = next
      pendingCamera.current = next
      if (wheelFrame.current !== undefined) return
      window.clearTimeout(cameraTimer.current)
      wheelFrame.current = window.requestAnimationFrame(() => {
        wheelFrame.current = undefined
        wheelRect.current = undefined
        paintCamera(cameraRef.current)
        if (pendingCamera.current) scheduleCameraSave()
      })
    }
    node.addEventListener('wheel', scroll, { passive: false })
    return () => node.removeEventListener('wheel', scroll)
  }, [paintCamera, scheduleCameraSave])

  function chooseTool(next: typeof tool) {
    setTool(next)
    setConnectFrom('')
    setMenu(false)
    setArtDraft(undefined)
  }

  function remove(ids: string[], edgeId = '') {
    if (!ids.length && !edgeId) return
    apply(current => removeCards(current, ids, edgeId))
    setSelection([])
    setEdge('')
  }

  function goToFit() {
    updateCamera({ ...fit(visibleCards(board.cards), size.w, size.h), viewport: 'full' })
  }

  function canPreview(card: Card) {
    return card.kind === 'embed' && Boolean(detectEmbed(card.url)?.player || detectEmbed(card.url)?.image) ||
      card.kind === 'image' || card.kind === 'document' ||
      Boolean(card.attachment && (card.kind === 'video' || card.kind === 'audio' || fileKind(card.attachment) === 'pdf'))
  }

  function previewCard(card: Card) {
    if (card.kind === 'embed') setEmbed(card)
    else if (card.attachment && fileKind(card.attachment) === 'pdf') setPdf({ file: card.attachment, full: true })
    else setQuick(card)
  }

  function openContext(ids: string[], x: number, y: number) {
    if (!ids.length) return
    chooseTool('select')
    setEdge('')
    setSelection(ids)
    setContext({ ids, x, y })
  }

  function closeContext(focus?: boolean) {
    setContext(undefined)
    if (focus) surface.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const release = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      const press = spacePress.current
      spacePress.current = undefined
      setSpace(false)
      if (!press?.used && press?.card && performance.now() - press.start < 340 && !document.querySelector('dialog[open]')) previewCard(press.card)
    }
    const blur = () => { spacePress.current = undefined; setSpace(false) }
    const key = (event: KeyboardEvent) => {
      if (editor || event.defaultPrevented || document.querySelector('dialog[open]')) return
      const target = event.target as Element
      if (target.closest('input, textarea, [contenteditable], [role=combobox], [role=listbox], [role=menu]')) return
      const letter = event.code
      if (gesture.current?.type === 'wire') {
        if (letter === 'Escape') {
          event.preventDefault()
          gesture.current = undefined
          clearWire()
        }
        return
      }
      const modifier = event.ctrlKey || event.metaKey
      if ((letter === 'F10' && event.shiftKey || letter === 'ContextMenu') && selection.length) {
        event.preventDefault()
        const card = contents.byId.get(selection[0])
        if (!card) return
        const camera = cameraRef.current
        openContext(selection, camera.x + (card.x + card.w) * camera.scale, camera.y + card.y * camera.scale)
      } else if (modifier && (letter === 'KeyZ' || letter === 'KeyY')) {
        event.preventDefault()
        if (event.shiftKey || letter === 'KeyY') redo()
        else undo()
      } else if (letter === 'Space' && !modifier && !target.closest('button, a, [role=button]')) {
        event.preventDefault()
        if (event.repeat) return
        const card = tool === 'select' && selection.length === 1 ? contents.byId.get(selection[0]) : undefined
        spacePress.current = { start: performance.now(), used: false, card: card && canPreview(card) ? card : undefined }
        setSpace(true)
      } else if (letter === 'Escape') {
        if (gesture.current?.type === 'art') {
          gesture.current = undefined
          setArtPreview(undefined)
          setErasing(undefined)
        }
        setSelection([])
        setEdge('')
        chooseTool('select')
      } else if (modifier && letter === 'KeyG') {
        event.preventDefault()
        if (event.shiftKey) ungroup()
        else group()
      } else if (modifier && letter === 'KeyD') {
        event.preventDefault()
        duplicateSelection()
      } else if (letter === 'Delete' || letter === 'Backspace') {
        event.preventDefault()
        remove(selection, edge)
      } else if (!modifier && !event.altKey) {
        if (letter === 'KeyV') chooseTool('select')
        if (letter === 'KeyH') chooseTool('pan')
        if (letter === 'KeyB') chooseTool('draw')
        if (letter === 'KeyR') chooseTool('shape')
        if (letter === 'KeyL') chooseTool('line')
        if (letter === 'KeyS') chooseTool('section')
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
    if (artDraft) setArtDraft(undefined)
    const start = relative(event)
    if (event.button === 1 || (event.button === 0 && (tool === 'pan' || space))) {
      if (spacePress.current) spacePress.current.used = true
      begin(event, { type: 'pan', start, camera: cameraRef.current })
      setMoving(true)
    } else if (event.button === 0) {
      setSelection([]); setEdge(''); setConnectFrom('')
      if (tool === 'select') begin(event, { type: 'select', start })
      if (isArtTool(tool)) begin(event, { type: 'art', tool, start, ink,
        points: [worldPoint({ x: event.clientX, y: event.clientY })], erased: new Set() })
      if (tool === 'section') begin(event, { type: 'section', start, origin: worldPoint({ x: event.clientX, y: event.clientY }) })
    }
  }

  function cardPointer(event: PointerEvent, card: Card) {
    if (event.button !== 0 || space || tool === 'pan' || tool === 'section' || isArtTool(tool)) return
    if ((event.target as Element).closest('a,button,input,label') && tool !== 'connect') { event.stopPropagation(); return }
    event.stopPropagation()
    if (artDraft) setArtDraft(undefined)
    setEdge('')
    if (tool === 'connect') {
      event.preventDefault()
      if (!connectFrom || connectFrom === card.id) { setConnectFrom(card.id); return }
      connect(connectFrom, card.id)
      setSelection([card.id])
      chooseTool('select')
      return
    }
    const visited = new Set([card.id])
    while (card.parentId && !visited.has(card.parentId)) {
      const parent = contents.byId.get(card.parentId)
      if (parent?.kind !== 'group') break
      visited.add(parent.id)
      card = parent
    }
    const next = event.shiftKey
      ? selection.includes(card.id) ? selection.filter(id => id !== card.id) : [...selection, card.id]
      : selection.includes(card.id) ? selection : [card.id]
    setSelection(next)
    if (next.includes(card.id) && !card.locked) {
      const roots = rootsOf(board.cards, next).filter(id => !contents.byId.get(id)?.locked)
      if (!roots.length) return
      const moving = withDescendants(board.cards, roots)
      const sources = roots.map(id => contents.byId.get(id)!)
      begin(event, { type: 'move', start: relative(event), cards: board.cards.filter(item => moving.has(item.id)), roots,
        snap: snapObjects ? { box: bounds(sources), targets: guideTargets(visibleCards(board.cards), moving) } : undefined })
    }
  }

  function move(event: PointerEvent) {
    if (!event.isPrimary) return
    cursor.current = (event.target as Element).closest('[data-overlay]') ? undefined : { x: event.clientX, y: event.clientY }
    if (!gesture.current) return
    pendingPointer.current = { clientX: event.clientX, clientY: event.clientY, altKey: event.altKey }
    if (gesture.current.type === 'wire') wirePointer.current = pendingPointer.current
    if (movementFrame.current !== undefined) return
    movementFrame.current = window.requestAnimationFrame(() => {
      movementFrame.current = undefined
      if (pendingPointer.current) updateGesture(pendingPointer.current)
      pendingPointer.current = undefined
    })
  }

  function updateGesture(event: { clientX: number; clientY: number; altKey: boolean }) {
    const active = gesture.current
    if (!active) return
    if (active.type === 'art') {
      updateArtwork(active, event)
      return
    }
    const current = relative(event)
    const dx = current.x - active.start.x
    const dy = current.y - active.start.y
    if (!didMove.current && Math.hypot(dx, dy) < 3) return
    didMove.current = true
    if (active.type === 'wire') aimWire(active, event)
    else if (active.type === 'pan') updateCamera({ ...active.camera, x: active.camera.x + dx, y: active.camera.y + dy })
    else if (active.type === 'select' || active.type === 'section') setMarquee({ start: active.start, end: current })
    else {
      const scale = cameraRef.current.scale
      const delta = { x: dx / scale, y: dy / scale }
      const alignment = active.type === 'move' && active.snap && !event.altKey ? snappedMovement(active.snap.box, active.snap.targets, delta, 5 / scale) : undefined
      setGuides(current => alignment?.guides.length ? alignment.guides : current.length ? [] : current)
      const movement = alignment?.movement ?? delta
      const next = active.cards.map(card => {
        if (active.type !== 'resize') return { ...card, x: card.x + movement.x, y: card.y + movement.y }
        let w = Math.max(card.art ? 12 : 170, card.w + dx / scale)
        let h = Math.max(card.art ? 8 : 122, card.h + dy / scale)
        if (card.art?.mode === 'shape' && card.art.shape === 'circle') w = h = Math.max(w, h)
        return { ...card, w, h }
      })
      if (active.type === 'move' && active.roots && board.cards.some(isContainer)) {
        const roots = active.roots.map(id => contents.byId.get(id)!)
        setDropTarget(destination(board.cards, roots, new Set(active.cards.map(card => card.id)), worldPoint({ x: event.clientX, y: event.clientY })))
      }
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
    if (active.type === 'wire') {
      if (!cancelled && (didMove.current || Math.hypot(relative(event).x - active.start.x, relative(event).y - active.start.y) >= 3)) {
        const target = aimWire(active, event)
        if (target) connect(active.from.id, target.id, active.side, target.side)
      }
      clearWire()
    } else if (!cancelled) updateGesture(event)
    gesture.current = undefined
    if (!cancelled && didMove.current && active.type === 'select') {
      const current = relative(event)
      const view = cameraRef.current
      const left = (Math.min(active.start.x, current.x) - view.x) / view.scale
      const right = (Math.max(active.start.x, current.x) - view.x) / view.scale
      const top = (Math.min(active.start.y, current.y) - view.y) / view.scale
      const bottom = (Math.max(active.start.y, current.y) - view.y) / view.scale
      setSelection(visibleCards(board.cards).filter(card => card.x < right && card.x + card.w > left && card.y < bottom && card.y + card.h > top).map(card => card.id))
    }
    const changed = previewRef.current
    if (active.type === 'art') {
      if (!cancelled) finishArtwork(active)
      setArtPreview(undefined)
      setErasing(undefined)
    }
    if (!cancelled && didMove.current && active.type === 'section') {
      const end = worldPoint({ x: event.clientX, y: event.clientY })
      const x = Math.min(end.x, active.origin.x)
      const y = Math.min(end.y, active.origin.y)
      const w = Math.max(170, Math.abs(end.x - active.origin.x))
      const h = Math.max(122, Math.abs(end.y - active.origin.y))
      const section = { ...newCard('section', x + w / 2, y + h / 2), x, y, w, h }
      const contained = board.cards.filter(card => !card.parentId && !isContainer(card) && card.x >= x && card.x + card.w <= x + w &&
        card.y >= y && card.y + card.h <= y + h).map(card => card.id)
      apply(current => ({ ...current, cards: [...placeCards(current.cards, contained, { id: section.id }), section] }))
      chooseTool('select')
      setSelection([section.id])
    }
    if (!cancelled && changed) {
      const roots = active.type === 'move' ? active.roots ?? [] : []
      const target = roots.length && board.cards.some(isContainer)
        ? destination(board.cards, roots.map(id => contents.byId.get(id)!), new Set(changed.map(card => card.id)),
            worldPoint({ x: event.clientX, y: event.clientY })) : undefined
      apply(current => ({ ...current, cards: placeCards(mergeCards(current.cards, changed), roots, target) }))
    }
    setDropTarget(undefined)
    setGuides([])
    previewRef.current = undefined
    setPreview(undefined)
    setMarquee(undefined)
    setMoving(false)
  }

  function updateArtwork(active: Extract<Gesture, { type: 'art' }>, event: { clientX: number; clientY: number }) {
    const point = worldPoint({ x: event.clientX, y: event.clientY })
    const last = active.points.at(-1)!
    const distance = Math.hypot(point.x - last.x, point.y - last.y)
    if (active.tool === 'draw' && active.ink.brush === 'eraser') {
      const radius = active.ink.width / cameraRef.current.scale / 2
      const steps = Math.max(1, Math.ceil(distance / Math.max(2, radius)))
      const before = active.erased.size
      const candidates = visibleCards(board.cards).filter(card => card.kind === 'drawing' && !active.erased.has(card.id))
      for (let step = 1; step <= steps; step++) {
        const sample = { x: last.x + (point.x - last.x) * step / steps, y: last.y + (point.y - last.y) * step / steps }
        for (const card of candidates) if (inkHit(card, sample, radius)) active.erased.add(card.id)
      }
      active.points = [point]
      if (active.erased.size !== before) setErasing(new Set(active.erased))
      return
    }
    if (active.tool === 'draw') {
      if (distance >= 1 / cameraRef.current.scale) active.points.push(point)
    } else active.points = [active.points[0], point]
    setArtPreview(artworkCard(active.tool, active.ink, active.points, true))
  }

  function finishArtwork(active: Extract<Gesture, { type: 'art' }>) {
    if (active.tool === 'draw' && active.ink.brush === 'eraser') {
      if (active.erased.size) remove([...active.erased])
      return
    }
    const start = active.points[0]
    const end = active.points.at(-1)!
    if (active.tool !== 'draw' && Math.hypot(end.x - start.x, end.y - start.y) * cameraRef.current.scale < 3) return
    const card = artworkCard(active.tool, active.ink, active.points)
    const target = destination(board.cards, [card], new Set(), start)
    apply(current => ({ ...current, cards: placeCards([...current.cards, card], [card.id], target) }))
    if (active.tool !== 'draw') chooseTool('select')
    setSelection([card.id])
  }

  function connect(from: string, to: string, fromSide?: PortSide, toSide?: PortSide) {
    apply(current => {
      const exists = current.connections.some(line => (line.from === from && line.to === to) || (line.to === from && line.from === to))
      if (from === to || exists) return current
      return { ...current, connections: [...current.connections, { id: uid(), from, to, fromSide, toSide }] }
    })
  }

  function clearWire() {
    window.clearTimeout(wireTimer.current)
    wireHover.current = null
    wirePointer.current = null
    wireTarget.current?.removeAttribute('data-connection-target')
    wireTarget.current = null
    wirePath.current?.removeAttribute('d')
  }

  function worldPoint(client?: Point) {
    const screen = client ? relative({ clientX: client.x, clientY: client.y }) : { x: size.w / 2, y: size.h / 2 }
    const view = cameraRef.current
    return { x: (screen.x - view.x) / view.scale, y: (screen.y - view.y) / view.scale }
  }

  function aimWire(active: Wire, event: { clientX: number; clientY: number }, dwell?: NonNullable<typeof wireHover.current>) {
    const point = worldPoint({ x: event.clientX, y: event.clientY })
    const element = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-card-id]')
    const id = element?.dataset.cardId
    const target = id && id !== active.from.id ? board.cards.find(card => card.id === id) : undefined
    if (wireTarget.current !== (target ? element : null)) {
      wireTarget.current?.removeAttribute('data-connection-target')
      wireTarget.current = target && element ? element : null
      wireTarget.current?.setAttribute('data-connection-target', '')
    }
    wirePointer.current = event
    if (wireHover.current?.id !== target?.id) {
      window.clearTimeout(wireTimer.current)
      const candidate = target ? { id: target.id, snapped: false } : null
      wireHover.current = candidate
      if (candidate) wireTimer.current = window.setTimeout(() => {
        if (gesture.current === active && wirePointer.current) aimWire(active, wirePointer.current, candidate)
      }, 220)
    } else if (dwell && dwell === wireHover.current) dwell.snapped = true
    const start = portPoint(active.from, active.side)
    const side = target ? closestPort(target, point, start) : undefined
    const end = wireHover.current?.snapped && target && side ? portPoint(target, side) : point
    wirePath.current?.setAttribute('d', portPath(start, end, active.side, side))
    return target && side ? { id: target.id, side } : undefined
  }

  function insertCards(items: Card[]) {
    if (!items.length) return
    saveEditor.current?.()
    apply(current => ({ ...current, cards: [...current.cards, ...items] }))
    chooseTool('select')
    setEdge('')
    setSelection(items.map(card => card.id))
    surface.current?.focus({ preventScroll: true })
  }

  function insertFiles(files: File[], client?: Point, mode: ImportKind | 'auto' = 'auto') {
    if (!files.length) return
    const point = worldPoint(client)
    const items = files.flatMap((file, index) => {
      const kind = mode === 'file' ? 'file' : fileKind(file)
      if (mode !== 'auto' && mode !== kind) return []
      const offset = index * 24 / cameraRef.current.scale
      return [{ ...newCard(kind, point.x + offset, point.y + offset), title: file.name,
        ...(kind === 'image' ? { image: file } : { attachment: file }) }]
    })
    setImportError(files.length === items.length ? '' : t('incompatibleCardFiles'))
    insertCards(items)
  }

  function dropFiles(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current = 0
    surface.current?.removeAttribute('data-file-drop')
    const items = [...event.dataTransfer.items].filter(item => item.kind === 'file')
    const files = [...event.dataTransfer.files].filter((_, i) => !items[i]?.webkitGetAsEntry?.()?.isDirectory)
    insertFiles(files, { x: event.clientX, y: event.clientY })
  }

  pasteRef.current = event => {
    if (!(event.target instanceof Element) || event.target.closest('input,textarea,[contenteditable],dialog') || !event.clipboardData) return
    const data = event.clipboardData
    const copy = clipboard
    if (copy && data.getData(copyFormat) === copy.token) {
      event.preventDefault()
      if (copy.mode === 'linked') {
        const point = worldPoint(cursor.current)
        insertCards([{ ...newCard('note', point.x, point.y), w: copy.card.w, h: copy.card.h, linkedNoteId: copy.id }])
        return
      }
      const items = copy.board.cards.filter(card => copy.ids.includes(card.id))
      const box = bounds(items)
      const point = worldPoint(cursor.current)
      const copied = cloneObjects(copy.board.cards, copy.board.connections, copy.ids, point.x - box.x - box.w / 2, point.y - box.y - box.h / 2)
      const nested = cloneBoardBranches(copy.boards, copied.cards)
      apply(current => ({ ...current, cards: [...current.cards, ...nested.cards], connections: [...current.connections, ...copied.connections] }), nested.additions)
      chooseTool('select')
      setSelection(copied.selection)
      return
    }
    const images = [...data.files].filter(file => file.type.startsWith('image/'))
    if (images.length) {
      event.preventDefault()
      insertFiles(images, cursor.current, 'image')
      return
    }
    const text = data.getData('text/plain') || data.getData('text/uri-list').split(/\r?\n/).find(line => line && !line.startsWith('#')) || ''
    if (!text.trim()) return
    event.preventDefault()
    const address = text.trim()
    const url = /^(?:https?:\/\/|www\.)\S+$/i.test(address) ? safeUrl(address) : undefined
    const point = worldPoint(cursor.current)
    const source = detectEmbed(url?.href)
    insertCards([source ? { ...newCard('embed', point.x, point.y), url: source.original, h: embedHeight(source) }
      : url ? { ...newCard('link', point.x, point.y), url: url.href, title: url.hostname.replace(/^www\./, '') }
      : { ...newCard('note', point.x, point.y), body: text }])
  }
  copyRef.current = event => {
    if (editor || !selection.length || !(event.target instanceof Element) ||
      event.target.closest('input,textarea,[contenteditable],dialog') || !event.clipboardData) return
    const linked = copyLinked.current
    if (linked) {
      const token = uid()
      const id = linked.linkedNoteId ?? uid()
      clipboard = { mode: 'linked', token, id, card: linked }
      event.preventDefault()
      event.clipboardData.setData(copyFormat, token)
      event.clipboardData.setData('text/plain', linked.body || linked.title)
      if (!linked.linkedNoteId) apply(current => ({
        ...current, cards: current.cards.map(card => card.id === linked.id ? { ...card, linkedNoteId: id } : card),
      }), undefined, { id, value: noteContent(linked) })
      return
    }
    const ids = rootsOf(board.cards, selection)
    if (!ids.length) return
    const token = uid()
    clipboard = { mode: 'objects', token, board, boards, ids }
    event.preventDefault()
    event.clipboardData.setData(copyFormat, token)
    event.clipboardData.setData('text/plain', ids.map(id => {
      const card = contents.byId.get(id)!
      return card.body || card.title
    }).join('\n'))
  }

  useEffect(() => {
    const copy = (event: ClipboardEvent) => copyRef.current?.(event)
    window.addEventListener('copy', copy)
    const paste = (event: ClipboardEvent) => pasteRef.current?.(event)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('copy', copy)
      window.removeEventListener('paste', paste)
    }
  }, [])

  function createWidget(kind: WidgetKind, client?: Point) {
    const point = worldPoint(client)
    const card = newCard(kind, point.x, point.y)
    insertCards([card])
  }

  function create(kind: Kind) {
    if (isWidgetKind(kind)) { createWidget(kind); return }
    chooseTool('select')
    if (kind === 'image') { imageInput.current?.click(); return }
    if (kind === 'file') { fileInput.current?.click(); return }
    if (kind === 'video' || kind === 'audio' || kind === 'pdf') {
      mediaMode.current = kind
      mediaInput.current!.accept = mediaAccept[kind]
      mediaInput.current!.click()
      return
    }
    const point = worldPoint()
    const offset = (board.cards.length % 5) * 16 / cameraRef.current.scale
    const card = newCard(kind, point.x + offset, point.y + offset)
    if (kind === 'board') card.boardId = uid()
    setSelection([card.id])
    setEdge('')
    setEditor({ card, fresh: true, focus: kind === 'checklist' ? 'tasks' : (kind === 'link' || kind === 'embed') ? 'url' : kind === 'note' || kind === 'sticky' ? 'body' : 'title' })
  }

  function edit(card: Card, focus: InlineEdit['focus'] = 'title') {
    if (tool !== 'select' || space) return
    setSelection([card.id])
    if (card.art) {
      const mode = card.art.mode
      setArtDraft({ id: card.id, tool: mode === 'shape' || mode === 'line' ? mode : 'draw',
        ink: { ...defaultInk, ...card.art, brush: mode === 'marker' ? 'marker' : 'brush' } })
      return
    }
    setEditor({ card, fresh: false, focus })
  }

  function finishEdit(session: Session, card: Card) {
    const previous = session.card
    if (card.kind === 'embed') {
      const source = detectEmbed(card.url)
      if (!source && !safeUrl(card.url) && session.fresh) { setEditor(undefined); setSelection([]); return }
      if (!source) card = { ...card, kind: 'link', embedMetadata: undefined }
      else if (session.fresh || card.url !== previous.url) card = { ...card, url: source.original, h: Math.max(card.h, embedHeight(source)) }
    }
    const changed = previous.kind !== card.kind || previous.title !== card.title || previous.body !== card.body ||
      (previous.url ?? '') !== (card.url ?? '') || previous.image !== card.image ||
      JSON.stringify(previous.tasks ?? []) !== JSON.stringify(card.tasks ?? []) ||
      JSON.stringify(previous.swatches ?? []) !== JSON.stringify(card.swatches ?? []) ||
      previous.imageView !== card.imageView || previous.imageAnnotations !== card.imageAnnotations || previous.linkPreview !== card.linkPreview || previous.richText !== card.richText || previous.table !== card.table
    if (session.fresh && card.kind === 'board' && !card.title) card.title = t('newBoard')
    if (session.fresh || changed) {
      apply(current => ({ ...current, cards: session.fresh
        ? [...current.cards, card]
        : current.cards.map(item => item.id === card.id ? card : item) }), undefined,
        card.linkedNoteId ? { id: card.linkedNoteId, value: noteContent(card) } : undefined)
    }
    setEditor(undefined)
  }

  const cards = useMemo(() => visibleCards(preview ? mergeCards(board.cards, preview) : board.cards), [board.cards, preview])
  const language = readLanguage()
  const edges = useMemo(() => getEdges(cards, board.connections), [cards, board.connections, language])
  const center = { x: size.w / 2, y: size.h / 2 }
  const selected = selection.length === 1 ? board.cards.find(card => card.id === selection[0]) : undefined
  const actionsAvailable = tool === 'select' && !space && !moving && !preview && !editor && !artDraft && !menu
  const inline = editor?.card.kind === 'document' ? undefined : editor
  const selectedForLayout = useMemo(() => selection.length > 1 ? layoutItems(board.cards, selection) : [], [board.cards, selection])
  const cardsForExport = useMemo(() => {
    if (exportScope === 'board') return cards
    if (exportScope === 'selection') {
      const ids = withDescendants(board.cards, rootsOf(board.cards, selection))
      return cards.filter(card => ids.has(card.id))
    }
    return []
  }, [board.cards, cards, exportScope, selection])

  function duplicateSelection(ids = selection) {
    if (!ids.length) return
    const offset = 24 / cameraRef.current.scale
    const copy = cloneObjects(board.cards, board.connections, ids, offset)
    const nested = cloneBoardBranches(boards, copy.cards)
    apply(current => ({ ...current, cards: [...current.cards, ...nested.cards], connections: [...current.connections, ...copy.connections] }), nested.additions)
    setSelection(copy.selection)
  }

  function group() {
    const result = groupCards(board, selection)
    if (!result) return
    apply(current => ({ ...current, cards: result.cards }))
    setSelection([result.group.id])
  }

  function ungroup() {
    const ids = selection.filter(id => contents.byId.get(id)?.kind === 'group')
    if (!ids.length) return
    apply(current => removeCards(current, ids, ''))
    setSelection([])
  }

  function toggleLock(ids: string[]) {
    const locked = !ids.every(id => contents.byId.get(id)?.locked)
    apply(current => ({ ...current, cards: current.cards.map(card => ids.includes(card.id) ? { ...card, locked } : card) }))
  }

  function reorder(ids: string[], front: boolean) {
    apply(current => {
      const selected = withDescendants(current.cards, ids)
      const affected = current.cards.filter(card => selected.has(card.id))
      const other = current.cards.filter(card => !selected.has(card.id))
      return { ...current, cards: front ? [...other, ...affected] : [...affected, ...other] }
    })
  }

  function toggleColumn(id: string) {
    apply(current => ({ ...current, cards: current.cards.map(card => card.id === id ? { ...card, collapsed: !card.collapsed } : card) }))
    setSelection([id])
  }

  // Camera changes move the world as a whole. Its contents only change with board or tool state.
  const worldContent = useMemo(() => <>
      <svg className="connections" aria-label={t('connectionsBetweenCards')}>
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
      {(inline?.fresh ? [...cards, inline.card] : cards).map(card => <CanvasCard key={card.id} card={card} cards={board.cards}
        onWidgetChange={data => apply(current => ({ ...current, cards: current.cards.map(item => item.id === card.id ? { ...item, widget: data } : item) }))}
        selected={selection.includes(card.id) || connectFrom === card.id} connecting={tool === 'connect'}
        onPointer={event => cardPointer(event, card)}
        onResize={event => {
          if (event.button !== 0) return
          event.stopPropagation()
          begin(event, { type: 'resize', start: relative(event), cards: [card] })
        }}
        erasing={erasing?.has(card.id)}
        nested={card.boardId ? boards.get(card.boardId) : undefined}
        childCount={isContainer(card) ? contents.children.get(card.id)?.length ?? 0 : undefined}
        onEmbed={() => setEmbed(card)} cacheEmbed={metadata => cacheEmbed(card.id, card.url, metadata)}
        onPdf={card.attachment && fileKind(card.attachment) === 'pdf' ? () => setPdf({ file: card.attachment! }) : undefined}
        onToggle={card.kind === 'column' ? () => toggleColumn(card.id) : undefined}
        onOpen={card.boardId && boards.has(card.boardId) && tool === 'select' && !space ? () => openBoard(card.boardId!) : undefined}
        edit={inline?.card.id === card.id ? {
          focus: inline.focus, saveRef: saveEditor, save: draft => finishEdit(inline, draft), cancel: () => {
            setEditor(undefined)
            if (inline.fresh) setSelection([])
            surface.current?.focus({ preventScroll: true })
          },
        } : undefined}
        onEdit={focus => edit(card, focus)}
        onCheck={id => {
          if (tool === 'connect') return
          apply(current => ({ ...current, cards: current.cards.map(item => item.id === card.id ? { ...item, tasks: item.tasks?.map(task => task.id === id ? { ...task, done: !task.done } : task) } : item) }))
        }} />)}
  </>, [edges, edge, tool, space, cards, selection, connectFrom, board, apply, inline, boards, contents, openBoard, erasing, artDraft, cacheEmbed, language])

  function writeActions(ids: string[]): ObjectAction[] {
    return [
      { title: t('moveToBoard'), icon: <FolderInput size={15} />, action: () => setTransfer({ ids, mode: 'move' }) },
      { title: t('copyToBoard'), icon: <Copy size={15} />, action: () => setTransfer({ ids, mode: 'copy' }) },
    ]
  }

  function cardOptions(card: Card): ObjectAction[] {
    return [
        { title: t('copyCtrlC'), action: () => document.execCommand('copy') },
        ...(boardDestinations.length && transferableCards(board, [card.id]).length ? writeActions([card.id]) : []),
        { title: t('exportObject'), action: () => setExportScope('selection') },
        ...(card.kind === 'link' && detectEmbed(card.url) ? [{ title: t('convertToEmbed'), action: () => {
          const source = detectEmbed(card.url)!
          apply(current => ({ ...current, cards: current.cards.map(item => item.id === card.id ? {
            ...item, kind: 'embed', url: source.original, h: Math.max(item.h, embedHeight(source)),
          } : item) }))
        } }] : []),
        ...(card.kind === 'note' ? [{ title: t('copyLinkedNote'), action: () => {
          copyLinked.current = card
          if (document.execCommand('copy')) { setImportError(''); setCopiedNote(true) }
          else setImportError(t('couldNotCopyTheNote'))
          copyLinked.current = undefined
        } }] : []),
        { title: card.locked ? t('unlockPosition') : t('lockPosition'), action: () => toggleLock([card.id]) },
        { title: t('bringToFront'), action: () => reorder([card.id], true) },
        { title: t('sendToBack'), action: () => reorder([card.id], false) },
        ...(card.kind === 'group' ? [{ title: t('ungroup'), action: ungroup }] : []),
        ...(card.kind === 'column' ? [{ title: card.collapsed ? t('expandColumn') : t('collapseColumn'), action: () => toggleColumn(card.id) }] : []),
    ]
  }

  function contextActions() {
    if (!context) return []
    const ids = context.ids
    const card = ids.length === 1 ? contents.byId.get(ids[0]) : undefined
    return [
      ...(card ? [
        { title: t('edit'), icon: <Pencil size={15} />, action: () => edit(card) },
        ...(canPreview(card) ? [{ title: t('quickPreview'), icon: <Expand size={15} />, action: () => previewCard(card) }] : []),
        ...cardOptions(card),
      ] : boardDestinations.length && transferableCards(board, ids).length ? writeActions(ids) : []),
      { title: ids.length === 1 ? t('duplicate') : t('duplicateSelection'), icon: <CopyPlus size={15} />, action: () => duplicateSelection(ids) },
      { title: ids.length === 1 ? t('deleteObject') : t('deleteSelection'), icon: <Trash2 size={15} />, danger: true, action: () => remove(ids) },
    ]
  }

  return <div className={`canvas${tool === 'pan' || space ? ' pan' : ''}${moving ? ' panning' : ''}${tool === 'connect' || tool === 'section' || isArtTool(tool) ? ' linking' : ''}${editor ? ' editing-card' : ''}`}
    ref={surface} tabIndex={0} aria-label={t('boardCanvas')} onPointerDown={canvasPointer}
    onContextMenu={event => {
      if (editor || !(event.target instanceof Element) || event.target.closest('[data-overlay], input, textarea, [contenteditable]')) return
      const id = event.target.closest<HTMLElement>('article[data-card-id]')?.dataset.cardId
      if (!id) return
      event.preventDefault()
      openContext(selection.includes(id) ? selection : [id], event.clientX, event.clientY)
    }}
    onPointerMove={move} onPointerLeave={() => { cursor.current = undefined }}
    onPointerUp={event => finish(event)} onPointerCancel={event => finish(event, true)}
    onDragEnter={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      if (++dragDepth.current === 1) event.currentTarget.setAttribute('data-file-drop', '')
    }}
    onDragOver={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }}
    onDragLeave={event => {
      if (!dragDepth.current) return
      if (--dragDepth.current === 0) event.currentTarget.removeAttribute('data-file-drop')
    }}
    onDrop={dropFiles}>
    <Toolbox create={createWidget} />
    <input ref={imageInput} hidden type="file" aria-label={t('imageFile')} accept="image/*" multiple onChange={event => {
      insertFiles([...event.currentTarget.files ?? []], undefined, 'image')
      event.currentTarget.value = ''
    }} />
    <input ref={fileInput} hidden type="file" aria-label={t('attachFile')} multiple onChange={event => {
      insertFiles([...event.currentTarget.files ?? []], undefined, 'file')
      event.currentTarget.value = ''
    }} />
    <input ref={mediaInput} hidden type="file" aria-label={t('localMediaFile')} multiple onChange={event => {
      insertFiles([...event.currentTarget.files ?? []], undefined, mediaMode.current)
      event.currentTarget.value = ''
    }} />
    {(importError || copiedNote) && <div className="media-error-toast" data-tone={importError ? 'error' : 'info'} data-overlay role="status">
      {importError || t('linkedNoteCopied')}
      <button type="button" className="icon-button" aria-label={t('dismissMessage')} onClick={() => { setImportError(''); setCopiedNote(false) }}><X size={15} /></button>
    </div>}
    <div ref={grid} className="canvas-grid" aria-hidden="true" />
    <div ref={world} className="world">
      {worldContent}
      {artPreview && <div className="art-preview" style={{ left: artPreview.x, top: artPreview.y, width: artPreview.w, height: artPreview.h }}><Graphic card={artPreview} /></div>}
      {dropTarget?.line && <div className="column-insertion" style={{ left: dropTarget.line.x, top: dropTarget.line.y, width: dropTarget.line.w }} />}
      {guides.length > 0 && <svg className="connections guide-overlay" aria-hidden="true">{guides.map(({ axis, position, start, end }) =>
        <line key={axis} x1={axis === 'x' ? position : start} x2={axis === 'x' ? position : end}
          y1={axis === 'y' ? position : start} y2={axis === 'y' ? position : end} />)}</svg>}
      <svg className="connections wire-overlay" aria-hidden="true"><path ref={wirePath} className="wire-preview" /></svg>
      {selected && actionsAvailable && <div ref={node => {
        portLayer.current = node
        node?.style.setProperty('--port-scale', String(1 / cameraRef.current.scale))
      }} className="connection-ports">
        {ports.map(side => {
          const point = portPoint(selected, side)
          return <button key={side} type="button" tabIndex={-1} className="connection-port" data-port={side}
            aria-label={t('dragConnectionFrom', t(portLabels[side]))} title={t('dragConnectionFrom', t(portLabels[side]))}
            style={{ left: point.x, top: point.y }} onPointerDown={event => {
              if (event.button !== 0) return
              event.stopPropagation()
              begin(event, { type: 'wire', start: relative(event), from: selected, side })
            }} onLostPointerCapture={event => {
              if (gesture.current?.type === 'wire') finish(event, true)
            }} />
        })}
      </div>}
    </div>
    {marquee && <div className="marquee" style={{
      left: Math.min(marquee.start.x, marquee.end.x), top: Math.min(marquee.start.y, marquee.end.y),
      width: Math.abs(marquee.start.x - marquee.end.x), height: Math.abs(marquee.start.y - marquee.end.y),
    }} />}
    {!board.cards.length && !editor && tool === 'select' && <div className="empty-canvas" data-overlay>
      <ScanLine size={30} /><h2>{t('thisBoardIsEmpty')}</h2><p>{t('startWithANoteOrAddAnImage')}</p>
      <button onClick={() => create('note')} className="button primary"><Plus size={16} /> {t('createNote')}</button>
    </div>}
    {edge && <div className="mode-hint" data-overlay><button className="button" onClick={() => remove([], edge)}>{t('deleteConnection')}</button></div>}
    {tool === 'connect' && <div className="mode-hint connection-hint" data-overlay>
      {connectFrom ? t('selectTheSecondCard') : t('selectTheFirstCard')}
      <button className="icon-button" title={t('exitConnectionMode')} aria-label={t('exitConnectionMode')} onClick={() => chooseTool('select')}><X size={15} /></button>
    </div>}
    {selection.length > 1 && actionsAvailable && <div className="mode-hint selection-actions" data-overlay aria-label={t('selectionActions')}>
      {selectedForLayout.length > 1 && <div className="layout-trigger"><AlignHorizontalJustifyCenter size={15} />
        <GlassSelect<Layout | 'choose'> label={t('alignAndDistribute')} value="choose"
          options={[{ value: 'choose', label: t('align') }, ...layouts().filter(option => selectedForLayout.length > 2 || option.value !== 'across' && option.value !== 'down')]}
          change={value => {
            if (value === 'choose') return
            apply(current => {
              const cards = alignCards(current.cards, selectedForLayout, value)
              return cards === current.cards ? current : { ...current, cards }
            })
          }} />
      </div>}
      {canGroupSelection(board, selection) && <button type="button" className="icon-button" title={t('groupCtrlG')} aria-label={t('groupSelection')} onClick={group}><Group size={16} /></button>}
      <button type="button" className="icon-button" title={t('duplicateSelection')} aria-label={t('duplicateSelection')} onClick={() => duplicateSelection()}><CopyPlus size={16} /></button>
      <button type="button" className="icon-button" title={t('copySelectionCtrlC')} aria-label={t('copySelection')} onClick={() => document.execCommand('copy')}><Copy size={16} /></button>
      <button type="button" className="icon-button" title={t('bringToFront')} aria-label={t('bringToFront')} onClick={() => reorder(selection, true)}><ArrowUpToLine size={16} /></button>
      <button type="button" className="icon-button" title={t('sendToBack')} aria-label={t('sendToBack')} onClick={() => reorder(selection, false)}><ArrowDownToLine size={16} /></button>
      <button type="button" className="icon-button" title={t('toggleLock')} aria-label={t('toggleLock')} onClick={() => toggleLock(selection)}><Lock size={16} /></button>
      <button type="button" className="icon-button" title={t('exportSelection')} aria-label={t('exportSelection')} onClick={() => setExportScope('selection')}><Download size={16} /></button>
      <button type="button" className="icon-button" title={t('deleteSelection')} aria-label={t('deleteSelection')} onClick={() => remove(selection)}><Trash2 size={16} /></button>
    </div>}
    <CardActions card={selected} cameraRef={cameraRef} paintRef={paintCardActions} size={size} available={actionsAvailable}
      edit={card => edit(card)} duplicate={card => duplicateSelection([card.id])} remove={id => remove([id])}
      options={cardOptions}
      recolor={(id, tone) => apply(current => ({ ...current, cards: current.cards.map(card => card.id === id ? { ...card, tone } : card) }))} />
    <DynamicDock menu={menu} setMenu={setMenu} create={create} tool={tool} temporaryPan={space} chooseTool={chooseTool}
      undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} viewportWidth={size.w}
      artControls={artDraft ? <ArtControls tool={artDraft.tool} settings={artDraft.ink}
        update={value => setArtDraft({ ...artDraft, ink: value })} cancel={() => setArtDraft(undefined)}
        save={() => {
          apply(current => ({ ...current, cards: current.cards.map(card => {
            if (card.id !== artDraft.id || !card.art) return card
            const { brush, ...style } = artDraft.ink
            const art = { ...card.art, ...style }
            if (art.mode === 'shape' && art.shape === 'circle') return { ...card, art, w: Math.min(card.w, card.h), h: Math.min(card.w, card.h) }
            return { ...card, art }
          }) }))
          setArtDraft(undefined)
        }} /> : isArtTool(tool) ? <ArtControls tool={tool} settings={ink} update={setInk} /> : undefined} />
    <div className="navigation-controls" data-overlay>
      {cards.length > 0 && <MiniMap cards={cards} edges={edges} cameraRef={cameraRef} paintRef={paintMiniMap} size={size} onMove={point => {
        const camera = cameraRef.current
        updateCamera({ ...camera, x: center.x - point.x * camera.scale, y: center.y - point.y * camera.scale })
      }} />}
      <div className="zoom">
        <button onClick={() => zoom(1 / 1.2, center)} aria-label={t('zoomOut')} title={t('zoomOutHint')}><Minus size={15} /></button>
        <button className="zoom-number" onClick={() => zoom(1 / cameraRef.current.scale, center)} aria-label={t('zoomTo100')} title={t('zoomTo100')}><span ref={zoomReadout} /></button>
        <button onClick={() => zoom(1.2, center)} aria-label={t('zoomIn')} title={t('zoomInHint')}><Plus size={15} /></button>
        <i />
        <button onClick={goToFit} aria-label={t('fitBoard')} title={t('fitBoardShortcut')}><Maximize size={15} /></button>
      </div>
    </div>
    <div className="canvas-hint" data-overlay><kbd>{t('space')}</kbd><span>{t('pan')}</span><span className="hint-divider" /><kbd>{t('ctrlScroll')}</kbd><span>{t('zoom')}</span></div>
    <ObjectMenu position={context} actions={contextActions()} close={closeContext} />
    {transfer && <TransferDialog boards={boardDestinations} count={transferableCards(board, transfer.ids).length} mode={transfer.mode}
      close={() => setTransfer(undefined)} submit={destination => {
        transferCards(transfer.ids, destination, transfer.mode)
        if (transfer.mode === 'move') setSelection([])
        setTransfer(undefined)
      }} />}
    {quick && <QuickPreview card={quick} close={() => setQuick(undefined)} />}
    {embed && <EmbedViewer card={embed} close={() => setEmbed(undefined)} />}
    {pdf && <Suspense fallback={<MediaDialog title={pdf.file.name} close={() => setPdf(undefined)}><p className="media-status" role="status">{t('loadingPdfViewer')}</p></MediaDialog>}>
      <PdfViewer file={pdf.file} initialFull={pdf.full} close={() => setPdf(undefined)} />
    </Suspense>}
    {exportScope && world.current && (onExportClose ? createPortal(<Suspense fallback={<WorkspaceDialog title={t('export')} close={() => { setExportScope(undefined); onExportClose?.() }}>
      <p className="workspace-dialog-note" role="status">{t('loadingExport')}</p>
    </WorkspaceDialog>}>
      <ExportDialog board={board} cards={cardsForExport} world={world.current} selected={exportScope === 'selection'} close={() => { setExportScope(undefined); onExportClose?.() }} />
    </Suspense>, document.body) : <Suspense fallback={<WorkspaceDialog title={t('export')} close={() => setExportScope(undefined)}><p className="workspace-dialog-note" role="status">{t('loadingExport')}</p></WorkspaceDialog>}><ExportDialog board={board} cards={cardsForExport} world={world.current} selected={exportScope === 'selection'} close={() => setExportScope(undefined)} /></Suspense>)}
    {editor?.card.kind === 'document' && <DocumentEditor card={editor.card} save={draft => {
      finishEdit(editor, draft)
    }} cancel={() => {
      setEditor(undefined)
      if (editor.fresh) setSelection([])
    }} />}
  </div>
}

function MiniMap({ cards, edges, cameraRef, paintRef, size, onMove }: {
  cards: Card[]; edges: Edges; cameraRef: RefObject<Camera>; paintRef: RefObject<((camera: Camera) => void) | null>
  size: { w: number; h: number }; onMove: (point: Point) => void
}) {
  const view = useRef<SVGRectElement>(null)
  const { scale, x, y } = useMemo(() => {
    const box = bounds(cards)
    const margin = Math.max(box.w, box.h) * .08
    const scale = Math.min(144 / (box.w + margin * 2), 84 / (box.h + margin * 2))
    return { scale, x: (144 - box.w * scale) / 2 - box.x * scale, y: (84 - box.h * scale) / 2 - box.y * scale }
  }, [cards])
  useLayoutEffect(() => {
    const viewport = view.current!
    let previous: Camera | undefined
    function paint(camera: Camera) {
      if (previous?.x !== camera.x || previous.scale !== camera.scale) viewport.setAttribute('x', String(x - camera.x / camera.scale * scale))
      if (previous?.y !== camera.y || previous.scale !== camera.scale) viewport.setAttribute('y', String(y - camera.y / camera.scale * scale))
      if (previous?.scale !== camera.scale) {
        viewport.setAttribute('width', String(size.w / camera.scale * scale))
        viewport.setAttribute('height', String(size.h / camera.scale * scale))
      }
      previous = camera
    }
    paintRef.current = paint
    paint(cameraRef.current)
    return () => { paintRef.current = null }
  }, [cameraRef, paintRef, scale, size, x, y])
  const mapContent = useMemo(() => <>
      {edges.map(({ id, path }) => <path key={id} d={path} transform={`translate(${x} ${y}) scale(${scale})`} fill="none" stroke="#676767" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
      {cards.map(card => <rect key={card.id} x={x + card.x * scale} y={y + card.y * scale} width={card.w * scale} height={card.h * scale} rx={2} className={card.kind === 'sticky' ? 'minimap-sticky' : 'minimap-card'} />)}
  </>, [cards, edges, scale, x, y])
  return <button className="minimap" aria-label={t('boardMinimap')} title={t('jumpToAnAreaOnTheBoard')} onClick={event => {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.detail ? (event.clientX - rect.left) * 144 / rect.width : 72
    const py = event.detail ? (event.clientY - rect.top) * 84 / rect.height : 42
    onMove({ x: (px - x) / scale, y: (py - y) / scale })
  }}>
    <svg viewBox="0 0 144 84" aria-hidden="true">
      {mapContent}
    </svg>
    <svg className="minimap-viewport" viewBox="0 0 144 84" aria-hidden="true">
      <rect ref={view} rx={2} className="minimap-view" />
    </svg>
  </button>
}
