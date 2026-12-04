import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ensureMistRuntime, joinRoomReceiveOnly } from '../src/p2p/p2pMist.js'
import type { MistModule, ShareEnvelope } from '../src/p2p/p2pTypes.js'

/** Mirrors mistlib: one global event callback, a set of joined rooms. */
function createFakeMist() {
  const rooms = new Set<string>()
  let callback: ((...events: unknown[]) => void) | undefined
  const mist = {
    init_with_config: () => true,
    register_event_callback: (fn: (...events: unknown[]) => void) => { callback = fn },
    join_room: (roomId: string) => { rooms.add(roomId) },
    leave_room: (roomId?: string | null) => {
      if (roomId == null) rooms.clear()
      else rooms.delete(roomId)
    },
    leave_all_rooms: () => rooms.clear(),
  } as unknown as MistModule
  const deliver = (envelope: Partial<ShareEnvelope>) =>
    callback?.(JSON.stringify({ from: 'peer', sentAt: '2026-12-04T00:00:00Z', clock: 0, ...envelope }))
  return { mist, rooms, deliver }
}

test('a share-link request room does not replace or leave the live room', () => {
  const { mist, rooms, deliver } = createFakeMist()
  const live: string[] = []
  const share: string[] = []

  const leaveLive = joinRoomReceiveOnly(mist, 'test-node', 'live-room', (envelope) => live.push(envelope.type))
  const leaveShare = joinRoomReceiveOnly(mist, 'test-node', 'share-room', (envelope) => share.push(envelope.type))

  deliver({ type: 'file-share', roomId: 'live-room' })
  deliver({ type: 'folder-access-grant', roomId: 'share-room' })
  assert.deepEqual(live, ['file-share'])
  assert.deepEqual(share, ['folder-access-grant'])

  leaveShare()
  leaveShare()
  assert.deepEqual([...rooms], ['live-room'])

  deliver({ type: 'file-share', roomId: 'share-room' })
  deliver({ type: 'file-share', roomId: 'live-room' })
  assert.deepEqual(live, ['file-share', 'file-share'])
  assert.deepEqual(share, ['folder-access-grant'])

  leaveLive()
  assert.equal(rooms.size, 0)
})

test('leaving a share request on the same room id keeps the live room joined', () => {
  const { mist, rooms } = createFakeMist()
  const leaveLive = joinRoomReceiveOnly(mist, 'same-room-test-node', 'same-room', () => {})
  const leaveShare = joinRoomReceiveOnly(mist, 'same-room-test-node', 'same-room', () => {})
  leaveShare()
  assert.ok(rooms.has('same-room'))
  leaveLive()
  assert.equal(rooms.size, 0)
})

test('ensureMistRuntime uses local-first Nostr signaling', ({ mock }) => {
  const initWithConfig = mock.fn((_nodeId: string, _config: string) => true)

  ensureMistRuntime({ init_with_config: initWithConfig }, 'signaling-test-node')

  assert.equal(initWithConfig.mock.callCount(), 1)
  const [, config] = initWithConfig.mock.calls[0].arguments
  assert.equal(JSON.parse(config).signaling.mode, 'nostr_auto')
})
