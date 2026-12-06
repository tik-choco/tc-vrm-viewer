import { canDistribute, evaluateModelUsage, type ModelUsage } from '../avatarUsage.js'
import type { FileRecord } from '../storage/domain.js'
import { readVrmMetaFromDataUrl, type AvatarMeta } from '../storage/vrmMeta.js'

const metadataCache = new WeakMap<FileRecord, { dataUrl: string | undefined; meta: AvatarMeta | null }>()

/** Classify the embedded metadata, including for records written before avatar management. */
export function modelLicense(model: FileRecord): { meta: AvatarMeta | null; usage: ModelUsage } {
  const { dataUrl, source, terms, credit } = model
  let cached = metadataCache.get(model)
  if (!cached || cached.dataUrl !== dataUrl) {
    cached = { dataUrl, meta: dataUrl ? readVrmMetaFromDataUrl(dataUrl) : null }
    metadataCache.set(model, cached)
  }
  return { meta: cached.meta, usage: evaluateModelUsage({ meta: cached.meta, source, terms, credit }) }
}

export type SubstituteStatus =
  | { state: 'not-needed' }
  | { state: 'unset' }
  | { state: 'invalid' }
  | { state: 'set'; substitute: FileRecord }

export function substituteStatus(model: FileRecord, library: readonly FileRecord[]): SubstituteStatus {
  if (canDistribute(modelLicense(model).usage)) return { state: 'not-needed' }
  if (!model.fallbackModelChecksum) return { state: 'unset' }
  const substitute = library.find((candidate) => candidate.checksum === model.fallbackModelChecksum && isSubstituteCandidate(model, candidate))
  return substitute ? { state: 'set', substitute } : { state: 'invalid' }
}

function isSubstituteCandidate(model: FileRecord, candidate: FileRecord): boolean {
  return Boolean(
    candidate.id !== model.id && /^[0-9a-f]{64}$/.test(candidate.checksum) && candidate.checksum !== model.checksum &&
    candidate.dataUrl && canDistribute(modelLicense(candidate).usage),
  )
}

export function substituteCandidates(model: FileRecord, library: readonly FileRecord[]): FileRecord[] {
  return library.filter((candidate) => isSubstituteCandidate(model, candidate))
}

/** Resolves the exact file that can be transferred, carrying only public file fields and credit. */
export function fileForSharing(model: FileRecord, library: readonly FileRecord[]): FileRecord | undefined {
  const { mode } = modelLicense(model).usage
  if (mode === 'blocked') return undefined
  const status = substituteStatus(model, library)
  const candidate = status.state === 'not-needed' ? model : status.state === 'set' ? status.substitute : undefined
  if (!candidate?.dataUrl) return undefined
  const { id, folderId, name, mimeType, size, dataUrl, checksum, version, createdAt, updatedAt } = candidate
  const { creditText } = modelLicense(candidate).usage
  return { id, folderId, name, mimeType, size, dataUrl, checksum, version, starred: false, createdAt, updatedAt, credit: creditText }
}
