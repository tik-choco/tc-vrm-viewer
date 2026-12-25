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
const localMirrorKey = 'tc-vrm-viewer-did-identity-v1'
/** Other tc-* apps' legacy per-app localStorage keys, scanned during migration. */
const legacyLocalStorageKeys = [localMirrorKey, 'tc-storage-did-identity-v1', 'tc-chat-did-identity-v1']

const jsonEncoder = new TextEncoder()
const jsonDecoder = new TextDecoder()

/**
 * Resolves the shared DID identity: the shared record first, then
 * localStorage migration, then a freshly minted identity. Persists the
 * result back to whichever stores are available so subsequent loads are
 * stable.
 */
export async function ensureSharedDidIdentity(
  options: { store?: IdentityStore; storage?: JsonStorage } = {},
): Promise<DidIdentity> {
  const storage = options.storage ?? safeLocalStorage()
  const identity = options.store && storage
    ? await resolveSharedIdentity(options.store, storage)
    : (storage && loadFromLegacyLocalStorage(storage)) ?? (await createDidIdentity())
  setLocalMirror(storage, identity)
  return identity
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
  let saved: DidIdentity | undefined
  try {
    saved = parseRecord(await store.read())
  } catch (error) {
    // Unreadable is not empty: writing now could replace the key that all apps share.
    const local = loadFromLegacyLocalStorage(storage)
    if (local) return local
    throw error
  }

  const pointer = storage.getItem(sharedIdentityCidKey)?.trim()
  const oldCid = pointer && pointer !== sharedIdentityPointer ? pointer : undefined
  const oldRecord = oldCid ? parseRecord(await readLocalFile(oldCid)) : undefined

  // A saved record always wins: an app that cannot read it yet may have
  // minted another DID and put its CID back as the pointer.
  if (!saved) {
    const identity = oldRecord ?? loadFromLegacyLocalStorage(storage) ?? (await createDidIdentity())
    try {
      await store.write(jsonEncoder.encode(JSON.stringify(identity)))
      saved = parseRecord(await store.read())
    } catch (error) {
      console.warn('Failed to save the shared identity record', error)
    }
    // Without a copy that can be read back, keep the old blocks and retry on the next load.
    if (!saved) return identity
  }

  try {
    if (storage.getItem(sharedIdentityCidKey)?.trim() === pointer) {
      storage.setItem(sharedIdentityCidKey, sharedIdentityPointer)
      if (oldCid && oldRecord) await deleteOldRecord(oldCid, storage)
    }
  } catch (error) {
    console.warn('Failed to finish moving the shared identity record', error)
  }
  return saved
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

function parseRecord(bytes: Uint8Array | undefined): DidIdentity | undefined {
  return bytes && parseStoredDidIdentity(jsonDecoder.decode(bytes))
}

/** Writes the local mirror, swallowing quota/unavailable-storage errors (the identity itself is still resolvable via the shared record when mistlib is available). */
function setLocalMirror(storage: JsonStorage | undefined, identity: DidIdentity): void {
  try {
    storage?.setItem(localMirrorKey, JSON.stringify(identity))
  } catch {
    /* ignore */
  }
}

function loadFromLegacyLocalStorage(storage: JsonStorage): DidIdentity | undefined {
  for (const key of legacyLocalStorageKeys) {
    const identity = parseStoredDidIdentity(storage.getItem(key))
    if (identity) return identity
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
