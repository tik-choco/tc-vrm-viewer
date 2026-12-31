import assert from 'node:assert/strict'
import { afterEach, beforeEach, test, type TestContext } from 'node:test'
import { createDidIdentity } from '@tik-choco/mistseed/identity/core'
import { ensureSharedDidIdentity, getStoredDidIdentity } from '../src/profile/didIdentity.js'
import { createIdentityStore } from '../src/profile/identityStorage.js'

const pointerKey = 'tc-shared-did-identity-cid-v1'
const kvKey = 'tc-shared-did-identity-v1'
const kvPointer = `kv:${kvKey}`
const mirrorKey = 'tc-vrm-viewer-did-identity-v1'
const publicKey = 'tc-shared-did-public-v1'
const root = `bafyrei${'b'.repeat(52)}`
const chunk = `bafkrei${'a'.repeat(52)}`

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
const savedRecord = () => JSON.parse(new TextDecoder().decode(kv.get(kvKey)))
const quiet = (t: TestContext) => t.mock.method(console, 'warn', () => {})

let values: Map<string, string>
let kv: Map<string, Uint8Array>
let files: Map<string, Uint8Array>
let peerReadableCalls: string[]
let removeFails: boolean
let unreadable: boolean

const storage = {
  get length() { return values.size },
  key: (index: number) => [...values.keys()][index] ?? null,
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
}

function createMist() {
  return {
    init_with_config: () => true,
    storage_kv_get: async (key: string) => kv.get(key),
    storage_kv_set: async (key: string, bytes: Uint8Array) => void kv.set(key, bytes),
    storage_add: async () => { peerReadableCalls.push('storage_add'); return root },
    storage_get: async () => { peerReadableCalls.push('storage_get'); return new Uint8Array() },
  }
}

const resolve = (overrides: Partial<ReturnType<typeof createMist>> = {}) =>
  ensureSharedDidIdentity({ store: createIdentityStore({ ...createMist(), ...overrides }, 'node'), storage })

/** Puts the blocks that an earlier version wrote for `record`, and its pointer. */
function storeAsBlocks(record: unknown) {
  files.set(chunk, encode(record))
  files.set(root, new Uint8Array([0xa3, ...new TextEncoder().encode(`dnameitc-sharedfchunks\u0081x;${chunk}`)]))
  values.set(pointerKey, root)
}

beforeEach(() => {
  values = new Map()
  kv = new Map()
  files = new Map()
  peerReadableCalls = []
  removeFails = false
  unreadable = false
  const blocks = {
    keys: async function* () { yield* [...files.keys()] },
    getFileHandle: async (name: string) => {
      if (unreadable) throw new DOMException('locked', 'NotReadableError')
      const content = files.get(name)
      if (!content) throw new DOMException('missing', 'NotFoundError')
      return { getFile: async () => new File([content.slice()], name, { lastModified: 0 }) }
    },
    removeEntry: async (name: string) => {
      if (removeFails) throw new DOMException('locked', 'NoModificationAllowedError')
      files.delete(name)
    },
  }
  const directory = {
    getDirectoryHandle: async (name: string) => {
      if (name === 'mistlib-meta') return { keys: async function* () {} }
      assert.equal(name, 'mistlib-blocks')
      return blocks
    },
  }
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { getDirectory: async () => directory } })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { databases: async () => [] } })
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
  Reflect.deleteProperty(globalThis, 'localStorage')
  Reflect.deleteProperty(globalThis, 'indexedDB')
  assert.deepEqual(peerReadableCalls, [])
})

test('a new identity is kept in the key-value store', async () => {
  const identity = await resolve()
  assert.deepEqual(savedRecord(), identity)
  assert.equal(values.get(pointerKey), kvPointer)
  values.delete(mirrorKey)
  assert.deepEqual(await resolve(), identity)
})

test('a record stored as blocks keeps its DID, moves to the key-value store and loses its blocks', async () => {
  const old = await createDidIdentity()
  storeAsBlocks(old)
  values.set(mirrorKey, JSON.stringify(await createDidIdentity()))
  assert.deepEqual(await resolve(), old)
  assert.deepEqual(savedRecord(), old)
  assert.equal(values.get(pointerKey), kvPointer)
  assert.equal(files.size, 0)
  assert.deepEqual(JSON.parse(values.get(mirrorKey)!), old)
  assert.deepEqual(await resolve(), old)
})

