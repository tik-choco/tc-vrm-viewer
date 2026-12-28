/**
 * did:key (Ed25519) identity, shared across tc-* apps.
 *
 * Apps on the same origin share one identity record. It contains the private
 * key, so it lives in mistlib's local key-value store (identityStorage.ts),
 * never in a block that peers can request by CID. A SHARED (non
 * app-namespaced) localStorage key points at it. Earlier versions stored the
 * record as blocks and kept their CID there; such a record is moved on load.
 * If there is no shared record yet, we migrate from localStorage — first
 * this app's own legacy key, then other known tc-* keys — so apps that ran
 * before this shared store existed keep their DID. A localStorage mirror is
 * kept under this app's own key for environments where mistlib storage is unavailable.
 */
import { createDidIdentity, parseStoredDidIdentity, type DidIdentity } from '@tik-choco/mistseed/identity/core'
import { sharedIdentityKvKey, type IdentityStore } from './identityStorage.js'
import { deleteLocalFile, readLocalFile } from './localBlocks.js'

type JsonStorage = Pick<Storage, 'getItem' | 'setItem'>

/** Shared (non app-namespaced) localStorage key: sharedIdentityPointer, or the CID that earlier versions stored. */
const sharedIdentityCidKey = 'tc-shared-did-identity-cid-v1'
const sharedIdentityPointer = `kv:${sharedIdentityKvKey}`
/** The origin's current DID, without its key, as recorded by mistseed's key store. */
const sharedPublicDidKey = 'tc-shared-did-public-v1'
const localMirrorKey = 'tc-vrm-viewer-did-identity-v1'
/** The mirrors of the other tc-* apps, in the order of mistseed's DEFAULT_LEGACY_KEYS. A missing one can split the shared DID. */
export const otherAppMirrorKeys = [
  'tc-linkai-did-identity-v1',
  'tc-storage-did-identity-v1',
  'tc-chat-did-identity-v1',
  'tc-news-did-identity-v1',
  'tc-vrsns2-did-identity-v1',
  'tc-town-did-identity-v1',
  'tc-lingo-did-identity-v1',
]
/** Scanned in this order when there is no shared record, or when its key was replaced. */
const legacyLocalStorageKeys = [localMirrorKey, ...otherAppMirrorKeys]

/** Lock names of the other tc-* apps. Always taken in this order. */
const sharedIdentityLocks = [sharedIdentityKvKey, sharedIdentityCidKey]

/** `text` is the record as stored: parsing fills in a missing createdAt with the current time, which must not be saved. */
type StoredIdentity = { identity: DidIdentity; text: string }

const jsonEncoder = new TextEncoder()
const jsonDecoder = new TextDecoder()

/**
 * Resolves the shared DID identity: the shared record first, then
 * localStorage migration, then a freshly minted identity. Persists the
 * result back to whichever stores are available so subsequent loads are
 * stable. Rejects, without writing anything, when there are traces of an
 * identity but none can be read: a new one would split the apps' shared DID.
 */
export async function ensureSharedDidIdentity(
  options: { store?: IdentityStore; storage?: JsonStorage } = {},
): Promise<DidIdentity> {
  const storage = options.storage ?? safeLocalStorage()
  if (!storage) return createDidIdentity()
  return withLocks(sharedIdentityLocks, async () => {
    if (options.store) return resolveSharedIdentity(options.store, storage)
    const local = loadFromLegacyLocalStorage(storage) ?? (await createFirstIdentity(storage))
    setLocalMirror(storage, local)
    return local.identity
  })
}

/**
 * Synchronously reads the full DidIdentity (including the private key) from
 * this app's localStorage mirror, which ensureSharedDidIdentity always
 * writes after resolving the identity. Used for envelope signing, where the
 * async mistlib-storage/DID resolution has already happened once (e.g. on
 * app mount) and callers just need the private key that's already cached.
 * Returns undefined if the mirror hasn't been populated yet.
 */
export function getStoredDidIdentity(storage: JsonStorage = safeLocalStorage() ?? { getItem: () => null, setItem: () => undefined }): DidIdentity | undefined {
  return parseStoredDidIdentity(storage.getItem(localMirrorKey))
}

