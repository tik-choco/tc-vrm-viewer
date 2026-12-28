import assert from 'node:assert/strict'
import { createCipheriv, createECDH, createHash, hkdfSync, randomBytes } from 'node:crypto'
import { register } from 'node:module'
import { test, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'
import { h, isValidElement, render, toChildArray, type ComponentChildren, type VNode } from 'preact'
import { act } from 'preact/test-utils'
import { renderToString } from 'preact-render-to-string'
import { createDidIdentity, signStringWithDidIdentity } from '@tik-choco/mistseed/identity/core'
import v1Fixture from './fixtures/folderShareV1.json' with { type: 'json' }
import vectors from './fixtures/folderAccessV2.json' with { type: 'json' }
import { verifyShareEnvelope } from '../src/p2p/p2pEnvelope.js'
import type { MistModule, ShareEnvelope } from '../src/p2p/p2pTypes.js'
import { ensureSharedDidIdentity } from '../src/profile/didIdentity.js'
import { createHybridAccessRequestKey, decryptFolderKeyHybrid, hybridAccessRequestId, type HybridGrantContext } from '../src/storage/accessGrantHybrid.js'
import { folderKeyHash } from '../src/storage/folderKeyProof.js'

register('../../tests/ignoreCss.mjs', import.meta.url)
const mocksUrl = new URL('../../tests/modelLibraryMocks.mjs', import.meta.url)
register(mocksUrl)
const mocks = await import(mocksUrl.href)
const { TcStorageImportPanel } = await import('../src/components/TcStorageImportPanel.js')

// The stored folder of the v1 fixture, encrypted with this dummy key.
const folderKey = 'dummy-folder-key'
const { folderId, roomId } = v1Fixture.share
const cid = v1Fixture.grant.cid
mocks.storedBlocks.set(cid, new TextEncoder().encode(JSON.stringify(v1Fixture.encryptedFolder)))

const suite = 'tc-storage/folder-access/p256-mlkem768-hkdfsha256-aes256gcm'
const peerKey = (did: string) => `tc-storage-hybrid-access-peer-v1:${did}`
type Identity = Awaited<ReturnType<typeof createDidIdentity>>
type Grant = Partial<ShareEnvelope>

// --- The owner, written from the specification without the viewer's code ----------------------------

function parts(...values: Array<string | Uint8Array>): Buffer {
  return Buffer.concat(values.flatMap((value) => {
    const bytes = Buffer.from(value as string)
    const length = Buffer.alloc(4)
    length.writeUInt32BE(bytes.length)
    return [length, bytes]
  }))
}

function seal(secret: Uint8Array, additionalData?: Buffer): { accessGrantIv: string; accessGrantCipherText: string } {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secret, iv)
  if (additionalData) cipher.setAAD(additionalData)
  const encrypted = cipher.update(JSON.stringify({ key: folderKey }))
  return {
    accessGrantIv: iv.toString('base64'),
    accessGrantCipherText: Buffer.concat([encrypted, cipher.final(), cipher.getAuthTag()]).toString('base64'),
  }
}

function p256Grant(request: ShareEnvelope): Grant {
  const own = createECDH('prime256v1')
  own.generateKeys()
  return {
    type: 'folder-access-grant',
    accessGrantPublicKey: own.getPublicKey('base64url'),
    ...seal(own.computeSecret(Buffer.from(request.accessPublicKey!, 'base64url'))),
  }
}

function hybridGrant(request: ShareEnvelope, approverDid: string): Grant {
  const requesterKey = Buffer.from(request.accessPublicKey!, 'base64url')
  const requesterKem = Buffer.from(request.accessKemPublicKey!, 'base64url')
  const own = createECDH('prime256v1')
  own.generateKeys()
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(new Uint8Array(requesterKem))
  const label = 'tc-storage/folder-access/grant'
  const transcript = createHash('sha256').update(parts(
    label, '2', suite, request.roomId, request.folderId!, request.folderKeyHash!, request.requestId!, request.from, approverDid,
    requesterKey, requesterKem, own.getPublicKey(), cipherText,
  )).digest()
  const info = parts(label, '2', suite, transcript)
  const key = hkdfSync('sha256', Buffer.concat([sharedSecret, own.computeSecret(requesterKey)]), '', info, 32)
  return {
    type: 'folder-access-grant-v2',
    accessVersion: 2,
    accessSuite: suite,
    accessGrantPublicKey: own.getPublicKey('base64url'),
    accessGrantKemCipherText: Buffer.from(cipherText).toString('base64url'),
    ...seal(new Uint8Array(key), info),
  }
}

