import { makeId, type FileRecord } from './domain.js'

const DB_NAME = 'tc-vrm-viewer'
const DB_VERSION = 1
const STORE_NAME = 'models'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function addModelToLibrary(options: {
  name: string
  mimeType: string
  size: number
  dataUrl: string
  checksum: string
  credit?: string
}): Promise<FileRecord> {
  const now = new Date().toISOString()
  const credit = options.credit?.trim().slice(0, 500)
  const record: FileRecord = {
    ...(credit ? { credit } : {}),
    id: makeId('file'),
    folderId: 'library',
    name: options.name,
    mimeType: options.mimeType,
    size: options.size,
    dataUrl: options.dataUrl,
    checksum: options.checksum,
    version: 1,
    starred: false,
    createdAt: now,
    updatedAt: now,
  }
  const db = await openDb()
  try {
    await runTransaction(db, 'readwrite', (store) => store.put(record))
  } finally {
    db.close()
  }
  return record
}

export async function listLibraryModels(): Promise<FileRecord[]> {
  const db = await openDb()
  try {
    const records = await new Promise<FileRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const request = tx.objectStore(STORE_NAME).getAll()
      request.onsuccess = () => resolve(request.result as FileRecord[])
      request.onerror = () => reject(request.error)
    })
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } finally {
    db.close()
  }
}

/** The fields the avatar details form edits. A key set to undefined is removed from the record. */
export type ModelDetailsPatch = Partial<Pick<FileRecord, 'source' | 'terms' | 'credit' | 'fallbackModelChecksum'>>

/**
 * Updates the management fields of one record in place. The record is read and
 * written inside one transaction and only the given keys change, so fields
 * written by other apps stay as they are. Resolves to undefined if the record is gone.
 */
export async function updateLibraryModel(id: string, patch: ModelDetailsPatch): Promise<FileRecord | undefined> {
  const db = await openDb()
  try {
    return await new Promise<FileRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      let updated: FileRecord | undefined
      const read = store.get(id)
      read.onsuccess = () => {
        const current = read.result as FileRecord | undefined
        if (!current) return
        updated = { ...current, updatedAt: new Date().toISOString() }
        for (const key of Object.keys(patch) as (keyof ModelDetailsPatch)[]) {
          if (patch[key] === undefined) delete updated[key]
          else Object.assign(updated, { [key]: patch[key] })
        }
        store.put(updated)
      }
      tx.oncomplete = () => resolve(updated)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function removeModelFromLibrary(id: string): Promise<void> {
  const db = await openDb()
  try {
    await runTransaction(db, 'readwrite', (store) => store.delete(id))
  } finally {
    db.close()
  }
}

function runTransaction(db: IDBDatabase, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    run(tx.objectStore(STORE_NAME))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function checksumOf(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
