import { EventEmitter } from 'node:events'
import { Group } from 'three'

const appImports = new Set([
  './profile/identityStorage.js',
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
    return { url: import.meta.url, shortCircuit: true }
  }
  return nextResolve(specifier, context)
}

const noop = () => {}
export default noop
export const rooms = new Set()
export const mistEvents = new EventEmitter()
let eventCallback
export const init_with_config = () => true
export const register_event_callback = (callback) => { eventCallback = callback }
export const joinFailures = new Set()
export const join_room = (roomId) => {
  if (joinFailures.delete(roomId)) throw new Error(`Cannot join ${roomId}`)
  rooms.add(roomId)
}
export const leave_all_rooms = () => rooms.clear()
export const leave_room = (roomId) => roomId == null ? leave_all_rooms() : rooms.delete(roomId)
export const send_message = (_nodeId, bytes) => mistEvents.emit('message', JSON.parse(new TextDecoder().decode(bytes)))
export const storedBlocks = new Map()
export const storage_get = async (cid) => {
  if (!storedBlocks.has(cid)) throw new Error(`Not stored: ${cid}`)
  return storedBlocks.get(cid)
}
export const deliver = (envelope) => {
  const bytes = new TextEncoder().encode(JSON.stringify({ from: 'peer', sentAt: '', clock: 0, ...envelope }))
  eventCallback?.(0, 'peer', bytes, envelope.roomId)
}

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
export const getIdentityStore = async () => undefined
export const getSharedStorageBackend = async () => undefined

export const models = []
export const listLibraryModels = async () => models
export const addModelToLibrary = async (file) => file
export const updateLibraryModel = async (id, patch) => {
  const current = models.find((model) => model.id === id)
  return current && { ...current, ...patch }
}
export const checksumOf = noop
export const removeModelFromLibrary = noop
