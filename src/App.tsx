import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Boxes, Check, ChevronRight, CircleCheck, CircleAlert, Clapperboard, Download, Ellipsis, FolderKanban, GraduationCap, House, Keyboard, Layers3, LoaderCircle, Pencil, Plus, Search, Settings2, Star, RotateCcw, Trash2, X } from 'lucide-react'
import Canvas from './Canvas'
import { ObjectMenu, type ObjectAction } from './ObjectMenu'
import { BoardPreview } from './BoardPreview'
import { FloatingSidebar } from './FloatingSidebar'
import { colors, uid, type Board, type Camera } from './model'
import { layoutCards, removeCards } from './organization'
import { ancestorsOf, boardParents, rootBoards } from './boardHierarchy'
import { loadWorkspace, restoreWorkspace, saveBoardCamera, saveWorkspace } from './storage'
import { SearchDialog, ShortcutsDialog, WorkspaceDialog } from './ProductivityDialogs'
import { applyAppearance, readAppearance, readSnap, writeSnap } from './preferences'
import { GlassSelect } from './GlassSelect'
import { useVerticalMorph } from './verticalMorph'
import { useSpringSurface } from './springSurface'
import { readDockEdge, writeDockEdge } from './ToolSettingsDock'
import { fromTemplate, saveTemplate, starterTemplates, type BoardTemplate } from './templates'
import { contentMatches, resolveNotes, stripSharedContent, type NoteChange, type NoteContent, type SharedNotes } from './sharedNotes'
import { applyTransfer, prepareTransfer, transferableCards, type TransferMode, type TransferPatch } from './boardTransfer'
import { emptyStudio, type StudioData } from './studio'
import type { EmbedMetadata } from './embeds'
import type { WorkspaceSnapshot } from './workspaceBackup'
import { clearStudioBoardReferences, moveToTrash, retainTrashedTiles, trashBoardIds, withoutBoardReferences } from './boardTrash'
import { applyLanguage, readLanguage, t, type Language } from './language'
import { createWelcomeBoard } from './welcomeBoard'

const Studio = lazy(() => import('./StudioView'))
const DataSettings = lazy(() => import('./DataSettings'))

const getSections = () => [
  { id: 'home', title: t('home'), icon: House, description: '' },
  { id: 'studio', title: t('contentStudio'), icon: Clapperboard, description: t('studioDescription') },
  { id: 'study', title: t('studyCenter'), icon: GraduationCap, description: t('studyDescription') },
  { id: 'sandbox', title: t('sandbox'), icon: Boxes, description: t('sandboxDescription') },
] as const
type SourcePatch = { id: string; expected: NoteContent; restore: NoteContent }
type StudioFrame = { data:StudioData; patch?:TransferPatch }
type HistoryFrame = { board: Board; source?: SourcePatch; transfer?: TransferPatch }
type History = { past: HistoryFrame[]; future: HistoryFrame[] }
type BoardDialog = { type: 'create' } | { type: 'rename' | 'template'; board: Board }

