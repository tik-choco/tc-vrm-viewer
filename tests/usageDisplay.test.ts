import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'
import { h } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { evaluateModelUsage } from '../src/avatarUsage.js'
import { firstUseCopy, type Language } from '../src/firstUseCopy.js'
import { substituteStatus } from '../src/share/modelSharing.js'
import { readVrmMeta } from '../src/storage/vrmMeta.js'
import { record, vrm1 } from './vrmFixtures.js'

register('../../tests/ignoreCss.mjs', import.meta.url)
const { ModelLibrary } = await import('../src/components/ModelLibrary.js')
const { MetaPanel } = await import('../src/components/MetaPanel.js')
const { ModelDetailsForm, buildDetailsPatch } = await import('../src/components/ModelDetailsForm.js')

const noop = () => {}
const languages = ['en', 'ja', 'zh-Hans'] as const satisfies readonly Language[]

const sharable = record('open', vrm1({ name: 'Open model' }), { name: 'Open model.vrm' })
const locked = record('locked', vrm1({ allowRedistribution: false }), { name: 'Locked model.vrm' })
const withSubstitute = record('withsub', vrm1({ allowRedistribution: false }), { name: 'Has substitute.vrm', fallbackModelChecksum: sharable.checksum })

test('every language has the terms-of-use and details copy', () => {
  const english = Object.keys(firstUseCopy.en).filter((key) => /^(usage|credit|avatarPermission|substitute|details|source|terms|urlInvalid)/.test(key))
  assert.ok(english.length > 40)
  for (const language of languages) {
    for (const key of english) {
      const value = (firstUseCopy[language] as Record<string, unknown>)[key]
      assert.ok(typeof value === 'string' && value.length > 0, `${language} is missing ${key}`)
    }
  }
  assert.match(firstUseCopy.ja.usageDistribute, /配布/)
  assert.match(firstUseCopy['zh-Hans'].usageDistribute, /分发/)
})

test('the library list shows use and distribution, and flags a missing substitute', () => {
  for (const language of languages) {
    const copy = firstUseCopy[language]
    const html = renderToString(h(ModelLibrary, { copy, models: [sharable, locked, withSubstitute], onSelect: noop, onRemove: noop, onEdit: noop, onSaveDetails: async () => {} }))
    assert.ok(html.includes(`${copy.usageSelfUse}: ${copy.usageAllow}`), `${language}: self use`)
    assert.ok(html.includes(`${copy.usageDistribute}: ${copy.usageAllow}`), `${language}: distribute allowed`)
    assert.ok(html.includes(`${copy.usageDistribute}: ${copy.usageDeny}`), `${language}: distribute denied`)
    assert.ok(html.includes(copy.substituteUnset), `${language}: substitute unset`)
    assert.ok(html.includes(`${copy.substituteLabel}: Open model.vrm`), `${language}: substitute chosen`)
  }
})

test('the metadata panel shows the terms, and unknown is spelled out as not allowed', () => {
  const meta = readVrmMeta(vrm1({ allowRedistribution: false, creditNotation: 'required' }))
  const usage = evaluateModelUsage({ meta, terms: { overrides: { selfUse: 'denied' } } })
  for (const language of languages) {
    const copy = firstUseCopy[language]
    const html = renderToString(h(MetaPanel, {
      copy, meta: { name: 'Locked', authors: [] }, usage, vrmMeta: meta, model: locked, substitute: substituteStatus(locked, [locked, sharable]), onEditDetails: noop,
    }))
    for (const text of [copy.usageHeading, copy.usageSelfUse, copy.usageDistribute, copy.usageCommercial, copy.usageModify, copy.creditRequired, copy.usageDeny, copy.substituteUnset, copy.avatarPermissionEveryone]) {
      assert.ok(html.includes(text), `${language}: ${text}`)
    }
    assert.ok(html.includes(copy.usageConflict), `${language}: conflict note`)
  }
  const unknown = renderToString(h(MetaPanel, { meta: { authors: [] }, usage: evaluateModelUsage({}) }))
  assert.ok(unknown.includes(firstUseCopy.en.usageUnknown))
  assert.ok(unknown.includes(firstUseCopy.en.usageNoMeta))
  assert.doesNotMatch(unknown, /usage-chip--allow/)
})

test('links from notes are only clickable when they are http(s)', () => {
  const bad = { ...locked, source: { kind: 'purchased' as const, productUrl: 'javascript:alert(1)' }, terms: { url: 'https://example.com/terms' } }
  const html = renderToString(h(MetaPanel, { meta: { authors: [] }, usage: evaluateModelUsage({}), model: bad }))
  assert.doesNotMatch(html, /javascript:/)
  assert.match(html, /href="https:\/\/example\.com\/terms"/)
})

test('the details form offers only distributable models as substitutes', () => {
  const html = renderToString(h(ModelDetailsForm, { model: locked, library: [sharable, locked, withSubstitute], onSave: async () => {}, onCancel: noop }))
  assert.ok(html.includes(firstUseCopy.en.substituteLabel))
  assert.ok(html.includes(`<option value="${sharable.checksum}">Open model.vrm</option>`))
  assert.equal(html.includes(`value="${withSubstitute.checksum}"`), false)
  assert.equal(html.includes(`value="${locked.checksum}"`), false)
  const distributable = renderToString(h(ModelDetailsForm, { model: sharable, library: [sharable, locked], onSave: async () => {}, onCancel: noop }))
  assert.equal(distributable.includes(firstUseCopy.en.substituteLabel), false)
})

test('the details form turns its fields into optional record fields and drops empty ones', () => {
  const empty = { sourceKind: 'unknown' as const, shopName: ' ', productUrl: '', acquiredAt: '', termsUrl: '', termsNote: '', overrides: {}, credit: '  ', fallbackModelChecksum: '' }
  assert.deepEqual(buildDetailsPatch(empty), { source: undefined, terms: undefined, credit: undefined, fallbackModelChecksum: undefined })
  assert.deepEqual(
    buildDetailsPatch({ ...empty, sourceKind: 'purchased', shopName: ' Shop ', termsNote: 'no resale', overrides: { distribute: 'denied', commercial: undefined }, credit: 'By Author', fallbackModelChecksum: sharable.checksum }),
    { source: { kind: 'purchased', shopName: 'Shop' }, terms: { overrides: { distribute: 'denied' }, note: 'no resale' }, credit: 'By Author', fallbackModelChecksum: sharable.checksum },
  )
})
