import assert from 'node:assert/strict'
import test from 'node:test'
import { modelLicense } from '../src/share/modelSharing.js'
import { bytesFromDataUrl, bytesToDataUrl } from '../src/storage/bundleImport.js'
import { addModelToLibrary, checksumOf, listLibraryModels, removeModelFromLibrary, updateLibraryModel } from '../src/storage/library.js'
import { loadModelFromBytes } from '../src/viewer/vrmLoader.js'
import { loadableVrm1 } from './loadableFixtures.js'

/** Just enough of IndexedDB for the 'models' store: records are cloned in and out like the real thing. */
function installFakeIndexedDb(initial: Record<string, unknown>[]) {
  const store = new Map(initial.map((entry) => [entry.id as string, structuredClone(entry)]))
  const opened: { name: string; version?: number }[] = []
  const request = (run: () => unknown, tx: { pending: number; oncomplete?: () => void }) => {
    const req: { result?: unknown; onsuccess?: () => void; onerror?: () => void } = {}
    tx.pending += 1
    setTimeout(() => {
      req.result = run()
      req.onsuccess?.()
      tx.pending -= 1
      setTimeout(() => { if (tx.pending === 0) tx.oncomplete?.() })
    })
    return req
  }
  const db = {
    version: 1,
    objectStoreNames: { contains: (name: string) => name === 'models' },
    close: () => {},
    transaction: (name: string) => {
      assert.equal(name, 'models')
      const tx: { pending: number; oncomplete?: () => void; onerror?: () => void; onabort?: () => void; objectStore: () => unknown } = {
        pending: 0,
        objectStore: (name?: string) => {
          assert.equal(name, 'models')
          return {
            getAll: () => request(() => [...store.values()].map((entry) => structuredClone(entry)), tx),
            get: (id: string) => request(() => structuredClone(store.get(id)), tx),
            put: (entry: { id: string }) => request(() => { store.set(entry.id, structuredClone(entry)) }, tx),
            delete: (id: string) => request(() => { store.delete(id) }, tx),
          }
        },
      }
      return tx
    },
  }
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: {
      open: (name: string, version?: number) => {
        assert.equal(name, 'tc-vrm-viewer')
        assert.ok(version === undefined || version === db.version)
        opened.push({ name, version })
        const req: { result?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void } = { result: db }
        setTimeout(() => req.onsuccess?.())
        return req
      },
    },
  })
  return { store, opened }
}

// A record exactly as the previous release (and TC Space / tc-town) read and write it.
const legacy = {
  id: 'file-old',
  folderId: 'library',
  name: 'Old.vrm',
  mimeType: 'model/gltf-binary',
  size: 4,
  dataUrl: 'data:model/gltf-binary;base64,AQIDBA==',
  checksum: 'abc',
  version: 1,
  starred: false,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
}

test('existing library records are still read, and the database is opened the same way as before', async (t) => {
  const fake = installFakeIndexedDb([legacy])
  t.after(() => Reflect.deleteProperty(globalThis, 'indexedDB'))

  const models = await listLibraryModels()
  assert.deepEqual(models, [legacy])
  assert.deepEqual(fake.opened, [{ name: 'tc-vrm-viewer', version: 1 }])

  // No metadata, no source, no terms: nothing is treated as allowed.
  const { usage } = modelLicense(models[0])
  assert.equal(usage.selfUse.verdict, 'unknown')
  assert.equal(usage.mode, 'blocked')
})