async function resolveSharedIdentity(store: IdentityStore, storage: JsonStorage): Promise<DidIdentity> {
  const pointer = storage.getItem(sharedIdentityCidKey)?.trim()
  const oldCid = pointer && pointer !== sharedIdentityPointer ? pointer : undefined
  let saved: StoredIdentity | undefined
  let oldRecord: StoredIdentity | undefined
  try {
    saved = parseRecord(await store.read())
    oldRecord = oldCid ? parseRecord(await readLocalFile(oldCid)) : undefined
  } catch (error) {
    // Unreadable is not empty: writing now could replace the key that all apps share.
    const readable = saved ?? loadFromLegacyLocalStorage(storage)
    if (!readable) throw error
    setLocalMirror(storage, readable)
    return readable.identity
  }

  // Except for the key that mistseed replaced, a saved record always wins: an app that
  // cannot read it yet may have minted another DID and put its CID back as the pointer.
  const successor = pointer === '' && saved ? findSuccessor(storage, saved.identity.did) : undefined
  const replacedDid = successor && saved?.identity.did
  const readCurrent = async () => {
    const record = parseRecord(await store.read())
    return record?.identity.did === replacedDid ? undefined : record
  }
  if (successor) saved = undefined
  if (!saved) {
    const found = successor ?? oldRecord ?? loadFromLegacyLocalStorage(storage) ?? (await createFirstIdentity(storage))
    try {
      // An app that does not take the locks may have saved its record in the meantime.
      if (!(await readCurrent())) await store.write(jsonEncoder.encode(found.text))
      saved = await readCurrent()
    } catch (error) {
      console.warn('Failed to save the shared identity record', error)
    }
    // Without a copy that can be read back, keep the pointer and the old blocks, and retry on the next load.
    if (!saved) {
      setLocalMirror(storage, found)
      return found.identity
    }
  }

  setLocalMirror(storage, saved)
  try {
    if (storage.getItem(sharedIdentityCidKey)?.trim() === pointer) {
      storage.setItem(sharedIdentityCidKey, sharedIdentityPointer)
      if (oldCid && oldRecord) await deleteOldRecord(oldCid, storage)
    }
  } catch (error) {
    console.warn('Failed to finish moving the shared identity record', error)
  }
  return saved.identity
}

/**
 * mistseed empties the pointer when it replaces the DID of the whole origin but
 * cannot save the shared record, which then still holds the replaced key. The
 * mirrors have the new one. Going back to the record would split the apps' DID.
 */
function findSuccessor(storage: JsonStorage, savedDid: string): StoredIdentity | undefined {
  const publicDid = readPublicDid(storage)
  if (!publicDid || publicDid === savedDid) return undefined
  return legacyLocalStorageKeys
    .map((key) => parseStored(storage.getItem(key)))
    .find((record) => record?.identity.did === publicDid)
}

function readPublicDid(storage: JsonStorage): string | undefined {
  try {
    const record = JSON.parse(storage.getItem(sharedPublicDidKey) ?? 'null') as { did?: unknown } | null
    return typeof record?.did === 'string' ? record.did : undefined
  } catch {
    return undefined
  }
}

/** Mints an identity only when nothing says that this origin already has one. */
async function createFirstIdentity(storage: JsonStorage): Promise<StoredIdentity> {
  if ([sharedIdentityCidKey, ...legacyLocalStorageKeys].some((key) => storage.getItem(key)?.trim())) {
    throw new Error('The shared identity record cannot be read')
  }
  const identity = await createDidIdentity()
  return { identity, text: JSON.stringify(identity) }
}

async function deleteOldRecord(cid: string, storage: JsonStorage): Promise<void> {
  try {
    await deleteLocalFile(cid)
  } catch (error) {
    // Only the pointer leads to the blocks, so keep it for the next attempt.
    storage.setItem(sharedIdentityCidKey, cid)
    throw error
  }
}

function parseStored(text: string | null): StoredIdentity | undefined {
  const identity = parseStoredDidIdentity(text)
  return identity && text ? { identity, text } : undefined
}

/** Undefined only when there is no record. Throws when there is one that is not an identity. */
function parseRecord(bytes: Uint8Array | undefined): StoredIdentity | undefined {
  if (!bytes) return undefined
  const record = parseStored(jsonDecoder.decode(bytes))
  if (!record) throw new Error('The shared identity record is not valid')
  return record
}

/** One resolution at a time across tabs and apps, or two could each save a new identity. */
function withLocks<T>(names: string[], run: () => Promise<T>): Promise<T> {
  const [name, ...rest] = names
  // Missing outside secure contexts, where mistlib has no persistent storage either.
  const locks: LockManager | undefined = globalThis.navigator?.locks
  return locks && name ? locks.request(name, () => withLocks(rest, run)) as Promise<T> : run()
}

/** Writes the local mirror, swallowing quota/unavailable-storage errors (the identity itself is still resolvable via the shared record when mistlib is available). */
function setLocalMirror(storage: JsonStorage, { text }: StoredIdentity): void {
  try {
    storage.setItem(localMirrorKey, text)
  } catch {
    /* ignore */
  }
}

function loadFromLegacyLocalStorage(storage: JsonStorage): StoredIdentity | undefined {
  for (const key of legacyLocalStorageKeys) {
    const record = parseStored(storage.getItem(key))
    if (record) return record
  }
  return undefined
}

function safeLocalStorage(): JsonStorage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}
