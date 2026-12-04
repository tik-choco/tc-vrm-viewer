import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'
import { h, type VNode } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { canRecoverFromFileError, FileErrorBanner, type ViewerError } from '../src/components/FileErrorBanner.js'
import { firstUseCopy, getFirstUseCopy, getWelcomeInstructions, resolveLanguage, type Language } from '../src/firstUseCopy.js'

register('../../tests/ignoreCss.mjs', import.meta.url)

const [
  { ModelLibrary },
  { ExpressionPanel },
  { MetaPanel },
  { AnimationPanel },
  { TcStorageImportPanel },
  { DropZone },
  { ResetCameraButton },
] = await Promise.all([
  import('../src/components/ModelLibrary.js'),
  import('../src/components/ExpressionPanel.js'),
  import('../src/components/MetaPanel.js'),
  import('../src/components/AnimationPanel.js'),
  import('../src/components/TcStorageImportPanel.js'),
  import('../src/components/DropZone.js'),
  import('../src/components/ResetCameraButton.js'),
])

const noop = () => {}

test('the viewer prefers the saved language, then a supported browser language', () => {
  assert.equal(resolveLanguage(['en-US'], null), 'en')
  assert.equal(resolveLanguage(['fr-FR', 'ja-JP'], null), 'ja')
  assert.equal(resolveLanguage(['zh-CN', 'en-US'], null), 'zh-Hans')
  assert.equal(resolveLanguage(['zh-Hans-CN'], null), 'zh-Hans')
  assert.equal(resolveLanguage(['zh-TW', 'ja-JP'], null), 'ja')
  assert.equal(resolveLanguage(['fr-FR'], 'invalid'), 'en')
  assert.equal(resolveLanguage(['ja-JP'], 'en'), 'en')
})

test('Japanese and Simplified Chinese render distinct model and animation pickers', () => {
  for (const [locale, modelLabel, animationLabel, sampleLabel] of [
    ['ja', 'モデルファイルを選択', '.vrma アニメーションを読み込む', 'サンプルアバターを試す'],
    ['zh-Hans', '选择模型文件', '加载 .vrma 动画', '试用示例虚拟形象'],
  ] as const) {
    const copy = firstUseCopy[locale]
    const model = renderToString(h(DropZone, { copy, onFiles: noop }))
    assert.ok(model.includes(modelLabel))
    assert.match(model, /accept="\.vrm,\.glb,\.json"/)
    const animation = renderToString(h(AnimationPanel, {
      copy, isPlaying: false, hasModel: false, sampleLoading: false,
      onTrySample: noop, onPlaySample: noop, onLoadFile: noop, onTogglePlaying: noop, onClear: noop,
    }))
    assert.ok(animation.includes(animationLabel))
    assert.ok(animation.includes(sampleLabel))
    assert.match(animation, /accept="\.vrma"/)
  }
})

test('an empty model library points to the file picker', () => {
  const html = renderToString(h(ModelLibrary, { models: [], onSelect: noop, onRemove: noop }))
  assert.match(html, /No saved models yet\. Use “Choose a file”/)
})

const expressionProps = {
  hasModel: false,
  expressionNames: [],
  weights: {},
  onChange: noop,
  autoBlink: false,
  onToggleAutoBlink: noop,
}

test('the expression panel explains how to load a model when none is loaded', () => {
  const html = renderToString(h(ExpressionPanel, expressionProps))
  assert.match(html, /Drop a \.vrm with expressions in the sidebar, or use Choose a file to see its sliders\./)
})