test("the blocks that a user's file shares stay, but the record moves", async () => {
  const old = await createDidIdentity()
  storeAsBlocks(old)
  const backup = `bafyrei${'c'.repeat(52)}`
  files.set(backup, new Uint8Array([0xa3, ...new TextEncoder().encode(`dnamenmy-backup.jsonfchunks\u0081x;${chunk}`)]))
  assert.deepEqual(await resolve(), old)
  assert.deepEqual(savedRecord(), old)
  assert.equal(values.get(pointerKey), kvPointer)
  assert.equal(files.size, 3)
})

test('the blocks and the DID stay when the copy cannot be written or read back', async (t) => {
  quiet(t)
  const old = await createDidIdentity()
  storeAsBlocks(old)
  assert.deepEqual(await resolve({ storage_kv_set: async () => { throw new Error('quota') } }), old)
  assert.deepEqual(await resolve({ storage_kv_get: async () => undefined }), old)
  assert.equal(files.size, 2)
  assert.equal(values.get(pointerKey), root)
})

test('blocks that could not be deleted are deleted on the next load', async (t) => {
  quiet(t)
  const old = await createDidIdentity()
  storeAsBlocks(old)
  removeFails = true
  assert.deepEqual(await resolve(), old)
  assert.equal(values.get(pointerKey), root)
  removeFails = false
  assert.deepEqual(await resolve(), old)
  assert.equal(values.get(pointerKey), kvPointer)
  assert.equal(files.size, 0)
})

test('the mirror restores the record when the blocks are gone', async () => {
  const old = await createDidIdentity()
  values.set(pointerKey, root)
  values.set(mirrorKey, JSON.stringify(old))
  assert.deepEqual(await resolve(), old)
  assert.deepEqual(savedRecord(), old)
  assert.equal(values.get(pointerKey), kvPointer)
})

test('a saved key wins over another record stored as blocks', async () => {
  const shared = await resolve()
  storeAsBlocks(await createDidIdentity())
  assert.deepEqual(await resolve(), shared)
  assert.deepEqual(savedRecord(), shared)
  assert.equal(values.get(pointerKey), kvPointer)
  assert.equal(files.size, 0)
})

test('a saved key wins over the mirror when the pointer is missing', async () => {
  const shared = await resolve()
  values.delete(pointerKey)
  values.set(mirrorKey, JSON.stringify(await createDidIdentity()))
  assert.deepEqual(await resolve(), shared)
  assert.deepEqual(savedRecord(), shared)
  assert.equal(values.get(pointerKey), kvPointer)
})

test('a failed read never overwrites the saved key', async () => {
  const shared = await resolve()
  const storage_kv_get = async () => { throw new Error('busy') }
  const local = await createDidIdentity()
  values.set(mirrorKey, JSON.stringify(local))
  assert.deepEqual(await resolve({ storage_kv_get }), local)
  assert.deepEqual(savedRecord(), shared)
  values.delete(mirrorKey)
  await assert.rejects(resolve({ storage_kv_get }), /busy/)
  assert.deepEqual(savedRecord(), shared)
  assert.deepEqual(await resolve(), shared)
})

test('nothing is minted or written while a recorded identity cannot be read', async () => {
  const invalid = new TextEncoder().encode('{}')
  const cases: [string, () => void][] = [
    ['the blocks are gone', () => values.set(pointerKey, root)],
    ['the blocks are not an identity', () => storeAsBlocks({ name: 'a profile' })],
    ['the blocks cannot be read', () => { storeAsBlocks({}); unreadable = true }],
    ['the saved record is missing', () => values.set(pointerKey, kvPointer)],
    ['the saved record is not valid', () => kv.set(kvKey, invalid)],
    ['the mirror is not valid', () => values.set(mirrorKey, '{}')],
  ]
  for (const [name, arrange] of cases) {
    values.clear()
    kv.clear()
    files.clear()
    unreadable = false
    arrange()
    const before = structuredClone([values, kv, files])
    await assert.rejects(resolve(), /shared identity record|locked/, name)
    assert.deepEqual([values, kv, files], before, name)
  }
  values.set(pointerKey, root)
  await assert.rejects(ensureSharedDidIdentity({ storage }), /shared identity record/)
  assert.equal(values.get(mirrorKey), '{}')
})

