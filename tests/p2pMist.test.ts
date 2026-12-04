import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ensureMistRuntime } from '../src/p2p/p2pMist.js'

test('ensureMistRuntime uses local-first Nostr signaling', ({ mock }) => {
  const initWithConfig = mock.fn((_nodeId: string, _config: string) => true)

  ensureMistRuntime({ init_with_config: initWithConfig }, 'test-node')

  assert.equal(initWithConfig.mock.callCount(), 1)
  const [, config] = initWithConfig.mock.calls[0].arguments
  assert.equal(JSON.parse(config).signaling.mode, 'nostr_auto')
})
