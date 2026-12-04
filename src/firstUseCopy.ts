export const languageNames = { en: 'English', ja: '日本語', 'zh-Hans': '简体中文' }
export type Language = keyof typeof languageNames

const english = {
  language: 'Language',
  subtitle: 'Private, in-browser VRM avatar viewer',
  mobileSubtitle: 'Private, in-browser VRM viewer',
  panels: 'Panels',
  resetCamera: 'Reset camera',
  meta: 'Model Details',
  expressions: 'Facial Expressions',
  animation: 'Animation',
  p2p: 'Live room',
  profile: 'Profile',
  import: 'Storage',
  trySample: 'Try a sample avatar',
  switchToSample: 'Switch to the sample avatar',
  sampleLoading: 'Loading sample avatar…',
  retrySample: 'Retry sample',
  tryExpressions: 'Try facial expressions',
  resetExpressions: 'Reset expressions',
  expressionPresets: {
    happy: 'Happy',
    angry: 'Angry',
    sad: 'Sad',
    relaxed: 'Relaxed',
    surprised: 'Surprised',
  },
  viewerEmpty: 'Use “{chooseModel}” to open a model or an exported tc-storage JSON bundle.',
  viewerLibrary: 'You can also pick a model from your library.',
  dropModel: 'Drop a model here',
  modelFormats: '.vrm, .glb, bundle JSON, or drop a .vrma animation',
  localFilesStayOnDevice: 'Files open on this device and work offline.',
  chooseModel: 'Choose a file',
  library: 'Library',
  libraryEmpty: 'No saved models yet. Use “Choose a file” to open a .vrm, .glb, or exported tc-storage .json bundle.',
  metaEmpty: 'Drop a .vrm or .glb file in the sidebar, or use Choose a file to see its metadata.',
  metaName: 'Name',
  metaAuthors: 'Authors',
  metaLicense: 'License',
  metaUnknown: 'Unknown',
  expressionsEmpty: 'Drop a .vrm with expressions in the sidebar, or use Choose a file to see its sliders.',
  noExpressions: 'This model has no adjustable facial expressions, so no sliders are available.',
  animationEmpty: 'Start with the sample avatar or upload your own .vrm avatar in the sidebar. A .vrma file adds optional motion.',
  chooseAnimation: 'Load a .vrma animation',
  replaceAnimation: 'Load another animation',
  playSample: 'Play sample animation',
  playAnimation: 'Play animation',
  pauseAnimation: 'Pause animation',
  removeAnimation: 'Remove animation',
  animationNeedsAvatar: 'Try the sample avatar or upload a .vrm file to play this animation.',
  storageShareLinkSource: 'TC Storage creates share links when you share a file or folder.',
  storageOpenShareLink: 'Open share link',
  storageGuidance: 'Share links and live rooms need a network connection to receive a model from another device. Model files and exported bundles opened with Choose a file in the sidebar stay on this device and work offline.',
  libraryFailed: 'Failed to load the library',
  sampleFailed: 'Failed to load the sample avatar',
  modelFailed: 'Failed to load the model file',
  unsupportedFormat: '{file} uses an unsupported format. Open a .vrm or .glb model, or import a bundle JSON file. In VRoid Studio, use Export VRM to create a .vrm file.',
  importFailed: 'Failed to import {file}',
  animationFailed: 'Failed to load animation {file}',
  profileLoadFailed: 'Failed to load the shared profile',
  profileSaveFailed: 'Failed to save the profile',
  roomJoinFailed: 'Couldn’t join the room. Try again, or reload the page.',
  webglUnavailableTitle: '3D view unavailable',
  webglUnavailable: 'Your browser or device has WebGL turned off, so avatars can’t be displayed. Turn on hardware acceleration in your browser settings, or try another browser or device.',
}

export type FirstUseCopy = typeof english

export function getWelcomeInstructions(copy: FirstUseCopy, modelCount: number): string {
  const openFile = copy.viewerEmpty.replace('{chooseModel}', copy.chooseModel)
  return modelCount > 0 ? `${openFile} ${copy.viewerLibrary}` : openFile
}

