import assert from 'node:assert/strict'
import { afterEach, beforeEach, test, type TestContext } from 'node:test'
import { createDidIdentity } from '@tik-choco/mistseed/identity/core'
import { ensureSharedDidIdentity } from '../src/profile/didIdentity.js'
import { createIdentityStore } from '../src/profile/identityStorage.js'

const pointerKey = 'tc-shared-did-identity-cid-v1'
const kvKey = 'tc-shared-did-identity-v1'
const kvPointer = `kv:${kvKey}`
const mirrorKey = 'tc-vrm-viewer-did-identity-v1'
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

const storage = {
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
  files.set(root, new TextEncoder().encode(`dnameitc-sharedfchunks\u0081x;${chunk}`))
  values.set(pointerKey, root)
}

beforeEach(() => {
  values = new Map()
  kv = new Map()
  files = new Map()
  peerReadableCalls = []
  removeFails = false
  const blocks = {
    getFileHandle: async (name: string) => {
      const content = files.get(name)
      if (!content) throw new DOMException('missing', 'NotFoundError')
      return { getFile: async () => new Blob([content.slice()]) }
    },
    removeEntry: async (name: string) => {
      if (removeFails) throw new DOMException('locked', 'NoModificationAllowedError')
      files.delete(name)
    },
  }
  const directory = {
    getDirectoryHandle: async (name: string) => {
      assert.equal(name, 'mistlib-blocks')
      return blocks
    },
  }
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { getDirectory: async () => directory } })
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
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

test('blocks that are not an identity record are left alone', async () => {
  storeAsBlocks({ name: 'a profile' })
  const identity = await resolve()
  assert.deepEqual(savedRecord(), identity)
  assert.equal(files.size, 2)
})
