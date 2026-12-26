import {execFile} from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import {resolveEffectiveProxy} from './network.js'
import {extractSafeFolderSlug} from './router.js'

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export type TikTokSlideshow = {
  title: string
  images: string[]
  audioUrl?: string
}

function pickUrlFromImageEntry(entry: unknown): string | undefined {
  if (!entry || typeof entry !== 'object') return undefined
  const obj = entry as Record<string, unknown>
  const nested = obj.imageURL
  if (nested && typeof nested === 'object') {
    const list = (nested as Record<string, unknown>).urlList
    if (Array.isArray(list)) {
      const hit = list.find((u): u is string => typeof u === 'string' && u.startsWith('http'))
      if (hit) return hit
    }
  }
  const directList = obj.urlList
  if (Array.isArray(directList)) {
    const hit = directList.find((u): u is string => typeof u === 'string' && u.startsWith('http'))
    if (hit) return hit
  }
  return undefined
}

/**
 * Pure HTML parser for TikTok /photo/ slideshows.
 * Reads __UNIVERSAL_DATA_FOR_REHYDRATION__ (or legacy SIGI_STATE) JSON embedded in the page.
 */
export function extractTikTokSlidesFromHtml(html: string): TikTokSlideshow | null {
  const universalMatch = /<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i.exec(html)
  if (universalMatch?.[1]) {
    try {
      const data = JSON.parse(universalMatch[1]) as Record<string, unknown>
      const scope = data.__DEFAULT_SCOPE__ as Record<string, unknown> | undefined
      const detail = scope?.['webapp.video-detail'] as Record<string, unknown> | undefined
      const itemInfo = detail?.itemInfo as Record<string, unknown> | undefined
      const itemStruct = itemInfo?.itemStruct as Record<string, unknown> | undefined
      if (itemStruct) {
        const imagePost = itemStruct.imagePost as Record<string, unknown> | undefined
        const rawImages = Array.isArray(imagePost?.images) ? imagePost.images : []
        const images = rawImages.map(pickUrlFromImageEntry).filter((u): u is string => Boolean(u))
        const music = itemStruct.music as Record<string, unknown> | undefined
        const audioUrl = typeof music?.playUrl === 'string' && music.playUrl.startsWith('http') ? music.playUrl : undefined
        const title = typeof itemStruct.desc === 'string' && itemStruct.desc.trim() ? itemStruct.desc.trim() : 'tiktok-photo'
        if (images.length > 0 || audioUrl) {
          return {title, images, audioUrl}
        }
      }
    } catch {
      // fall through to SIGI_STATE
    }
  }

  const sigiMatch = /<script[^>]*id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/i.exec(html)
  if (sigiMatch?.[1]) {
    try {
      const data = JSON.parse(sigiMatch[1]) as Record<string, unknown>
      const itemModule = data.ItemModule as Record<string, Record<string, unknown>> | undefined
      if (itemModule) {
        const first = Object.values(itemModule)[0]
        if (first) {
          const imagePost = first.imagePost as Record<string, unknown> | undefined
          const rawImages = Array.isArray(imagePost?.images) ? imagePost.images : []
          const images = rawImages.map(pickUrlFromImageEntry).filter((u): u is string => Boolean(u))
          const music = first.music as Record<string, unknown> | undefined
          const audioUrl = typeof music?.playUrl === 'string' && music.playUrl.startsWith('http') ? music.playUrl : undefined
          const title = typeof first.desc === 'string' && first.desc.trim() ? first.desc.trim() : 'tiktok-photo'
          if (images.length > 0 || audioUrl) {
            return {title, images, audioUrl}
          }
        }
      }
    } catch {
      // unparseable legacy JSON
    }
  }

  return null
}

function inferImageExt(url: string, contentType?: string | null): string {
  const ct = (contentType ?? '').toLowerCase()
  if (ct.includes('png')) return 'png'
  if (ct.includes('webp')) return 'webp'
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg'
  if (/\.png(\?|$)/i.test(url)) return 'png'
  if (/\.jpe?g(\?|$)/i.test(url)) return 'jpg'
  return 'webp'
}

function curlFetchBuffer(url: string, proxy?: string, timeoutSec = 20): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = ['-fSL', '-m', String(timeoutSec), '-A', BROWSER_UA, '-H', 'Referer: https://www.tiktok.com/']
    if (proxy) args.push('-x', proxy)
    args.push(url)
    execFile('curl.exe', args, {encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, windowsHide: true}, (err, stdout) => {
      if (err) reject(err)
      else resolve(stdout as unknown as Buffer)
    })
  })
}

async function fetchBuffer(url: string, proxy?: string, signal?: AbortSignal): Promise<{buf: Buffer; contentType?: string}> {
  if (proxy && process.platform === 'win32') {
    const buf = await curlFetchBuffer(url, proxy)
    return {buf}
  }
  const res = await fetch(url, {
    headers: {'User-Agent': BROWSER_UA, Referer: 'https://www.tiktok.com/'},
    signal: signal ?? AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching TikTok media`)
  const arr = await res.arrayBuffer()
  return {buf: Buffer.from(arr), contentType: res.headers.get('content-type') ?? undefined}
}

export async function downloadTikTokSlideshowFallback(
  opts: {
    url: string
    outDir: string
    proxy?: string
    bypassRuProxy?: boolean
    includeAudio?: boolean
    subfolder?: string
  },
  handlers?: {
    onProgress?: (downloadedCount: number, total: number, lastFile: string) => void
  },
  signal?: AbortSignal,
): Promise<{folder: string; files: string[]}> {
  const effective = resolveEffectiveProxy(opts.url, opts.proxy, opts.bypassRuProxy ?? true)
  const proxyArg = effective.mode === 'proxy' ? effective.proxy : undefined

  const {buf: htmlBuf} = await fetchBuffer(opts.url, proxyArg, signal)
  const parsed = extractTikTokSlidesFromHtml(htmlBuf.toString('utf8'))
  if (!parsed || parsed.images.length === 0) {
    throw new Error('TikTok slideshow JSON not found. Try passing cookies or updating gallery-dl.')
  }

  const folder = path.join(opts.outDir, opts.subfolder ?? extractSafeFolderSlug(opts.url))
  await fs.mkdir(folder, {recursive: true})

  const total = parsed.images.length + (opts.includeAudio && parsed.audioUrl ? 1 : 0)
  const files: string[] = []

  for (let i = 0; i < parsed.images.length; i++) {
    if (signal?.aborted) throw new Error('Download cancelled.')
    const imgUrl = parsed.images[i]!
    const {buf, contentType} = await fetchBuffer(imgUrl, proxyArg, signal)
    const ext = inferImageExt(imgUrl, contentType)
    const filename = `${String(i + 1).padStart(2, '0')}.${ext}`
    const fullPath = path.join(folder, filename)
    await fs.writeFile(fullPath, buf)
    files.push(fullPath)
    handlers?.onProgress?.(files.length, total, fullPath)
  }

  if (opts.includeAudio && parsed.audioUrl) {
    if (signal?.aborted) throw new Error('Download cancelled.')
    const {buf} = await fetchBuffer(parsed.audioUrl, proxyArg, signal)
    const audioPath = path.join(folder, 'audio.mp3')
    await fs.writeFile(audioPath, buf)
    files.push(audioPath)
    handlers?.onProgress?.(files.length, total, audioPath)
  }

  return {folder, files}
}
