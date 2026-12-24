import { createHash } from 'node:crypto'

const CHARSET_TAG = '<meta charset="UTF-8" />'

/**
 * Adds the policy ahead of every script. Inline scripts written in index.html
 * are allowed by hash, so scripts injected at runtime stay blocked.
 */
export function addContentSecurityPolicy(html: string): string {
  if (!html.includes(CHARSET_TAG)) throw new Error('index.html must declare its charset before the Content Security Policy.')
  const inlineHashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
    ([, source]) => `'sha256-${createHash('sha256').update(source.replace(/\r\n?/g, '\n')).digest('base64')}'`,
  )
  const policy = [
    // mistlib is WebAssembly and hashes storage blocks in a worker created from a blob: URL.
    ["script-src 'self' 'wasm-unsafe-eval'", ...inlineHashes].join(' '),
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; ')
  return html.replace(CHARSET_TAG, `${CHARSET_TAG}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
}