test('the expression panel offers localized model and sample shortcuts when none is loaded', () => {
  let chosen = 0
  let sampled = 0
  const shortcuts = { onChooseModel: () => { chosen++ }, onTrySample: () => { sampled++ } }
  for (const [locale, modelLabel, sampleLabel, loadingLabel] of [
    ['en', 'Choose a file', 'Try a sample avatar', 'Loading sample avatar…'],
    ['ja', 'モデルファイルを選択', 'サンプルアバターを試す', 'サンプルアバターを読み込み中…'],
    ['zh-Hans', '选择模型文件', '试用示例虚拟形象', '正在加载示例虚拟形象…'],
  ] as const) {
    const copy = firstUseCopy[locale]
    const html = renderToString(h(ExpressionPanel, { ...expressionProps, ...shortcuts, copy }))
    assert.ok(html.includes(`<button type="button" class="btn btn--sm">${modelLabel}</button>`))
    assert.ok(html.includes(`<button type="button" class="btn btn--primary btn--sm">${sampleLabel}</button>`))
    const pending = renderToString(h(ExpressionPanel, { ...expressionProps, ...shortcuts, copy, sampleLoading: true }))
    assert.ok(pending.includes(`class="btn btn--primary btn--sm" disabled>${loadingLabel}</button>`))
  }

  const panel = ExpressionPanel({ ...expressionProps, ...shortcuts })
  const [, , actions] = panel.props.children
  const [choose, sample] = actions.props.children
  choose.props.onClick()
  sample.props.onClick()
  assert.deepEqual([chosen, sampled], [1, 1])
})

test('the expression panel explains why a loaded model has no sliders and offers to switch to the sample', () => {
  const html = renderToString(h(ExpressionPanel, { ...expressionProps, hasModel: true, onChooseModel: noop, onTrySample: noop }))
  assert.match(html, /This model has no adjustable facial expressions, so no sliders are available\./)
  assert.doesNotMatch(html, /Choose a file|type="range"/)

  for (const [locale, label] of [
    ['en', 'Switch to the sample avatar'],
    ['ja', 'サンプルアバターに切り替える'],
    ['zh-Hans', '切换到示例虚拟形象'],
  ] as const) {
    const copy = firstUseCopy[locale]
    const props = { ...expressionProps, hasModel: true, onTrySample: noop, copy }
    assert.ok(renderToString(h(ExpressionPanel, props)).includes(`class="btn btn--primary btn--sm">${label}</button>`))
    assert.ok(renderToString(h(ExpressionPanel, { ...props, sampleLoading: true }))
      .includes(`class="btn btn--primary btn--sm" disabled>${copy.sampleLoading}</button>`))
  }
})

test('the expression panel renders sliders that send numeric weight changes', () => {
  const changes: [string, number][] = []
  const panel = ExpressionPanel({
    ...expressionProps,
    hasModel: true,
    expressionNames: ['happy'],
    weights: { happy: 0.25 },
    onChange: (name, weight) => changes.push([name, weight]),
  })
  const html = renderToString(panel)
  assert.match(html, /happy/)
  assert.match(html, /25%/)
  assert.match(html, /type="range"[^>]*value="0\.25"/)

  const list = panel.props.children.find((child: VNode<{ class?: string }> | false) => child && child.props.class === 'expression-panel__list')
  const [row] = list.props.children
  const [, slider] = row.props.children
  slider.props.onInput({ currentTarget: { value: '0.75' } })
  assert.deepEqual(changes, [['happy', 0.75]])
})

test('the expression panel exposes slider values as percentages to screen readers', () => {
  const html = renderToString(h(ExpressionPanel, {
    ...expressionProps,
    hasModel: true,
    expressionNames: ['happy'],
    weights: { happy: 0.37 },
  }))
  assert.match(html, /<input type="range"[^>]*aria-valuetext="37%"/)
})

test('the expression panel resets every slider with one click', () => {
  const changes: [string, number][] = []
  const panel = ExpressionPanel({
    ...expressionProps,
    hasModel: true,
    expressionNames: ['happy', 'sad', 'angry'],
    weights: { happy: 0.25, sad: 0.5, angry: 0 },
    onChange: (name, weight) => changes.push([name, weight]),
  })
  assert.match(renderToString(panel), /<button type="button" class="btn btn--sm">Reset expressions<\/button>/)

  const reset = panel.props.children.find((child: VNode | false) => child && child.props.children === firstUseCopy.en.resetExpressions)
  reset.props.onClick()
  assert.deepEqual(changes, [['happy', 0], ['sad', 0], ['angry', 0]])
})

