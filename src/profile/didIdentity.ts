/**
 * did:key (Ed25519) identity, shared across tc-* apps.
 *
 * Apps on the same origin share an identity persisted through
 * mistlib's content-addressed storage (storage_add/storage_get), which is
 * OPFS-backed internally and thus shared between apps. The CID of the
 * current identity record is kept in a SHARED (non app-namespaced)
 * localStorage key, so every app converges on one DID. On first load, if
 * mistlib storage has no identity yet, we migrate from localStorage — first
 * this app's own legacy key, then other known tc-* keys — so apps that ran
 * before this shared store existed keep their DID. A localStorage mirror is
 * kept under this app's own key for environments where mistlib storage is unavailable.
 */
import { createDidIdentity, parseStoredDidIdentity, type DidIdentity } from '@tik-choco/mistseed/identity/core'
import type { SharedStorageBackend } from './sharedStorage.js'

type JsonStorage = Pick<Storage, 'getItem' | 'setItem'>

/** Shared (non app-namespaced) localStorage key pointing at the identity record's mistlib storage CID. */
const sharedIdentityCidKey = 'tc-shared-did-identity-cid-v1'
const localMirrorKey = 'tc-vrm-viewer-did-identity-v1'
/** Other tc-* apps' legacy per-app localStorage keys, scanned during migration. */
const legacyLocalStorageKeys = [localMirrorKey, 'tc-storage-did-identity-v1', 'tc-chat-did-identity-v1']

const jsonEncoder = new TextEncoder()
const jsonDecoder = new TextDecoder()

/**
 * Resolves the shared DID identity: mistlib storage first (via its CID
 * pointer), then localStorage migration, then a freshly minted identity.
 * Persists the result back to whichever stores are available so subsequent
 * loads are stable.
 */
export async function ensureSharedDidIdentity(
  options: { backend?: SharedStorageBackend; storage?: JsonStorage } = {},
): Promise<DidIdentity> {
  const backend = options.backend
  const storage = options.storage ?? safeLocalStorage()

  const fromBackend = backend && storage ? await readIdentityViaBackend(backend, storage) : undefined
  if (fromBackend) {
    setLocalMirror(storage, fromBackend)
    return fromBackend
  }

  const migrated = storage ? loadFromLegacyLocalStorage(storage) : undefined
  const identity = migrated ?? (await createDidIdentity())
  if (backend && storage) await writeIdentityViaBackend(backend, storage, identity)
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

async function readIdentityViaBackend(backend: SharedStorageBackend, storage: JsonStorage): Promise<DidIdentity | undefined> {
  const cid = storage.getItem(sharedIdentityCidKey)?.trim()
  if (!cid) return undefined
  const bytes = await backend.retrieve(cid)
  if (!bytes) return undefined
  return parseStoredDidIdentity(jsonDecoder.decode(bytes))
}

async function writeIdentityViaBackend(backend: SharedStorageBackend, storage: JsonStorage, identity: DidIdentity): Promise<void> {
  const cid = await backend.store(jsonEncoder.encode(JSON.stringify(identity)))
  try {
    storage.setItem(sharedIdentityCidKey, cid)
  } catch {
    /* localStorage quota exceeded or unavailable; the identity is still stored via mistlib, just not discoverable via the CID pointer until the next successful write */
  }
}

/** Writes the local mirror, swallowing quota/unavailable-storage errors (the identity itself is still resolvable via mistlib storage when a backend is available). */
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
