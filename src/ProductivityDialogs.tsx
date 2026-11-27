import { t } from './language'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, FolderKanban, Keyboard, Search, X } from 'lucide-react'
import type { Board, Card } from './model'
import type { StudioData } from './studio'
import { kindIcons } from './icons'

export function WorkspaceDialog({ title, icon, close, className = '', children }: { title: string; icon?: ReactNode; close: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    node.querySelector<HTMLElement>('[data-initial-focus]')?.focus()
    return () => node.close()
  }, [])
  return <dialog ref={ref} className={`dialog workspace-dialog ${className}`} data-overlay aria-label={title} onCancel={event => { event.preventDefault(); close() }}>
    <div className="workspace-dialog-head">{icon}<h2>{title}</h2><button type="button" className="icon-button" aria-label={t('close')} onClick={close}><X size={16} /></button></div>
    {children}
  </dialog>
}

type Result = { board: Board; card?: Card; title: string; body: string }
const fold = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ru').replaceAll('ё', 'е')

export function SearchDialog({ boards, studio, close, open }: { boards: Board[]; studio?:StudioData; close: () => void; open: (boardId: string, cardId?: string) => void }) {
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState(0)
  const [files, setFiles] = useState<Map<File, string>>()
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let stale = false
    const sources = new Set(boards.flatMap(board => board.cards.flatMap(card => card.attachment && (card.attachment.type.startsWith('text/') ||
      /\.(txt|csv|md|json|log)$/i.test(card.attachment.name)) ? [card.attachment] : [])))
    void Promise.all([...sources].map(async file => [file, await file.slice(0, 262_144).text().catch(() => '')] as const))
      .then(values => { if (!stale) setFiles(new Map(values)) })
    return () => { stale = true }
  }, [boards])
  const items = useMemo(() => boards.flatMap(board => [
    { board, title: board.name, body: '', searchable: fold(board.name) },
    ...board.cards.filter(card => card.title || card.body || card.attachment || card.table || card.linkPreview?.title || card.url).map(card => {
      const title = card.title || card.attachment?.name || card.embedMetadata?.title || card.linkPreview?.title || card.url || ''
      const body = [card.body, card.table?.rows.flatMap(row => Object.values(row.cells)).join(' '), card.attachment?.name,
        card.attachment && files?.get(card.attachment), card.linkPreview?.description, card.embedMetadata?.author, card.embedMetadata?.description, card.embedMetadata?.language, card.url].filter(Boolean).join(' · ')
      return { board, card, title, body, searchable: fold(`${board.name} ${title} ${body}`) }
    }),
  ]).concat((studio?.projects??[]).map(p=>{
    const body=[p.description,p.category,p.tags,...Object.values(p.script).map(s=>s.body),...p.scenes.map(s=>s.title+' '+s.voice),...p.tasks.map(t=>t.text)].join(' ')
    const board:Board={id:'studio:'+p.id,name:p.title,color:'#777',updated:0,cards:[],connections:[]}
    return {board,title:p.title,body,searchable:fold(p.title+' '+body)}
  })), [boards, files, studio])
  const words = fold(query.trim()).split(/\s+/).filter(Boolean)
  const results: Result[] = words.length
    ? items.filter(item => words.every(word => item.searchable.includes(word))).slice(0, 70)
    : items.filter(item => !('card' in item)).slice(0, 12)
  const active = Math.min(position, Math.max(0, results.length - 1))

  function excerpt(body: string) {
    if (!body) return ''
    const index = fold(body).indexOf(words.find(word => fold(body).includes(word)) ?? '')
    const start = Math.max(0, index - 28)
    return `${start > 0 ? '…' : ''}${body.slice(start, start + 125).replace(/\s+/g, ' ')}${start + 125 < body.length ? '…' : ''}`
  }

  return <WorkspaceDialog title={t('searchWorkspace')} icon={<Search size={17} />} close={close} className="workspace-search">
    <input className="workspace-search-input" data-initial-focus aria-label={t('searchBoardsAndCards')} placeholder={t('boardNameNoteOrFileContents')} value={query}
      onChange={event => { setQuery(event.target.value); setPosition(0) }}
      onKeyDown={event => {
        if (!results.length || event.nativeEvent.isComposing) return
        if (event.key === 'Enter') { event.preventDefault(); open(results[active].board.id, results[active].card?.id) }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const next = (active + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length
          setPosition(next)
          list.current?.querySelectorAll('button')[next]?.scrollIntoView({ block: 'nearest' })
        }
      }} />
    <div className="workspace-search-results" ref={list}>
      {results.map(({ board, card, title, body }, i) => {
        const Icon = card ? kindIcons[card.kind] : FolderKanban
        return <button type="button" key={`${board.id}:${card?.id ?? ''}`} data-active={active === i}
          onPointerMove={() => { if (active !== i) setPosition(i) }} onClick={() => open(board.id, card?.id)}>
          <Icon size={17} /><span><strong>{title || excerpt(body) || t('untitled')}</strong>{card && <small>{board.name}{body ? ` · ${excerpt(body)}` : ''}</small>}</span><ArrowUpRight size={14} />
        </button>
      })}
      {!results.length && <p className="workspace-dialog-note" role="status">{t('noSearchResults')}</p>}
    </div>
  </WorkspaceDialog>
}

const shortcuts = () => [
  [t('searchWorkspace'), 'Ctrl/⌘ + K'], [t('shortcutList'), '?'], [t('selectAndPanTheCanvas'), 'V / H'],
  [t('brushShapesAndLines'), 'B / R / L'], [t('sectionAndConnections'), 'S / C'], [t('previewSelectedMedia'), t('pressSpace')], [t('panTheCanvasTemporarily'), t('holdSpace')],
  [t('actionsForTheSelectedObject'), 'Shift + F10'], [t('navigationHistory'), 'Alt + ← / →'],
  [t('zoomAndFitTheBoard'), t('zoomAndFitShortcut')], [t('bypassSnappingWhileMoving'), 'Alt'],
  [t('undoAndRedo'), 'Ctrl/⌘ + Z / Shift + Z'], [t('undoMovingBoardsToTrash'), 'Ctrl/⌘ + Z'], [t('copyPasteAndDuplicate'), 'Ctrl/⌘ + C / V / D'],
  [t('groupAndUngroup'), 'Ctrl/⌘ + G / Shift + G'], [t('deleteSelectedObjects'), 'Delete'], [t('closeMenuOrClearSelection'), 'Esc'],
]
export function ShortcutsDialog({ close }: { close: () => void }) {
  return <WorkspaceDialog title={t('keyboardShortcuts')} icon={<Keyboard size={17} />} close={close}>
    <dl className="shortcut-list">{shortcuts().map(([name, key]) => <div key={name}><dt>{name}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl>
  </WorkspaceDialog>
}