async function signAs(identity: Identity, envelope: object): Promise<ShareEnvelope> {
  const unsigned = { ...envelope, from: identity.did }
  const fields = Object.keys(unsigned).sort(new Intl.Collator('en').compare)
  return { ...unsigned, signature: await signStringWithDidIdentity(identity, JSON.stringify(unsigned, fields)) } as ShareEnvelope
}

// --- The viewer: the real import panel over a wire the test controls --------------------------------

const storage = new Map<string, string>()
Object.defineProperties(globalThis, {
  localStorage: {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  },
  location: { configurable: true, value: new URL('https://viewer.test/') },
  window: { configurable: true, value: new EventTarget() },
  history: { configurable: true, value: { replaceState: () => { location.hash = '' } } },
  document: { configurable: true, value: {} },
})

function findButton(children: ComponentChildren, label: string): VNode<{ children: string; onClick: () => void }> | undefined {
  for (const child of toChildArray(children)) {
    if (!isValidElement(child)) continue
    const node = child as VNode<{ children: string; onClick: () => void }>
    if (node.type === 'button' && node.props.children === label) return node
    const match = findButton(node.props.children, label)
    if (match) return match
  }
}

async function waitFor(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    if (condition()) return
    await act(() => delay(5))
  }
  assert.fail(`timed out: ${what}`)
}

/** Lets everything in flight finish, for asserting that something did not happen. */
const settle = () => act(() => delay(60))

async function openRequest(t: TestContext, options: { mode?: 'owner' | 'shared'; owner?: Identity } = {}) {
  const { did } = await ensureSharedDidIdentity()
  const owner = options.owner ?? await createDidIdentity()
  const sent: ShareEnvelope[] = []
  const onMessage = (envelope: ShareEnvelope) => { sent.push(envelope) }
  mocks.mistEvents.on('message', onMessage)
  let tree: VNode | undefined
  function Panel() {
    tree = TcStorageImportPanel({ mistAvailable: true, mist: mocks as MistModule, nodeId: 'dummy-node', did, onImportFile: async () => {} })
    return null
  }
  const container = {} as HTMLElement
  await act(() => render(h(Panel, {}), container))
  const close = async () => {
    mocks.mistEvents.off('message', onMessage)
    await act(() => render(null, container))
  }
  t.after(close)
  const share = { ...v1Fixture.share, accessGrantMode: options.mode ?? 'owner', folderKeyHash: folderKeyHash(folderId, folderKey), ownerNodeId: owner.did }
  await act(() => {
    location.hash = `tc-share=${Buffer.from(JSON.stringify(share)).toString('base64url')}`
    window.dispatchEvent(new Event('hashchange'))
  })
  await act(() => { findButton(tree, 'Request access')!.props.onClick() })
  await waitFor(() => sent.length > 0, 'the request is sent')
  const markup = () => renderToString(tree!)
  return {
    did, owner, sent, close, markup,
    types: () => sent.map(({ type }) => type),
    request: (type: ShareEnvelope['type']) => sent.find((envelope) => envelope.type === type)!,
    opened: () => /Shared folder/.test(markup()),
    /** Signs and delivers an answer like the owner, or like `from`. */
    answer: async (grant: Grant, from = owner, change: Grant = {}) => {
      const signed = await signAs(from, { roomId, folderId, sentAt: '2026-01-01T00:00:00.000Z', clock: 1, requestId: sent[0]!.requestId, targetNodeId: did, cid, ...grant })
      await act(() => { mocks.deliver({ ...signed, ...change }) })
    },
  }
}

// --- Request ----------------------------------------------------------------------------------------

