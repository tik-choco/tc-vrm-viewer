// The real import panel against the real tc-storage. Not part of `npm run test`, because it needs a
// tc-storage checkout: run it with scripts/folder-access-interop.mjs.
// Messages are passed directly between the two processes, so mistlib and browsers are not covered.
//
// Last recorded run, 2026-12-28, Node.js 22.22.1: 4 passed, exit code 0
//   tc-vrm-viewer c4f3c3f3070346c7adf4e8a414b499a4533d75d9 (src tree 25302500320b7e513b6594acc408acdeb49ae576)
//   tc-storage    1057d9cabaf6c98e599655ebb89f3157afe97d0e
// `npm ci`, `npm run build` and `npm run test` (137 passed) also exited with 0. This file was added
// after that commit without changing src: `git rev-parse <commit>:src` shows whether src is the same.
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
const [version, cid] = process.argv.slice(1)
const owner = new Peer(await newPeerData({ [folderId]: folderKey }), version, { ownsFolder: true, cid })
owner.transmit = (envelope) => console.log(JSON.stringify(envelope))
console.log(JSON.stringify({ did: owner.did }))
for await (const line of createInterface({ input: process.stdin })) {
  await owner.receive(JSON.parse(line))
  if (owner.requests.length) await owner.approve()
  console.log(JSON.stringify({ handled: true }))
}`

async function connect(t: TestContext, version: 'current' | 'p256') {
  const child = spawn(process.execPath, ['--input-type=module', '-e', ownerProgram, version, cid], { stdio: ['pipe', 'pipe', 'inherit'] })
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
