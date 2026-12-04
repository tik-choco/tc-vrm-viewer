import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'
import { h, type VNode } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { firstUseCopy } from '../src/firstUseCopy.js'

register('../../tests/ignoreCss.mjs', import.meta.url)

const { ExpressionPanel } = await import('../src/components/ExpressionPanel.js')

const props = {
  hasModel: true,
  expressionNames: ['happy', 'relaxed', 'blink', 'custom'],
  weights: {},
  onChange: () => {},
  autoBlink: true,
  onToggleAutoBlink: () => {},
}

function buttonLabels(html: string): string[] {
  return Array.from(html.matchAll(/<button[^>]*>([^<]*)<\/button>/g), (match) => match[1])
}

test('only supported emotion presets appear, with localized button labels', () => {
  for (const [locale, labels] of [
    ['en', ['Happy', 'Relaxed', 'Reset expressions']],
    ['ja', ['喜び', 'リラックス', '表情をリセット']],
    ['zh-Hans', ['开心', '放松', '重置表情']],
  ] as const) {
    const html = renderToString(h(ExpressionPanel, { ...props, copy: firstUseCopy[locale] }))
    assert.deepEqual(buttonLabels(html), labels)
  }

  const html = renderToString(h(ExpressionPanel, { ...props, expressionNames: ['blink', 'custom'] }))
  assert.deepEqual(buttonLabels(html), ['Reset expressions'])
})

test('each preset sets its expression to full weight and clears all other expressions', () => {
  const presets = ['happy', 'angry', 'sad', 'relaxed', 'surprised']
  const expressionNames = [...presets, 'custom']
  const weights = Object.fromEntries(expressionNames.map((name) => [name, 0.5]))
  const panel = ExpressionPanel({
    ...props,
    expressionNames,
    weights,
    onChange: (name, weight) => { weights[name] = weight },
  }) as VNode<{ children: [VNode<{ children: VNode<{ onClick: () => void }>[] }>] }>

  const [presetRow] = panel.props.children
  const buttons = presetRow.props.children
  assert.equal(buttons.length, presets.length)
  for (const [index, preset] of presets.entries()) {
    buttons[index].props.onClick()
    assert.deepEqual(weights, Object.fromEntries(expressionNames.map((name) => [name, name === preset ? 1 : 0])))
  }
})
