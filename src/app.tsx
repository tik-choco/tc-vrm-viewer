import { canRecoverFromFileError, FileErrorBanner, type ViewerError } from './components/FileErrorBanner.js'
import { getModelFileRoute } from './modelFileRoute.js'
import { shouldAutoLoadSample } from './shouldAutoLoadSample.js'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { JSX } from 'preact'
import { Box, FileText, Film, FolderDown, Info, Monitor, Moon, Smile, Sun, User, Wifi } from 'lucide-preact'
import type { VRM } from '@pixiv/three-vrm'
import { getFirstUseCopy, getInitialLanguage, getWelcomeInstructions, languageNames, LANGUAGE_STORAGE_KEY, type Language } from './firstUseCopy.js'
import { DropZone } from './components/DropZone.js'
import { ModelLibrary } from './components/ModelLibrary.js'
import { ExpressionPanel } from './components/ExpressionPanel.js'
import { AnimationPanel } from './components/AnimationPanel.js'
import { MetaPanel } from './components/MetaPanel.js'
import { RoomPanel } from './components/RoomPanel.js'
import { ProfilePanel } from './components/ProfilePanel.js'
import { TcStorageImportPanel } from './components/TcStorageImportPanel.js'
import { createViewerScene, frameModel, resetDefaultView, startRenderLoop, type ViewerScene } from './viewer/scene.js'
import { ResetCameraButton } from './components/ResetCameraButton.js'
import { WebGLUnavailableNotice } from './components/WebGLUnavailableNotice.js'
import { isWebGLAvailable } from './viewer/webglSupport.js'
import { disposeModel, loadModelFromBytes, vrmMetaSummary, type LoadedModel, type VrmMeta } from './viewer/vrmLoader.js'
import { createAutoBlink, getExpressionWeight, listExpressionNames, setExpressionWeight } from './viewer/expressions.js'
import { createSampleAnimation, loadVrmAnimationFromBytes, playVrmAnimation, type VRMAnimation, type VrmAnimationHandle } from './viewer/vrmAnimation.js'
import { createIdleMotion } from './viewer/idleMotion.js'
import { parseBundleJson, bytesFromDataUrl, bytesToDataUrl } from './storage/bundleImport.js'
import { addModelToLibrary, checksumOf, listLibraryModels, removeModelFromLibrary, updateLibraryModel, type ModelDetailsPatch } from './storage/library.js'
import type { FileRecord, ModelTerms } from './storage/domain.js'
import { evaluateModelUsage } from './avatarUsage.js'
import { modelLicense, substituteStatus } from './share/modelSharing.js'
import { readVrmMeta, type AvatarMeta } from './storage/vrmMeta.js'
import { getOrCreateNodeId, joinRoomReceiveOnly, loadMistModule } from './p2p/p2pMist.js'
import type { MistModule, ShareProfile } from './p2p/p2pTypes.js'
import { ensureSharedDidIdentity } from './profile/didIdentity.js'
import { getIdentityStore } from './profile/identityStorage.js'
import { getSharedStorageBackend, type SharedStorageBackend } from './profile/sharedStorage.js'
import { getEffectiveProfile, loadSharedProfile, saveSharedProfile, type SharedProfile } from './profile/sharedProfile.js'

type Tab = 'meta' | 'expressions' | 'animation' | 'p2p' | 'profile' | 'import'
type ReportFileResult = (error: ViewerError | undefined) => void
type ModelLoadOptions = { libraryId?: string; reportResult?: ReportFileResult }

// The bundled sample is provided for local preview by TC Avatar.
const sampleTerms: ModelTerms = { overrides: { selfUse: 'allowed' } }

const TABS: { id: Tab; icon: typeof Info }[] = [
  { id: 'meta', icon: Info },
  { id: 'expressions', icon: Smile },
  { id: 'animation', icon: Film },
  { id: 'p2p', icon: Wifi },
  { id: 'profile', icon: User },
  { id: 'import', icon: FolderDown },
]