export default function App() {
  const [language, setLanguage] = useState(readLanguage)
  const sections = getSections()
  function changeLanguage(next: Language) {
    applyLanguage(next)
    setLanguage(next)
  }
  const [studio, setStudio] = useState<StudioData>(emptyStudio)
  const studioHistory = useRef<{past:StudioFrame[];future:StudioFrame[]}>({past:[],future:[]})
  const [allBoards, setBoards] = useState<Board[]>([])
  const welcome = allBoards.find(board => board.welcome)
  const [trashUndo, setTrashUndo] = useState<string[]>([])
  const [trashNotice, setTrashNotice] = useState(false)
  const [trashConfirmation, setTrashConfirmation] = useState<{ ids: string[]; empty: boolean }>()
  const trashTitle = t('trash')
  const trashRoots = useMemo(() => allBoards.filter(board => board.trash?.root === board.id), [allBoards])
  const trashed = useMemo(() => new Set(allBoards.filter(board => board.trash).map(board => board.id)), [allBoards])
  const boards = useMemo(() => allBoards.filter(board => !board.trash), [allBoards])
  const savedParents = useMemo(() => boardParents(allBoards), [allBoards])
  const [templates, setTemplates] = useState<BoardTemplate[]>([])
  const [sharedNotes, setSharedNotes] = useState<SharedNotes>({})
  const noteStore = useRef(sharedNotes)
  const [active, setActive] = useState('')
  const [route, setRoute] = useState({ entries: [] as string[], at: -1 })
  const [loaded, setLoaded] = useState(false)
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>('saving')
  const [retry, setRetry] = useState(0)
  const [cameraError, setCameraError] = useState(false)
  const cameras = useRef(new Map<string, Camera>())
  const pendingCameras = useRef(new Map<string, Camera>())
  const failedCameras = useRef(new Set<string>())
  const removedBoards = useRef(new Set<string>())
  const [boardMenu, setBoardMenu] = useState<'sidebar' | 'topbar' | false>(false)
  const [menuBoardId, setMenuBoardId] = useState('')
  const exportCameraReader = useRef<(() => Camera) | null>(null)
  const [dialog, setDialog] = useState<BoardDialog>()
  const [panel, setPanel] = useState<'search' | 'shortcuts' | 'settings'>()
  const [exportBoard, setExportBoard] = useState('')
  const readCurrentCamera = useRef<(() => Camera) | null>(null)
  const [appearance, setAppearance] = useState(readAppearance)
  useLayoutEffect(() => applyAppearance(appearance), [appearance])
  const [snapObjects, setSnapObjects] = useState(readSnap)
  const [jump, setJump] = useState<{ boardId: string; cardId: string; revision: number }>()
  const jumpRevision = useRef(0)
  const sidebarMenuTrigger = useRef<HTMLButtonElement>(null)
  const firstBoardAction = useRef<HTMLButtonElement>(null)
  const boardMenuTrigger = useRef<HTMLButtonElement>(null)
  const histories = useRef(new Map<string, History>())
  const lastSaved = useRef(0)
  const rawById = useMemo(() => new Map(boards.map(item => [item.id, item])), [boards])
  const visibleBoards = useMemo(() => boards.map(board => withoutBoardReferences(board, trashed)), [boards, trashed])
  const viewBoards = useMemo(() => resolveNotes(visibleBoards, sharedNotes), [visibleBoards, sharedNotes])
  const trashPreviews = useMemo(() => resolveNotes(trashRoots, sharedNotes), [trashRoots, sharedNotes])
  const byId = useMemo(() => new Map(viewBoards.map(item => [item.id, item])), [viewBoards])
  const parents = useMemo(() => boardParents(visibleBoards), [visibleBoards])
  const roots = useMemo(() => rootBoards(visibleBoards.map(board => {
    const parent = savedParents.get(board.id)
    return parent?.trash ? { ...board, nested: false } : board
  }), parents).sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite))), [visibleBoards, parents, savedParents])
  const board = byId.get(active)
  const menuBoard = byId.get(menuBoardId)
  const ancestors = board ? ancestorsOf(board.id, parents) : []
  const latestBoard = useRef(rawById.get(active))
  latestBoard.current = rawById.get(active)
  const history = histories.current.get(active)
  const validRoute = (id: string) => id === 'trash' || rawById.has(id) || studio.projects.some(item => id==='studio:'+item.id) || sections.some(item => item.id === id)
  const previousRoute = route.entries.slice(0, Math.max(0, route.at)).map(validRoute).lastIndexOf(true)
  const nextRouteOffset = route.entries.slice(route.at + 1).findIndex(validRoute)
  const nextRoute = nextRouteOffset < 0 ? -1 : route.at + 1 + nextRouteOffset
  const studioOpen = active === 'studio' || active.startsWith('studio:')
  const section = sections.find(item => item.id === (studioOpen ? 'studio' : active))

  useEffect(() => {
    if (loaded) return
    setSaveState('saving')
    loadWorkspace().then(workspace => {
      cameras.current = workspace.cameras
      setBoards(workspace.boards)
      setStudio(workspace.studio ?? emptyStudio)
      setTemplates(workspace.templates ?? [])
      noteStore.current = workspace.sharedNotes ?? {}
      setSharedNotes(noteStore.current)
      setActive(workspace.active)
      setRoute({ entries: [workspace.active], at: 0 })
      setLoaded(true)
    }).catch(() => {
      setSaveState('error')
    })
  }, [loaded, retry])

  useEffect(() => {
    if (!loaded) return
    const version = ++lastSaved.current
    setSaveState('saving')
    const removed = [...removedBoards.current]
    saveWorkspace({ boards: allBoards, active, sharedNotes, templates, studio }, removed).then(() => {
      for (const id of removed) removedBoards.current.delete(id)
      if (lastSaved.current === version) setSaveState('saved')
    }).catch(() => {
      if (lastSaved.current === version) setSaveState('error')
    })
  }, [allBoards, active, loaded, retry, sharedNotes, templates, studio])

  useEffect(() => {
    if (!boardMenu) {
      sidebarMenuTrigger.current = null
      return
    }
    if (boardMenu === 'sidebar' && sidebarMenuTrigger.current) firstBoardAction.current?.focus()
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setBoardMenu(false)
      sidebarMenuTrigger.current?.focus()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [boardMenu])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!loaded || event.defaultPrevented || event.isComposing || document.querySelector('dialog[open], .glass-list:popover-open')) return
      const element = event.target
      if (element instanceof HTMLElement && element.closest('input, textarea, [contenteditable]')) return
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === 'KeyK') {
        event.preventDefault()
        setBoardMenu(false)
        setPanel('search')
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === '?' || event.shiftKey && event.code === 'Slash')) {
        event.preventDefault()
        setBoardMenu(false)
        setPanel('shortcuts')
      } else if (event.altKey && !event.ctrlKey && !event.metaKey && ['ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault()
        stepRoute(event.code === 'ArrowLeft' ? previousRoute : nextRoute)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loaded, previousRoute, nextRoute, route])

  useEffect(() => {
    if (!trashNotice) return
    const timer = window.setTimeout(() => setTrashNotice(false), 9000)
    return () => window.clearTimeout(timer)
  }, [trashNotice, trashUndo])

  useEffect(() => {
    if (!trashUndo.length) return
    const undo = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.shiftKey || event.altKey ||
        !(event.ctrlKey || event.metaKey) || event.code !== 'KeyZ' ||
        document.querySelector('dialog[open], .glass-list:popover-open, .canvas.editing-card')) return
      const target = event.target
      if (target instanceof Element && target.closest('input, select, textarea, [contenteditable], .canvas')) return
      if (studioOpen && target instanceof Element && target.closest('.studio')) return
      if (board && history?.past.length && target === document.body) return
      event.preventDefault()
      restoreTrashed(trashUndo)
    }
    window.addEventListener('keydown', undo, true)
    return () => window.removeEventListener('keydown', undo, true)
  }, [trashUndo, studioOpen, board, history])

  function changeSnap(enabled: boolean) {
    setSnapObjects(enabled)
    writeSnap(enabled)
  }

  function snapshot(): WorkspaceSnapshot {
    const viewports = new Map(cameras.current)
    if (board && readCurrentCamera.current) viewports.set(board.id, readCurrentCamera.current())
    return {
      workspace: { boards: allBoards, active, sharedNotes: noteStore.current, templates, studio }, cameras: viewports,
      preferences: { dock: readDockEdge(), snap: snapObjects, appearance, language },
    }
  }

  async function importBackup(backup: WorkspaceSnapshot, updatePreferences: boolean) {
    const { mergeBackup } = await import('./workspaceBackup')
    const { workspace, importedCameras } = mergeBackup(snapshot().workspace, backup)
    await restoreWorkspace(workspace, importedCameras)
    for (const [id, camera] of importedCameras) cameras.current.set(id, camera)
    noteStore.current = workspace.sharedNotes ?? {}
    setSharedNotes(noteStore.current)
    setTemplates(workspace.templates ?? [])
    setStudio(workspace.studio ?? emptyStudio)
    studioHistory.current = {past:[],future:[]}
    setBoards(workspace.boards)
    navigate(workspace.active)
    if (updatePreferences) {
      writeDockEdge(backup.preferences.dock)
      changeSnap(backup.preferences.snap)
      if (backup.preferences.appearance) setAppearance(backup.preferences.appearance)
      if (backup.preferences.language) changeLanguage(backup.preferences.language)
    }
  }

  function commitStudio(next:StudioData, changedBoard?:Board) {
    const stack=studioHistory.current
    const existing=changedBoard&&rawById.get(changedBoard.id)
    const patch=existing&&changedBoard ? {boardId:existing.id,cards:changedBoard.cards.filter(card=>!existing.cards.some(item=>item.id===card.id)),connections:[],remove:true} : undefined
    stack.past=[...stack.past.slice(-79),{data:studio,patch}]
    stack.future=[]
    setStudio({...next})
    if(changedBoard) {
      const next = { ...changedBoard, cards: stripSharedContent(changedBoard.cards) }
      const updated = existing ? retainTrashedTiles(next, existing, trashed) : next
      setBoards(current=>existing?current.map(item=>item.id===updated.id?updated:item):[...current,updated])
    }
  }

  function restoreStudio(undo:boolean) {
    const {past,future}=studioHistory.current
    const next=(undo?past:future).pop()
    if(!next)return
    const patch=next.patch
    ;(undo?future:past).push({data:studio,patch:patch&&{...patch,remove:!patch.remove}})
    setStudio({...next.data})
    if(patch)setBoards(current=>current.map(board=>board.id===patch.boardId?applyTransfer(board,patch):board))
    if(active.startsWith('studio:')&&!next.data.projects.some(item=>active==='studio:'+item.id))navigate('studio')
  }

  function openMaterial(boardId:string,cardId:string) {
    navigate(boardId)
    setJump({boardId,cardId,revision:++jumpRevision.current})
  }

  function stepRoute(at: number) {
    if (at < 0 || at === route.at) return
    setRoute({ ...route, at })
    setBoardMenu(false)
    setJump(undefined)
    setActive(route.entries[at])
  }

  function navigate(destination: string, restoring = false) {
    if (!loaded) return
    setBoardMenu(false)
    setJump(undefined)
    let id = destination
    if (id === 'sandbox') {
      if (board) return
      id = [...roots].sort((a, b) => b.updated - a.updated)[0]?.id ?? 'sandbox'
    }
    if (id === active || (!restoring && trashed.has(id))) return
    setRoute(current => {
      const entries = [...current.entries.slice(Math.max(0, current.at - 98), current.at + 1), id]
      return { entries, at: entries.length - 1 }
    })
    setActive(id)
  }

  function writeBoard(next: Board, previous: Board, additions: Board[] = []) {
    setBoards(current => {
      const all = new Map([...current, ...additions].map(item => [item.id, item]))
      const oldCards = new Map(previous.cards.map(card => [card.id, card]))
      all.set(next.id, next)
      for (const card of next.cards) {
        if (!card.boardId) continue
        const child = all.get(card.boardId)
        if (!child) {
          all.set(card.boardId, { id: card.boardId, name: card.title, color: next.color,
            updated: Date.now(), nested: true, cards: [], connections: [] })
        } else if (oldCards.has(card.id) && card.title !== oldCards.get(card.id)?.title) {
          all.set(child.id, { ...child, name: card.title, updated: Date.now() })
        }
      }
      return [...all.values()]
    })
  }

  function setNote({ id, value }: NoteChange) {
    noteStore.current = { ...noteStore.current, [id]: value }
    setSharedNotes(noteStore.current)
  }

  function apply(change: (current: Board) => Board, additions?: Board[], target = latestBoard.current, note?: NoteChange, transfer?: TransferPatch) {
    if (!target) return
    const visible = withoutBoardReferences(target, trashed)
    const changed = change(visible)
    const next = changed === visible ? target : retainTrashedTiles(changed, target, trashed)
    const before = note && noteStore.current[note.id]
    const changedNote = note && !contentMatches(before, note.value) ? note : undefined
    if (next === target && !changedNote) return
    if (changedNote) setNote(changedNote)
    const stack = histories.current.get(target.id) ?? { past: [], future: [] }
    stack.past = [...stack.past.slice(-79), { board: target,
      source: changedNote && before ? { id: changedNote.id, expected: changedNote.value, restore: before } : undefined,
      transfer: transfer && { ...transfer, remove: true } }]
    stack.future = []
    histories.current.set(target.id, stack)
    const saved = { ...next, cards: layoutCards(stripSharedContent(next.cards)), updated: Date.now(), nestedModified: next.nested || next.nestedModified }
    if (target.id === latestBoard.current?.id) latestBoard.current = saved
    writeBoard(saved, target, additions)
  }

  function restore(direction: 'undo' | 'redo') {
    const current = latestBoard.current
    if (!current || !history) return
    const source = direction === 'undo' ? history.past : history.future
    const target = direction === 'undo' ? history.future : history.past
    const next = source.pop()
    if (!next) return
    const patch = next.source
    let inverse: SourcePatch | undefined
    if (patch && noteStore.current[patch.id] === patch.expected) {
      setNote({ id: patch.id, value: patch.restore })
      inverse = { id: patch.id, expected: patch.restore, restore: patch.expected }
    }
    const counterpart = next.transfer && rawById.get(next.transfer.boardId)
    const companion = counterpart && next.transfer ? applyTransfer(counterpart, next.transfer) : undefined
    target.push({ board: current, source: inverse,
      transfer: companion && next.transfer ? { ...next.transfer, remove: !next.transfer.remove } : undefined })
    const frame = withoutBoardReferences(next.board, trashed)
    const saved = retainTrashedTiles({ ...current, cards: frame.cards, connections: frame.connections, releasedBoardIds: frame.releasedBoardIds, updated: Date.now() }, current, trashed)
    latestBoard.current = saved
    writeBoard(saved, current, companion ? [companion] : undefined)
  }

  function transferCards(ids: string[], destination: string, mode: TransferMode) {
    const source = latestBoard.current
    const target = rawById.get(destination)
    if (!source || !target || source.id === target.id) return
    const resolved = mode === 'copy' ? byId.get(source.id) ?? source : source
    const cards = transferableCards(withoutBoardReferences(resolved, trashed), ids)
    if (!cards.length) return
    const camera = cameras.current.get(destination) ?? target.camera
    const point = camera ? {
      x: (innerWidth / 2 - camera.x - (camera.viewport === 'full' ? 0 : 86)) / camera.scale,
      y: (innerHeight / 2 - camera.y - (camera.viewport === 'full' ? 0 : 58)) / camera.scale,
    } : { x: 350, y: 260 }
    const patch = prepareTransfer(source, target, cards, mode, point)
    apply(current => mode === 'move' ? removeCards(current, cards.map(card => card.id), '') : { ...current },
      [applyTransfer(target, patch)], source, undefined, patch)
  }

  function cacheEmbed(boardId: string, cardId: string, url: string | undefined, metadata: EmbedMetadata) {
    setBoards(current => {
      const board = current.find(item => item.id === boardId)
      const card = board?.cards.find(item => item.id === cardId)
      if (!board || card?.kind !== 'embed' || card.url !== url || card.embedMetadata) return current
      return current.map(item => item === board ? { ...board, cards: board.cards.map(entry => entry === card ? { ...entry, embedMetadata: metadata } : entry) } : item)
    })
  }

  function updateCameraError(id: string, failed: boolean) {
    const errors = failedCameras.current
    const hadError = errors.size > 0
    if (failed) errors.add(id)
    else errors.delete(id)
    if (hadError !== (errors.size > 0)) setCameraError(errors.size > 0)
  }

  function persistCamera(id: string, camera: Camera) {
    pendingCameras.current.set(id, camera)
    saveBoardCamera(id, camera).then(() => {
      if (pendingCameras.current.get(id) !== camera) return
      pendingCameras.current.delete(id)
      updateCameraError(id, false)
    }).catch(() => {
      if (pendingCameras.current.get(id) === camera) updateCameraError(id, true)
    })
  }

  function storeCamera(id: string, camera: Camera) {
    if (removedBoards.current.has(id)) return
    const previous = cameras.current.get(id)
    if (previous?.x === camera.x && previous.y === camera.y && previous.scale === camera.scale) return
    cameras.current.set(id, camera)
    persistCamera(id, camera)
  }

  function retrySaving() {
    if (!loaded || saveState === 'error') setRetry(value => value + 1)
    for (const id of failedCameras.current) {
      const camera = pendingCameras.current.get(id)
      if (camera) persistCamera(id, camera)
    }
  }

  const availableTemplates = [...starterTemplates(), ...templates]

  function submitBoard(name: string, templateId?: string) {
    if (dialog?.type === 'create') {
      const color = colors[boards.length % colors.length]
      const template = availableTemplates.find(item => item.id === templateId)
      if (template) {
        const { board, branches } = fromTemplate(template, name, color)
        setBoards(current => [...current, board, ...branches])
        navigate(board.id)
      } else {
        const next: Board = { id: uid(), name, color, updated: Date.now(), cards: [], connections: [] }
        setBoards(current => [...current, next])
        navigate(next.id)
      }
    } else if (dialog?.type === 'template') {
      const template = saveTemplate(dialog.board, byId, name)
      setTemplates(current => [...current, template])
    } else if (dialog?.type === 'rename') {
      const id = dialog.board.id
      const parent = parents.get(id)
      if (parent) apply(current => ({
        ...current, cards: current.cards.map(card => card.boardId === id ? { ...card, title: name } : card),
      }), undefined, parent)
      else setBoards(current => current.map(item => item.id === id ? { ...item, name, updated: Date.now() } : item))
    }
    setDialog(undefined)
  }

  function openWelcomeBoard() {
    setPanel(undefined)
    if (welcome) {
      if (welcome.trash) restoreTrashed([welcome.trash.root])
      navigate(welcome.id, Boolean(welcome.trash))
      return
    }
    const next = createWelcomeBoard()
    setBoards(current => [...current, next])
    navigate(next.id)
  }

  function trashBoards(targets: Board[]) {
    const selected = new Set(targets.map(item => item.id))
    const deletedAt = Date.now()
    const result = moveToTrash(allBoards, selected, deletedAt)
    if (!result.roots.length) return
    setBoards(current => current === allBoards ? result.boards : moveToTrash(current, selected, deletedAt).boards)
    setBoardMenu(false)
    setTrashUndo(result.roots)
    setTrashNotice(true)
    if (result.ids.has(exportBoard)) setExportBoard('')
    if (result.ids.has(active)) {
      const parent = ancestors.filter(item => !result.ids.has(item.id)).at(-1)
      navigate(parent?.id ?? 'home')
    }
  }

  function restoreTrashed(ids: string[]) {
    setBoards(current => {
      const restored = trashBoardIds(current, ids)
      return current.map(board => {
        if (!restored.has(board.id)) return board
        const { trash, ...activeBoard } = board
        return activeBoard
      })
    })
    setTrashUndo(current => current.filter(id => !ids.includes(id)))
    setTrashNotice(false)
  }

  function purgeTrashed() {
    if (!trashConfirmation) return
    const ids = trashBoardIds(allBoards, trashConfirmation.ids)
    setBoards(current => {
      const released = new Set(current.filter(board => ids.has(board.id)).flatMap(board => [
        ...(board.releasedBoardIds ?? []), ...board.cards.flatMap(card => card.boardId ? [card.boardId] : []),
      ]))
      return current.filter(board => !ids.has(board.id)).map(board => {
        const cleaned = withoutBoardReferences(board, ids)
        return released.has(board.id) && cleaned.nested ? { ...cleaned, nested: false } : cleaned
      })
    })
    setStudio(current => clearStudioBoardReferences(current, ids))
    for (const frame of [...studioHistory.current.past, ...studioHistory.current.future]) {
      frame.data = clearStudioBoardReferences(frame.data, ids)
      if (frame.patch && ids.has(frame.patch.boardId)) frame.patch = undefined
    }
    for (const [id, history] of histories.current) {
      if (ids.has(id)) histories.current.delete(id)
      else for (const frame of [...history.past, ...history.future]) {
        frame.board = withoutBoardReferences(frame.board, ids)
        if (frame.transfer && ids.has(frame.transfer.boardId)) frame.transfer = undefined
      }
    }
    for (const id of ids) {
      removedBoards.current.add(id)
      cameras.current.delete(id)
      pendingCameras.current.delete(id)
      updateCameraError(id, false)
    }
    setTrashUndo(current => current.filter(id => !ids.has(id)))
    setTrashConfirmation(undefined)
  }

  function boardActions(targets: Board[]): ObjectAction[] {
    const [target] = targets
    const single = targets.length === 1
    const favorite = !targets.every(item => item.favorite)
    function showDialog(value: BoardDialog) {
      setDialog(value)
      setBoardMenu(false)
    }
    return [
      ...(single ? [{ title: t('rename'), icon: <Pencil size={16} />, action: () => showDialog({ type: 'rename', board: target }) }] : []),
      { title: favorite ? t('addToFavorites') : t('removeFromFavorites'), icon: <Star size={16} />, action: () => {
        const ids = new Set(targets.map(item => item.id))
        setBoards(current => current.map(item => ids.has(item.id) ? { ...item, favorite } : item))
        setBoardMenu(false)
      } },
      { title: t('snapObjects'), checked: snapObjects, icon: <span className="menu-check" aria-hidden="true">{snapObjects && <Check size={12} />}</span>, action: () => changeSnap(!snapObjects) },
      ...(single ? [
        { title: t('saveAsTemplate'), icon: <Layers3 size={16} />, action: () => showDialog({ type: 'template', board: target }) },
        { title: t('exportBoard'), icon: <Download size={16} />, action: () => { setBoardMenu(false); setExportBoard(target.id) } },
      ] : []),
      { title: t('moveToTrash'), icon: <Trash2 size={16} />, danger: true, action: () => trashBoards(targets) },
    ]
  }

  const status = cameraError ? 'error' : saveState

  return <div className={board ? 'shell board-open' : 'shell'}
    onContextMenu={event => {
      if (event.target instanceof Element && !event.target.closest('input, textarea, [contenteditable]')) event.preventDefault()
    }}
    onDragStart={event => {
      if (event.target instanceof Element && !event.target.closest('input, textarea, [contenteditable], [draggable="true"]')) event.preventDefault()
    }}>
    <FloatingSidebar active={studioOpen ? 'studio' : active} menuOpen={boardMenu === 'sidebar'}>
        <div className="navigation">
          <h2 data-sidebar-label>{t('spaces')}</h2>
          <nav aria-label={t('spaces')}>
            {sections.map(({ id, title, icon: Icon }) => <button key={id} title={title} aria-label={title} onClick={() => navigate(id)}
              className={`nav-item${active === id || id==='studio'&&studioOpen || (id === 'sandbox' && board) ? ' nav-active' : ''}`} aria-current={active === id ? 'page' : undefined}>
              <Icon size={17} strokeWidth={1.7} /><span data-sidebar-label>{title}</span>
            </button>)}
          </nav>
        </div>
        <div className="sidebar-divider" />
        <div className="board-list">
          <div className="board-list-title"><h2 data-sidebar-label>{t('myBoards')}</h2><button className="icon-button" title={t('newBoard')} aria-label={t('newBoard')} disabled={!loaded} onClick={() => setDialog({ type: 'create' })}><Plus size={17} /></button></div>
          <nav aria-label={t('myBoards')}>
            {roots.map(item => <div key={item.id} className={`board-row${active === item.id ? ' current-board' : ''}`}>
              <button className="board-link" onClick={() => navigate(item.id)} title={item.name} aria-label={item.name} aria-current={active === item.id ? 'page' : undefined}>
                {item.favorite ? <Star size={16} strokeWidth={1.65} fill='currentColor' /> : <FolderKanban size={16} strokeWidth={1.65} />}<span data-sidebar-label>{item.name}</span>
              </button>
              <button className="icon-button board-more" aria-label={t('actionsForBoard', item.name)} title={t('boardActions')} aria-expanded={menuBoardId === item.id && boardMenu === 'sidebar'} aria-controls="workspace-board-menu" onClick={event => {
                boardMenuTrigger.current = event.currentTarget
                sidebarMenuTrigger.current = event.detail === 0 ? event.currentTarget : null
                setMenuBoardId(item.id)
                setBoardMenu(menuBoardId !== item.id || boardMenu !== 'sidebar' ? 'sidebar' : false)
              }}><Ellipsis size={16} /></button>
            </div>)}
          </nav>
        </div>
      <div className="sidebar-trash">
        <button className={`nav-item${active === 'trash' ? ' nav-active' : ''}`} type="button" title={trashTitle} aria-label={trashTitle}
          aria-current={active === 'trash' ? 'page' : undefined} onClick={() => navigate('trash')}>
          <Trash2 size={17} strokeWidth={1.7} /><span data-sidebar-label>{trashTitle}</span>
        </button>
      </div>
    </FloatingSidebar>
    <main>
      <header className="topbar">
        <nav className="workspace-history" aria-label={t('navigationHistory')}>
          <button className="icon-button" type="button" aria-label={t('back')} title={t('backShortcut')} disabled={previousRoute < 0} onClick={() => stepRoute(previousRoute)}><ArrowLeft size={16} /></button>
          <button className="icon-button" type="button" aria-label={t('forward')} title={t('forwardShortcut')} disabled={nextRoute < 0} onClick={() => stepRoute(nextRoute)}><ArrowRight size={16} /></button>
        </nav>
        <div className="breadcrumbs">
          {board ? <>
            <span className="breadcrumb-section"><Boxes size={16} /><span>{t('sandbox')}</span></span>
            {ancestors.map(parent => <span className="breadcrumb-parent" key={parent.id}>
              <ChevronRight size={14} /><button onClick={() => navigate(parent.id)}>{parent.name}</button>
            </span>)}
            <ChevronRight size={14} /><h1 className="breadcrumb-current">{board.name}</h1>
          </> : section && <><section.icon size={16} /><span className="breadcrumb-current">{section.title}</span></>}
          {active === 'trash' && <><Trash2 size={16} /><span className="breadcrumb-current">{trashTitle}</span></>}
        </div>
        <div className="topbar-actions">
          {(loaded || status === 'error') && <div className={`save-state save-${status}`} aria-live="polite">
            {status === 'saved' ? <><CircleCheck size={15} /> {t('savedLocally')}</> : status === 'saving' ? <><LoaderCircle size={15} /> {t('saving')}</>
              : <button onClick={retrySaving}><CircleAlert size={15} /> {loaded ? t('retrySaving') : t('retryLoading')}</button>}
          </div>}
          {loaded && <div className="topbar-tools">
            <button className="icon-button" aria-label={t('searchWorkspace')} aria-keyshortcuts="Control+K Meta+K" title={t('searchShortcut')} onClick={() => { setBoardMenu(false); setPanel('search') }}><Search size={17} /></button>
            <button className="icon-button" aria-label={t('keyboardShortcuts')} title={t('keyboardShortcutsHint')} onClick={() => { setBoardMenu(false); setPanel('shortcuts') }}><Keyboard size={17} /></button>
            <button className="icon-button" aria-label={t('workspaceSettings')} title={t('workspaceSettings')} onClick={() => { setBoardMenu(false); setPanel('settings') }}><Settings2 size={17} /></button>
          </div>}
          {board && <><span className="topbar-divider" /><button className="icon-button board-settings" aria-label={t('boardMenu')} title={t('boardMenu')} aria-expanded={boardMenu === 'topbar'} onClick={event => { boardMenuTrigger.current = event.currentTarget; setMenuBoardId(board.id); setBoardMenu(boardMenu === 'topbar' ? false : 'topbar') }}><Ellipsis size={20} /></button></>}
          {menuBoard && <>
            {boardMenu && <button className="dismiss-menu" aria-label={t('closeBoardMenu')} onClick={() => setBoardMenu(false)} />}
            <BoardMenu trigger={boardMenuTrigger} open={Boolean(boardMenu)}>
              {boardActions([menuBoard]).map(({ title, action, icon, danger, checked }, index) =>
                <button key={title} ref={index === 0 ? firstBoardAction : undefined} type="button" role={checked === undefined ? undefined : 'menuitemcheckbox'}
                  aria-checked={checked} className={danger ? 'danger-text' : undefined} onClick={action}>{icon}{title}</button>
              )}
            </BoardMenu>
          </>}
        </div>
      </header>
      {board ? <Canvas key={board.id} board={board} boards={byId} openBoard={navigate} initialCamera={cameras.current.get(board.id) ?? board.camera} snapObjects={snapObjects} focusRequest={jump?.boardId === board.id ? jump : undefined} apply={(change, additions, note) => apply(change, additions, undefined, note)} storeCamera={camera => storeCamera(board.id, camera)}
        boardDestinations={viewBoards.filter(item => item.id !== board.id && (!item.nested || parents.has(item.id) || item.nestedModified))} transferCards={transferCards}
        cacheEmbed={(id, url, metadata) => cacheEmbed(board.id, id, url, metadata)} cameraReader={readCurrentCamera} exportRequested={board.id === exportBoard} exportHandled={() => setExportBoard('')}
        undo={() => restore('undo')} redo={() => restore('redo')} canUndo={Boolean(history?.past.length)} canRedo={Boolean(history?.future.length)} />
        : studioOpen && loaded ? <Suspense fallback={<p className="studio-empty" role="status">{t('loadingStudio')}</p>}>
          <Studio data={studio} boards={byId} active={active} go={navigate} openMaterial={openMaterial} commit={commitStudio}
            canUndo={Boolean(studioHistory.current.past.length)} canRedo={Boolean(studioHistory.current.future.length)} undo={()=>restoreStudio(true)} redo={()=>restoreStudio(false)}/>
        </Suspense> : active === 'home' ? <BoardGallery boards={roots} navigate={navigate} boardActions={boardActions}
          header={<><h1>{t('home')}</h1><button className="button primary" onClick={() => setDialog({ type: 'create' })}><Plus size={17} /> {t('newBoard')}</button></>}
          heading={t('recentBoards')} empty={t('yourBoardsWillAppearHere')}
          backgroundActions={[{ title: t('createBoard'), icon: <Plus size={16} />, action: () => setDialog({ type: 'create' }) }]} />
        : active === 'trash' ? <BoardGallery key="trash" boards={trashPreviews} heading={t('deletedBoards')}
          empty={t('trashIsEmpty')}
          header={<><h1>{trashTitle}</h1><button className="button danger" disabled={!trashRoots.length}
            onClick={() => setTrashConfirmation({ ids: trashRoots.map(item => item.id), empty: true })}><Trash2 size={16} />{t('emptyTrash')}</button></>}
          boardActions={targets => [
            { title: t('restore'), icon: <RotateCcw size={16} />, action: () => restoreTrashed(targets.map(item => item.id)) },
            { title: t('deletePermanently'), icon: <Trash2 size={16} />, danger: true,
              action: () => setTrashConfirmation({ ids: targets.map(item => item.id), empty: false }) },
          ]} />
          : loaded && <div className="placeholder">
            <div className="space-icon">{section && <section.icon size={25} strokeWidth={1.5} />}</div>
            <h1>{section?.title}</h1><p>{section?.description}</p>
            {active === 'sandbox' ? <button className="button primary" onClick={() => setDialog({ type: 'create' })}><Plus size={16} /> {t('newBoard')}</button> : <span className="placeholder-tag">{t('inDevelopment')}</span>}
          </div>}
    </main>
    {exportBoard && exportBoard !== active && byId.get(exportBoard) && <div className="background-export" aria-hidden="true">
      <Canvas key={exportBoard} board={byId.get(exportBoard)!} boards={byId} openBoard={()=>{}} initialCamera={cameras.current.get(exportBoard)} snapObjects={snapObjects} apply={()=>{}} storeCamera={()=>{}}
        boardDestinations={[]} transferCards={()=>{}} cacheEmbed={()=>{}} cameraReader={exportCameraReader} exportRequested exportHandled={()=>{}} onExportClose={()=>setExportBoard('')}
        undo={()=>{}} redo={()=>{}} canUndo={false} canRedo={false}/>
    </div>}
    {panel === 'search' && <SearchDialog studio={studio} boards={viewBoards} close={() => setPanel(undefined)} open={(boardId, cardId) => {
      setPanel(undefined)
      navigate(boardId)
      if (cardId) setJump({ boardId, cardId, revision: ++jumpRevision.current })
      else setJump(undefined)
    }} />}
    {panel === 'shortcuts' && <ShortcutsDialog close={() => setPanel(undefined)} />}
    {panel === 'settings' && <Suspense fallback={<WorkspaceDialog title={t('workspaceSettings')} close={() => setPanel(undefined)}>
      <p className="workspace-dialog-note" role="status">{t('loadingSettings')}</p>
    </WorkspaceDialog>}>
      <DataSettings close={() => setPanel(undefined)} appearance={appearance} setAppearance={setAppearance} language={language} setLanguage={changeLanguage} snap={snapObjects} setSnap={changeSnap} snapshot={snapshot} restore={importBackup}
        welcomeAction={{ label: t(welcome?.trash ? 'restoreWelcomeBoard' : welcome ? 'openWelcomeBoard' : 'createWelcomeBoard'), run: openWelcomeBoard }} />
    </Suspense>}
    {trashNotice && trashUndo.length > 0 && <div className="trash-notice" role="status">
      <span>{t('boardsMovedToTrash', trashUndo.length)}</span>
      <button type="button" className="button" aria-keyshortcuts="Control+Z Meta+Z" onClick={() => restoreTrashed(trashUndo)}>{t('undo')}</button>
      <button type="button" className="icon-button" aria-label={t('dismissNotification')} onClick={() => setTrashNotice(false)}><X size={16} /></button>
    </div>}
    {trashConfirmation && <WorkspaceDialog title={trashConfirmation.empty ? t('emptyTrash') : t('deletePermanently')}
      icon={<Trash2 size={17} />} close={() => setTrashConfirmation(undefined)}>
      <div className="trash-confirm">
        <p>{t('confirmPermanentDelete')}</p>
        <footer className="dialog-footer">
          <button type="button" className="button" autoFocus onClick={() => setTrashConfirmation(undefined)}>{t('cancel')}</button>
          <button type="button" className="button danger" onClick={purgeTrashed}>{t('deletePermanently')}</button>
        </footer>
      </div>
    </WorkspaceDialog>}
    {dialog && <BoardForm value={dialog} templates={availableTemplates} onClose={() => setDialog(undefined)} onSubmit={submitBoard} />}
  </div>
}

