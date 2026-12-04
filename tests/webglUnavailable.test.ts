import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'
import { h } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { firstUseCopy } from '../src/firstUseCopy.js'
import { isWebGLAvailable } from '../src/viewer/webglSupport.js'

register('../../tests/ignoreCss.mjs', import.meta.url)

const { WebGLUnavailableNotice } = await import('../src/components/WebGLUnavailableNotice.js')

test('WebGL is reported unavailable when getContext returns nothing', () => {
  const requested: string[] = []
  const available = isWebGLAvailable(() => ({ getContext: (id) => { requested.push(id); return null } }))
  assert.equal(available, false)
  assert.deepEqual(requested, ['webgl2', 'webgl'])
})

test('WebGL is reported unavailable when getContext throws', () => {
  assert.equal(isWebGLAvailable(() => ({ getContext: () => { throw new Error('blocked') } })), false)
})

test('WebGL is reported available when a WebGL1 context can be created', () => {
  assert.equal(isWebGLAvailable(() => ({ getContext: (id) => (id === 'webgl' ? {} : null) })), true)
})

test('a failing WebGL check renders a localized notice with guidance', () => {
  const expected = [
    ['en', '3D view unavailable', 'hardware acceleration'],
    ['ja', '3D表示を利用できません', 'ハードウェアアクセラレーション'],
    ['zh-Hans', '无法使用 3D 视图', '硬件加速'],
  ] as const
  assert.equal(isWebGLAvailable(() => ({ getContext: () => null })), false)
  for (const [locale, title, guidance] of expected) {
    const html = renderToString(h(WebGLUnavailableNotice, { copy: firstUseCopy[locale] }))
    assert.match(html, /role="alert"/, locale)
    assert.ok(html.includes(title), `${locale}: ${html}`)
    assert.ok(html.includes(guidance), `${locale}: ${html}`)
  }
})
