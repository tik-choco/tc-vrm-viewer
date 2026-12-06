import assert from 'node:assert/strict'
import test, { after, mock } from 'node:test'
import { loadModelFromBytes, vrmMetaSummary } from '../src/viewer/vrmLoader.js'
import { createSampleAnimation, loadVrmAnimationFromBytes, playVrmAnimation } from '../src/viewer/vrmAnimation.js'
import { loadableVrm0, loadableVrm1, loadableVrma } from './loadableFixtures.js'

const fetch = mock.method(globalThis, 'fetch', () => {
  throw new Error('Unexpected fetch while loading a local VRM or VRMA file')
})
after(() => {
  fetch.mock.restore()
  assert.equal(fetch.mock.callCount(), 0)
})

async function loadVrm(bytes: Uint8Array) {
  const model = await loadModelFromBytes(bytes)
  assert.ok(model.kind === 'vrm', 'the file loads as VRM rather than generic glTF')
  return model.vrm
}

test('a minimal VRM 1.0 model loads as a VRM with its humanoid and metadata', async () => {
  const vrm = await loadVrm(loadableVrm1())
  assert.equal(vrm.meta.metaVersion, '1')
  assert.deepEqual(vrmMetaSummary(vrm), {
    name: 'Test model 1.0',
    authors: ['Test'],
    licenseUrl: 'https://vrm.dev/licenses/1.0/',
    licenseName: undefined,
  })
  for (const bone of ['hips', 'head', 'leftHand', 'rightFoot'] as const) {
    assert.ok(vrm.humanoid.getNormalizedBoneNode(bone), `${bone} is mapped`)
  }
  assert.equal(vrm.scene.rotation.y, 0, 'VRM 1.0 already faces the camera')
})

test('a minimal VRM 0.x model loads as a VRM, turned to face the camera', async () => {
  const vrm = await loadVrm(loadableVrm0())
  assert.equal(vrm.meta.metaVersion, '0')
  assert.deepEqual(vrmMetaSummary(vrm), {
    name: 'Test model 0.x',
    authors: ['Test'],
    licenseUrl: undefined,
    licenseName: 'Redistribution_Prohibited',
  })
  for (const bone of ['hips', 'head', 'leftHand', 'rightFoot'] as const) {
    assert.ok(vrm.humanoid.getNormalizedBoneNode(bone), `${bone} is mapped`)
  }
  assert.ok(Math.abs(Math.abs(vrm.scene.rotation.y) - Math.PI) < 1e-6, 'VRM 0.x is flipped by 180 degrees')
})

test('a minimal .vrma loads, applies to a VRM 1.0 and a VRM 0.x model, and moves the bones', async () => {
  const animation = await loadVrmAnimationFromBytes(loadableVrma())
  assert.equal(animation.duration, 1)
  assert.deepEqual([...animation.humanoidTracks.rotation.keys()], ['spine'])
  assert.deepEqual([...animation.humanoidTracks.translation.keys()], ['hips'])

  for (const bytes of [loadableVrm1(), loadableVrm0()]) {
    const vrm = await loadVrm(bytes)
    const spine = vrm.humanoid.getNormalizedBoneNode('spine')
    const hips = vrm.humanoid.getNormalizedBoneNode('hips')
    assert.ok(spine && hips)
    assert.equal(spine.quaternion.z, 0)
    const initialHeight = hips.position.y

    const handle = playVrmAnimation(vrm, animation)
    const clip = handle.action.getClip()
    assert.equal(clip.duration, 1)
    assert.deepEqual(clip.tracks.map((track) => track.name).sort(), [
      `${hips.name}.position`,
      `${spine.name}.quaternion`,
    ].sort())

    handle.mixer.update(0.5)
    assert.ok(Math.abs(Math.abs(spine.quaternion.z) - Math.sin(0.125)) < 1e-4, 'the spine reaches the midpoint rotation')
    assert.ok(Math.abs(hips.position.y - initialHeight - 0.05) < 1e-4, 'the hips reach the midpoint height')
    handle.mixer.stopAllAction()
  }
})

test('the built-in sample animation applies to a model', async () => {
  const vrm = await loadVrm(loadableVrm1())
  const spine = vrm.humanoid.getNormalizedBoneNode('spine')
  assert.ok(spine)
  const handle = playVrmAnimation(vrm, createSampleAnimation())
  assert.equal(handle.action.getClip().duration, 3)
  handle.mixer.update(0.75)
  assert.ok(Math.abs(spine.quaternion.z) > 0.1)
  handle.mixer.stopAllAction()
})

test('a file without a VRM animation is rejected with a message', async () => {
  await assert.rejects(loadVrmAnimationFromBytes(loadableVrm1()), /No VRM animation found/)
})
