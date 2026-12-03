import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8')

function colorToken(block: string, name: string): number[] {
  const hex = block.match(new RegExp(`--${name}: (#[0-9a-f]{6});`, 'i'))?.[1]
  assert.ok(hex, `Missing hex color for --${name}`)
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16))
}

function luminance(rgb: number[]): number {
  const weights = [0.2126, 0.7152, 0.0722]
  return rgb.reduce((sum, value, index) => {
    const srgb = value / 255
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
    return sum + linear * weights[index]
  }, 0)
}

function assertContrast(foreground: number[], background: number[], pair: string) {
  const text = luminance(foreground)
  const surface = luminance(background)
  const ratio = (Math.max(text, surface) + 0.05) / (Math.min(text, surface) + 0.05)
  assert.ok(ratio >= 4.5, `${pair} has ${ratio.toFixed(2)}:1 contrast (requires 4.5:1)`)
}

const themes = [
  ['light', /:root\s*\{([^}]+)\}/],
  ['dark', /:root\[data-theme='dark'\]\s*\{([^}]+)\}/],
  ['system dark', /:root:not\(\[data-theme\]\)\s*\{([^}]+)\}/],
] as const

for (const [theme, selector] of themes) {
  test(`Secondary and accent text meet 4.5:1 contrast in ${theme} mode`, () => {
    const block = css.match(selector)?.[1]
    assert.ok(block, `Missing ${theme} palette`)
    const subtle = colorToken(block, 'text-subtle')
    for (const name of ['bg', 'bg-accent', 'surface', 'surface-2', 'surface-3', 'elevated']) {
      assertContrast(subtle, colorToken(block, name), `--text-subtle on --${name}`)
    }

    const primary = colorToken(block, 'primary')
    const surface = colorToken(block, 'surface')
    assertContrast(primary, surface, '--primary on --surface')
    for (const name of ['primary-soft', 'primary-soft-strong']) {
      const tint = block.match(new RegExp(`--${name}: rgba\\(([^)]+)\\);`))?.[1]
      assert.ok(tint, `Missing RGBA color for --${name}`)
      const [red, green, blue, alpha] = tint.split(',').map(Number)
      const background = [red, green, blue].map((value, index) => (
        value * alpha + surface[index] * (1 - alpha)
      ))
      assertContrast(primary, background, `--primary on --${name} over --surface`)
    }
  })
}
