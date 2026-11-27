import type { Board, Camera } from './model'
import { createWelcomeBoard } from './welcomeBoard'

import type { SharedNotes } from './sharedNotes'
import type { BoardTemplate } from './templates'

import type { StudioData } from './studio'

export type Workspace = { boards: Board[]; active: string; sharedNotes?: SharedNotes; templates?: BoardTemplate[]; studio?: StudioData }
const legacyInboxId = 'workspace-inbox'

export function migrateSpaces(workspace: Workspace & { cameras: Map<string, Camera> }) {
  const inbox = workspace.boards.find(board => board.id === legacyInboxId)
  const removeInbox = inbox && !inbox.trash && !inbox.formerInbox && !inbox.cards.length && !inbox.connections.length &&
    !inbox.releasedBoardIds?.length &&
    !workspace.boards.some(board => board.cards.some(card => card.boardId === inbox.id) || board.releasedBoardIds?.includes(inbox.id)) &&
    ![...(workspace.studio?.ideas ?? []), ...(workspace.studio?.projects ?? [])].some(item => item.boardId === inbox.id)
  const boards = inbox && !inbox.formerInbox
    ? workspace.boards.flatMap(board => board !== inbox ? [board] : removeInbox ? [] : [{ ...board, formerInbox: true }])
    : workspace.boards
  const cameras = workspace.cameras
  if (removeInbox) cameras.delete(legacyInboxId)
  const active = workspace.active === 'inbox' ? legacyInboxId : workspace.active
  return {
    ...workspace, boards, cameras,
    active: active === 'study' || active === 'library' || (active === legacyInboxId && (!inbox || removeInbox)) || boards.some(board => board.id === active && board.trash) ? 'home' : active,
  }
}

const workspaceKey = 'local'
const cameraKey = (id: string) => `camera:${id}`
let dbPromise: Promise<IDBDatabase> | undefined

function database() {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('workspace-mvp', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    dbPromise = undefined
    throw error
  })
  return dbPromise
}

export async function loadWorkspace(): Promise<Workspace & { cameras: Map<string, Camera> }> {
  const db = await database()
  return new Promise((resolve, reject) => {
    // Keep the first read and seed in one transaction so simultaneous launches share one board.
    const transaction = db.transaction('workspace', 'readwrite')
    const store = transaction.objectStore('workspace')
    const cameras = new Map<string, Camera>()
    let workspace: Workspace
    transaction.oncomplete = () => resolve(migrateSpaces({ ...workspace, cameras }))
    transaction.onabort = () => reject(transaction.error)
    const request = store.get(workspaceKey)
    request.onsuccess = () => {
      if (request.result) workspace = request.result
      else {
        const board = createWelcomeBoard()
        workspace = { boards: [board], active: board.id }
        store.put(workspace, workspaceKey)
      }
      for (const board of workspace.boards) {
        const camera = store.get(cameraKey(board.id))
        camera.onsuccess = () => {
          const saved: Camera | undefined = camera.result ?? board.camera
          if (saved) cameras.set(board.id, saved)
        }
      }
    }
  })
}

async function write(key: string, value: Workspace | Camera, removed: readonly string[] = [], cameras?: Map<string, Camera>): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspace', 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    const store = transaction.objectStore('workspace')
    try {
      store.put(value, key)
      for (const id of removed) store.delete(cameraKey(id))
      for (const [id, camera] of cameras ?? []) store.put(camera, cameraKey(id))
    } catch (error) {
      transaction.abort()
      reject(error)
    }
  })
}

export function saveWorkspace(workspace: Workspace, removed: readonly string[]) {
  return write(workspaceKey, workspace, removed)
}

export function saveBoardCamera(id: string, camera: Camera) {
  return write(cameraKey(id), camera)
}

export function restoreWorkspace(workspace: Workspace, cameras: Map<string, Camera>) {
  return write(workspaceKey, workspace, [], cameras)
}
