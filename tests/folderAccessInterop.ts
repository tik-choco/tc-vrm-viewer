// The real import panel against the real tc-storage. Not part of `npm run test`, because it needs a
// tc-storage checkout: run it with scripts/folder-access-interop.mjs.
// Messages are passed directly between the two processes, so mistlib and browsers are not covered.
//
// Last recorded run, 2026-12-29, Node.js 22.22.1: 6 passed, exit code 0
//   tc-vrm-viewer src tree 0c7c40d910fd3879f0b79db871590aa68def2672 (compare with `git rev-parse <commit>:src`)
//   tc-storage    b3c289b77b782e5d4ac337c298d6cd2e89cbe881
// `npm ci`, `npm run build` and `npm run test` (141 passed) also exited with 0.
//
// Denials of older approvers: tc-storage has signed folder-access-denied and put the requester in
// targetNodeId since its first release (3bf72b1), with the same fields in every version. There is no
// unsigned form to stay compatible with, so the viewer ignores one.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { test, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import type { ShareEnvelope } from '../src/p2p/p2pTypes.js'
import { cid, openRequest, peerKey, settle, storage, waitFor } from './folderAccessViewer.js'

const harness = process.env.TC_STORAGE_HARNESS
if (!harness) throw new Error('Run this with node scripts/folder-access-interop.mjs <tc-storage checkout>')

// tc-storage runs in its own process, because both apps replace the global localStorage.
const ownerProgram = `
import { createInterface } from 'node:readline'
const { Peer, newPeerData, folderId, folderKey } = await import(process.env.TC_STORAGE_HARNESS)
const [version, cid, answer] = process.argv.slice(1)
const owner = new Peer(await newPeerData({ [folderId]: folderKey }), version, { ownsFolder: true, cid })
// The test peer has no method for a denial, so its approval calls the real denial instead.
if (answer === 'deny') owner.actions.approveFolderAccess = owner.actions.rejectFolderAccess
owner.transmit = (envelope) => console.log(JSON.stringify(envelope))
console.log(JSON.stringify({ did: owner.did }))
for await (const line of createInterface({ input: process.stdin })) {
  await owner.receive(JSON.parse(line))
  if (owner.requests.length) await owner.approve()
  console.log(JSON.stringify({ handled: true }))
}`

async function connect(t: TestContext, version: 'current' | 'p256', answer: 'approve' | 'deny' = 'approve') {
  const child = spawn(process.execPath, ['--input-type=module', '-e', ownerProgram, version, cid, answer], { stdio: ['pipe', 'pipe', 'inherit'] })
  t.after(() => { child.kill() })
  const grants: ShareEnvelope[] = []
  let did = ''
  let handled = 0
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = JSON.parse(line)
    if (message.did) did = message.did
    else if (message.handled) handled += 1
    else grants.push(message)
  })
  for (let attempt = 0; !did; attempt += 1) {
    assert.ok(attempt < 1000 && child.exitCode === null, 'tc-storage did not start')
    await delay(10)
  }
  const viewer = await openRequest(t, { ownerDid: did })
  assert.deepEqual(viewer.types(), ['folder-access-request-v2', 'folder-access-request'])
  let sent = 0
  /** Resolves after tc-storage has processed the request and everything it sends has arrived. */
  const send = async (type: ShareEnvelope['type']) => {
    child.stdin.write(`${JSON.stringify(viewer.request(type))}\n`)
    sent += 1
    await waitFor(() => handled === sent, 'tc-storage handles the request')
    await settle()
  }
  return { did, viewer, grants, send }
}

for (const [version, grantType] of [['current', 'folder-access-grant-v2'], ['p256', 'folder-access-grant']] as const) {
  test(`${version} tc-storage hands the key over with ${grantType} only; changed grants are refused`, async (t) => {
    const { did, viewer, grants, send } = await connect(t, version)
    await send('folder-access-request-v2')
    await send('folder-access-request')
    assert.deepEqual(grants.map(({ type }) => type), [grantType])
    const grant = grants[0]!
    const fields = ['accessGrantCipherText', 'accessGrantIv', 'accessGrantPublicKey', ...(version === 'current' ? ['accessGrantKemCipherText'] as const : [])] as const
    for (const field of fields) {
      const value = grant[field]!
      await viewer.deliver({ ...grant, [field]: (value[0] === 'A' ? 'B' : 'A') + value.slice(1) })
      await settle()
      assert.equal(viewer.opened(), false, field)
    }
    await viewer.deliver(grant)
    await waitFor(viewer.opened, 'the folder opens')
    assert.equal(storage.has(peerKey(did)), version === 'current')
  })
}

for (const version of ['current', 'p256'] as const) {
  test(`a denial from ${version} tc-storage ends the request, a changed one does not`, async (t) => {
    const { did, viewer, grants: answers, send } = await connect(t, version, 'deny')
    await send('folder-access-request-v2')
    await send('folder-access-request')
    assert.deepEqual(answers.map(({ type }) => type), ['folder-access-denied'])
    const denial = answers[0]!
    assert.equal(denial.from, did)
    assert.equal(denial.targetNodeId, viewer.did)
    for (const change of [{ signature: undefined }, { clock: denial.clock + 1 }]) {
      await viewer.deliver({ ...denial, ...change })
      await settle()
      assert.equal(viewer.markup().includes('Waiting for approval'), true)
    }
    await viewer.deliver(denial)
    await waitFor(() => viewer.markup().includes('The folder owner denied this access request.'), 'the denial is shown')
  })
}

test('current tc-storage does not answer with P-256 when the hybrid request is held back', async (t) => {
  const { viewer, grants, send } = await connect(t, 'current')
  await send('folder-access-request')
  assert.deepEqual(grants, [])
  await send('folder-access-request-v2')
  assert.deepEqual(grants.map(({ type }) => type), ['folder-access-grant-v2'])
  await viewer.deliver(grants[0]!)
  await waitFor(viewer.opened, 'the folder opens')
})

test('a P-256 grant from a node confirmed to support the hybrid method is refused', async (t) => {
  const { did, viewer, grants, send } = await connect(t, 'p256')
  storage.set(peerKey(did), '1')
  await send('folder-access-request')
  assert.deepEqual(grants.map(({ type }) => type), ['folder-access-grant'])
  await viewer.deliver(grants[0]!)
  await waitFor(() => viewer.markup().includes('Refused an access grant'), 'the refusal is shown')
  assert.equal(viewer.opened(), false)
})