export const firstUseCopy: Record<Language, FirstUseCopy> = {
  en: english,
  ja: {
    language: '言語',
    subtitle: 'ブラウザーで使えるプライベートなVRMアバタービューアー',
    mobileSubtitle: 'ブラウザー内で使えるプライベートなVRMビューアー',
    panels: 'パネル',
    resetCamera: 'カメラをリセット',
    meta: 'モデル詳細',
    expressions: '表情',
    animation: 'アニメーション',
    p2p: 'ライブルーム',
    profile: 'プロフィール',
    import: 'ストレージ',
    trySample: 'サンプルアバターを試す',
    switchToSample: 'サンプルアバターに切り替える',
    sampleLoading: 'サンプルアバターを読み込み中…',
    retrySample: 'サンプルを再読み込み',
    tryExpressions: '表情を試す',
    resetExpressions: '表情をリセット',
    expressionPresets: {
      happy: '喜び',
      angry: '怒り',
      sad: '悲しみ',
      relaxed: 'リラックス',
      surprised: '驚き',
    },
    viewerEmpty: 'モデルや、tc-storage からエクスポートした JSON バンドルは「{chooseModel}」で開けます。',
    viewerLibrary: 'ライブラリからモデルを選ぶこともできます。',
    dropModel: 'モデルをここにドロップ',
    modelFormats: '.vrm、.glb、バンドル JSON に対応。.vrma アニメーションもドロップできます。',
    localFilesStayOnDevice: 'ファイルはこの端末内で開かれ、オフラインでも使えます。',
    chooseModel: 'モデルファイルを選択',
    library: 'ライブラリ',
    libraryEmpty: '保存済みのモデルはありません。「モデルファイルを選択」で .vrm、.glb、または tc-storage からエクスポートした .json バンドルを開けます。',
    metaEmpty: 'モデル情報を表示するには、サイドバーに .vrm または .glb をドロップするか、「モデルファイルを選択」を使ってください。',
    metaName: '名前',
    metaAuthors: '作者',
    metaLicense: 'ライセンス',
    metaUnknown: '不明',
    expressionsEmpty: '表情を調整するには、表情付きの .vrm をサイドバーにドロップするか、「モデルファイルを選択」を使ってください。',
    noExpressions: 'このモデルには調整できる表情がありません。',
    animationEmpty: 'サンプルアバターを試すか、サイドバーから自分の .vrm アバターを読み込んでください。動きを付けるには .vrma ファイルを追加できます。',
    chooseAnimation: '.vrma アニメーションを読み込む',
    replaceAnimation: '別のアニメーションを読み込む',
    playSample: 'サンプルアニメーションを再生',
    playAnimation: 'アニメーションを再生',
    pauseAnimation: 'アニメーションを一時停止',
    removeAnimation: 'アニメーションを削除',
    animationNeedsAvatar: 'このアニメーションを再生するには、サンプルアバターを試すか .vrm ファイルを読み込んでください。',
    storageShareLinkSource: 'TC Storage でファイルやフォルダーを共有すると、共有リンクが作成されます。',
    storageOpenShareLink: '共有リンクを開く',
    storageGuidance: '共有リンクやライブルームでは、別の端末からモデルを受け取るためネットワーク接続が必要です。サイドバーの「モデルファイルを選択」で開くモデルファイルやエクスポート済みのバンドルは、この端末内で開かれ、オフラインでも使えます。',
    libraryFailed: 'ライブラリを読み込めませんでした',
    sampleFailed: 'サンプルアバターを読み込めませんでした',
    modelFailed: 'モデルファイルを読み込めませんでした',
    unsupportedFormat: '{file} は対応していない形式です。.vrm または .glb のモデルを開くか、バンドル JSON をインポートしてください。VRoid Studio では「VRMエクスポート」で .vrm ファイルを作成できます。',
    importFailed: '{file} をインポートできませんでした',
    animationFailed: 'アニメーション {file} を読み込めませんでした',
    profileLoadFailed: '共有プロフィールを読み込めませんでした',
    profileSaveFailed: 'プロフィールを保存できませんでした',
    roomJoinFailed: 'ルームに参加できませんでした。もう一度試すか、ページを再読み込みしてください。',
    webglUnavailableTitle: '3D表示を利用できません',
    webglUnavailable: 'お使いのブラウザーまたは端末で WebGL が無効になっているため、アバターを表示できません。ブラウザーの設定でハードウェアアクセラレーションを有効にするか、別のブラウザーや端末でお試しください。',
  },
  'zh-Hans': {
    language: '语言',
    subtitle: '在浏览器中使用的私密 VRM 虚拟形象查看器',
    mobileSubtitle: '浏览器内的私密 VRM 查看器',
    panels: '面板',
    resetCamera: '重置视角',
    meta: '模型详情',
    expressions: '面部表情',
    animation: '动画',
    p2p: '实时房间',
    profile: '个人资料',
    import: '存储',
    trySample: '试用示例虚拟形象',
    switchToSample: '切换到示例虚拟形象',
    sampleLoading: '正在加载示例虚拟形象…',
    retrySample: '重试加载示例',
    tryExpressions: '试试面部表情',
    resetExpressions: '重置表情',
    expressionPresets: {
      happy: '开心',
      angry: '生气',
      sad: '悲伤',
      relaxed: '放松',
      surprised: '惊讶',
    },
    viewerEmpty: '使用“{chooseModel}”打开模型或从 tc-storage 导出的 JSON 文件包。',
    viewerLibrary: '也可以从模型库中选择模型。',
    dropModel: '将模型拖放到此处',
    modelFormats: '支持 .vrm、.glb 和 JSON 文件包，也可拖放 .vrma 动画。',
    localFilesStayOnDevice: '文件在此设备上打开，离线也能使用。',
    chooseModel: '选择模型文件',
    library: '模型库',
    libraryEmpty: '还没有保存的模型。使用“选择模型文件”打开 .vrm、.glb 或从 tc-storage 导出的 .json 文件包。',
    metaEmpty: '将 .vrm 或 .glb 文件拖到侧边栏，或点击“选择模型文件”查看模型信息。',
    metaName: '名称',
    metaAuthors: '作者',
    metaLicense: '许可证',
    metaUnknown: '未知',
    expressionsEmpty: '将带有表情的 .vrm 文件拖到侧边栏，或点击“选择模型文件”显示表情滑块。',
    noExpressions: '此模型没有可调节的面部表情。',
    animationEmpty: '试用示例虚拟形象，或在侧边栏上传自己的 .vrm 虚拟形象。也可以添加 .vrma 文件来播放动作。',
    chooseAnimation: '加载 .vrma 动画',
    replaceAnimation: '加载其他动画',
    playSample: '播放示例动画',
    playAnimation: '播放动画',
    pauseAnimation: '暂停动画',
    removeAnimation: '移除动画',
    animationNeedsAvatar: '试用示例虚拟形象或上传 .vrm 文件后，即可播放此动画。',
    storageShareLinkSource: '在 TC Storage 中分享文件或文件夹时，会生成分享链接。',
    storageOpenShareLink: '打开分享链接',
    storageGuidance: '分享链接和实时房间需要网络连接，才能从其他设备接收模型。通过侧边栏中的“选择模型文件”打开的模型文件和已导出的文件包会留在此设备上，离线也能使用。',
    libraryFailed: '无法加载模型库',
    sampleFailed: '无法加载示例虚拟形象',
    modelFailed: '无法加载模型文件',
    unsupportedFormat: '{file} 的格式不受支持。请打开 .vrm 或 .glb 模型，或导入 JSON 文件包。在 VRoid Studio 中，可以使用「导出 VRM」生成 .vrm 文件。',
    importFailed: '无法导入 {file}',
    animationFailed: '无法加载动画 {file}',
    profileLoadFailed: '无法加载共享的个人资料',
    profileSaveFailed: '无法保存个人资料',
    roomJoinFailed: '无法加入房间。请重试，或重新加载页面。',
    webglUnavailableTitle: '无法使用 3D 视图',
    webglUnavailable: '你的浏览器或设备已停用 WebGL，因此无法显示虚拟形象。请在浏览器设置中启用硬件加速，或换用其他浏览器或设备。',
  },
}