function BoardGallery({ boards, navigate, header, heading, empty, boardActions, backgroundActions = [] }: {
  boards: Board[]; navigate?: (id: string) => void; header: React.ReactNode; heading: string; empty: string
  boardActions: (boards: Board[]) => ObjectAction[]; backgroundActions?: ObjectAction[]
}) {
  const [selected, setSelected] = useState<string[]>([])
  const [context, setContext] = useState<{ x: number; y: number; ids: string[] }>()
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number }>()
  const drag = useRef<{ id: number; x: number; y: number; initial: string[] }>(undefined)
  const contextTrigger = useRef<HTMLElement>(null)
  const recent = [...boards].sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || (b.trash?.deletedAt ?? b.updated) - (a.trash?.deletedAt ?? a.updated))
  const date = new Intl.DateTimeFormat(readLanguage(), { dateStyle: 'medium', timeStyle: 'short' })
  const targets = context ? recent.filter(item => context.ids.includes(item.id)) : []

  function openContext(x: number, y: number, trigger: HTMLElement, id?: string) {
    const ids = id ? selected.includes(id) ? selected : [id] : []
    if (!ids.length && !backgroundActions.length) return
    contextTrigger.current = trigger
    setSelected(ids)
    setContext({ x, y, ids })
  }

  return <div className="home" tabIndex={-1}
    onContextMenu={event => {
      if (event.defaultPrevented || !(event.target instanceof Element) || event.target.closest('button, [data-overlay]')) return
      event.preventDefault()
      openContext(event.clientX, event.clientY, event.currentTarget)
    }}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0 || event.pointerType !== 'mouse' ||
        !(event.target instanceof Element) || event.target.closest('button, [data-overlay]')) return
      if (event.target === event.currentTarget && event.clientX >= event.currentTarget.getBoundingClientRect().left + event.currentTarget.clientWidth) return
      event.preventDefault()
      const initial = event.ctrlKey || event.metaKey || event.shiftKey ? selected : []
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, initial }
      setSelected(initial)
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      const start = drag.current
      if (!start || event.pointerId !== start.id) return
      const width = Math.abs(event.clientX - start.x)
      const height = Math.abs(event.clientY - start.y)
      if (!box && width + height < 6) return
      const left = Math.min(start.x, event.clientX)
      const top = Math.min(start.y, event.clientY)
      setBox({ left, top, width, height })
      const ids = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-home-board]')].filter(tile => {
        const bounds = tile.getBoundingClientRect()
        return bounds.right > left && bounds.left < left + width && bounds.bottom > top && bounds.top < top + height
      }).map(tile => tile.dataset.homeBoard!)
      setSelected([...new Set([...start.initial, ...ids])])
    }}
    onLostPointerCapture={event => {
      if (event.pointerId !== drag.current?.id) return
      drag.current = undefined
      setBox(undefined)
    }}
    onKeyDown={event => {
      if (event.key === 'Escape') setSelected([])
    }}>
    <div className="home-content">
      <header>{header}</header>
      <section aria-labelledby="recent-heading">
        <h2 id="recent-heading">{heading}</h2>
        {recent.length ? <div className="home-grid">{recent.map(item =>
          <button key={item.id} data-home-board={item.id} aria-pressed={selected.includes(item.id)} className="recent-tile"
            onClick={event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) {
                setSelected(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])
              } else if (event.detail === 0 && navigate) navigate(item.id)
              else setSelected([item.id])
            }}
            onDoubleClick={event => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey) navigate?.(item.id)
            }}
            onContextMenu={event => {
              event.preventDefault()
              const tile = event.currentTarget
              const bounds = tile.getBoundingClientRect()
              const keyboard = !event.clientX && !event.clientY
              openContext(keyboard ? bounds.left : event.clientX, keyboard ? bounds.bottom : event.clientY, tile, item.id)
            }}>
            <BoardPreview board={item} />
            <span className="recent-summary">{item.favorite ? <Star size={17} fill='currentColor' /> : <FolderKanban size={17} strokeWidth={1.65} />}<span>{item.name}{item.trash && <time dateTime={new Date(item.trash.deletedAt).toISOString()}>{date.format(item.trash.deletedAt)}</time>}</span>{navigate && <ChevronRight size={15} />}</span>
          </button>
        )}</div> : <p className="home-empty">{empty}</p>}
      </section>
    </div>
    {box && <div className="selection-box" style={box} />}
    <ObjectMenu position={context} close={focus => {
      setContext(undefined)
      if (focus) contextTrigger.current?.focus({ preventScroll: true })
    }} actions={targets.length ? [
      ...(targets.length === 1 && navigate ? [{ title: t('open'), icon: <FolderKanban size={16} />, action: () => navigate(targets[0].id) }] : []),
      ...boardActions(targets),
    ] : backgroundActions} />
  </div>
}

