import assert from 'node:assert/strict'
import test from 'node:test'
import { getModelFileRoute } from '../src/modelFileRoute.js'

test('avatar extensions are routed before the file is read', () => {
  for (const extension of ['pmx', 'fbx', 'vroid', 'PMX']) {
    assert.equal(getModelFileRoute(`avatar.${extension}`), 'unsupportedFormat')
  }
  assert.equal(getModelFileRoute('avatar.fbx.vrm'), 'model')
  assert.equal(getModelFileRoute('avatar.vrm'), 'model')
  assert.equal(getModelFileRoute('avatar.glb'), 'model')
  assert.equal(getModelFileRoute('bundle.JSON'), 'bundle')
})

test('VRMA files are routed to the animation loader', () => {
  assert.equal(getModelFileRoute('x.vrma'), 'animation')
  assert.equal(getModelFileRoute('x.VRMA'), 'animation')
})