test('the mirror is used, and nothing shared is written, while a record cannot be read', async () => {
  const local = await createDidIdentity()
  values.set(mirrorKey, JSON.stringify(local))
  storeAsBlocks(await createDidIdentity())
  unreadable = true
  assert.deepEqual(await resolve(), local)
  assert.equal(kv.size, 0)
  assert.equal(files.size, 2)
  assert.equal(values.get(pointerKey), root)

  const invalid = new TextEncoder().encode('{}')
  kv.set(kvKey, invalid)
  assert.deepEqual(await resolve(), local)
  assert.equal(kv.get(kvKey), invalid)
})

test('the pointer to unreadable blocks stays, so that they are deleted later', async () => {
  const shared = await resolve()
  storeAsBlocks(shared)
  unreadable = true
  assert.deepEqual(await resolve(), shared)
  assert.equal(values.get(pointerKey), root)
  unreadable = false
  assert.deepEqual(await resolve(), shared)
  assert.equal(values.get(pointerKey), kvPointer)
  assert.equal(files.size, 0)
})

test('a record without a creation time does not get one', async () => {
  const { createdAt: _, ...old } = await createDidIdentity()
  storeAsBlocks(old)
  assert.equal((await resolve()).did, old.did)
  assert.deepEqual(savedRecord(), old)
  assert.deepEqual(JSON.parse(values.get(mirrorKey)!), old)
})

test('an identity replaced by another app is followed on the next load', async () => {
  await resolve()
  const replacement = await createDidIdentity()
  kv.set(kvKey, encode(replacement))
  assert.deepEqual(await resolve(), replacement)
  assert.deepEqual(getStoredDidIdentity(storage), replacement)
})

/**
 * What mistseed leaves when it replaced the DID of the origin but could not save the shared record:
 * without a store it empties the pointer and rewrites the mirrors, after a failed write it changes neither.
 */
async function replaceWithoutSaving({ hasStore }: { hasStore: boolean }) {
  const old = await resolve()
  const next = await createDidIdentity()
  const { privateKeyPkcs8: _, ...publicRecord } = next
  values.set(publicKey, JSON.stringify(publicRecord))
  if (!hasStore) {
    values.set(pointerKey, '')
    values.set(mirrorKey, JSON.stringify(next))
  }
  return { old, next }
}

test('a replaced key in the shared record does not come back, and the new one is saved on retry', async (t) => {
  quiet(t)
  const failures: [string, Parameters<typeof resolve>[0]][] = [
    ['the write fails', { storage_kv_set: async () => { throw new Error('quota') } }],
    ['the write is lost', { storage_kv_set: async () => undefined }],
    ['the read fails', { storage_kv_get: async () => { throw new Error('busy') } }],
  ]
  for (const [name, failure] of failures) {
    values.clear()
    kv.clear()
    const { old, next } = await replaceWithoutSaving({ hasStore: false })
    for (let load = 0; load < 2; load++) {
      assert.deepEqual(await resolve(failure), next, name)
      assert.deepEqual(getStoredDidIdentity(storage), next, name)
      assert.deepEqual(savedRecord(), old, name)
      assert.equal(values.get(pointerKey), '', name)
    }
    for (let load = 0; load < 2; load++) {
      assert.deepEqual(await resolve(), next, name)
      assert.deepEqual(savedRecord(), next, name)
      assert.deepEqual(getStoredDidIdentity(storage), next, name)
      assert.equal(values.get(pointerKey), kvPointer, name)
    }
  }
})

