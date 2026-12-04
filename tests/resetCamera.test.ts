import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'
import { h, type VNode } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { firstUseCopy } from '../src/firstUseCopy.js'

register('../../tests/ignoreCss.mjs', import.meta.url)

const { ResetCameraButton } = await import('../src/components/ResetCameraButton.js')

test('the reset camera button is hidden until a model is loaded', () => {
  const html = renderToString(h(ResetCameraButton, { copy: firstUseCopy.en, hasModel: false, onReset: () => {} }))
  assert.equal(html, '')
})

test('the reset camera button appears with a localized label once a model is loaded', () => {
  for (const [locale, label] of [['en', 'Reset camera'], ['ja', 'カメラをリセット'], ['zh-Hans', '重置视角']] as const) {
    const html = renderToString(h(ResetCameraButton, { copy: firstUseCopy[locale], hasModel: true, onReset: () => {} }))
    assert.ok(html.includes(`aria-label="${label}"`), `${locale}: ${html}`)
    assert.match(html, /<button[^>]*type="button"/)
  }
})

test('clicking the reset camera button re-frames the view', () => {
  let calls = 0
  const button = ResetCameraButton({ copy: firstUseCopy.en, hasModel: true, onReset: () => { calls += 1 } }) as VNode<{ onClick: () => void }>
  button.props.onClick()
  assert.equal(calls, 1)
})
