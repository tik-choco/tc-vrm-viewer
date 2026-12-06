import { createHash } from 'node:crypto'
import { bytesToDataUrl } from '../src/storage/bundleImport.js'
import type { FileRecord } from '../src/storage/domain.js'

/** A GLB with only a JSON chunk: enough for the licence metadata reader. */
export function glb(json: object): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json))
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(0x20)
  padded.set(text)
  const bytes = new Uint8Array(12 + 8 + padded.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, bytes.length, true)
  view.setUint32(12, padded.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  bytes.set(padded, 20)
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
