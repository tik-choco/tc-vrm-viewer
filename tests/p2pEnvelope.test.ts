import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { createDidIdentity, signStringWithDidIdentity } from '@tik-choco/mistseed/identity/core'
import { signShareEnvelope, verifyShareEnvelope } from '../src/p2p/p2pEnvelope.js'
import type { ShareEnvelope } from '../src/p2p/p2pTypes.js'

const stamp = { updatedAt: '2026-12-24T00:00:00.000Z', nodeId: 'dummy-node' }

function sampleEnvelope(from: string): ShareEnvelope {
  return {
    type: 'folder-change',
    from,
    roomId: 'dummy-room',
    sentAt: stamp.updatedAt,
    clock: 1,
    changeType: 'folder-upserted',
    cid: 'dummy-cid',
    folder: {
      id: 'dummy-folder',
      name: 'Dummy',
      parentId: null,
      color: 'teal',
      encrypted: true,
      shareEnabled: true,
      sharedRoomId: 'dummy-room',
      createdAt: stamp.updatedAt,
      updatedAt: stamp.updatedAt,
      fieldVersions: { shareEnabled: stamp, sharedRoomId: stamp },
    },
  }
}

/** The key order tc-storage signs and verifies with. */
function tcStoragePayload(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const entries = Object.entries(value).sort(([left], [right]) => new Intl.Collator('en').compare(left, right))
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${tcStoragePayload(item)}`).join(',')}}`
}

// The default locale is fixed when a process starts, so each locale needs its own.
function runInLocale(locale: string, body: string, input: unknown): string {
  const moduleUrl = new URL('../src/p2p/p2pEnvelope.js', import.meta.url).href
  const script = `
    import { readFileSync } from 'node:fs'
    import { signShareEnvelope, verifyShareEnvelope } from ${JSON.stringify(moduleUrl)}
    const input = JSON.parse(readFileSync(0, 'utf8'))
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify(input.identity), setItem() {} } })
    const locale = Intl.DateTimeFormat().resolvedOptions().locale
    if (!locale.startsWith(${JSON.stringify(locale.slice(0, 2))})) throw new Error('Unexpected locale ' + locale)
    ${body}
  `
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, LC_ALL: `${locale}.UTF-8` },
    input: JSON.stringify(input),
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

for (const locale of ['cs_CZ', 'sk_SK', 'ja_JP', 'en_US']) {
  test(`signatures are interchangeable with tc-storage in ${locale}`, async () => {
    const identity = await createDidIdentity()
    const envelope = sampleEnvelope(identity.did)
    const signature = await signStringWithDidIdentity(identity, tcStoragePayload(envelope))

    // Ed25519 is deterministic: an equal signature means an equal signing payload.
    const signed = runInLocale(locale, 'process.stdout.write((await signShareEnvelope(input.envelope)).signature)', { identity, envelope })
    assert.equal(signed, signature)

    const verified = runInLocale(locale, 'process.stdout.write(String(await verifyShareEnvelope(input.envelope)))', { identity, envelope: { ...envelope, signature } })
    assert.equal(verified, 'true')
  })
}

test('a changed or unsigned envelope is rejected', async (t) => {
  const identity = await createDidIdentity()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(identity), setItem: () => undefined } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const envelope = sampleEnvelope(identity.did)
  const signed = await signShareEnvelope(envelope)
  assert.equal(await verifyShareEnvelope(signed), true)
  assert.equal(await verifyShareEnvelope({ ...signed, roomId: 'other-room' }), false)
  assert.equal(await verifyShareEnvelope(envelope), false)
})
