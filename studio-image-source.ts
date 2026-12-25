import {Cache, CubeTextureLoader, ImageBitmapLoader, LoadingManager, TextureLoader, type Texture} from 'three'

// Keep cache ownership local to a single environment selection. In particular,
// never switch on Three's process-wide URL cache for the game's streamed packs.
const manager = new LoadingManager()
const maxFace = 1024

export async function readStudioImage(file: File, signal: AbortSignal) {
  signal.throwIfAborted()
  const url = URL.createObjectURL(file)
  let texture: Texture | undefined
  let bitmap: ImageBitmap | undefined
  try {
    if (typeof createImageBitmap === 'function') {
      try { bitmap = await new ImageBitmapLoader(manager).loadAsync(url) }
      catch { signal.throwIfAborted() }
    }
    if (!bitmap) texture = await new TextureLoader(manager).loadAsync(url)
    signal.throwIfAborted()
    const image = bitmap ?? texture!.image as HTMLImageElement
    return {image, close() { bitmap?.close(); texture?.dispose() }}
  } catch (error) {
    bitmap?.close()
    texture?.dispose()
    throw error
  } finally {
    Cache.remove(url)
    URL.revokeObjectURL(url)
  }
}

// PNG stores dimensions before the image data. Only decode six images together
// when the total pixel budget is known. Larger cubemaps still use the sequential
// downsampling path shared with HDR/EXR and other ordinary image formats.
export async function compactCube(files: File[], limit: number, signal: AbortSignal,
  progress: (text: string) => void) {
  if (files.length !== 6 || !files.every(file => /\.png$/i.test(file.name) && file.size >= 33 && file.size <= 8*1024*1024)) return
  const headers = await Promise.all(files.map(file => file.slice(0,24).arrayBuffer()))
  signal.throwIfAborted()
  const n = new DataView(headers[0]).getUint32(16)
  if (!n || n > Math.min(maxFace,limit) || !headers.every(header => {
    const v = new DataView(header)
    return v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && v.getUint32(8) === 13 &&
      v.getUint32(12) === 0x49484452 && v.getUint32(16) === n && v.getUint32(20) === n
  })) return
  const urls = files.map(file => URL.createObjectURL(file))
  const batch = new LoadingManager()
  batch.onProgress = (_, loaded, total) => {
    if (!signal.aborted) progress('正在读取六面图　' + loaded + ' / ' + total)
  }
  let loaded: Texture | undefined
  try {
    const texture = await new CubeTextureLoader(batch).loadAsync(urls)
    loaded = texture
    signal.throwIfAborted()
    if (texture.images.some((face: HTMLImageElement) => face.naturalWidth !== n || face.naturalHeight !== n)) {
      texture.dispose()
      return
    }
    return {texture, dispose: () => texture.dispose()}
  } catch (error) {
    loaded?.dispose()
    throw error
  } finally {
    for (const url of urls) {
      Cache.remove(url)
      URL.revokeObjectURL(url)
    }
  }
}

// Face order changes in the editor reference the same File objects. A weak
// key maps file identities to a bounded cache of decoded images.
export function createFaceCache() {
  const entries = Object.create(Cache) as typeof Cache
  entries.enabled = true
  entries.files = Object.create(null)
  const ids = new WeakMap<File, number>()
  let serial = 0, pixels = 0
  const keys: string[] = []
  function key(file: File, limit: number) {
    if (!ids.has(file)) ids.set(file, ++serial)
    return 'face_' + ids.get(file) + '_' + limit
  }
  function clear() {
    keys.length = pixels = 0
    entries.clear()
  }
  return {
    clear,
    get(file: File, limit: number) {
      return entries.get(key(file,limit)) as {image: HTMLCanvasElement | HTMLImageElement, originalSize: number} | undefined
    },
    put(file: File, limit: number, image: HTMLCanvasElement | HTMLImageElement, originalSize: number) {
      const area = image.width * image.height
      const id = key(file, limit)
      if (area > 1024 * 1024 || entries.get(id)) return false
      while (keys.length && (pixels + area > 6 * 1024 * 1024 || keys.length >= 6)) {
        const first = keys.shift()!
        const old = entries.get(first).image
        pixels -= old.width * old.height
        entries.remove(first)
      }
      entries.add(id, {image,originalSize})
      keys.push(id)
      pixels += area
      return true
    }
  }
}
