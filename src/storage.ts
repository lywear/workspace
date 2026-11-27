import { demo, type Board, type Camera } from './model'

import type { SharedNotes } from './sharedNotes'
import type { BoardTemplate } from './templates'

import type { StudioData } from './studio'

export type Workspace = { boards: Board[]; active: string; sharedNotes?: SharedNotes; templates?: BoardTemplate[]; studio?: StudioData }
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

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadWorkspace(): Promise<Workspace & { cameras: Map<string, Camera> }> {
  const db = await database()
  const store = db.transaction('workspace', 'readonly').objectStore('workspace')
  return new Promise((resolve, reject) => {
    const request = store.get(workspaceKey)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const workspace: Workspace = request.result ?? { boards: [demo], active: demo.id }
      const cameras = new Map<string, Camera>()
      // Enqueue camera reads while the transaction is active on every browser.
      Promise.all(workspace.boards.map(async board => {
        const camera: Camera | undefined = await read(store.get(cameraKey(board.id))) ?? board.camera
        if (camera) cameras.set(board.id, camera)
      })).then(() => resolve({ ...workspace, cameras }), reject)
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