export const LANGUAGE_STORAGE_KEY = 'tcvrm-language'

export function resolveLanguage(preferences: readonly string[], stored: string | null): Language {
  if (stored === 'en' || stored === 'ja' || stored === 'zh-Hans') return stored
  for (const preference of preferences) {
    const [language, scriptOrRegion, region] = preference.toLowerCase().split('-')
    if (language === 'en' || language === 'ja') return language
    if (language === 'zh' && (
      !scriptOrRegion || scriptOrRegion === 'hans' ||
      (!region && (scriptOrRegion === 'cn' || scriptOrRegion === 'sg'))
    )) return 'zh-Hans'
  }
  return 'en'
}

export function getInitialLanguage(): Language {
  let stored = null
  try {
    stored = localStorage.getItem(LANGUAGE_STORAGE_KEY)
  } catch {
    // Browser preferences still work when storage is unavailable.
  }
  return resolveLanguage(navigator.languages, stored)
}

type TouchCopy = Pick<FirstUseCopy,
  'dropModel' | 'modelFormats' | 'libraryEmpty' | 'metaEmpty' |
  'expressionsEmpty' | 'animationEmpty' | 'storageGuidance'>

const touchCopy: Record<Language, TouchCopy> = {
  en: {
    dropModel: 'Open a model',
    modelFormats: '.vrm, .glb, or bundle JSON',
    libraryEmpty: 'No saved models yet. Tap “Choose a file” to open a .vrm, .glb, or exported tc-storage .json bundle.',
    metaEmpty: 'Tap Choose a file to open a model and see its metadata.',
    expressionsEmpty: 'Tap Choose a file to open a .vrm with expressions and see its sliders.',
    animationEmpty: 'Try the sample avatar or tap Choose a file to open your own .vrm avatar. A .vrma file adds optional motion.',
    storageGuidance: 'Share links and live rooms need a network connection to receive a model from another device. Model files and exported bundles opened with Choose a file stay on this device and work offline.',
  },
  ja: {
    dropModel: 'モデルを開く',
    modelFormats: '.vrm、.glb、またはバンドル JSON',
    libraryEmpty: '保存済みのモデルはありません。「モデルファイルを選択」をタップして、.vrm、.glb、または tc-storage からエクスポートした .json バンドルを開けます。',
    metaEmpty: '「モデルファイルを選択」をタップしてモデル情報を表示できます。',
    expressionsEmpty: '「モデルファイルを選択」をタップして表情付きの .vrm を開くと、表情を調整できます。',
    animationEmpty: 'サンプルアバターを試すか、「モデルファイルを選択」をタップして自分の .vrm アバターを開いてください。動きを付けるには .vrma ファイルを追加できます。',
    storageGuidance: '共有リンクやライブルームでは、別の端末からモデルを受け取るためネットワーク接続が必要です。「モデルファイルを選択」で開くモデルファイルやエクスポート済みのバンドルは、この端末内で開かれ、オフラインでも使えます。',
  },
  'zh-Hans': {
    dropModel: '打开模型',
    modelFormats: '.vrm、.glb 或 JSON 文件包',
    libraryEmpty: '还没有保存的模型。点按“选择模型文件”打开 .vrm、.glb 或从 tc-storage 导出的 .json 文件包。',
    metaEmpty: '点按“选择模型文件”打开模型并查看模型信息。',
    expressionsEmpty: '点按“选择模型文件”打开带有表情的 .vrm 文件并显示表情滑块。',
    animationEmpty: '试用示例虚拟形象，或点按“选择模型文件”打开自己的 .vrm 虚拟形象。也可以添加 .vrma 文件来播放动作。',
    storageGuidance: '分享链接和实时房间需要网络连接，才能从其他设备接收模型。点按“选择模型文件”打开的模型文件和已导出的文件包会留在此设备上，离线也能使用。',
  },
}

export function getFirstUseCopy(language: Language): FirstUseCopy {
  const copy = firstUseCopy[language]
  return globalThis.window?.matchMedia?.('(hover: none) and (pointer: coarse)').matches
    ? { ...copy, ...touchCopy[language] }
    : copy
}
