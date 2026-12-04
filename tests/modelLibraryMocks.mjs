import { Group } from 'three'

const appImports = new Set([
  './profile/sharedStorage.js',
  './storage/library.js',
  './viewer/scene.js',
  './viewer/webglSupport.js',
])

export function resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/src/app.js') && appImports.has(specifier)) {
    return { url: import.meta.url, shortCircuit: true }
  }
  if (specifier === '@tik-choco/mistlib') {
    return { url: 'data:text/javascript,export default null', shortCircuit: true }
  }
  return nextResolve(specifier, context)
}

const noop = () => {}
export const viewer = {
  scene: new Group(),
  controls: { saveState: noop },
  applyTheme: noop,
  dispose: noop,
}
export const isWebGLAvailable = () => true
export const createViewerScene = () => viewer
export const frameModel = noop
export const resetDefaultView = noop
export const startRenderLoop = () => noop
export const getSharedStorageBackend = async () => undefined

export const models = []
export const listLibraryModels = async () => models
export const addModelToLibrary = noop
export const checksumOf = noop
export const removeModelFromLibrary = noop
