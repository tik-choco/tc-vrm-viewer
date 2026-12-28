import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'
import { createDidIdentity } from '@tik-choco/mistseed/identity/core'
import vectors from './fixtures/folderAccessV2.json' with { type: 'json' }
import { hybridGrant, openRequest, p256Grant, parts, peerKey, settle, storage, suite, waitFor, type Grant } from './folderAccessViewer.js'
import { verifyShareEnvelope } from '../src/p2p/p2pEnvelope.js'
import type { ShareEnvelope } from '../src/p2p/p2pTypes.js'
import { createHybridAccessRequestKey, decryptFolderKeyHybrid, hybridAccessRequestId, type HybridGrantContext } from '../src/storage/accessGrantHybrid.js'
import { folderKeyHash } from '../src/storage/folderKeyProof.js'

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

test('a closed request is not sent again', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const closed = await openRequest(t)
  await settle()
  await closed.close()
  t.mock.timers.tick(60_000)
  await settle()
  assert.equal(closed.sent.length, 2)
})

// --- Denial -----------------------------------------------------------------------------------------

// What tc-storage sends (rejectFolderAccess), the same in every version since its first release.
const denial: Grant = { type: 'folder-access-denied', folderName: 'Shared', cid: undefined }
const waiting = (markup: string) => markup.includes('Waiting for approval')
const deniedText = 'The folder owner denied this access request.'

for (const mode of ['owner', 'shared'] as const) {
  test(`only a denial signed by the owner for this requester ends the request (${mode} approval)`, async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] })
    const viewer = await openRequest(t, { mode })
    const other = await createDidIdentity()
    await settle()
    const fakes: Array<[string, () => Promise<void>]> = [
      ['no signature', () => viewer.answer(denial, viewer.owner, { signature: undefined })],
      ['malformed signature', () => viewer.answer(denial, viewer.owner, { signature: 'dummy' })],
      ['changed after signing', () => viewer.answer(denial, viewer.owner, { clock: 2 })],
      ['signed by someone else in the name of the owner', () => viewer.answer(denial, other, { from: viewer.owner.did })],
      ['signed by someone else', () => viewer.answer(denial, other)],
      ['the requester itself', async () => viewer.deliver({ ...viewer.sent[0]!, type: 'folder-access-denied' })],
      ['sender is not a DID', () => viewer.answer(denial, viewer.owner, { from: 'peer' })],
      ['meant for another requester', () => viewer.answer({ ...denial, targetNodeId: other.did })],
      ['no requester', () => viewer.answer({ ...denial, targetNodeId: undefined })],
      ['another folder', () => viewer.answer({ ...denial, folderId: 'folder-other' })],
      ['another request', () => viewer.answer({ ...denial, requestId: 'request-other' })],
    ]
    for (const [label, deliver] of fakes) {
      await deliver()
      await settle()
      assert.equal(waiting(viewer.markup()), true, label)
      assert.equal(viewer.markup().includes(deniedText), false, label)
      const before = viewer.sent.length
      t.mock.timers.tick(30_000)
      await waitFor(() => viewer.sent.length === before + 2, `the request is sent again: ${label}`)
    }

    await viewer.answer(denial)
    await waitFor(() => viewer.markup().includes(deniedText), 'the denial is shown')
    assert.equal(waiting(viewer.markup()), false)
    const before = viewer.sent.length
    t.mock.timers.tick(90_000)
    await settle()
    assert.equal(viewer.sent.length, before)
  })
}

test('a late denial does not hide an open folder', async (t) => {
  const viewer = await openRequest(t)
  await viewer.answer(hybridGrant(viewer.request('folder-access-request-v2'), viewer.owner.did))
  await waitFor(viewer.opened, 'the folder opens')
  await viewer.answer(denial)
  await settle()
  assert.equal(viewer.opened(), true)
})

test('a request can still be approved after a denial', async (t) => {
  const viewer = await openRequest(t, { mode: 'shared' })
  await viewer.answer(denial)
  await waitFor(() => viewer.markup().includes(deniedText), 'the denial is shown')
  const member = await createDidIdentity()
  await viewer.answer(hybridGrant(viewer.request('folder-access-request-v2'), member.did), member)
  await waitFor(viewer.opened, 'the folder opens')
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
