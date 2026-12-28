// Checks the folder key handover against a real tc-storage, new and P-256-only:
//   node scripts/folder-access-interop.mjs <tc-storage checkout>
// Both checkouts need `npm ci` first. Prints the commits, commands and exit codes, and exits with 1
// if a step fails.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

if (!process.argv[2]) {
  console.error('Usage: node scripts/folder-access-interop.mjs <tc-storage checkout>')
  process.exit(2)
}
const viewer = fileURLToPath(new URL('..', import.meta.url))
const storage = resolve(process.argv[2])

for (const [name, cwd] of [['tc-vrm-viewer', viewer], ['tc-storage', storage]]) {
  const git = (...args) => {
    const { status, stdout } = spawnSync('git', args, { cwd, encoding: 'utf8' })
    if (status !== 0) throw new Error(`git ${args[0]} failed in the ${name} checkout`)
    return stdout.trim()
  }
  console.log(`${name}: ${git('rev-parse', 'HEAD')}${git('status', '--porcelain') ? ' (with local changes)' : ''}`)
}

const steps = [
  ['tc-storage', storage, ['npx', 'tsc', '-p', 'tsconfig.test.json']],
  ['tc-vrm-viewer', viewer, ['npx', 'tsc', '-p', 'tsconfig.test.json']],
  ['tc-vrm-viewer', viewer, ['node', '--test', '--test-reporter=tap', 'dist-test/tests/folderAccessInterop.js']],
]
const env = { ...process.env, TC_STORAGE_HARNESS: pathToFileURL(resolve(storage, 'dist-test/tests/accessPeerHarness.js')).href }
for (const [name, cwd, [command, ...args]] of steps) {
  console.log(`\n[${name}] $ ${[command, ...args].join(' ')}`)
  const { status } = spawnSync(command, args, { cwd, env, stdio: 'inherit' })
  console.log(`exit code: ${status}`)
  if (status !== 0) process.exit(1)
}
