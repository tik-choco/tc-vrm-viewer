import { render } from 'preact'
import { App } from './app.js'
import { otherAppMirrorKeys } from './profile/didIdentity.js'
import './styles.css'
import { writeAppManifest } from '@tik-choco/mistseed/manifest'

const container = document.getElementById('app')
if (container) {
  render(<App />, container)
  writeAppManifest({
    app: 'tc-vrm-viewer',
    publishes: [],
    consumes: [],
    reads: otherAppMirrorKeys,
  })
}