test('the expression panel disables reset when all sliders are at zero', () => {
  const html = renderToString(h(ExpressionPanel, {
    ...expressionProps,
    hasModel: true,
    expressionNames: ['happy', 'sad'],
    weights: { happy: 0 },
  }))
  assert.match(html, /<button [^>]* disabled>Reset expressions<\/button>/)
})

test('the metadata panel explains how to load a model', () => {
  const html = renderToString(h(MetaPanel, { meta: undefined }))
  assert.match(html, /Drop a \.vrm or \.glb file in the sidebar, or use Choose a file to see its metadata\./)
})

test('the metadata panel offers localized model and sample shortcuts when none is loaded', () => {
  let chosen = 0
  let sampled = 0
  const shortcuts = { onChooseModel: () => { chosen++ }, onTrySample: () => { sampled++ } }
  for (const [locale, modelLabel, sampleLabel, loadingLabel] of [
    ['en', 'Choose a file', 'Try a sample avatar', 'Loading sample avatar…'],
    ['ja', 'モデルファイルを選択', 'サンプルアバターを試す', 'サンプルアバターを読み込み中…'],
    ['zh-Hans', '选择模型文件', '试用示例虚拟形象', '正在加载示例虚拟形象…'],
  ] as const) {
    const copy = firstUseCopy[locale]
    const html = renderToString(h(MetaPanel, { ...shortcuts, copy, meta: undefined }))
    assert.ok(html.includes(copy.metaEmpty))
    assert.ok(html.includes(`<button type="button" class="btn btn--sm">${modelLabel}</button>`))
    assert.ok(html.includes(`<button type="button" class="btn btn--primary btn--sm">${sampleLabel}</button>`))
    const pending = renderToString(h(MetaPanel, { ...shortcuts, copy, meta: undefined, sampleLoading: true }))
    assert.ok(pending.includes(`class="btn btn--primary btn--sm" disabled>${loadingLabel}</button>`))
  }

  const panel = MetaPanel({ ...shortcuts, meta: undefined })
  const [, , actions] = panel.props.children
  const [choose, sample] = actions.props.children
  choose.props.onClick()
  sample.props.onClick()
  assert.deepEqual([chosen, sampled], [1, 1])

  const loaded = renderToString(h(MetaPanel, { ...shortcuts, meta: { name: 'Avatar', authors: [] }, hasModel: true }))
  assert.doesNotMatch(loaded, /Choose a file|Try a sample avatar/)
  assert.doesNotMatch(renderToString(h(MetaPanel, { meta: undefined })), /<button/)
})

test('the metadata panel and camera reset button show no English labels in Japanese or Simplified Chinese', () => {
  const english = firstUseCopy.en
  for (const locale of ['ja', 'zh-Hans'] as const) {
    const copy = firstUseCopy[locale]
    // An unnamed model with no authors or license shows every fallback label.
    const panel = renderToString(h(MetaPanel, { copy, meta: { authors: [] } }))
    const reset = renderToString(h(ResetCameraButton, { copy, hasModel: true, onReset: noop }))
    for (const label of [copy.metaName, copy.metaAuthors, copy.metaLicense, copy.metaUnknown]) {
      assert.ok(panel.includes(`>${label}<`), `${locale}: ${label}`)
    }
    assert.ok(reset.includes(`aria-label="${copy.resetCamera}"`), locale)
    assert.ok(reset.includes(`title="${copy.resetCamera}"`), locale)
    for (const label of [english.metaName, english.metaAuthors, english.metaLicense, english.metaUnknown, english.resetCamera]) {
      assert.ok(!panel.includes(label) && !reset.includes(label), `${locale}: ${label}`)
    }
  }
})

