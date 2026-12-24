import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { addContentSecurityPolicy } from '../scripts/contentSecurityPolicy.js'

test('the built page allows only its own scripts, WebAssembly and workers', () => {
  const source = readFileSync('index.html', 'utf8')
  const html = addContentSecurityPolicy(source)
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)" \/>/.exec(html)
  assert.ok(policy)
  assert.ok(policy.index < html.indexOf('<script'), 'the policy must precede every script')

  const inline = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(inline.length, 1)
  const hash = createHash('sha256').update(inline[0][1]).digest('base64')
  assert.deepEqual(policy[1].split('; '), [
    `script-src 'self' 'wasm-unsafe-eval' 'sha256-${hash}'`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
  ])
})
