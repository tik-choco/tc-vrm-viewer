import assert from 'node:assert/strict'
import { once } from 'node:events'
import { register } from 'node:module'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { h, isValidElement, render, toChildArray, type ComponentChildren, type VNode } from 'preact'
import { act } from 'preact/test-utils'
import { renderToString } from 'preact-render-to-string'
import type { FileRecord } from '../src/storage/domain.js'
import { bytesToDataUrl } from '../src/storage/bundleImport.js'
import { firstUseCopy, LANGUAGE_STORAGE_KEY, type Language } from '../src/firstUseCopy.js'
import { ensureSharedDidIdentity } from '../src/profile/didIdentity.js'
import { record, vrm1 } from './vrmFixtures.js'

register('../../tests/ignoreCss.mjs', import.meta.url)
const mocksUrl = new URL('../../tests/modelLibraryMocks.mjs', import.meta.url)
register(mocksUrl)
const { models, viewer, rooms, joinFailures, mistEvents, deliver } = await import(mocksUrl.href)
const { App } = await import('../src/app.js')
const { FileErrorBanner } = await import('../src/components/FileErrorBanner.js')
const { MetaPanel } = await import('../src/components/MetaPanel.js')
const { ModelLibrary } = await import('../src/components/ModelLibrary.js')
const { RoomPanel } = await import('../src/components/RoomPanel.js')
const { TcStorageImportPanel } = await import('../src/components/TcStorageImportPanel.js')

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

function findNode<P>(children: ComponentChildren, type: VNode<P>['type'], matches?: (props: P) => boolean): VNode<P> | undefined {
  for (const child of toChildArray(children)) {
    if (!isValidElement(child)) continue
    const node = child as VNode<P>
    if (node.type === type && (!matches || matches(node.props))) return node
    const match = findNode(child.props.children, type, matches)
    if (match) return match
  }
}