test('the animation panel offers a sample avatar with or without an animation selected', () => {
  const props = {
    isPlaying: false, hasModel: false, sampleLoading: false,
    onTrySample: noop, onPlaySample: noop, onLoadFile: noop, onTogglePlaying: noop, onClear: noop,
  }
  const empty = renderToString(h(AnimationPanel, props))
  assert.match(empty, /Start with the sample avatar or upload your own \.vrm avatar in the sidebar\. A \.vrma file adds optional motion\.[\s\S]*Load a \.vrma animation/)
  assert.match(empty, /<button [^>]*type="button">Try a sample avatar<\/button>/)
  const queued = renderToString(h(AnimationPanel, { ...props, animationName: 'Walk' }))
  assert.match(queued, />Walk<\/span>/)
  assert.match(queued, /aria-label="Play animation" disabled>/)
  assert.match(queued, /<button[^>]*>Remove animation<\/button>/)
  assert.match(queued, /Try the sample avatar or upload a \.vrm file to play this animation\./)
  assert.match(queued, /<button [^>]*type="button">Try a sample avatar<\/button>/)
  for (const isPlaying of [false, true]) {
    const ready = renderToString(h(AnimationPanel, { ...props, animationName: 'Walk', hasModel: true, isPlaying }))
    assert.match(ready, />Walk<\/span>/)
    assert.match(ready, isPlaying ? /aria-label="Pause animation">/ : /aria-label="Play animation">/)
  }
  assert.match(renderToString(h(AnimationPanel, { ...props, sampleLoading: true })), /disabled>Loading sample avatar…/)
  const withModel = renderToString(h(AnimationPanel, { ...props, hasModel: true }))
  assert.doesNotMatch(withModel, /Try a sample avatar/)
  assert.match(withModel, /Play sample animation/)
})

test('the animation panel offers localized model and sample shortcuts when no avatar is loaded', () => {
  let chosen = 0
  let sampled = 0
  const props = {
    isPlaying: false, hasModel: false, sampleLoading: false,
    onChooseModel: () => { chosen++ }, onTrySample: () => { sampled++ },
    onPlaySample: noop, onLoadFile: noop, onTogglePlaying: noop, onClear: noop,
  }
  for (const [locale, modelLabel, sampleLabel] of [
    ['en', 'Choose a file', 'Try a sample avatar'],
    ['ja', 'モデルファイルを選択', 'サンプルアバターを試す'],
    ['zh-Hans', '选择模型文件', '试用示例虚拟形象'],
  ] as const) {
    const copy = firstUseCopy[locale]
    for (const animationName of [undefined, 'Walk']) {
      const html = renderToString(h(AnimationPanel, { ...props, copy, animationName }))
      assert.ok(html.includes(`<div class="empty-state__actions"><button type="button" class="btn btn--sm">${modelLabel}</button><button class="btn btn--primary btn--sm" type="button">${sampleLabel}</button></div>`))
    }
  }

  const buttons: { props: { onClick: () => void, children: unknown } }[] = []
  const collect = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(collect)
    if (!node || typeof node !== 'object' || !('props' in node)) return
    const vnode = node as { type: unknown, props: { onClick: () => void, children: unknown } }
    if (vnode.type === 'button') buttons.push(vnode)
    collect(vnode.props.children)
  }
  collect(AnimationPanel(props))
  const byLabel = (label: string) => buttons.find((button) => [button.props.children].flat().includes(label))
  byLabel('Choose a file')!.props.onClick()
  assert.deepEqual([chosen, sampled], [1, 0])
  byLabel('Try a sample avatar')!.props.onClick()
  assert.deepEqual([chosen, sampled], [1, 1])

  const withModel = renderToString(h(AnimationPanel, { ...props, hasModel: true }))
  assert.doesNotMatch(withModel, /Choose a file|Try a sample avatar/)
  const withoutHandler = renderToString(h(AnimationPanel, { ...props, onChooseModel: undefined }))
  assert.doesNotMatch(withoutHandler, /Choose a file/)
  assert.match(withoutHandler, /Try a sample avatar/)
})

test('the share import panel offers both share-link and local-file guidance', () => {
  const html = renderToString(h(TcStorageImportPanel, {
    mistAvailable: true,
    mist: undefined,
    nodeId: '',
    did: undefined,
    onImportFile: async () => {},
  }))
  assert.match(html, /Share links and live rooms need a network connection to receive a model from another device\. Model files and exported bundles opened with Choose a file in the sidebar stay on this device and work offline\./)
})