function BoardMenu({trigger,children,open}:{trigger:React.RefObject<HTMLButtonElement | null>;children:React.ReactNode;open:boolean}) {
  const menu=useSpringSurface(open)
  useVerticalMorph(menu, 'button', '[data-no-default]', true)
  useLayoutEffect(()=>{
    const place=()=>{
      const anchor=trigger.current, panel=menu.current
      if(!anchor || !panel)return
      const rect=anchor.getBoundingClientRect(), inset=8, gap=12
      const sidebar=anchor.closest('.sidebar')?.getBoundingClientRect()
      const parent=sidebar ?? anchor.closest('.topbar')?.getBoundingClientRect() ?? rect
      panel.style.maxWidth=sidebar ? `${Math.max(40,innerWidth-parent.right-gap-inset)}px` : 'calc(100vw - 16px)'
      panel.style.maxHeight=`${sidebar ? innerHeight-2*inset : Math.max(40,innerHeight-parent.bottom-gap-inset)}px`
      const x=sidebar ? parent.right+gap : rect.right-panel.offsetWidth
      panel.style.left=`${Math.max(inset,Math.min(x,innerWidth-panel.offsetWidth-inset))}px`
      panel.style.top=`${sidebar ? Math.max(inset,Math.min(rect.top,innerHeight-panel.offsetHeight-inset)) : parent.bottom+gap}px`
    }
    place(); const observer=new ResizeObserver(place); const sidebar=trigger.current?.closest('.sidebar'); if(sidebar)observer.observe(sidebar)
    window.addEventListener('resize',place); window.addEventListener('scroll',place,true)
    return ()=>{observer.disconnect();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)}
  },[trigger,open,menu])
  return <div ref={menu} aria-hidden={!open} inert={!open} className="popover board-menu" id="workspace-board-menu"><div className="menu-highlight" data-morph-marker aria-hidden="true" hidden/>{children}</div>
}