test('a request offers both methods with one request id and separate P-256 keys', async (t) => {
  const viewer = await openRequest(t)
  assert.deepEqual(viewer.types(), ['folder-access-request-v2', 'folder-access-request'])
  const [hybrid, p256] = viewer.sent as [ShareEnvelope, ShareEnvelope]
  assert.equal(hybrid.accessVersion, 2)
  assert.equal(hybrid.accessSuite, suite)
  const keys = [hybrid.accessPublicKey!, hybrid.accessKemPublicKey!].map((key) => Buffer.from(key, 'base64url'))
  assert.deepEqual(keys.map((key) => key.length), [65, 1184])
  const id = createHash('sha256').update(parts('tc-storage/folder-access/request-id', '2', suite, ...keys)).digest('base64url')
  assert.equal(hybrid.requestId, `access-v2.${id}`)
  assert.equal(p256.requestId, hybrid.requestId)
  assert.notEqual(p256.accessPublicKey, hybrid.accessPublicKey)
  // Older receivers reject signed messages with fields they do not know.
  assert.deepEqual(Object.keys(p256).sort(), ['accessGrantMode', 'accessPublicKey', 'clock', 'folderId', 'folderKeyHash', 'from', 'requestId', 'roomId', 'sentAt', 'signature', 'targetNodeId', 'type'])
  for (const envelope of viewer.sent) assert.equal(await verifyShareEnvelope(envelope), true)
})

test('an unanswered request is sent again with the same keys until the folder key arrives', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const viewer = await openRequest(t)
  await settle()
  t.mock.timers.tick(30_000)
  await waitFor(() => viewer.sent.length === 4, 'both requests are sent again')
  assert.deepEqual(viewer.types().slice(2), viewer.types().slice(0, 2))
  for (const index of [0, 1]) {
    for (const field of ['requestId', 'accessPublicKey', 'accessKemPublicKey'] as const) assert.equal(viewer.sent[index + 2]![field], viewer.sent[index]![field])
  }

  await viewer.answer(hybridGrant(viewer.request('folder-access-request-v2'), viewer.owner.did))
  await waitFor(viewer.opened, 'the folder opens')
  t.mock.timers.tick(90_000)
  await settle()
  assert.equal(viewer.sent.length, 4)
})

test('a denied or closed request is not sent again', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const denied = await openRequest(t)
  await settle()
  await denied.answer({ type: 'folder-access-denied', cid: undefined })
  t.mock.timers.tick(60_000)
  await settle()
  assert.equal(denied.sent.length, 2)
  await denied.close()

  const closed = await openRequest(t)
  await settle()
  await closed.close()
  t.mock.timers.tick(60_000)
  await settle()
  assert.equal(closed.sent.length, 2)
})

// --- Handover ---------------------------------------------------------------------------------------

test('a hybrid grant opens the folder and the owner is remembered', async (t) => {
  const viewer = await openRequest(t)
  await viewer.answer(hybridGrant(viewer.request('folder-access-request-v2'), viewer.owner.did))
  await waitFor(viewer.opened, 'the folder opens')
  assert.equal(storage.get(peerKey(viewer.owner.did)), '1')
})

test('an owner with an older tc-storage still hands the key over with P-256', async (t) => {
  const viewer = await openRequest(t)
  await viewer.answer(p256Grant(viewer.request('folder-access-request')))
  await waitFor(viewer.opened, 'the folder opens')
  assert.equal(storage.has(peerKey(viewer.owner.did)), false)
})

// --- Tampering and downgrade ------------------------------------------------------------------------

test('a changed hybrid grant is refused, whether or not it is signed again', async (t) => {
  const flip = (value: string) => (value[0] === 'A' ? 'B' : 'A') + value.slice(1)
  const changes: Array<(grant: Grant) => Grant> = [
    (grant) => ({ accessGrantCipherText: flip(grant.accessGrantCipherText!) }),
    (grant) => ({ accessGrantIv: flip(grant.accessGrantIv!) }),
    (grant) => ({ accessGrantKemCipherText: flip(grant.accessGrantKemCipherText!) }),
    (grant) => ({ accessGrantPublicKey: `${grant.accessGrantPublicKey!.slice(0, -4)}AAAA` }),
    () => ({ accessGrantKemCipherText: undefined }),
    () => ({ accessVersion: 1 }),
    () => ({ accessSuite: `${suite}/x` }),
    () => ({ type: 'folder-access-grant' }),
  ]
  for (const [index, change] of changes.entries()) {
    for (const signedAgain of [false, true]) {
      const viewer = await openRequest(t)
      const grant = hybridGrant(viewer.request('folder-access-request-v2'), viewer.owner.did)
      if (signedAgain) await viewer.answer({ ...grant, ...change(grant) })
      else await viewer.answer(grant, viewer.owner, change(grant))
      await settle()
      const label = `change ${index}, signed again: ${signedAgain}`
      assert.equal(viewer.opened(), false, label)
      assert.equal(storage.has(peerKey(viewer.owner.did)), false, label)
      // The unchanged grant still works: a bad one does not use up the request.
      await viewer.answer(grant)
      await waitFor(viewer.opened, label)
      await viewer.close()
    }
  }
})