async function mountViewer() {
  const storage = new Map([['tcvrm-theme', 'light'], [LANGUAGE_STORAGE_KEY, 'en']])
  const location = new URL('https://viewer.test/')
  Object.defineProperties(globalThis, {
    location: { configurable: true, value: location },
    window: { configurable: true, value: new EventTarget() },
    history: { configurable: true, value: { replaceState: () => { location.hash = '' } } },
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

  const { did } = await ensureSharedDidIdentity()
  let tree: VNode
  let storageTree: VNode
  function StorageImport(props: Parameters<typeof TcStorageImportPanel>[0]) {
    storageTree = TcStorageImportPanel(props)
    return null
  }
  let roomTree: VNode
  function Room(props: Parameters<typeof RoomPanel>[0]) {
    roomTree = RoomPanel(props)
    return null
  }
  function Viewer() {
    // Run the app and Storage hooks with a stubbed viewer and no DOM output.
    tree = App()
    const host = findNode(tree, 'main')?.ref
    assert.ok(host && typeof host !== 'function')
    host.current = {}
    const storagePanel = findNode(tree, TcStorageImportPanel)
    if (storagePanel) return h(StorageImport, storagePanel.props)
    const roomPanel = findNode(tree, RoomPanel)
    return roomPanel ? h(Room, roomPanel.props) : null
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
    propsOf,
    openTab: (label: string) => act(() => {
      const tab = findNode<{ role?: string; children: ComponentChildren; onClick: () => void }>(tree, 'button', (props) =>
        props.role === 'tab' && findNode<{ children: string }>(props.children, 'span')?.props.children === label,
      )
      assert.ok(tab)
      tab.props.onClick()
    }),
    setLanguage: (value: Language) => act(() => {
      const select = findNode<{ onChange: (event: { currentTarget: { value: Language } }) => void }>(tree, 'select')
      assert.ok(select)
      select.props.onChange({ currentTarget: { value } })
    }),
    loadShareLink: (roomId: string) => act(() => {
      const payload = { v: 1, type: 'folder-share', roomId, folderId: 'folder', ownerNodeId: did, folderKeyHash: '0'.repeat(64) }
      location.hash = `tc-share=${Buffer.from(JSON.stringify(payload)).toString('base64url')}`
      window.dispatchEvent(new Event('hashchange'))
    }),
    requestAccess: async () => {
      const button = findNode<{ children: string; onClick: () => void }>(storageTree, 'button', (props) => props.children === 'Request access')
      assert.ok(button)
      const sent = once(mistEvents, 'message', { signal: AbortSignal.timeout(5000) })
      await act(async () => {
        button.props.onClick()
        await sent
      })
      return (await sent)[0]
    },
    typeRoomId: (value: string) => act(() => {
      const input = findNode<{ onInput: (event: unknown) => void }>(roomTree, 'input')
      assert.ok(input)
      input.props.onInput({ currentTarget: { value } })
    }),
    submitRoom: () => act(() => {
      const form = findNode<{ onSubmit: (event: unknown) => void }>(roomTree, 'form')
      assert.ok(form)
      form.props.onSubmit({ preventDefault: () => {} })
    }),
    joinAlert: () => {
      const alert = findNode<{ role?: string; children: ComponentChildren }>(roomTree, 'p', (props) => props.role === 'alert')
      return alert && findNode<{ children: string }>(alert.props.children, 'span')?.props.children
    },
    roomMarkup: () => renderToString(roomTree),
    select: propsOf(ModelLibrary).onSelect,
    error: () => propsOf(FileErrorBanner).error,
    assertShown,
    unmount: () => act(() => render(null, container)),
  }
}

test('a live room still receives models through share requests, a new link, and leaving Storage', async (t) => {
  const app = await mountViewer()
  t.after(app.unmount)

  await app.openTab(firstUseCopy.en.p2p)
  await act(() => app.propsOf(RoomPanel).onJoin('live-room'))
  await app.openTab(firstUseCopy.en.import)
  await app.loadShareLink('first-share')
  const request = await app.requestAccess()
  assert.equal(request.type, 'folder-access-request-v2')
  assert.equal(request.roomId, 'first-share')
  assert.equal(request.file, undefined)
  assert.equal(request.cid, undefined)
  assert.deepEqual([...rooms], ['live-room', 'first-share'])

  await act(async () => {
    deliver({ type: 'file-share', roomId: 'live-room', file: { ...first, name: 'While requesting.glb' } })
  })
  assert.ok(app.propsOf(ModelLibrary).models.some(({ name }) => name === 'While requesting.glb'))

  await app.loadShareLink('second-share')
  assert.deepEqual([...rooms], ['live-room'])
  assert.equal((await app.requestAccess()).roomId, 'second-share')
  assert.deepEqual([...rooms], ['live-room', 'second-share'])

  await app.openTab(firstUseCopy.en.p2p)
  assert.deepEqual([...rooms], ['live-room'])
  assert.equal(app.propsOf(RoomPanel).connected, true)
  await act(async () => {
    deliver({ type: 'file-share', roomId: 'live-room', file: { ...second, name: 'After leaving Storage.glb' } })
  })
  assert.ok(app.propsOf(ModelLibrary).models.some(({ name }) => name === 'After leaving Storage.glb'))
})

test('a failed live room join shows a message and can be retried', async (t) => {
  const app = await mountViewer()
  t.after(app.unmount)
  rooms.clear()

  await app.openTab(firstUseCopy.en.p2p)
  await app.typeRoomId('flaky-room')
  joinFailures.add('flaky-room')
  await app.submitRoom()
  assert.equal(app.joinAlert(), firstUseCopy.en.roomJoinFailed)
  assert.equal(app.propsOf(RoomPanel).connected, false)
  assert.equal(rooms.size, 0)

  await app.submitRoom()
  assert.equal(app.propsOf(RoomPanel).connected, true)
  assert.deepEqual([...rooms], ['flaky-room'])
  assert.equal(app.joinAlert(), undefined)
  for (const language of ['en', 'ja', 'zh-Hans'] as const) {
    await app.setLanguage(language)
    assert.equal(app.propsOf(RoomPanel).copy.p2p, firstUseCopy[language].p2p)
    const joinedRoom = app.roomMarkup()
    assert.equal(joinedRoom.match(/flaky-room/g)?.length, 1)
    assert.match(joinedRoom, /<button[^>]*>Leave<\/button>/)
    assert.doesNotMatch(joinedRoom, /Live room ID|Connected ·/)
  }
})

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

test('the library keeps an unlicensed avatar editable and updates the preview after saving its terms', async (t) => {
  const purchased = record('purchased', vrm1({ avatarPermission: 'onlySeparatelyLicensedPerson' }), { source: { kind: 'purchased' } })
  models.push(purchased)
  t.after(() => models.splice(models.indexOf(purchased), 1))
  const app = await mountViewer()
  t.after(app.unmount)

  await act(async () => { await app.select(purchased) })
  assert.equal(app.propsOf(ModelLibrary).selectedId, purchased.id)
  assert.equal(app.propsOf(MetaPanel).usage?.mode, 'blocked')
  assert.equal(viewer.scene.children[0]?.visible, false)

  await act(() => app.propsOf(MetaPanel).onEditDetails?.())
  assert.equal(app.propsOf(ModelLibrary).editingId, purchased.id)
  await act(async () => {
    await app.propsOf(ModelLibrary).onSaveDetails?.(purchased, { terms: { overrides: { selfUse: 'allowed', distribute: 'denied' } } })
  })
  assert.equal(app.propsOf(ModelLibrary).editingId, undefined)
  assert.equal(app.propsOf(MetaPanel).usage?.mode, 'local-only')
  assert.equal(viewer.scene.children[0]?.visible, true)
})
