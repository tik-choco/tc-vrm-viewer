import assert from 'node:assert/strict'
import { createCipheriv, createECDH, createHash, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { createDidIdentity, signStringWithDidIdentity } from '@tik-choco/mistseed/identity/core'
import fixture from './fixtures/folderShareV1.json' with { type: 'json' }
import { verifyShareEnvelope } from '../src/p2p/p2pEnvelope.js'
import type { ShareEnvelope } from '../src/p2p/p2pTypes.js'
import { readShareLink } from '../src/share/shareLinks.js'
import { createAccessRequestKey, decryptFolderKeyGrant } from '../src/storage/accessGrantCrypto.js'
import { parseBundleJson } from '../src/storage/bundleImport.js'
import type { FolderBundle } from '../src/storage/domain.js'
import { matchesFolderKeyHash } from '../src/storage/folderKeyProof.js'
import { decryptJson, type EncryptedPayload } from '../src/storage/tcCrypto.js'

// The stored folder uses a dummy passphrase. Handshake keys are ephemeral.
const dummyKey = 'dummy-folder-key'

function ownerResponse(requestPublicKey: string) {
  const publicBytes = Buffer.from(requestPublicKey, 'base64url')
  // Simulate the v1 owner independently of the viewer's Web Crypto code.
  const owner = createECDH('prime256v1')
  owner.generateKeys()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', owner.computeSecret(publicBytes), iv)
  const encrypted = cipher.update(JSON.stringify({ key: dummyKey }))
  return {
    publicKey: owner.getPublicKey('base64url'),
    iv: iv.toString('base64'),
    cipherText: Buffer.concat([encrypted, cipher.final(), cipher.getAuthTag()]).toString('base64'),
  }
}

test('offline folder share v1 reads a signed P-256 grant and opens the stored folder with its key', async () => {
  const identity = await createDidIdentity()
  // Derive the v1 link hash independently of the viewer's implementation.
  const folderKeyHash = createHash('sha256')
    .update(`tc-storage-folder-key-v1\0${fixture.share.folderId}\0${dummyKey}`)
    .digest('hex')
  const payload = JSON.stringify({ ...fixture.share, folderKeyHash, ownerNodeId: identity.did })
  const link = `#tc-share=${Buffer.from(payload).toString('base64url')}`
  const request = await createAccessRequestKey()
  const response = ownerResponse(request.publicKey)
  assert.equal(fixture.grant.type, 'folder-access-grant')
  const unsigned = {
    ...fixture.grant,
    type: fixture.grant.type,
    from: identity.did,
    accessGrantPublicKey: response.publicKey,
    accessGrantIv: response.iv,
    accessGrantCipherText: response.cipherText,
  } satisfies ShareEnvelope
  // The v1 grant is flat and signed with its fields in English collation order.
  const fields = Object.keys(unsigned).sort(new Intl.Collator('en').compare)
  const signature = await signStringWithDidIdentity(identity, JSON.stringify(unsigned, fields))
  const grant = { ...unsigned, signature }

  const share = readShareLink(link)
  assert.equal(share?.type, 'folder-share')
  assert.equal(share.accessGrantMode, 'owner')
  assert.equal(share.key, undefined)
  assert.equal(share.folderId, 'dummy-folder')
  assert.equal(grant.from, share.ownerNodeId)
  assert.equal(grant.roomId, share.roomId)
  assert.equal(grant.folderId, share.folderId)
  assert.equal(await verifyShareEnvelope(grant), true)
  assert.equal(await verifyShareEnvelope({ ...grant, folderId: 'dummy-other' }), false)

  const key = await decryptFolderKeyGrant({
    privateKey: request.privateKey,
    publicKey: grant.accessGrantPublicKey,
    iv: grant.accessGrantIv,
    cipherText: grant.accessGrantCipherText,
  })
  assert.equal(key, dummyKey)
  assert.equal(matchesFolderKeyHash(share.folderId, key, share.folderKeyHash), true)
  assert.equal(matchesFolderKeyHash(share.folderId, 'dummy-other-key', share.folderKeyHash), false)

  const bundle = await decryptJson<FolderBundle>(fixture.encryptedFolder as EncryptedPayload, key)
  assert.equal(bundle.folder.id, share.folderId)
  assert.equal(bundle.folder.sharedRoomId, share.roomId)
  const models = parseBundleJson(JSON.stringify(bundle))
  assert.equal(models.length, 1)
  assert.equal(models[0].name, 'dummy.vrm')
  assert.deepEqual(models[0].bytes, new TextEncoder().encode('dummy'))
})

test('offline folder share v1 accepts a fresh request key with the existing owner wire format', async () => {
  const request = await createAccessRequestKey()
  assert.match(request.publicKey, /^[A-Za-z0-9_-]{87}$/)
  const publicBytes = Buffer.from(request.publicKey, 'base64url')
  assert.equal(publicBytes[0], 0x04)

  const response = ownerResponse(request.publicKey)
  assert.equal(await decryptFolderKeyGrant({ ...response, privateKey: request.privateKey }), dummyKey)
  const other = await createAccessRequestKey()
  await assert.rejects(decryptFolderKeyGrant({ ...response, privateKey: other.privateKey }), { name: 'OperationError' })
})
