import {execFile} from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import {resolveEffectiveProxy} from './network.js'
import {extractSafeFolderSlug} from './router.js'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const IG_APP_ID = '936619743392459'
const IG_POST_DOC_ID = '27130156389949648'
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export type InstagramSlide = {
  shortcode?: string
  url: string
  isVideo: boolean
  ext: string
}

export function extractInstagramShortcode(url: string): string | undefined {
  try {
    const u = new URL(url)
    const host = u.hostname.toLowerCase()
    if (!host.includes('instagram.com') && !host.includes('instagr.am')) return undefined
    const m = /^\/(?:p|reel|reels|tv|share)\/([A-Za-z0-9_-]+)/.exec(u.pathname)
    return m?.[1]
  } catch {
    return undefined
  }
}

export function shortcodeToMediaId(shortcode: string): string {
  let id = 0n
  for (const ch of shortcode) {
    const idx = ALPHABET.indexOf(ch)
    if (idx < 0) throw new Error(`Invalid Instagram shortcode character: ${ch}`)
    id = id * 64n + BigInt(idx)
  }
  return id.toString()
}

export function extractLsdToken(html: string): string | undefined {
  const eqmcMatch = /<script\b[^>]*\bid="__eqmc"[^>]*>([\s\S]*?)<\/script>/i.exec(html)
  if (eqmcMatch?.[1]) {
    try {
      const parsed = JSON.parse(eqmcMatch[1]) as {l?: unknown}
      if (typeof parsed.l === 'string' && parsed.l) return parsed.l
    } catch {
      // fall through to regex fallback
    }
  }
  const lsdMatch = /\["LSD",\[\],\{"token":"([^"]+)"/.exec(html)
  return lsdMatch?.[1]
}

function pickBestCandidate(item: Record<string, unknown>): string | undefined {
  const imgVer = item.image_versions2 as {candidates?: Array<{url?: string; width?: number; height?: number}>} | undefined
  const candidates = Array.isArray(imgVer?.candidates) ? imgVer.candidates : []
  if (candidates.length > 0) {
    const sorted = [...candidates]
      .filter(c => typeof c?.url === 'string' && c.url.startsWith('http'))
      .sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))
    if (sorted[0]?.url) return sorted[0].url
  }
  if (typeof item.display_uri === 'string' && item.display_uri.startsWith('http')) {
    return item.display_uri
  }
  if (typeof item.display_url === 'string' && item.display_url.startsWith('http')) {
    return item.display_url
  }
  return undefined
}

function pickBestVideo(item: Record<string, unknown>): string | undefined {
  const vids = item.video_versions as Array<{url?: string; width?: number; height?: number}> | undefined
  if (Array.isArray(vids) && vids.length > 0) {
    const sorted = [...vids]
      .filter(v => typeof v?.url === 'string' && v.url.startsWith('http'))
      .sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))
    if (sorted[0]?.url) return sorted[0].url
  }
  if (typeof item.video_url === 'string' && item.video_url.startsWith('http')) {
    return item.video_url
  }
  return undefined
}

/**
 * Pure parser for Instagram PolarisLoggedOutDesktopWWWPostRootContentQuery JSON payload.
 */
export function parseInstagramGraphQlSlides(json: unknown, includeVideos = true): InstagramSlide[] {
  if (!json || typeof json !== 'object') return []
  const data = (json as {data?: Record<string, unknown>}).data
  if (!data) return []
  const media = (data.xig_polaris_media ?? data.xdt_shortcode_media ?? data.shortcode_media) as
    | Record<string, unknown>
    | undefined
  if (!media) return []

  const inner =
    (media.if_not_gated_logged_out as Record<string, unknown> | undefined) ?? media

  const rawItems = Array.isArray(inner.carousel_media) && inner.carousel_media.length > 0
    ? (inner.carousel_media as Array<Record<string, unknown>>)
    : [inner]

  const slides: InstagramSlide[] = []
  for (const item of rawItems) {
    const videoUrl = pickBestVideo(item)
    const imageUrl = pickBestCandidate(item)
    if (videoUrl) {
      if (includeVideos) {
        slides.push({
          shortcode: typeof item.code === 'string' ? item.code : undefined,
          url: videoUrl,
          isVideo: true,
          ext: 'mp4',
        })
      }
      continue
    }
    if (imageUrl) {
      slides.push({
        shortcode: typeof item.code === 'string' ? item.code : undefined,
        url: imageUrl,
        isVideo: false,
        ext: inferMediaExt(imageUrl, false),
      })
    }
  }
  return slides
}

