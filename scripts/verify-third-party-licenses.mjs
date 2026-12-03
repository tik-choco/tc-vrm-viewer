import { readFileSync } from 'node:fs'
const manifest = new URL('../node_modules/three/package.json', import.meta.url)
const { version } = JSON.parse(readFileSync(manifest, 'utf8'))
const license = readFileSync(new URL('LICENSE', manifest), 'utf8').trim()
const notices = readFileSync(new URL('../dist/third-party-licenses.txt', import.meta.url), 'utf8')

if (
  !/^Copyright .+ three\.js authors$/m.test(license) ||
  !license.includes('Permission is hereby granted, free of charge,') ||
  !notices.split(/\n(?=## )/).some((section) => section.trim() === `## three - ${version} (MIT)\n\n${license}`)
) {
  throw new Error(`The build must include the complete three.js ${version} copyright and MIT license notice.`)
}
