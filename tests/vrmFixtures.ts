import { createHash } from 'node:crypto'
import { bytesToDataUrl } from '../src/storage/bundleImport.js'
import type { FileRecord } from '../src/storage/domain.js'

/** Encodes a GLB with a JSON chunk and an optional embedded binary chunk. */
export function glb(json: object, bin?: Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json))
  const jsonLength = Math.ceil(text.length / 4) * 4
  const binLength = bin ? Math.ceil(bin.length / 4) * 4 : 0
  const jsonEnd = 20 + jsonLength
  const bytes = new Uint8Array(jsonEnd + (bin ? 8 + binLength : 0))
  const view = new DataView(bytes.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, bytes.length, true)
  view.setUint32(12, jsonLength, true)
  view.setUint32(16, 0x4e4f534a, true)
  bytes.set(text, 20)
  bytes.fill(0x20, 20 + text.length, jsonEnd)
  if (bin) {
    view.setUint32(jsonEnd, binLength, true)
    view.setUint32(jsonEnd + 4, 0x004e4942, true)
    bytes.set(bin, jsonEnd + 8)
  }
  return bytes
}

export function vrm1(meta: Record<string, unknown> = {}): Uint8Array {
  return glb({
    asset: { version: '2.0' },
    scenes: [{}],
    scene: 0,
    extensions: {
      VRMC_vrm: {
        specVersion: '1.0',
        meta: {
          name: 'Model',
          authors: ['Author'],
          licenseUrl: 'https://vrm.dev/licenses/1.0/',
          avatarPermission: 'everyone',
          allowRedistribution: true,
          commercialUsage: 'corporation',
          modification: 'allowModification',
          creditNotation: 'unnecessary',
          ...meta,
        },
      },
    },
  })
}

export function vrm0(meta: Record<string, unknown> = {}): Uint8Array {
  return glb({
    asset: { version: '2.0' },
    extensions: { VRM: { specVersion: '0.0', meta: { title: 'Old model', author: 'Author', allowedUserName: 'Everyone', ...meta } } },
  })
}

export function record(id: string, bytes: Uint8Array, extra: Partial<FileRecord> = {}): FileRecord {
  return {
    id,
    folderId: 'library',
    name: `${id}.vrm`,
    mimeType: 'model/gltf-binary',
    size: bytes.length,
    dataUrl: bytesToDataUrl(bytes, 'model/gltf-binary'),
    checksum: createHash('sha256').update(bytes).digest('hex'),
    version: 1,
    starred: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  }
}