for (const app of ['linkai', 'storage', 'chat', 'news', 'vrsns2', 'town', 'lingo']) {
  const otherMirrorKey = `tc-${app}-did-identity-v1`

  test(`the first load keeps the DID that only tc-${app} has`, async () => {
    const existing = await createDidIdentity()
    values.set(otherMirrorKey, JSON.stringify(existing))
    for (let load = 0; load < 2; load++) {
      assert.deepEqual(await resolve(), existing)
      assert.deepEqual(savedRecord(), existing)
      assert.deepEqual(getStoredDidIdentity(storage), existing)
      assert.equal(values.get(pointerKey), kvPointer)
    }
    assert.equal(values.get(otherMirrorKey), JSON.stringify(existing))
  })

  test(`the new key is found in the mirror of tc-${app}`, async () => {
    const { next } = await replaceWithoutSaving({ hasStore: false })
    values.set(otherMirrorKey, values.get(mirrorKey)!)
    values.delete(mirrorKey)
    for (let load = 0; load < 2; load++) {
      assert.deepEqual(await resolve(), next)
      assert.deepEqual(savedRecord(), next)
      assert.deepEqual(getStoredDidIdentity(storage), next)
      assert.equal(values.get(pointerKey), kvPointer)
    }
  })

  test(`nothing is minted while the mirror of tc-${app} is not valid`, async () => {
    values.set(otherMirrorKey, '{}')
    await assert.rejects(resolve(), /shared identity record/)
    assert.deepEqual([...values], [[otherMirrorKey, '{}']])
    assert.equal(kv.size, 0)
  })
}

test('the own mirror wins over the mirrors of other apps', async () => {
  const own = await createDidIdentity()
  values.set('tc-linkai-did-identity-v1', JSON.stringify(await createDidIdentity()))
  values.set(mirrorKey, JSON.stringify(own))
  assert.deepEqual(await resolve(), own)
  assert.deepEqual(savedRecord(), own)
})

test('a record that another app saves during the retry is not overwritten', async () => {
  await replaceWithoutSaving({ hasStore: false })
  const newer = await createDidIdentity()
  let reads = 0
  const storage_kv_get = async (key: string) => {
    if (++reads === 2) kv.set(key, encode(newer))
    return kv.get(key)
  }
  assert.deepEqual(await resolve({ storage_kv_get }), newer)
  assert.deepEqual(savedRecord(), newer)
  assert.deepEqual(getStoredDidIdentity(storage), newer)
})

test('the shared record is followed while its replacement could not be written, and after the retry', async () => {
  const { old, next } = await replaceWithoutSaving({ hasStore: true })
  assert.deepEqual(await resolve(), old)
  assert.deepEqual(savedRecord(), old)
  // mistseed holds the new key and writes the record first when it tries again.
  kv.set(kvKey, encode(next))
  assert.deepEqual(await resolve(), next)
  assert.deepEqual(getStoredDidIdentity(storage), next)
})

test('an empty pointer alone does not make a mirror win over the saved key', async () => {
  const shared = await resolve()
  const other = JSON.stringify(await createDidIdentity())
  for (const publicRecord of [undefined, '{', 'null', JSON.stringify({ did: shared.did }), JSON.stringify({ did: 'did:key:other' })]) {
    values.set(pointerKey, '')
    values.set(mirrorKey, other)
    if (publicRecord) values.set(publicKey, publicRecord)
    assert.deepEqual(await resolve(), shared)
    assert.deepEqual(savedRecord(), shared)
    assert.equal(values.get(pointerKey), kvPointer)
  }
})

test('tabs that start together get the same identity', async (t) => {
  const queues = new Map<string, Promise<unknown>>()
  const names: string[] = []
  const locks = {
    request: (name: string, run: () => Promise<unknown>) => {
      names.push(name)
      const tail = (queues.get(name) ?? Promise.resolve()).then(run, run)
      queues.set(name, tail)
      return tail
    },
  }
  const original = Object.getOwnPropertyDescriptor(navigator, 'locks')
  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks })
  t.after(() => original ? Object.defineProperty(navigator, 'locks', original) : Reflect.deleteProperty(navigator, 'locks'))
  const [first, second] = await Promise.all([resolve(), resolve()])
  assert.deepEqual(first, second)
  assert.deepEqual(savedRecord(), first)
  assert.deepEqual([...new Set(names)], [kvKey, pointerKey])
})
