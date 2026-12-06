import assert from 'node:assert/strict'
import test from 'node:test'
import { sendToPeer } from '../src/p2p/p2pMist.js'
import type { ShareEnvelope } from '../src/p2p/p2pTypes.js'
import { fileForSharing, modelLicense, substituteCandidates, substituteStatus } from '../src/share/modelSharing.js'
import { record, vrm1 } from './vrmFixtures.js'

const shareable = record('shareable', vrm1({ name: 'Shareable', creditNotation: 'required' }), {
  source: { kind: 'purchased', shopName: 'Private shop' },
  terms: { note: 'private note', url: 'https://example.com/private' },
  fallbackModelChecksum: 'unused-fallback',
  lastShareCid: 'private-ref',
})
const personal = record('personal', vrm1({ name: 'Personal', allowRedistribution: false }), { fallbackModelChecksum: shareable.checksum })
const unset = record('unset', vrm1({ name: 'Unset', allowRedistribution: false }))
const legacy = record('legacy', new Uint8Array([1, 2, 3, 4]))
const library = [shareable, personal, unset, legacy]

test('sharing sends the permitted original or the substitute with its credit', () => {
  for (const model of [shareable, personal]) {
    const file = fileForSharing(model, library)
    assert.equal(file?.checksum, shareable.checksum)
    assert.equal(file?.dataUrl, shareable.dataUrl)
    assert.equal(file?.credit, 'Author')
    assert.equal(file?.source, undefined)
    assert.equal(file?.terms, undefined)
    assert.equal(file?.fallbackModelChecksum, undefined)
    assert.equal(file?.lastShareCid, undefined)
  }
})

test('missing, invalid and no-longer-permitted substitutes never become permission', () => {
  assert.deepEqual(substituteStatus(unset, library), { state: 'unset' })
  assert.equal(fileForSharing(unset, library), undefined)
  assert.equal(fileForSharing(legacy, library), undefined)
  assert.equal(modelLicense(legacy).usage.mode, 'blocked')
  assert.deepEqual(substituteCandidates(personal, library), [shareable])
  const personalCopy = { ...personal, id: 'copied-record', dataUrl: shareable.dataUrl }
  assert.deepEqual(substituteCandidates(personal, [personalCopy]), [])
  assert.deepEqual(substituteStatus(personal, [personal]), { state: 'invalid' })
  assert.equal(fileForSharing(personal, [personal, { ...shareable, terms: { overrides: { distribute: 'denied' } } }]), undefined)
  assert.equal(fileForSharing({ ...personal, terms: { overrides: { selfUse: 'denied' } } }, library), undefined)
})

test('the peer send boundary resolves current permissions without trusting payload bodies or original refs', () => {
  const sent: ShareEnvelope[] = []
  const mist = { send_message: (_peer: string, bytes: Uint8Array) => { sent.push(JSON.parse(new TextDecoder().decode(bytes))); return true } }
  const envelope: ShareEnvelope = { type: 'file-share', from: 'local', roomId: 'room', sentAt: '', clock: 1, fileId: personal.id, file: personal, cid: 'original-cid' }

  sendToPeer(mist, 'peer', envelope)
  sendToPeer(mist, 'peer', envelope, [personal, unset])
  sendToPeer(mist, 'peer', { ...envelope, fileId: unset.id }, library)
  sendToPeer(mist, 'peer', { ...envelope, type: 'folder-change' }, library)
  assert.equal(sent.length, 0)

  sendToPeer(mist, 'peer', envelope, library)
  assert.equal(sent[0]?.fileId, shareable.id)
  assert.equal(sent[0]?.file?.dataUrl, shareable.dataUrl)
  assert.equal(sent[0]?.cid, undefined)
  assert.equal(sent[0]?.file?.terms, undefined)
  sendToPeer(mist, 'peer', { ...envelope, type: 'folder-access-request', file: undefined })
  assert.equal(sent.length, 2)
})