const LAST_MODEL_STORAGE_KEY = 'tcvrm-last-model-id'

function getLastModelId(): string | null {
  try {
    return localStorage.getItem(LAST_MODEL_STORAGE_KEY)
  } catch {
    return null
  }
}

function setLastModelId(id: string | undefined): void {
  try {
    if (id) localStorage.setItem(LAST_MODEL_STORAGE_KEY, id)
    else localStorage.removeItem(LAST_MODEL_STORAGE_KEY)
  } catch {
    /* storage may be unavailable (private mode); the app still works, just without restoring on next launch */
  }
}

type Theme = 'light' | 'dark' | 'system'

const THEME_STORAGE_KEY = 'tcvrm-theme'

function isTheme(value: string | null): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system'
}

function getStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

/** 'system' clears data-theme so the prefers-color-scheme fallback in styles.css takes over; explicit choices set it. */
function applyDocumentTheme(theme: Theme): void {
  if (theme === 'system') {
    document.documentElement.removeAttribute('data-theme')
  } else {
    document.documentElement.dataset.theme = theme
  }
}

/** The theme actually in effect: 'system' resolved against the OS scheme, for consumers (the 3D viewer) that only know light/dark. */
function resolveTheme(theme: Theme): 'light' | 'dark' {
  if (theme === 'system') {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return theme
}

/** Some devices report WebGL support but still fail to create a renderer, so guard setup too. */
function tryCreateViewerScene(host: HTMLElement): ViewerScene | null {
  try {
    return createViewerScene(host)
  } catch (err) {
    console.error(err)
    return null
  }
}

export function App(): JSX.Element {
  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const modelPickerRef = useRef<HTMLInputElement>(null)
  const viewerRef = useRef<ViewerScene | null>(null)
  const currentModelRef = useRef<LoadedModel | undefined>(undefined)
  const modelLoadIdRef = useRef(0)
  const fileBatchIdRef = useRef(0)
  const localModelChosenRef = useRef(false)
  const autoBlinkStepRef = useRef<((delta: number) => void) | null>(null)
  const mistRef = useRef<MistModule | undefined>(undefined)
  const animationHandleRef = useRef<VrmAnimationHandle | null>(null)
  const currentAnimationRef = useRef<VRMAnimation | undefined>(undefined)
  const idleMotionStepRef = useRef<((delta: number) => void) | null>(null)

  const [models, setModels] = useState<FileRecord[]>([])
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  const [sampleLoading, setSampleLoading] = useState(false)
  const [isSampleModel, setIsSampleModel] = useState(false)
  /** License metadata read from the shown file itself; null when the file has none. */
  const [currentVrmMeta, setCurrentVrmMeta] = useState<AvatarMeta | null>(null)
  const [isAvatarModel, setIsAvatarModel] = useState(false)
  const [editingId, setEditingId] = useState<string | undefined>(undefined)
  const [meta, setMeta] = useState<VrmMeta | undefined>(undefined)
  const [expressionNames, setExpressionNames] = useState<string[]>([])
  const [weights, setWeights] = useState<Record<string, number>>({})
  const [autoBlink, setAutoBlink] = useState(true)
  const [animationName, setAnimationName] = useState<string | undefined>(undefined)
  const [animationPlaying, setAnimationPlaying] = useState(false)
  const [tab, setTab] = useState<Tab>('meta')
  const expressionsTabRef = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState<ViewerError>()
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [language, setLanguage] = useState(getInitialLanguage)
  const copy = getFirstUseCopy(language)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const changeLanguage = (next: Language) => {
    setLanguage(next)
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
    } catch {
      // The current language still applies when storage is unavailable.
    }
  }

  const [mistAvailable, setMistAvailable] = useState(false)
  const [roomId, setRoomId] = useState('')
  const [connected, setConnected] = useState(false)
  const leaveLiveRoomRef = useRef<(() => void) | undefined>(undefined)
  const [lastSenderProfile, setLastSenderProfile] = useState<ShareProfile | undefined>(undefined)

  const [did, setDid] = useState<string | undefined>(undefined)
  const [sharedProfile, setSharedProfile] = useState<SharedProfile | undefined>(undefined)
  const [sharedBackend, setSharedBackend] = useState<SharedStorageBackend | undefined>(undefined)
  /** Stable node id, resolved once and reused for both mistlib storage init and room joins (mistlib's runtime is a singleton). */
  const [nodeId] = useState(() => getOrCreateNodeId())

  const [theme, setTheme] = useState<Theme>(() => getStoredTheme())

  useEffect(() => {
    applyDocumentTheme(theme)
    viewerRef.current?.applyTheme(resolveTheme(theme))
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      /* storage may be unavailable (private mode); the in-memory theme still applies */
    }
    if (theme !== 'system') return
    // Follow OS theme changes live while 'system' is selected.
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => viewerRef.current?.applyTheme(resolveTheme(theme))
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [theme])

  useEffect(() => {
    const host = canvasHostRef.current
    if (!host) return
    const viewer = isWebGLAvailable() ? tryCreateViewerScene(host) : null
    if (!viewer) {
      setWebglUnavailable(true)
      return
    }
    viewerRef.current = viewer
    viewer.applyTheme(resolveTheme(theme))
    const stop = startRenderLoop(viewer, (delta) => {
      const model = currentModelRef.current
      if (!model?.scene.visible) return
      if (model?.kind === 'vrm') {
        animationHandleRef.current?.mixer.update(delta)
        idleMotionStepRef.current?.(delta)
        model.vrm.update(delta)
        autoBlinkStepRef.current?.(delta)
      } else {
        model?.mixer?.update(delta)
      }
    })
    return () => {
      stop()
      stopVrmAnimation()
      if (currentModelRef.current) disposeModel(currentModelRef.current)
      currentModelRef.current = undefined
      viewerRef.current = null
      viewer.dispose()
    }
  }, [])

  useEffect(() => {
    listLibraryModels()
      .then((loaded) => {
        setModels((current) => [...current, ...loaded.filter((model) => !current.some(({ id }) => id === model.id))])
        if (localModelChosenRef.current || modelLoadIdRef.current !== 0) return
        if (loaded.length === 0) {
          if (!viewerRef.current || !shouldAutoLoadSample(window.location)) return
          void handleTrySample()
          const url = new URL(window.location.href)
          if (url.searchParams.has('sample')) url.searchParams.delete('sample')
          if (url.hash === '#sample') url.hash = ''
          window.history.replaceState(window.history.state, '', url)
          return
        }
        const lastId = getLastModelId()
        const restoreTarget = loaded.find((model) => model.id === lastId) ?? loaded[0]
        handleSelectModel(restoreTarget)
      })
      .catch(() => setError({ key: 'libraryFailed' }))
  }, [])

  useEffect(() => {
    loadMistModule().then((mist) => {
      mistRef.current = mist
      setMistAvailable(Boolean(mist))
    })
    return () => leaveLiveRoomRef.current?.()
  }, [])

  useEffect(() => {
    getIdentityStore(nodeId)
      .then((store) => ensureSharedDidIdentity({ store }))
      .then((identity) => setDid(identity.did))
      .catch(() => setError({ key: 'profileLoadFailed' }))
    getSharedStorageBackend(nodeId).then((backend) => {
      setSharedBackend(backend)
      loadSharedProfile(backend)
        .then(setSharedProfile)
        .catch(() => setError({ key: 'profileLoadFailed' }))
    })
  }, [])

  const stopVrmAnimation = () => {
    const handle = animationHandleRef.current
    if (!handle) return
    handle.mixer.stopAllAction()
    handle.mixer.uncacheRoot(handle.mixer.getRoot())
    animationHandleRef.current = null
  }

  const applyAnimationToVrm = (vrm: VRM) => {
    stopVrmAnimation()
    if (!currentAnimationRef.current) {
      idleMotionStepRef.current = createIdleMotion(vrm)
      return
    }
    idleMotionStepRef.current = null
    const handle = playVrmAnimation(vrm, currentAnimationRef.current)
    animationHandleRef.current = handle
    setAnimationPlaying(true)
  }

  const showModel = async (
    source: Uint8Array | URL | string,
    fileName: string,
    { libraryId, reportResult = setError }: ModelLoadOptions = {},
  ) => {
    const viewer = viewerRef.current
    const loadId = ++modelLoadIdRef.current
    try {
      let bytes: Uint8Array
      if (source instanceof URL) {
        const response = await fetch(source)
        if (!response.ok) throw new Error('Sample unavailable')
        bytes = new Uint8Array(await response.arrayBuffer())
        if (viewerRef.current !== viewer || modelLoadIdRef.current !== loadId) return
      } else {
        bytes = typeof source === 'string' ? bytesFromDataUrl(source) : source
      }
      const fileMeta = readVrmMeta(bytes)
      const identifiedAvatar = Boolean(fileMeta) || /\.vrm$/i.test(fileName)
      if (!viewer) {
        setMeta({ name: fileMeta?.title ?? fileName, authors: fileMeta?.authors ?? [], licenseUrl: fileMeta?.licenseUrl, licenseName: fileMeta?.licenseName })
        setCurrentVrmMeta(fileMeta)
        setIsAvatarModel(identifiedAvatar)
        setIsSampleModel(source instanceof URL)
        setSelectedId(libraryId)
        setLastModelId(libraryId)
        reportResult(undefined)
        return
      }
      const model = await loadModelFromBytes(bytes)
      if (viewerRef.current !== viewer || modelLoadIdRef.current !== loadId) {
        disposeModel(model)
        return
      }
      const previous = currentModelRef.current
      stopVrmAnimation()
      if (previous) disposeModel(previous)
      currentModelRef.current = model
      model.scene.visible = false
      viewer.scene.add(model.scene)
      setIsSampleModel(source instanceof URL)
      setCurrentVrmMeta(fileMeta)
      setIsAvatarModel(identifiedAvatar || model.kind === 'vrm')

      if (model.kind === 'vrm') {
        if (previous?.kind === 'gltf') viewer.controls.reset()
        const { vrm } = model
        setMeta(vrmMetaSummary(vrm))
        const names = listExpressionNames(vrm)
        setExpressionNames(names)
        setWeights(Object.fromEntries(names.map((name) => [name, getExpressionWeight(vrm, name)])))
        autoBlinkStepRef.current = autoBlink ? createAutoBlink(vrm) : null
        applyAnimationToVrm(vrm)
      } else {
        if (previous?.kind !== 'gltf') viewer.controls.saveState()
        frameModel(viewer, model.size)
        setMeta({ name: fileName || model.name, authors: [] })
        setExpressionNames([])
        setWeights({})
        autoBlinkStepRef.current = null
        idleMotionStepRef.current = null
        setAnimationPlaying(false)
      }
      setSelectedId(libraryId)
      if (libraryId) setLastModelId(libraryId)
      reportResult(undefined)
      return model
    } catch {
      if (viewerRef.current === viewer && modelLoadIdRef.current === loadId) {
        reportResult({ key: source instanceof URL ? 'sampleFailed' : 'modelFailed' })
      }
    }
  }

  const handleTrySample = async () => {
    setSampleLoading(true)
    try {
      const url = new URL(`${import.meta.env.BASE_URL}sample-avatar.vrm`, window.location.href)
      await showModel(url, 'Sample Avatar')
    } finally {
      setSampleLoading(false)
    }
  }

  const handleFiles = async (files: File[]) => {
    const batchId = ++fileBatchIdRef.current
    let batchError: ViewerError | undefined
    let hasResult = false
    const reportBatchResult: ReportFileResult = (fileError) => {
      hasResult = true
      if (fileError !== undefined) batchError = fileError
    }

    if (files.some((file) => getModelFileRoute(file.name) === 'model')) localModelChosenRef.current = true
    for (const file of files) {
      const route = getModelFileRoute(file.name)
      if (route === 'unsupportedFormat') {
        reportBatchResult({ key: route, file: file.name })
        continue
      }
      if (route === 'animation') {
        await handleLoadAnimationFile(file, reportBatchResult)
        continue
      }
      try {
        if (route === 'bundle') {
          const text = await file.text()
          const modelFiles = parseBundleJson(text)
          if (modelFiles.length === 0) throw new Error('Bundle contains no importable models')
          for (const modelFile of modelFiles) {
            const dataUrl = bytesToDataUrl(modelFile.bytes, modelFile.mimeType)
            const checksum = await checksumOf(modelFile.bytes)
            const record = await addModelToLibrary({ name: modelFile.name, mimeType: modelFile.mimeType, size: modelFile.size, dataUrl, checksum })
            setModels((prev) => [record, ...prev])
          }
          reportBatchResult(undefined)
        } else {
          const bytes = new Uint8Array(await file.arrayBuffer())
          const model = await showModel(bytes, file.name, { reportResult: reportBatchResult })
          if (!model && viewerRef.current) continue
          const dataUrl = bytesToDataUrl(bytes, 'model/gltf-binary')
          const checksum = await checksumOf(bytes)
          const record = await addModelToLibrary({ name: file.name, mimeType: 'model/gltf-binary', size: bytes.byteLength, dataUrl, checksum })
          setModels((prev) => [record, ...prev])
          if (currentModelRef.current !== model) continue
          setSelectedId(record.id)
          setLastModelId(record.id)
        }
      } catch {
        reportBatchResult({ key: 'importFailed', file: file.name })
      }
    }
    if (hasResult && fileBatchIdRef.current === batchId) setError(batchError)
  }

  const handleSelectModel = (model: FileRecord) => {
    if (!model.dataUrl) return
    return showModel(model.dataUrl, model.name, { libraryId: model.id })
  }

  const handleImportTcStorageFile = async (file: FileRecord) => {
    if (!file.dataUrl) throw new Error(`${file.name} has no content to import`)
    const bytes = bytesFromDataUrl(file.dataUrl)
    const checksum = file.checksum || (await checksumOf(bytes))
    const record = await addModelToLibrary({ name: file.name, mimeType: file.mimeType || 'model/gltf-binary', size: file.size, dataUrl: file.dataUrl, checksum, credit: file.credit })
    setModels((prev) => [record, ...prev])
    await showModel(bytes, record.name, { libraryId: record.id })
  }

  const handleSaveDetails = async (model: FileRecord, patch: ModelDetailsPatch) => {
    const updated = await updateLibraryModel(model.id, patch)
    if (updated) setModels((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    setEditingId((current) => (current === model.id ? undefined : current))
  }

  const handleRemoveModel = async (model: FileRecord) => {
    await removeModelFromLibrary(model.id)
    if (editingId === model.id) setEditingId(undefined)
    setModels((prev) => prev.filter((item) => item.id !== model.id))
    if (selectedId === model.id) {
      setSelectedId(undefined)
      setLastModelId(undefined)
    }
  }

  const handleExpressionChange = (name: string, weight: number) => {
    const model = currentModelRef.current
    if (model?.kind !== 'vrm') return
    setExpressionWeight(model.vrm, name, weight)
    setWeights((prev) => ({ ...prev, [name]: weight }))
  }

  const handleToggleAutoBlink = (enabled: boolean) => {
    setAutoBlink(enabled)
    const model = currentModelRef.current
    autoBlinkStepRef.current = enabled && model?.kind === 'vrm' ? createAutoBlink(model.vrm) : null
  }

  const selectAnimation = (name: string, animation: VRMAnimation, reportResult: ReportFileResult = setError) => {
    currentAnimationRef.current = animation
    setAnimationName(name)
    const model = currentModelRef.current
    if (model?.kind === 'vrm') applyAnimationToVrm(model.vrm)
    reportResult(undefined)
  }

  const handlePlaySample = () => selectAnimation('Sample sway', createSampleAnimation())

  const handleLoadAnimationFile = async (file: File, reportResult: ReportFileResult = setError) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const animation = await loadVrmAnimationFromBytes(bytes)
      selectAnimation(file.name, animation, reportResult)
    } catch {
      reportResult({ key: 'animationFailed', file: file.name })
    }
  }

  const handleToggleAnimationPlaying = (playing: boolean) => {
    const action = animationHandleRef.current?.action
    if (!action) return
    action.paused = !playing
    setAnimationPlaying(playing)
  }

  const handleClearAnimation = () => {
    stopVrmAnimation()
    currentAnimationRef.current = undefined
    setAnimationName(undefined)
    setAnimationPlaying(false)
    const model = currentModelRef.current
    idleMotionStepRef.current = model?.kind === 'vrm' ? createIdleMotion(model.vrm) : null
  }

  const handleResetCamera = () => {
    const viewer = viewerRef.current
    const model = currentModelRef.current
    if (!viewer || !model) return
    if (model.kind === 'gltf') frameModel(viewer, model.size)
    else resetDefaultView(viewer)
  }

  const handleJoinRoom = (nextRoomId: string) => {
    const mist = mistRef.current
    if (!mist) return
    const leavePreviousRoom = leaveLiveRoomRef.current
    leaveLiveRoomRef.current = joinRoomReceiveOnly(mist, nodeId, nextRoomId, (envelope) => {
      if (envelope.senderProfile) setLastSenderProfile(envelope.senderProfile)
      const file = envelope.type === 'file-share' ? envelope.file : undefined
      if (!file?.dataUrl) return
      addModelToLibrary({ name: file.name, mimeType: file.mimeType, size: file.size, dataUrl: file.dataUrl, checksum: file.checksum, credit: typeof file.credit === 'string' ? file.credit : undefined })
        .then((record) => setModels((prev) => [record, ...prev]))
        .catch(() => setError({ key: 'importFailed', file: file.name }))
    })
    leavePreviousRoom?.()
    setRoomId(nextRoomId)
    setConnected(true)
  }

  const handleLeaveRoom = () => {
    leaveLiveRoomRef.current?.()
    leaveLiveRoomRef.current = undefined
    setConnected(false)
    setLastSenderProfile(undefined)
  }

  const handleSaveProfile = async (input: { name: string; avatarBlob?: File }) => {
    try {
      const profile = await saveSharedProfile({ name: input.name, did: did ?? '', avatarBlob: input.avatarBlob }, sharedBackend)
      setSharedProfile(profile)
      setError(undefined)
    } catch {
      setError({ key: 'profileSaveFailed' })
    }
  }

  const selectedModel = models.find((model) => model.id === selectedId)
  const usage = selectedModel ? modelLicense(selectedModel).usage : evaluateModelUsage({ meta: currentVrmMeta, terms: isSampleModel ? sampleTerms : undefined })
  const previewBlocked = Boolean(meta) && (isAvatarModel ? usage.mode === 'blocked' : usage.selfUse.verdict === 'deny')
  const hasPreview = Boolean(currentModelRef.current) && !previewBlocked
  useLayoutEffect(() => {
    if (currentModelRef.current) currentModelRef.current.scene.visible = hasPreview
  })
  const effectiveProfile = getEffectiveProfile(sharedProfile, { name: 'Local user' })
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined)
  useEffect(() => {
    if (!effectiveProfile.avatar) {
      setAvatarUrl(undefined)
      return
    }
    const url = URL.createObjectURL(effectiveProfile.avatar)
    setAvatarUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [effectiveProfile.avatar])

  return (
    <div class="app-shell">
      <header class="app-bar">
        <div class="app-bar__brand">
          <span class="app-bar__logo" aria-hidden="true">
            <Box size={18} />
          </span>
          <div>
            <div class="app-bar__title">TC Avatar</div>
            <div class="app-bar__subtitle">
              <span class="app-bar__subtitle-full">{copy.subtitle}</span>
              <span class="app-bar__subtitle-short">{copy.mobileSubtitle}</span>
            </div>
          </div>
        </div>
        <div class="app-bar__spacer" />
        <div class="app-bar__actions">
          <select
            class="language-select"
            aria-label={copy.language}
            value={language}
            onChange={(event) => changeLanguage(event.currentTarget.value as Language)}
          >
            {Object.entries(languageNames).map(([id, name]) => (
              <option key={id} value={id} lang={id}>{name}</option>
            ))}
          </select>
          <div class="theme-switch" role="group" aria-label="Theme">
            <button
              type="button"
              aria-pressed={theme === 'light'}
              aria-label="Light theme"
              title="Light theme"
              onClick={() => setTheme('light')}
            >
              <Sun size={16} />
            </button>
            <button
              type="button"
              aria-pressed={theme === 'system'}
              aria-label="Match system theme"
              title="Match system theme"
              onClick={() => setTheme('system')}
            >
              <Monitor size={16} />
            </button>
            <button
              type="button"
              aria-pressed={theme === 'dark'}
              aria-label="Dark theme"
              title="Dark theme"
              onClick={() => setTheme('dark')}
            >
              <Moon size={16} />
            </button>
          </div>
          {import.meta.env?.PROD && (
            <a
              class="icon-button"
              href={`${import.meta.env.BASE_URL}third-party-licenses.txt`}
              aria-label="Third-party licenses"
              title="Third-party licenses"
            >
              <FileText size={18} aria-hidden="true" />
            </a>
          )}
          <a
            class="icon-button"
            href="https://github.com/tik-choco/tc-vrm-viewer"
            target="_blank"
            rel="noreferrer"
            aria-label="View source on GitHub"
            title="View source on GitHub"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58 0-.29-.01-1.06-.02-2.08-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.21.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.34-5.47-5.95 0-1.31.47-2.39 1.24-3.23-.12-.3-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.77.84 1.24 1.92 1.24 3.23 0 4.62-2.81 5.64-5.49 5.94.43.37.81 1.1.81 2.22 0 1.6-.01 2.9-.01 3.29 0 .32.22.7.83.58C20.56 22.29 24 17.8 24 12.5 24 5.87 18.63.5 12 .5Z" />
            </svg>
          </a>
        </div>
      </header>
      <div class="app-body">
        <main class="viewer-host" ref={canvasHostRef}>
          <ResetCameraButton copy={copy} hasModel={hasPreview} onReset={handleResetCamera} />
          {webglUnavailable ? (
            <WebGLUnavailableNotice copy={copy} />
          ) : previewBlocked ? (
            <div class="viewer-hint viewer-hint--empty" role="status">{copy.usagePreviewBlocked}</div>
          ) : hasPreview ? (
            <div class="viewer-hint">
              {isSampleModel && currentModelRef.current?.kind === 'vrm' && !animationName && (
                <button class="btn btn--primary btn--sm" type="button" onClick={handlePlaySample}>
                  {copy.playSample}
                </button>
              )}
              {isSampleModel && expressionNames.length > 0 && tab !== 'expressions' && (
                <button class="btn btn--primary btn--sm" type="button" onClick={() => {
                  setTab('expressions')
                  expressionsTabRef.current?.focus()
                }}>
                  {copy.tryExpressions}
                </button>
              )}
              <span class="viewer-hint__mouse">Left-click and drag to orbit</span>
              <span class="viewer-hint__touch">Drag with one finger to orbit</span>
            </div>
          ) : (
            <div class="viewer-hint viewer-hint--empty">
              {!canRecoverFromFileError(error, false) && (
                <button class="btn btn--primary btn--sm" type="button" onClick={handleTrySample} disabled={sampleLoading}>
                  {sampleLoading ? copy.sampleLoading : copy.trySample}
                </button>
              )}
              <span>{getWelcomeInstructions(copy, models.length)}</span>
            </div>
          )}
        </main>
        <aside class="sidebar">
          <DropZone copy={copy} onFiles={handleFiles} inputRef={modelPickerRef} />
          {error && (
            <FileErrorBanner
              copy={copy}
              error={error}
              hasModel={hasPreview}
              sampleLoading={sampleLoading}
              onChooseModel={() => modelPickerRef.current?.click()}
              onTrySample={handleTrySample}
              onLoadAnimation={handleLoadAnimationFile}
            />
          )}
          <ModelLibrary
            copy={copy}
            models={models}
            selectedId={selectedId}
            editingId={editingId}
            onSelect={handleSelectModel}
            onRemove={handleRemoveModel}
            onEdit={(model) => setEditingId(model?.id)}
            onSaveDetails={handleSaveDetails}
          />
        </aside>
      <aside class="side-panel">
        <nav class="side-panel__tabs" role="tablist" aria-label={copy.panels}>
          {TABS.map(({ id, icon: Icon }) => (
            <button
              key={id}
              ref={id === 'expressions' ? expressionsTabRef : undefined}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{copy[id]}</span>
            </button>
          ))}
        </nav>
        <div class="side-panel__content anim-in" key={tab}>
          {tab === 'meta' && (
            <MetaPanel
              copy={copy}
              meta={meta}
              usage={meta ? usage : undefined}
              vrmMeta={currentVrmMeta}
              model={selectedModel}
              substitute={selectedModel ? substituteStatus(selectedModel, models) : undefined}
              onEditDetails={selectedModel ? () => setEditingId(selectedModel.id) : undefined}
              hasModel={hasPreview}
              sampleLoading={sampleLoading}
              onChooseModel={() => modelPickerRef.current?.click()}
              onTrySample={handleTrySample}
            />
          )}
          {tab === 'expressions' && (
            <ExpressionPanel
              copy={copy}
              hasModel={hasPreview}
              expressionNames={hasPreview ? expressionNames : []}
              weights={weights}
              onChange={handleExpressionChange}
              autoBlink={autoBlink}
              onToggleAutoBlink={handleToggleAutoBlink}
              sampleLoading={sampleLoading}
              onChooseModel={() => modelPickerRef.current?.click()}
              onTrySample={handleTrySample}
            />
          )}
          {tab === 'animation' && (
            <AnimationPanel
              copy={copy}
              animationName={animationName}
              isPlaying={animationPlaying}
              hasModel={hasPreview && currentModelRef.current?.kind === 'vrm'}
              sampleLoading={sampleLoading}
              onChooseModel={() => modelPickerRef.current?.click()}
              onTrySample={handleTrySample}
              onPlaySample={handlePlaySample}
              onLoadFile={handleLoadAnimationFile}
              onTogglePlaying={handleToggleAnimationPlaying}
              onClear={handleClearAnimation}
            />
          )}
          {tab === 'p2p' && (
            <RoomPanel
              copy={copy}
              mistAvailable={mistAvailable}
              roomId={roomId}
              connected={connected}
              lastSenderProfile={lastSenderProfile}
              onJoin={handleJoinRoom}
              onLeave={handleLeaveRoom}
            />
          )}
          {tab === 'profile' && (
            <ProfilePanel storageAvailable={Boolean(sharedBackend)} name={effectiveProfile.name} did={did} avatarUrl={avatarUrl} onSave={handleSaveProfile} />
          )}
          {tab === 'import' && (
            <TcStorageImportPanel
              copy={copy}
              mistAvailable={mistAvailable}
              mist={mistRef.current}
              nodeId={nodeId}
              did={did}
              onImportFile={handleImportTcStorageFile}
            />
          )}
        </div>
      </aside>
      </div>
    </div>
  )
}
