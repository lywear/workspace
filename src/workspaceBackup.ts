import { LocalizedError, type Language } from './language'
import { strFromU8, strToU8, unzip, zip } from 'fflate'
import { backupManifest } from './backupSchema'
import type { Board, Camera, Card } from './model'
import { uid } from './model'
import { remapWidget } from './widgets'
import { isContainer } from './organization'
import type { SharedNotes } from './sharedNotes'
import { emptyStudio, studioPlatforms, type StudioData } from './studio'
import { migrateSpaces, type Workspace } from './storage'
import type { DockEdge } from './ToolSettingsDock'
import type { Appearance } from './preferences'

type Preferences = { dock: DockEdge; snap: boolean; appearance?: Appearance; language?: Language }
export type WorkspaceSnapshot = { workspace: Workspace; cameras: Map<string, Camera>; preferences: Preferences }
const manifestPath = 'workspace.json'
const maxArchiveBytes = 512 * 1024 * 1024

async function digest(bytes: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, value => value.toString(16).padStart(2, '0')).join('')
}

export async function makeBackup(snapshot: WorkspaceSnapshot) {
  const files = new Map<Blob, string>()
  const contents: Record<string, Uint8Array> = {}
  const entries: { path: string; size: number; type: string; sha256: string; name?: string; modified?: number }[] = []
  const pending: Promise<void>[] = []
  const sources = new Map<string, Promise<Blob | null>>()
  let size = 0

  function add(file: Blob) {
    let path = files.get(file)
    if (!path) {
      size += file.size
      if (size > maxArchiveBytes) throw new LocalizedError('attachmentsExceed512Mb')
      const next = `media/${files.size}`
      path = next
      files.set(file, next)
      const entry = { path, size: file.size, type: file.type, sha256: '',
        ...(file instanceof File ? { name: file.name, modified: file.lastModified } : {}) }
      entries.push(entry)
      pending.push(file.arrayBuffer().then(async bytes => {
        contents[next] = new Uint8Array(bytes)
        entry.sha256 = await digest(bytes)
      }))
    }
    return { asset: path }
  }

  async function encodeCard(card: Card) {
    let image = card.image
    if (typeof image === 'string') {
      const address = new URL(image, location.href)
      if (address.origin === location.origin) {
        let source = sources.get(image)
        if (!source) {
          source = fetch(address).then(response => response.ok && response.headers.get('Content-Type')?.startsWith('image/') ? response.blob() : null).catch(() => null)
          sources.set(image, source)
        }
        image = await source ?? image
      }
    }
    return { ...card, attachment: card.attachment ? add(card.attachment) : undefined, image: image instanceof Blob ? add(image) : image }
  }

  async function encodeBoard(board: Board) {
    return { ...board, cards: await Promise.all(board.cards.map(encodeCard)) }
  }

  const workspace = {
    ...snapshot.workspace,
    boards: await Promise.all(snapshot.workspace.boards.map(encodeBoard)),
    templates: await Promise.all((snapshot.workspace.templates ?? []).map(async template => ({
      ...template, board: await encodeBoard(template.board), branches: await Promise.all(template.branches.map(encodeBoard)),
    }))),
  }
  await Promise.all(pending)
  const manifest = {
    format: 'workspace-backup', version: 2, workspace, media: entries,
    cameras: [...snapshot.cameras], preferences: snapshot.preferences,
  }
  contents[manifestPath] = strToU8(JSON.stringify(manifest))
  if (size + contents[manifestPath].length > maxArchiveBytes) throw new LocalizedError('theBackupExceeds512Mb')
  const archive = await new Promise<Uint8Array>((resolve, reject) =>
    zip(contents, { level: 0 }, (error, output) => error ? reject(error) : resolve(output)))
  return new Blob([archive.slice().buffer], { type: 'application/zip' })
}

function verifyBoards(boards: Board[], sources: SharedNotes) {
  const byId = new Map(boards.map(board => [board.id, board]))
  if (byId.size !== boards.length) throw new LocalizedError('duplicateBoardIds')
  const boardParents = new Map<string, string>()
  for (const board of boards) {
    const cards = new Map(board.cards.map(card => [card.id, card]))
    const connections = new Set(board.connections.map(edge => edge.id))
    if (cards.size !== board.cards.length || connections.size !== board.connections.length) throw new LocalizedError('duplicateObjectsOrConnections')
    for (const card of cards.values()) {
      if (card.linkedNoteId && !Object.hasOwn(sources, card.linkedNoteId)) throw new LocalizedError('aLinkedNoteSourceIsMissing')
      if (card.boardId) {
        if (!byId.has(card.boardId) || boardParents.has(card.boardId)) throw new LocalizedError('invalidNestedBoardReference')
        boardParents.set(card.boardId, board.id)
      }
      if (card.parentId) {
        const parent = cards.get(card.parentId)
        if (!parent || !isContainer(parent)) throw new LocalizedError('aCardContainerIsMissing')
      }
    }
    checkCycles(cards.keys(), id => cards.get(id)?.parentId)
    if (board.connections.some(edge => !cards.has(edge.from) || !cards.has(edge.to))) throw new LocalizedError('aConnectionPointsToAMissingObject')
  }
  checkCycles(byId.keys(), id => boardParents.get(id))
}

