// Runs the real import panel against an owner the test controls.
import assert from 'node:assert/strict'
import { createCipheriv, createECDH, createHash, hkdfSync, randomBytes } from 'node:crypto'
import { register } from 'node:module'
import type { TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'
import { h, isValidElement, render, toChildArray, type ComponentChildren, type VNode } from 'preact'
import { act } from 'preact/test-utils'
import { renderToString } from 'preact-render-to-string'
import { createDidIdentity, signStringWithDidIdentity } from '@tik-choco/mistseed/identity/core'
import v1Fixture from './fixtures/folderShareV1.json' with { type: 'json' }
import type { MistModule, ShareEnvelope } from '../src/p2p/p2pTypes.js'
import { ensureSharedDidIdentity } from '../src/profile/didIdentity.js'
import { folderKeyHash } from '../src/storage/folderKeyProof.js'

register('../../tests/ignoreCss.mjs', import.meta.url)
const mocksUrl = new URL('../../tests/modelLibraryMocks.mjs', import.meta.url)
register(mocksUrl)
const mocks = await import(mocksUrl.href)
const { TcStorageImportPanel } = await import('../src/components/TcStorageImportPanel.js')

// The stored folder of the v1 fixture, encrypted with this dummy key.
export const folderKey = 'dummy-folder-key'
// The room and folder ids are the ones tc-storage's test peer uses (folderAccessInterop.ts).
export const folderId = 'folder-shared'
export const roomId = 'tc-storage-main'
export const cid = v1Fixture.grant.cid
mocks.storedBlocks.set(cid, new TextEncoder().encode(JSON.stringify(v1Fixture.encryptedFolder)))

export const suite = 'tc-storage/folder-access/p256-mlkem768-hkdfsha256-aes256gcm'
export const peerKey = (did: string) => `tc-storage-hybrid-access-peer-v1:${did}`
export type Identity = Awaited<ReturnType<typeof createDidIdentity>>
export type Grant = Partial<ShareEnvelope>

// --- The owner, written from the specification without the viewer's code ----------------------------

export function parts(...values: Array<string | Uint8Array>): Buffer {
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

export function p256Grant(request: ShareEnvelope): Grant {
  const own = createECDH('prime256v1')
  own.generateKeys()
  return {
    type: 'folder-access-grant',
    accessGrantPublicKey: own.getPublicKey('base64url'),
    ...seal(own.computeSecret(Buffer.from(request.accessPublicKey!, 'base64url'))),
  }
}

export function hybridGrant(request: ShareEnvelope, approverDid: string): Grant {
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

export async function signAs(identity: Identity, envelope: object): Promise<ShareEnvelope> {
  const unsigned = { ...envelope, from: identity.did }
  const fields = Object.keys(unsigned).sort(new Intl.Collator('en').compare)
  return { ...unsigned, signature: await signStringWithDidIdentity(identity, JSON.stringify(unsigned, fields)) } as ShareEnvelope
}

// --- The viewer: the real import panel over a wire the test controls --------------------------------

export const storage = new Map<string, string>()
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

export async function waitFor(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    if (condition()) return
    await act(() => delay(5))
  }
  assert.fail(`timed out: ${what}`)
}

/** Lets everything in flight finish, for asserting that something did not happen. */
export const settle = () => act(() => delay(60))

export async function openRequest(t: TestContext, options: { mode?: 'owner' | 'shared'; owner?: Identity; ownerDid?: string } = {}) {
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
  const share = { ...v1Fixture.share, folderId, roomId, accessGrantMode: options.mode ?? 'owner', folderKeyHash: folderKeyHash(folderId, folderKey), ownerNodeId: options.ownerDid ?? owner.did }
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
    /** Delivers a message that is already signed. */
    deliver: (envelope: ShareEnvelope) => act(() => { mocks.deliver(envelope) }),
    /** Signs and delivers an answer like the owner, or like `from`. */
    answer: async (grant: Grant, from = owner, change: Grant = {}) => {
      const signed = await signAs(from, { roomId, folderId, sentAt: '2026-01-01T00:00:00.000Z', clock: 1, requestId: sent[0]!.requestId, targetNodeId: did, cid, ...grant })
      await act(() => { mocks.deliver({ ...signed, ...change }) })
    },
  }
}
