import assert from 'node:assert/strict'
import test from 'node:test'
import { canDistribute, canSelfUse, evaluateModelUsage } from '../src/avatarUsage.js'
import { readVrmMeta, readVrmMetaFromDataUrl } from '../src/storage/vrmMeta.js'
import { glb, record, vrm0, vrm1 } from './vrmFixtures.js'

const meta1 = (overrides: Record<string, unknown> = {}) => readVrmMeta(vrm1(overrides))
const meta0 = (overrides: Record<string, unknown> = {}) => readVrmMeta(vrm0(overrides))

test('reads license metadata from embedded VRM 0.x and 1.0 metadata', () => {
  const bytes = vrm1({
    name: 'Read me',
    otherLicenseUrl: 'https://example.com/terms',
    allowExcessivelyViolentUsage: true,
    allowExcessivelySexualUsage: false,
  })
  const meta = readVrmMetaFromDataUrl(record('a', bytes).dataUrl!)
  assert.equal(meta?.title, 'Read me')
  assert.deepEqual(meta?.additionalTermsUrls, ['https://example.com/terms'])
  assert.equal(meta?.violent, true)
  assert.equal(meta?.sexual, false)
  assert.equal(meta0({ violentUssageName: 'Disallow' })?.violent, false)
  assert.equal(meta0({ sexualUssageName: 'Allow' })?.sexual, true)
  assert.equal(readVrmMeta(new Uint8Array([1, 2, 3])), null)
  assert.equal(readVrmMetaFromDataUrl('data:model/gltf-binary;base64,AAAA'), null)
  assert.equal(readVrmMetaFromDataUrl('not a data url'), null)
  assert.equal(readVrmMeta(glb({ extensions: { VRMC_vrm: { specVersion: '2.0', meta: { allowRedistribution: true } } } })), null)
})

test('missing or unknown conditions are never treated as permission', () => {
  const unknown = evaluateModelUsage({})
  assert.equal(unknown.hasMeta, false)
  assert.equal(unknown.mode, 'blocked')

  const missing = evaluateModelUsage({ meta: meta1({ avatarPermission: undefined, allowRedistribution: undefined, commercialUsage: undefined, modification: undefined, creditNotation: undefined }) })
  assert.deepEqual([missing.selfUse.verdict, missing.distribute.verdict, missing.commercial.verdict, missing.modify.verdict, missing.credit], ['unknown', 'unknown', 'unknown', 'unknown', 'unknown'])
  assert.equal(canSelfUse(missing) || canDistribute(missing), false)
})

test('a VRM 1.0 model permitting self use and redistribution can be shared', () => {
  const usage = evaluateModelUsage({ meta: meta1() })
  assert.equal(usage.mode, 'share')
  assert.equal(usage.commercial.verdict, 'allow')
  assert.equal(usage.modify.verdict, 'allow')
  assert.equal(usage.credit, 'unnecessary')
  assert.equal(evaluateModelUsage({ meta: meta1({ allowRedistribution: false }) }).mode, 'local-only')
})

test('distribution needs permission for self use and an explicit VRM redistribution grant', () => {
  const terms = { overrides: { distribute: 'allowed', selfUse: 'allowed' } } as const
  for (const meta of [null, meta1({ allowRedistribution: undefined }), meta1({ allowRedistribution: false }), meta0({ licenseName: 'CC0' })]) {
    assert.equal(evaluateModelUsage({ meta, terms }).mode, 'local-only')
  }
  assert.equal(evaluateModelUsage({ meta: meta1({ avatarPermission: 'onlyAuthor' }), terms }).mode, 'blocked')
  assert.equal(evaluateModelUsage({ meta: meta1(), terms: { overrides: { selfUse: 'denied' } } }).mode, 'blocked')
})

test('VRM 0.x cannot be redistributed and exposes legacy terms', () => {
  const usage = evaluateModelUsage({ meta: meta0({ licenseName: 'CC_BY', commercialUssageName: 'Disallow' }) })
  assert.equal(usage.distribute.verdict, 'deny')
  assert.equal(usage.distributionReason, 'vrm0')
  assert.equal(usage.commercial.verdict, 'deny')
  assert.equal(usage.modify.verdict, 'unknown')
  assert.equal(usage.credit, 'required')
})

test('author-only and separately licensed models require evidence of permission for self use', () => {
  const authorOnly = meta1({ avatarPermission: 'onlyAuthor' })
  assert.equal(evaluateModelUsage({ meta: authorOnly, source: { kind: 'own' } }).selfUse.verdict, 'allow')
  assert.equal(evaluateModelUsage({ meta: authorOnly }).selfUse.verdict, 'deny')
  const licensed = meta1({ avatarPermission: 'onlySeparatelyLicensedPerson' })
  assert.equal(evaluateModelUsage({ meta: licensed, source: { kind: 'purchased' } }).selfUse.verdict, 'unknown')
  assert.equal(evaluateModelUsage({ meta: licensed, source: { kind: 'distributed' } }).selfUse.verdict, 'unknown')
  assert.equal(evaluateModelUsage({ meta: licensed, terms: { overrides: { selfUse: 'allowed' } } }).selfUse.verdict, 'allow')
})

test('conflicting terms always resolve to the stricter verdict', () => {
  const denied = evaluateModelUsage({ meta: meta1(), terms: { overrides: { distribute: 'denied', selfUse: 'denied', commercial: 'denied', modify: 'denied' } } })
  for (const axis of [denied.distribute, denied.selfUse, denied.commercial, denied.modify]) {
    assert.equal(axis.verdict, 'deny')
    assert.equal(axis.conflict, true)
  }
  const stillDenied = evaluateModelUsage({ meta: meta1({ allowRedistribution: false }), terms: { overrides: { distribute: 'allowed' } } })
  assert.equal(stillDenied.distribute.verdict, 'deny')
  assert.equal(stillDenied.distribute.conflict, true)
})

test('additional terms require confirmation before sharing even if the URL is unreadable', () => {
  for (const otherLicenseUrl of ['https://example.com/terms', 'javascript:alert(1)']) {
    const meta = meta1({ otherLicenseUrl })
    assert.equal(evaluateModelUsage({ meta }).distributionReason, 'additional-terms')
    assert.equal(evaluateModelUsage({ meta }).mode, 'local-only')
    assert.equal(evaluateModelUsage({ meta, terms: { overrides: { distribute: 'allowed' } } }).mode, 'share')
  }
})

test('the required credit can be derived from metadata or supplied explicitly', () => {
  const withNames = evaluateModelUsage({ meta: meta1({ creditNotation: 'required', copyrightInformation: '© 2026 Owner' }) })
  assert.equal(withNames.creditText, 'Author · © 2026 Owner')
  assert.equal(withNames.mode, 'share')
  const meta = meta1({ creditNotation: 'required', authors: [] })
  assert.equal(evaluateModelUsage({ meta }).distributionReason, 'missing-credit')
  assert.equal(evaluateModelUsage({ meta }).mode, 'local-only')
  assert.equal(evaluateModelUsage({ meta, credit: '© 2026 Owner' }).mode, 'share')
})
