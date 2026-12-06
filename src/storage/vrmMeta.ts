import { normalizeVrmMeta } from '@tik-choco/mistseed/avatar/library'
import type { VrmMetaV1 } from '@tik-choco/mistseed/avatar/library'

export type AvatarMeta = VrmMetaV1 & {
  copyrightInformation?: string
  additionalTerms: boolean
  additionalTermsUrls: string[]
  violent?: boolean
  sexual?: boolean
  politicalOrReligious?: boolean
  antisocialOrHate?: boolean
}

const GLB_MAGIC = 0x46546c67
const JSON_CHUNK = 0x4e4f534a
const GLB_HEADER_BYTES = 12
const CHUNK_HEADER_BYTES = 8
const MAX_JSON_BYTES = 16 * 1024 * 1024

/** Reads the JSON chunk of a GLB without touching the (large) binary chunk. Returns undefined for anything else. */
export function readGlbJson(bytes: Uint8Array): unknown {
  if (bytes.byteLength < GLB_HEADER_BYTES + CHUNK_HEADER_BYTES) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== 2) return undefined
  const length = view.getUint32(GLB_HEADER_BYTES, true)
  if (view.getUint32(GLB_HEADER_BYTES + 4, true) !== JSON_CHUNK) return undefined
  const start = GLB_HEADER_BYTES + CHUNK_HEADER_BYTES
  if (length > MAX_JSON_BYTES || start + length > bytes.byteLength || start + length > view.getUint32(8, true)) return undefined
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(start, start + length)))
  } catch {
    return undefined
  }
}

/** The VRM licence metadata of a model file, or null when it has none (plain glTF, unknown VRM version, unreadable file). */
export function readVrmMeta(bytes: Uint8Array): AvatarMeta | null {
  try {
    const json = readGlbJson(bytes)
    const meta = normalizeVrmMeta(json)
    if (!meta) return null
    const extensions = asRecord(asRecord(json)?.extensions)
    const modern = meta.vrmVersion === '1.0'
    const extension = asRecord(extensions?.[modern ? 'VRMC_vrm' : 'VRM'])
    if (!extension || (modern && extension.specVersion !== '1.0')) return null
    const raw = asRecord(extension.meta)
    const additionalTerms = [raw?.otherLicenseUrl, raw?.otherPermissionUrl]
      .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    return {
      ...meta,
      additionalTerms: additionalTerms.length > 0 || meta.licenseName === 'Other',
      additionalTermsUrls: [...new Set(additionalTerms.map(safeHttpUrl).filter((value): value is string => value !== undefined))],
      copyrightInformation: typeof raw?.copyrightInformation === 'string' ? raw.copyrightInformation.trim().slice(0, 500) : undefined,
      violent: modern ? bool(raw?.allowExcessivelyViolentUsage) : legacyFlag(raw?.violentUssageName),
      sexual: modern ? bool(raw?.allowExcessivelySexualUsage) : legacyFlag(raw?.sexualUssageName),
      politicalOrReligious: bool(raw?.allowPoliticalOrReligiousUsage),
      antisocialOrHate: bool(raw?.allowAntisocialOrHateUsage),
    }
  } catch {
    return null
  }
}

/** Same as readVrmMeta, but decodes only the start of the base64 payload so a long library stays cheap to scan. */
export function readVrmMetaFromDataUrl(dataUrl: string): AvatarMeta | null {
  try {
    const comma = dataUrl.indexOf(',')
    if (comma === -1 || !dataUrl.slice(0, comma).includes('base64')) return null
    const payload = dataUrl.slice(comma + 1)
    const header = decodeBase64Prefix(payload, GLB_HEADER_BYTES + CHUNK_HEADER_BYTES)
    if (header.byteLength < GLB_HEADER_BYTES + CHUNK_HEADER_BYTES) return null
    const length = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(GLB_HEADER_BYTES, true)
    if (length > MAX_JSON_BYTES) return null
    return readVrmMeta(decodeBase64Prefix(payload, GLB_HEADER_BYTES + CHUNK_HEADER_BYTES + length))
  } catch {
    return null
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function bool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function legacyFlag(value: unknown): boolean | undefined {
  return value === 'Allow' ? true : value === 'Disallow' ? false : undefined
}

export function safeHttpUrl(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

function decodeBase64Prefix(payload: string, byteCount: number): Uint8Array {
  const binary = atob(payload.slice(0, Math.ceil(byteCount / 3) * 4))
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}
