/**
 * Reads files that mistlib stored on this origin, without asking peers.
 * mistlib itself has no such call: storage_get announces the CID of a missing
 * block to every connected peer.
 */
const BLOCK_DIR = 'mistlib-blocks'
const CID = /^baf[a-z2-7]{20,80}$/
/** A CIDv1 of raw bytes with SHA-256, as a manifest lists its chunks. */
const CHUNK_CID = /bafkrei[a-z2-7]{52}/g

/** Undefined only when the entry does not exist. An unreadable entry throws, so it is never taken for a missing one. */
export async function existing<T>(entry: Promise<T>): Promise<T | undefined> {
  try {
    return await entry
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return undefined
    throw error
  }
}

function openBlocks(): Promise<FileSystemDirectoryHandle | undefined> {
  return existing(navigator.storage.getDirectory().then((root) => root.getDirectoryHandle(BLOCK_DIR)))
}

export async function readBlock(dir: FileSystemDirectoryHandle, cid: string): Promise<Uint8Array | undefined> {
  const file = await existing(dir.getFileHandle(cid).then((handle) => handle.getFile()))
  return file && new Uint8Array(await file.arrayBuffer())
}

/** Only for small files: the only chunk that the manifest `cid` lists. */
export async function findChunk(cid: string): Promise<{ dir: FileSystemDirectoryHandle; chunk: string } | undefined> {
  if (!CID.test(cid)) return undefined
  const dir = await openBlocks()
  const manifest = dir && (await readBlock(dir, cid))
  const chunks = manifest && new TextDecoder('latin1').decode(manifest).match(CHUNK_CID)
  return dir && chunks?.length === 1 ? { dir, chunk: chunks[0] } : undefined
}

/** The content of a stored file of one chunk. Undefined when a block of it is not on this device; throws when one cannot be read. */
export async function readLocalFile(cid: string): Promise<Uint8Array | undefined> {
  const found = await findChunk(cid)
  return found && readBlock(found.dir, found.chunk)
}
