import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldAutoLoadSample } from '../src/shouldAutoLoadSample.js'

test('sample links opt in through the query or fragment', () => {
  for (const suffix of ['?sample', '#sample', '?lang=ja&sample#details', '?sample=']) {
    assert.equal(shouldAutoLoadSample(new URL(suffix, 'https://example.test')), true, suffix)
  }
})

test('ordinary links and similar names do not opt in', () => {
  for (const suffix of ['/', '?mode=sample', '?samples', '#samples']) {
    assert.equal(shouldAutoLoadSample(new URL(suffix, 'https://example.test')), false, suffix)
  }
})