test('the idle share import panel explains where to get a share link in every language', () => {
  for (const copy of Object.values(firstUseCopy)) {
    const html = renderToString(h(TcStorageImportPanel, {
      copy, mistAvailable: true, mist: undefined, nodeId: '', did: undefined, onImportFile: async () => {},
    }))
    assert.ok(html.includes(copy.storageShareLinkSource))
    assert.ok(html.includes('<a href="https://tik-choco.github.io/tc-storage/" target="_blank" rel="noopener">TC Storage</a>'))
  }
})

test('the model picker and share-link field explain which imports stay on the device in every language', () => {
  for (const [locale, local, network] of [
    ['en', /on this device and work offline/, /need a network connection/],
    ['ja', /この端末内で開かれ、オフラインでも使えます/, /ネットワーク接続が必要/],
    ['zh-Hans', /离线也能使用/, /需要网络连接/],
  ] as const) {
    const copy = firstUseCopy[locale]
    const picker = renderToString(h(DropZone, { copy, onFiles: noop }))
    assert.ok(picker.includes(`id="drop-zone-local-note">${copy.localFilesStayOnDevice}</p>`))
    assert.match(picker, /type="file" aria-describedby="drop-zone-local-note"/)
    assert.match(copy.localFilesStayOnDevice, local)

    const share = renderToString(h(TcStorageImportPanel, {
      copy, mistAvailable: true, mist: undefined, nodeId: '', did: undefined, onImportFile: async () => {},
    }))
    assert.ok(share.includes(copy.storageGuidance))
    assert.match(share, /id="tc-import-link"[^>]*aria-describedby="tc-import-guidance"/)
    assert.match(copy.storageGuidance, network)
    assert.match(copy.storageGuidance, local)
    assert.ok(copy.storageGuidance.includes(copy.chooseModel))
  }
})

for (const matches of [true, false]) {
  test(`first-use guidance with coarse touch input ${matches ? 'present' : 'absent'}`, (t) => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        matchMedia(query: string) {
          assert.equal(query, '(hover: none) and (pointer: coarse)')
          return { matches }
        },
      },
    })
    t.after(() => Reflect.deleteProperty(globalThis, 'window'))

    const desktopWording: Record<Language, RegExp> = {
      en: /\bdrop\b|\bsidebar\b/i,
      ja: /ドロップ|サイドバー/,
      'zh-Hans': /拖|侧边栏/,
    }
    for (const language of Object.keys(desktopWording) as Language[]) {
      const copy = getFirstUseCopy(language)
      const viewerEmpty = getWelcomeInstructions(copy, 0)
      const picker = renderToString(h(DropZone, { copy, onFiles: noop }))
      const library = renderToString(h(ModelLibrary, { copy, models: [], onSelect: noop, onRemove: noop }))
      const shown = [picker, library, viewerEmpty].join('\n').replace(/<[^>]*>/g, ' ')
      assert.ok(library.includes(copy.chooseModel))
      assert.match(library, /tc-storage/)
      const formats = picker.match(/accept="([^"]+)"/)?.[1]
      assert.ok(formats)
      for (const format of formats.split(',')) assert.ok(library.includes(format))
      assert.doesNotMatch(library, desktopWording[language])
      assert.ok(viewerEmpty.includes(copy.chooseModel))
      assert.match(viewerEmpty, /tc-storage/)
      assert.match(viewerEmpty, /JSON/)
      assert.ok(!viewerEmpty.includes(copy.viewerLibrary))
      assert.equal(getWelcomeInstructions(copy, 1), `${viewerEmpty} ${copy.viewerLibrary}`)
      if (matches) assert.doesNotMatch(shown, desktopWording[language])
      else assert.match(shown, desktopWording[language])
    }

    const en = getFirstUseCopy('en')
    const dropZone = renderToString(h(DropZone, { copy: en, onFiles: noop }))
    const library = renderToString(h(ModelLibrary, { copy: en, models: [], onSelect: noop, onRemove: noop }))
    if (matches) {
      assert.match(dropZone, />Open a model</)
      assert.match(library, />No saved models yet\. Tap “Choose a file”/)
    } else {
      assert.match(dropZone, />Drop a model here</)
      assert.match(library, />No saved models yet\. Use “Choose a file”/)
    }
  })
}