function inferMediaExt(url: string, isVideo: boolean, contentType?: string): string {
  if (isVideo) return 'mp4'
  const ct = (contentType ?? '').toLowerCase()
  if (ct.includes('png')) return 'png'
  if (ct.includes('webp')) return 'webp'
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg'
  if (/\.png(\?|$)/i.test(url)) return 'png'
  if (/\.webp(\?|$)/i.test(url)) return 'webp'
  return 'jpg'
}

function curlRequest(
  url: string,
  opts: {proxy?: string; method?: string; headers?: Record<string, string>; body?: string; timeoutSec?: number},
): Promise<{status: number; headers: string; body: Buffer}> {
  return new Promise((resolve, reject) => {
    const args = ['-sS', '-L', '-m', String(opts.timeoutSec ?? 25), '-D', '-', '-A', BROWSER_UA]
    if (opts.method === 'POST') args.push('-X', 'POST')
    if (opts.proxy) args.push('-x', opts.proxy)
    for (const [k, v] of Object.entries(opts.headers ?? {})) {
      if (k.toLowerCase() === 'user-agent') continue
      args.push('-H', `${k}: ${v}`)
    }
    if (opts.body !== undefined) args.push('--data-raw', opts.body)
    args.push(url)

    execFile('curl.exe', args, {encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, windowsHide: true}, (err, stdout) => {
      if (err) {
        reject(err)
        return
      }
      const raw = stdout as unknown as Buffer
      const marker = Buffer.from('\r\n\r\n')
      let splitIdx = -1
      let searchFrom = 0
      while (true) {
        const next = raw.indexOf(marker, searchFrom)
        if (next === -1) break
        splitIdx = next
        searchFrom = next + 4
        if (!raw.subarray(searchFrom, searchFrom + 5).toString('latin1').startsWith('HTTP/')) break
      }
      const headerText = splitIdx >= 0 ? raw.subarray(0, splitIdx).toString('latin1') : ''
      const bodyBuf = splitIdx >= 0 ? raw.subarray(splitIdx + 4) : raw
      const statusMatch = /HTTP\/[\d.]+\s+(\d+)/.exec(headerText.split('\r\n\r\n').at(-1) ?? headerText)
      const status = statusMatch ? Number(statusMatch[1]) : 200
      resolve({status, headers: headerText, body: bodyBuf})
    })
  })
}

