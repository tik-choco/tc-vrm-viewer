import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { h, isValidElement, render, toChildArray, type ComponentChildren, type VNode } from 'preact'
import { act } from 'preact/test-utils'
import type { FileRecord } from '../src/storage/domain.js'
import { bytesToDataUrl } from '../src/storage/bundleImport.js'

register('../../tests/ignoreCss.mjs', import.meta.url)
const mocksUrl = new URL('../../tests/modelLibraryMocks.mjs', import.meta.url)
register(mocksUrl)
const { models, viewer } = await import(mocksUrl.href)
const { App } = await import('../src/app.js')
const { FileErrorBanner } = await import('../src/components/FileErrorBanner.js')
const { MetaPanel } = await import('../src/components/MetaPanel.js')
const { ModelLibrary } = await import('../src/components/ModelLibrary.js')

const gltf = JSON.stringify({ asset: { version: '2.0' }, scenes: [{}], scene: 0 })

function fixture(id: string, name: string, content = gltf): FileRecord {
  const mimeType = 'model/gltf-binary'
  const bytes = new TextEncoder().encode(content)
  return {
    id, name, mimeType, size: bytes.length, dataUrl: bytesToDataUrl(bytes, mimeType),
    folderId: 'library', checksum: '', version: 1, starred: false, createdAt: '', updatedAt: '',
  }
}

const first = fixture('first', 'First.glb')
const broken = fixture('broken', 'Broken.vrm', 'corrupt VRM')
const second = fixture('second', 'Second.glb')
const third = fixture('third', 'Third.glb')
models.push(first, broken, second, third)

function findNode<P>(children: ComponentChildren, type: VNode<P>['type']): VNode<P> | undefined {
  for (const child of toChildArray(children)) {
    if (!isValidElement(child)) continue
    if (child.type === type) return child as VNode<P>
    const match = findNode(child.props.children, type)
    if (match) return match
  }
}

async function mountViewer() {
  const storage = new Map([['tcvrm-theme', 'light']])
  Object.defineProperties(globalThis, {
    document: { configurable: true, value: { documentElement: { dataset: {} } } },
    localStorage: {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
  })

  let tree: VNode
  function Viewer() {
    // Run App's hooks while substituting a host for the stubbed 3D viewer.
    tree = App()
    const host = findNode(tree, 'main')?.ref
    assert.ok(host && typeof host !== 'function')
    host.current = {}
    return null
  }

  const container = {} as HTMLElement
  await act(() => render(h(Viewer, {}), container))
  await act(async () => { await setImmediate() })

  const propsOf = <P,>(component: (props: P) => VNode): P => {
    const node = findNode(tree, component)
    assert.ok(node)
    return node.props
  }
  const assertShown = (model: FileRecord) => {
    assert.equal(propsOf(ModelLibrary).selectedId, model.id)
    assert.equal(propsOf(MetaPanel).meta?.name, model.name)
    assert.equal(storage.get('tcvrm-last-model-id'), model.id)
    assert.equal(viewer.scene.children.length, 1)
  }
  assertShown(first)
  return {
    select: propsOf(ModelLibrary).onSelect,
    error: () => propsOf(FileErrorBanner).error,
    assertShown,
    unmount: () => act(() => render(null, container)),
  }
}

test('a failed Library load leaves the displayed model highlighted and saved for restore', async (t) => {
  const app = await mountViewer()
  t.after(app.unmount)
  const displayed = viewer.scene.children[0]
  await act(async () => { await app.select(broken) })
  assert.deepEqual(app.error(), { key: 'modelFailed' })
  app.assertShown(first)
  assert.equal(viewer.scene.children[0], displayed)
})

test('rapid Library selections only show and highlight the latest successful request', async (t) => {
  const app = await mountViewer()
  t.after(app.unmount)
  const displayed = viewer.scene.children[0]
  await act(async () => {
    await Promise.all([app.select(second), app.select(broken)])
  })
  app.assertShown(first)
  assert.equal(viewer.scene.children[0], displayed)

  await act(async () => {
    await Promise.all([app.select(second), app.select(third)])
  })
  app.assertShown(third)
  assert.notEqual(viewer.scene.children[0], displayed)
})