test('first-use guidance keeps the desktop wording when matchMedia is unavailable', () => {
  assert.equal(getFirstUseCopy('en'), firstUseCopy.en)
})

test('the sample action is available after a sample failure or an unsupported file with no model open', () => {
  assert.equal(canRecoverFromFileError({ key: 'unsupportedFormat' }, true), false)
  assert.equal(canRecoverFromFileError({ key: 'unsupportedFormat' }, false), true)
  assert.equal(canRecoverFromFileError({ key: 'sampleFailed' }, true), true)
})

test('the unsupported format error offers the file picker and sample only with no model open in every language', () => {
  for (const copy of Object.values(firstUseCopy)) {
    for (const hasModel of [false, true]) {
      const html = renderToString(h(FileErrorBanner, {
        copy,
        error: { key: 'unsupportedFormat', file: 'avatar.pmx' },
        hasModel,
        sampleLoading: false,
        onChooseModel: noop,
        onTrySample: noop,
      }))
      assert.ok(html.includes(copy.unsupportedFormat.replace('{file}', 'avatar.pmx')))
      assert.equal(html.includes(`<button class="btn btn--sm" type="button">${copy.chooseModel}</button>`), !hasModel)
      assert.equal(html.includes(`<button class="btn btn--primary btn--sm" type="button">${copy.trySample}</button>`), !hasModel)
    }
  }
})

test('a failed animation import offers to choose another .vrma file in every language', () => {
  for (const copy of Object.values(firstUseCopy)) {
    for (const hasModel of [false, true]) {
      const html = renderToString(h(FileErrorBanner, {
        copy,
        error: { key: 'animationFailed', file: 'broken.vrma' },
        hasModel,
        sampleLoading: false,
        onChooseModel: noop,
        onTrySample: noop,
        onLoadAnimation: noop,
      }))
      assert.ok(html.includes(copy.animationFailed.replace('{file}', 'broken.vrma')))
      assert.ok(html.includes(`<button class="btn btn--primary btn--sm" type="button">${copy.chooseAnimation}</button>`))
      assert.match(html, /<input type="file" accept="\.vrma" hidden tabindex="-1"\s*\/?>/)
      assert.ok(!html.includes(copy.chooseModel))
    }
  }
})

test('every file error renders Japanese copy without an English fallback', () => {
  // A Record keeps this list exhaustive: the type check fails when a key is added or removed.
  const keys: Record<ViewerError['key'], true> = {
    libraryFailed: true,
    sampleFailed: true,
    modelFailed: true,
    importFailed: true,
    animationFailed: true,
    unsupportedFormat: true,
    profileLoadFailed: true,
    profileSaveFailed: true,
  }
  for (const key of Object.keys(keys) as ViewerError['key'][]) {
    const html = renderToString(h(FileErrorBanner, {
      copy: firstUseCopy.ja,
      error: { key, file: 'avatar.vrm' },
      hasModel: false,
      sampleLoading: false,
      onChooseModel: noop,
      onTrySample: noop,
      onLoadAnimation: noop,
    }))
    const message = firstUseCopy.ja[key].replace('{file}', 'avatar.vrm')
    assert.ok(html.includes(`<div role="alert">${message}</div>`), key)
    assert.notEqual(firstUseCopy.ja[key], firstUseCopy.en[key], key)
  }
})

test('a failed model load offers a localized picker with or without an avatar open', () => {
  for (const copy of Object.values(firstUseCopy)) {
    for (const hasModel of [false, true]) {
      const html = renderToString(h(FileErrorBanner, {
        copy,
        error: { key: 'modelFailed' },
        hasModel,
        sampleLoading: false,
        onChooseModel: noop,
        onTrySample: noop,
        onLoadAnimation: noop,
      }))
      assert.ok(html.includes(`<button class="btn btn--sm" type="button">${copy.chooseModel}</button>`))
      assert.equal(html.includes(copy.trySample), !hasModel)
      assert.ok(!html.includes(copy.chooseAnimation))
    }
  }
})
