/**
 * Storage for the shared identity record only. The record contains the
 * private key, so it must never reach storage_add/storage_get: mistlib hands
 * a block to anyone who knows its CID, and looking up a missing block tells
 * every connected peer that CID. mistlib's key-value store is local to this
 * origin. Profiles and other public data use sharedStorage.ts instead.
 */
import { ensureMistRuntime, loadMistModule } from '../p2p/p2pMist.js'
import type { MistModule } from '../p2p/p2pTypes.js'

/** mistlib key-value entry with the shared record; every tc-* app uses the same name. */
export const sharedIdentityKvKey = 'tc-shared-did-identity-v1'

export type IdentityStore = {
  /** Undefined only when there is no record. Rejects when the store cannot be read. */
  read(): Promise<Uint8Array | undefined>
  write(bytes: Uint8Array): Promise<void>
}

type MistKvModule = Pick<MistModule, 'storage_kv_get' | 'storage_kv_set' | 'init_with_config'>

export function createIdentityStore(mist: MistKvModule, nodeId: string): IdentityStore {
  return {
    read: async () => {
      ensureMistRuntime(mist, nodeId)
      return (await mist.storage_kv_get(sharedIdentityKvKey)) ?? undefined
    },
    write: async (bytes) => {
      ensureMistRuntime(mist, nodeId)
      await mist.storage_kv_set(sharedIdentityKvKey, bytes)
    },
  }
}

/** Returns undefined when mistlib cannot be loaded. `nodeId` is the one used for room joins. */
export async function getIdentityStore(nodeId: string): Promise<IdentityStore | undefined> {
  const mist = await loadMistModule()
  return mist ? createIdentityStore(mist, nodeId) : undefined
}