function checkCycles(keys: Iterable<string>, parent: (id: string) => string | undefined) {
  const validated = new Set<string>()
  for (const key of keys) {
    const ancestors = new Set<string>()
    for (let current: string | undefined = key; current && !validated.has(current); current = parent(current)) {
      if (ancestors.has(current)) throw new LocalizedError('archiveCircularReference')
      ancestors.add(current)
    }
    ancestors.forEach(id => validated.add(id))
  }
}

export async function readBackup(file: File): Promise<WorkspaceSnapshot> {
  if (file.size > maxArchiveBytes + 32 * 1024 * 1024) throw new LocalizedError('theArchiveExceeds512Mb')
  const data = new Uint8Array(await file.arrayBuffer())
  const names = new Set<string>()
  let total = 0
  const contents = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(data, { filter(entry) {
      if ((entry.name !== manifestPath && !/^media\/\d+$/.test(entry.name)) || names.has(entry.name)) throw new LocalizedError('unknownOrDuplicateArchiveEntry')
      names.add(entry.name)
      total += entry.originalSize
      if (total > maxArchiveBytes) throw new LocalizedError('theUnpackedArchiveExceeds512Mb')
      return true
    } }, (error, output) => error ? reject(error) : resolve(output))
  })
  if (!contents[manifestPath]) throw new LocalizedError('missingArchiveManifest')
  const manifest = backupManifest.safeParse(JSON.parse(strFromU8(contents[manifestPath])))
  if (!manifest.success) throw new LocalizedError('invalidArchiveManifest')
  const { cameras, media, preferences, workspace } = manifest.data
  const assets = new Map<string, Blob>()
  for (const item of media) {
    const bytes = contents[item.path]
    if (!bytes || bytes.length !== item.size || assets.has(item.path)) throw new LocalizedError('theArchiveIsMissingSomeAttachments')
    const type = item.type
    const data = bytes.slice().buffer
    if (await digest(data) !== item.sha256) throw new LocalizedError('anAttachmentFailedTheIntegrityCheck')
    assets.set(item.path, item.name === undefined ? new Blob([data], { type }) : new File([data], item.name, { type, lastModified: item.modified }))
  }
  if (Object.keys(contents).length !== assets.size + 1) throw new LocalizedError('theArchiveContainsUnlistedData')
  const asset = (path: string) => {
    const blob = assets.get(path)
    if (!blob) throw new LocalizedError('aBoardFileIsMissingFromTheArchive')
    return blob
  }
  type EncodedBoard = typeof workspace.boards[number]
  function decodeBoard(board: EncodedBoard): Board {
    const cards = board.cards.map(({ image, attachment, ...card }) => {
      const file = attachment && asset(attachment.asset)
      if (file && !(file instanceof File)) throw new LocalizedError('anAttachmentIsMissingItsFilename')
      return { ...card, image: typeof image === 'object' ? asset(image.asset) : image, attachment: file } as Card
    })
    return { ...board, cards }
  }
  const boards = workspace.boards.map(decodeBoard)
  const templates = workspace.templates?.map(item => ({ ...item, board: decodeBoard(item.board), branches: item.branches.map(decodeBoard) }))
  const sharedNotes = workspace.sharedNotes as Workspace['sharedNotes']
  verifyBoards(boards, sharedNotes ?? {})
  const byId = new Map(boards.map(board => [board.id, board]))
  for (const board of boards) {
    if (!board.trash) continue
    const root = byId.get(board.trash.root)
    if (!root?.trash || root.trash.root !== root.id || root.trash.deletedAt !== board.trash.deletedAt)
      throw new LocalizedError('invalidGroupOfTrashedBoards')
  }
  const studio=workspace.studio as StudioData|undefined
  const briefs=[...studio?.ideas??[],...studio?.projects??[]]
  if(new Set(briefs.map(item=>item.id)).size!==briefs.length||briefs.some(item=>item.boardId && !boards.some(board=>board.id===item.boardId)))
    throw new LocalizedError('invalidArchiveStudioReference')
  for (const template of templates ?? []) verifyBoards([template.board, ...template.branches], {})
  const viewports = new Map(cameras)
  if (viewports.size !== cameras.length || cameras.some(([id]) => !boards.some(board => board.id === id))) throw new LocalizedError('invalidCameraData')
  const { cameras: migratedCameras, ...migrated } = migrateSpaces({ ...workspace, boards, sharedNotes, templates, studio, cameras: viewports })
  return { workspace: migrated, cameras: migratedCameras, preferences }
}