async function fetchMediaBuffer(url: string, proxy?: string, signal?: AbortSignal): Promise<{buf: Buffer; contentType?: string}> {
  if (proxy && process.platform === 'win32') {
    const r = await curlRequest(url, {proxy, headers: {Referer: 'https://www.instagram.com/'}})
    if (r.status >= 400) throw new Error(`HTTP ${r.status} downloading Instagram media`)
    const ctMatch = /^content-type:\s*([^\r\n]+)/im.exec(r.headers)
    return {buf: r.body, contentType: ctMatch?.[1]?.trim()}
  }
  const res = await fetch(url, {
    headers: {'User-Agent': BROWSER_UA, Referer: 'https://www.instagram.com/'},
    signal: signal ?? AbortSignal.timeout(25_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading Instagram media`)
  return {buf: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') ?? undefined}
}

export async function downloadInstagramPublicFallback(
  opts: {
    url: string
    outDir: string
    proxy?: string
    bypassRuProxy?: boolean
    includeVideos?: boolean
    subfolder?: string
  },
  handlers?: {
    onProgress?: (downloadedCount: number, total: number, lastFile: string) => void
  },
  signal?: AbortSignal,
): Promise<{folder: string; files: string[]}> {
  const shortcode = extractInstagramShortcode(opts.url)
  if (!shortcode) {
    throw new Error('Instagram requires login (401 Unauthorized): invalid post URL.')
  }

  const mediaId = shortcodeToMediaId(shortcode)
  const effective = resolveEffectiveProxy(opts.url, opts.proxy, opts.bypassRuProxy ?? true)
  const proxyArg = effective.mode === 'proxy' ? effective.proxy : undefined
  const cleanUrl = `https://www.instagram.com/p/${shortcode}/`

  // 1. Obtain anonymous session cookies (csrftoken, mid) and LSD token
  let cookieHeader = ''
  let csrf = ''
  let lsd = ''

  if (proxyArg && process.platform === 'win32') {
    const home = await curlRequest('https://www.instagram.com/', {
      proxy: proxyArg,
      headers: {Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9'},
    })
    const setCookies = [...home.headers.matchAll(/^set-cookie:\s*([^;\r\n]+)/gim)].map(m => m[1]!)
    cookieHeader = setCookies.join('; ')
    csrf = (setCookies.find(c => c.startsWith('csrftoken=')) ?? '').split('=')[1] ?? ''
    lsd = extractLsdToken(home.body.toString('utf8')) ?? ''
  } else {
    const home = await fetch('https://www.instagram.com/', {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: signal ?? AbortSignal.timeout(15_000),
    })
    const setCookies = (home.headers.getSetCookie?.() ?? []).map(c => c.split(';')[0]!)
    cookieHeader = setCookies.join('; ')
    csrf = (setCookies.find(c => c.startsWith('csrftoken=')) ?? '').split('=')[1] ?? ''
    lsd = extractLsdToken(await home.text()) ?? ''
  }

  if (!lsd) {
    throw new Error('Instagram 401 Unauthorized: login required (no anonymous session token).')
  }

  // 2. Call public PolarisLoggedOut GraphQL query
  const body = new URLSearchParams({
    lsd,
    variables: JSON.stringify({media_id: mediaId}),
    doc_id: IG_POST_DOC_ID,
    fb_api_req_friendly_name: 'PolarisLoggedOutDesktopWWWPostRootContentQuery',
    fb_api_caller_class: 'RelayModern',
    server_timestamps: 'true',
  }).toString()

  const gqlHeaders: Record<string, string> = {
    'User-Agent': BROWSER_UA,
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Content-Type': 'application/x-www-form-urlencoded',
    'X-IG-App-ID': IG_APP_ID,
    'X-IG-WWW-Claim': '0',
    'X-FB-Friendly-Name': 'PolarisLoggedOutDesktopWWWPostRootContentQuery',
    'X-FB-LSD': lsd,
    'X-CSRFToken': csrf,
    'X-Requested-With': 'XMLHttpRequest',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Dest': 'empty',
    Origin: 'https://www.instagram.com',
    Referer: cleanUrl,
    ...(cookieHeader ? {Cookie: cookieHeader} : {}),
  }

  let gqlText = ''
  if (proxyArg && process.platform === 'win32') {
    const r = await curlRequest('https://www.instagram.com/api/graphql', {
      proxy: proxyArg,
      method: 'POST',
      headers: gqlHeaders,
      body,
    })
    if (r.status === 401 || r.status === 403) {
      throw new Error(`Instagram ${r.status} Unauthorized: login required.`)
    }
    gqlText = r.body.toString('utf8')
  } else {
    const r = await fetch('https://www.instagram.com/api/graphql', {
      method: 'POST',
      headers: gqlHeaders,
      body,
      signal: signal ?? AbortSignal.timeout(15_000),
    })
    if (r.status === 401 || r.status === 403) {
      throw new Error(`Instagram ${r.status} Unauthorized: login required.`)
    }
    gqlText = await r.text()
  }

  if (!gqlText.trim().startsWith('{')) {
    throw new Error('Instagram 401 Unauthorized: login required to view this post.')
  }

  const parsed = JSON.parse(gqlText)
  const slides = parseInstagramGraphQlSlides(parsed, opts.includeVideos ?? true)
  if (slides.length === 0) {
    throw new Error('Instagram 401 Unauthorized: post is private or requires login cookies.')
  }

  const folder = path.join(opts.outDir, opts.subfolder ?? extractSafeFolderSlug(cleanUrl))
  await fs.mkdir(folder, {recursive: true})

  const files: string[] = []
  for (let i = 0; i < slides.length; i++) {
    if (signal?.aborted) throw new Error('Download cancelled.')
    const slide = slides[i]!
    const {buf, contentType} = await fetchMediaBuffer(slide.url, proxyArg, signal)
    const ext = inferMediaExt(slide.url, slide.isVideo, contentType)
    const filePath = path.join(folder, `${String(i + 1).padStart(2, '0')}.${ext}`)
    await fs.writeFile(filePath, buf)
    files.push(filePath)
    handlers?.onProgress?.(files.length, slides.length, filePath)
  }

  return {folder, files}
}
