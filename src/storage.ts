import { demo, type Board } from './model'

type Workspace = { boards: Board[]; active: string }
let dbPromise: Promise<IDBDatabase> | undefined

function database() {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('workspace-mvp', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    dbPromise = undefined
    throw error
  }) as Promise<IDBDatabase>
  return dbPromise
}

export async function loadWorkspace(): Promise<Workspace> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const request = db.transaction('workspace', 'readonly').objectStore('workspace').get('local')
    request.onsuccess = () => resolve(request.result ?? { boards: [demo], active: demo.id })
    request.onerror = () => reject(request.error)
  })
}

export async function saveWorkspace(workspace: Workspace): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspace', 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    transaction.objectStore('workspace').put(workspace, 'local')
  })
}