export function mergeBackup(current: Workspace, saved: WorkspaceSnapshot) {
  function remap(existing: string[], imported: string[]) {
    const occupied = new Set([...existing, ...imported])
    const conflicts = new Set(existing)
    return new Map(imported.map(id => {
      if (!conflicts.has(id)) return [id, id]
      let next = uid()
      while (occupied.has(next)) next = uid()
      occupied.add(next)
      return [id, next]
    }))
  }
  const previous = current.sharedNotes ?? {}
  const notes = saved.workspace.sharedNotes ?? {}
  const boardIds = remap(current.boards.map(board => board.id), saved.workspace.boards.map(board => board.id))
  const noteIds = remap(Object.keys(previous), Object.keys(notes))
  const templateIds = remap((current.templates ?? []).map(item => item.id), (saved.workspace.templates ?? []).map(item => item.id))
  const welcomeId = current.boards.some(board => board.welcome) ? undefined : saved.workspace.boards.find(board => board.welcome)?.id
  const boards = saved.workspace.boards.map(board => {
    const cardIds = new Map(board.cards.map(card => [card.id, uid()]))
    return {
      ...board, id: boardIds.get(board.id)!,
      welcome: board.id === welcomeId ? true as const : undefined,
      trash: board.trash && { ...board.trash, root: boardIds.get(board.trash.root)! },
      releasedBoardIds: board.releasedBoardIds?.flatMap(id => boardIds.has(id) ? [boardIds.get(id)!] : []),
      cards: board.cards.map(card => ({
        ...card, id: cardIds.get(card.id)!, parentId: card.parentId ? cardIds.get(card.parentId) : undefined,
        widget: remapWidget(card.widget, cardIds, false),
        boardId: card.boardId ? boardIds.get(card.boardId) : undefined,
        linkedNoteId: card.linkedNoteId ? noteIds.get(card.linkedNoteId) : undefined,
      })),
      connections: board.connections.map(edge => ({ ...edge, id: uid(), from: cardIds.get(edge.from)!, to: cardIds.get(edge.to)! })),
    }
  })
  const importedCameras = new Map([...saved.cameras].map(([id, camera]) => [boardIds.get(id)!, camera]))
  const previousStudio=current.studio??emptyStudio
  const sourceStudio=saved.workspace.studio??emptyStudio
  const studioIds=remap([...previousStudio.ideas,...previousStudio.projects].map(i=>i.id),[...sourceStudio.ideas,...sourceStudio.projects].map(i=>i.id))
  const previousPlatforms=studioPlatforms(previousStudio).filter(p=>!['tiktok','youtube','instagram','twitch','telegram','vk'].includes(p.value))
  const importedPlatforms=studioPlatforms(sourceStudio).filter(p=>!['tiktok','youtube','instagram','twitch','telegram','vk'].includes(p.value))
  const platformIds=remap(previousPlatforms.map(p=>p.value),importedPlatforms.map(p=>p.value))
  const copyBrief=<T extends {id:string;boardId:string;platform:string}>(item:T)=>({...item,platform:platformIds.get(item.platform)??item.platform,id:studioIds.get(item.id)!,boardId:item.boardId ? boardIds.get(item.boardId)! : ''})
  const studioRoute=saved.workspace.active.startsWith('studio:')?studioIds.get(saved.workspace.active.slice(7)):undefined
  const workspace: Workspace = {
    boards: [...current.boards, ...boards],
    active: boardIds.get(saved.workspace.active) ?? (studioRoute?'studio:'+studioRoute:current.active),
    studio:{platforms:[...previousPlatforms,...importedPlatforms.map(p=>({...p,value:platformIds.get(p.value)!}))],ideas:[...previousStudio.ideas,...sourceStudio.ideas.map(copyBrief)],projects:[...previousStudio.projects,...sourceStudio.projects.map(copyBrief)]},
    sharedNotes: { ...previous, ...Object.fromEntries(Object.entries(notes).map(([id, value]) => [noteIds.get(id)!, value])) },
    templates: [...current.templates ?? [], ...(saved.workspace.templates ?? []).map(item => ({ ...item, id: templateIds.get(item.id)! }))],
  }
  return { workspace, importedCameras }
}
