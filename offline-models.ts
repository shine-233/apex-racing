import type {createHdPack as createOnlinePack, HdProgress} from './hd-pack.ts'

// A standalone page always uses the built-in models, even on an HTTP server.
// Keep the same lifecycle as createHdPack without retaining scenes, fetching a
// manifest, or shipping GLTF / texture decoders and their worker code.
export const createHdPack: typeof createOnlinePack = (notify = () => {}) => {
  const status = (): HdProgress => ({
    state: 'offline', loaded: 0, total: 0, failed: 0, bytes: 0, totalBytes: 0,
    deferred: 0, codecs: [], fallbacks: 0, catalogAction: null, revision: 0
  })
  const unchanged = () => {}
  const update = () => notify(status())
  queueMicrotask(update)
  return {sync: unchanged, clear: update, retry: unchanged, detail: unchanged, cockpit: unchanged, scenery: unchanged, status}
}