test('a hybrid grant from someone other than the owner is refused', async (t) => {
  const viewer = await openRequest(t)
  const other = await createDidIdentity()
  await viewer.answer(hybridGrant(viewer.request('folder-access-request-v2'), other.did), other)
  await settle()
  assert.equal(viewer.opened(), false)
  assert.equal(storage.has(peerKey(other.did)), false)
})

test('an owner confirmed by the viewer or by tc-storage gets no P-256 request and cannot answer with P-256', async (t) => {
  const first = await openRequest(t)
  const p256Request = first.request('folder-access-request')
  await first.answer(hybridGrant(first.request('folder-access-request-v2'), first.owner.did))
  await waitFor(first.opened, 'the folder opens')
  // A late P-256 grant does not disturb the open folder either.
  await first.answer(p256Grant(p256Request))
  await settle()
  assert.equal(first.opened(), true)
  await first.close()

  const knownToStorage = await createDidIdentity()
  storage.set(peerKey(knownToStorage.did), '1')
  for (const owner of [first.owner, knownToStorage]) {
    const viewer = await openRequest(t, { owner })
    await settle()
    assert.deepEqual(viewer.types(), ['folder-access-request-v2'])
    await viewer.answer(p256Grant(viewer.request('folder-access-request-v2')))
    await waitFor(() => viewer.markup().includes('Refused an access grant'), 'the refusal is shown')
    assert.equal(viewer.opened(), false)
    await viewer.answer(hybridGrant(viewer.request('folder-access-request-v2'), owner.did))
    await waitFor(viewer.opened, 'a hybrid grant is still accepted')
    await viewer.close()
  }
})

test('with shared approval both methods are offered, but a confirmed node cannot answer with P-256', async (t) => {
  const owner = await createDidIdentity()
  storage.set(peerKey(owner.did), '1')
  const viewer = await openRequest(t, { mode: 'shared', owner })
  assert.deepEqual(viewer.types(), ['folder-access-request-v2', 'folder-access-request'])
  const grant = p256Grant(viewer.request('folder-access-request'))
  await viewer.answer(grant)
  await waitFor(() => viewer.markup().includes('Refused an access grant'), 'the refusal is shown')
  assert.equal(viewer.opened(), false)
  // Another approver may still run an older version.
  await viewer.answer(grant, await createDidIdentity())
  await waitFor(viewer.opened, 'the folder opens')
})

// --- Values shared with tc-storage --------------------------------------------------------------------

test('opens the vectors made by the tc-storage web app and CLI', async () => {
  assert.deepEqual(vectors.map(({ source }) => source), ['web', 'cli'])
  for (const vector of vectors) {
    // The private values are derived from the public dummy text `requester`.
    const kem = ml_kem768.keygen(new Uint8Array(createHash('sha512').update(vector.requester).digest()))
    const point = Buffer.from(vector.publicKey, 'base64url')
    const privateKey = await crypto.subtle.importKey('jwk', {
      kty: 'EC', crv: 'P-256', d: createHash('sha256').update(vector.requester).digest('base64url'),
      x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url'),
    }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
    assert.equal(hybridAccessRequestId(vector), vector.context.requestId)
    const context = { ...vector.context, folderKeyHash: folderKeyHash(vector.context.folderId, vector.folderKey) }
    const request = { privateKey, kemSecretKey: kem.secretKey, publicKey: vector.publicKey, kemPublicKey: vector.kemPublicKey }
    assert.equal(await decryptFolderKeyHybrid(vector.grant, request, context), vector.folderKey)

    for (const name of Object.keys(context) as Array<keyof HybridGrantContext>) {
      await assert.rejects(decryptFolderKeyHybrid(vector.grant, request, { ...context, [name]: `${context[name]}x` }), name)
    }
    // Either private key alone is not enough.
    const other = await createHybridAccessRequestKey()
    await assert.rejects(decryptFolderKeyHybrid(vector.grant, { ...request, kemSecretKey: other.kemSecretKey }, context))
    await assert.rejects(decryptFolderKeyHybrid(vector.grant, { ...request, privateKey: other.privateKey }, context))
  }
})