test('adding a model keeps the old record shape with optional avatar details', async (t) => {
  const fake = installFakeIndexedDb([legacy])
  t.after(() => Reflect.deleteProperty(globalThis, 'indexedDB'))

  const plain = await addModelToLibrary({ name: 'Plain.vrm', mimeType: 'model/gltf-binary', size: 1, dataUrl: 'data:;base64,AA==', checksum: 'x' })
  for (const key of ['source', 'terms', 'credit', 'fallbackModelChecksum']) assert.equal(key in plain, false)
  const credited = await addModelToLibrary({ name: 'Meta.vrm', mimeType: 'model/gltf-binary', size: 1, dataUrl: 'data:;base64,AA==', checksum: 'y', credit: ' Author ' })
  assert.equal(fake.store.get(credited.id)?.credit, 'Author')
  assert.deepEqual(fake.store.get('file-old'), legacy)
})

test('a saved VRM can be listed and loaded after reopening the library', async (t) => {
  t.after(() => Reflect.deleteProperty(globalThis, 'indexedDB'))
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Unexpected fetch while saving or opening a local VRM')
  })
  const firstVisit = installFakeIndexedDb([])
  const bytes = loadableVrm1()
  const mimeType = 'model/gltf-binary'
  const saved = await addModelToLibrary({
    name: 'avatar.vrm',
    mimeType,
    size: bytes.byteLength,
    dataUrl: bytesToDataUrl(bytes, mimeType),
    checksum: await checksumOf(bytes),
  })

  // Reopen with only the records written during the first visit.
  installFakeIndexedDb([...firstVisit.store.values()])
  const models = await listLibraryModels()
  assert.deepEqual(models, [saved])
  const [entry] = models
  assert.ok(entry?.dataUrl, 'the reopened record contains the saved model data')
  const restoredBytes = bytesFromDataUrl(entry.dataUrl)
  assert.deepEqual(restoredBytes, bytes)
  assert.equal((await loadModelFromBytes(restoredBytes)).kind, 'vrm')
  assert.equal(fetch.mock.callCount(), 0)
})

test('saving details changes only the edited fields and keeps what other apps wrote', async (t) => {
  const fake = installFakeIndexedDb([{ ...legacy, thumbCid: 'from-another-app' }])
  t.after(() => Reflect.deleteProperty(globalThis, 'indexedDB'))

  const saved = await updateLibraryModel('file-old', {
    source: { kind: 'purchased', shopName: 'Shop', productUrl: 'https://example.com/item', acquiredAt: '2026-01-02' },
    terms: { url: 'https://example.com/terms', note: 'no resale', overrides: { distribute: 'denied' } },
    credit: 'Made by Author',
    fallbackModelChecksum: 'a'.repeat(64),
  })
  assert.equal(saved?.source?.shopName, 'Shop')
  const stored = fake.store.get('file-old') as Record<string, unknown>
  assert.equal(stored.thumbCid, 'from-another-app')
  assert.equal(stored.dataUrl, legacy.dataUrl)
  assert.equal(stored.checksum, 'abc')
  assert.equal(stored.credit, 'Made by Author')
  assert.deepEqual(stored.terms, { url: 'https://example.com/terms', note: 'no resale', overrides: { distribute: 'denied' } })
  assert.equal(stored.fallbackModelChecksum, 'a'.repeat(64))

  const reader = indexedDB.open('tc-vrm-viewer')
  const readRecord = await new Promise((resolve) => {
    reader.onsuccess = () => {
      const read = reader.result.transaction('models').objectStore('models').get('file-old')
      read.onsuccess = () => resolve(read.result)
    }
  })
  assert.deepEqual(readRecord, stored)
  assert.deepEqual(fake.opened.at(-1), { name: 'tc-vrm-viewer', version: undefined })

  await updateLibraryModel('file-old', { fallbackModelChecksum: undefined, terms: undefined })
  const cleared = fake.store.get('file-old') as Record<string, unknown>
  assert.equal('fallbackModelChecksum' in cleared, false)
  assert.equal('terms' in cleared, false)
  assert.equal(cleared.credit, 'Made by Author')

  assert.equal(await updateLibraryModel('missing', { credit: 'x' }), undefined)
  await removeModelFromLibrary('file-old')
  assert.equal(fake.store.has('file-old'), false)
})