function BoardForm({ value, templates, onClose, onSubmit }: {
  value: BoardDialog; templates: BoardTemplate[]; onClose: () => void; onSubmit: (name: string, templateId?: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(value.type === 'rename' || value.type === 'template' ? value.board.name : '')
  const [template, setTemplate] = useState('blank')
  const title = value.type === 'create' ? t('newBoard') : value.type === 'rename' ? t('renameBoard') : t('saveAsTemplate')
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog ref={dialog} className="dialog" onCancel={event => { event.preventDefault(); onClose() }}>
    <form onSubmit={event => { event.preventDefault(); if (name.trim()) onSubmit(name.trim(), template) }}>
      <div className="dialog-heading"><FolderKanban size={19} /><h2>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label={t('close')}><X size={17} /></button></div>
      <label className="field">{t('name')}<input autoFocus required maxLength={80} value={name} placeholder={t('boardName')} onChange={event => setName(event.target.value)} /></label>
      {value.type === 'create' && <div className="field">{t('template')}
        <GlassSelect label={t('boardTemplate')} value={template} options={[{ value: 'blank', label: t('blankBoard') }, ...templates.map(item => ({ value: item.id, label: item.name }))]}
          change={id => {
            setTemplate(id)
            if (!name.trim()) setName(templates.find(item => item.id === id)?.name ?? '')
          }} />
      </div>}
      <footer className="dialog-footer"><button type="button" className="button" onClick={onClose}>{t('cancel')}</button><button type="submit" className="button primary">{value.type === 'create' ? t('create') : t('save')}</button></footer>
    </form>
  </dialog>
}
