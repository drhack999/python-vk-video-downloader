import {spawn, type ChildProcess} from 'node:child_process'
import {createWriteStream} from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import type {Strings} from '../i18n.js'
import {APP_BIN_DIR, LEGACY_BIN_DIR, type PresetMode} from './config.js'
import {formatBytes} from './format.js'
import {resolveEffectiveProxy, stripProxyEnv} from './network.js'
import {utf8ChildEnv} from './utf8.js'

export const YTDLP_UTF8_ARGS = ['--encoding', 'utf-8'] as const

const RELEASE_BASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download'

function ytDlpAssetName(): string {
  if (process.platform === 'win32') return 'yt-dlp.exe'
  if (process.platform === 'darwin') return 'yt-dlp_macos'
  return process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux'
}

function commandWorks(cmd: string, args: string[]): Promise<boolean> {
  return new Promise(resolve => {
    let child
    try {
      child = spawn(cmd, args, {stdio: 'ignore', timeout: 10_000, windowsHide: true})
    } catch {
      resolve(false)
      return
    }
    child.on('error', () => resolve(false))
    child.on('close', code => resolve(code === 0))
  })
}

export async function findExistingYtDlp(): Promise<string | undefined> {
  const localExe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  const candidates = [
    path.join(path.dirname(process.execPath), 'bin', localExe),
    path.join(path.dirname(process.execPath), localExe),
    path.join(process.cwd(), 'bin', localExe),
    path.join(APP_BIN_DIR, localExe),
    path.join(LEGACY_BIN_DIR, localExe),
    'yt-dlp',
  ]
  for (const candidate of candidates) {
    if (await commandWorks(candidate, ['--version'])) return candidate
  }
  return undefined
}

export async function ensureYtDlp(
  onStatus: (message: string) => void,
  fetchingText: string,
  signal?: AbortSignal,
): Promise<string> {
  const existing = await findExistingYtDlp()
  if (existing) return existing

  const localExe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  const cached = path.join(APP_BIN_DIR, localExe)

  onStatus(fetchingText)
  await fs.mkdir(APP_BIN_DIR, {recursive: true})

  const url = `${RELEASE_BASE}/${ytDlpAssetName()}`
  const response = await fetch(url, {signal})
  if (!response.ok || !response.body) {
    throw new Error(`Could not download yt-dlp (${response.status}). Check your connection and try again.`)
  }

  const tmp = `${cached}.download`
  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(tmp), {signal})
  await fs.chmod(tmp, 0o755)
  await fs.rename(tmp, cached)
  return cached
}

export async function findFfmpeg(): Promise<string | undefined> {
  if (await commandWorks('ffmpeg', ['-version'])) return undefined

  const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  const candidates = [
    path.join(path.dirname(process.execPath), 'bin', exeName),
    path.join(path.dirname(process.execPath), exeName),
    path.join(process.cwd(), 'bin', exeName),
  ]
  for (const candidate of candidates) {
    if (await commandWorks(candidate, ['-version'])) return candidate
  }

  try {
    const mod = await import('ffmpeg-static')
    const ffmpegPath = (mod.default ?? mod) as unknown as string | null
    if (ffmpegPath && (await commandWorks(ffmpegPath, ['-version']))) return ffmpegPath
  } catch {
    // ffmpeg-static unavailable
  }
  return undefined
}

export type VideoInfo = {
  title: string
  uploader?: string
  duration?: number
  webpage_url?: string
  extractor_key?: string
  formats?: RawFormat[]
  _type?: string
  entries?: Array<{url?: string; webpage_url?: string; title?: string; id?: string}>
}

type RawFormat = {
  format_id: string
  ext?: string
  vcodec?: string
  acodec?: string
  height?: number
  width?: number
  abr?: number
  tbr?: number
  filesize?: number
  filesize_approx?: number
}

export type ExtraYtDlpOpts = {
  cookieArgs?: string[]
  proxy?: string
  bypassRuProxy?: boolean
}

export type ProbeResult = {
  info: VideoInfo
  infoJsonPath: string
}

export async function probe(
  ytdlp: string,
  url: string,
  extra: ExtraYtDlpOpts = {},
  signal?: AbortSignal,
): Promise<ProbeResult> {
  const effective = resolveEffectiveProxy(url, extra.proxy, extra.bypassRuProxy ?? true)
  const env = utf8ChildEnv(effective.stripEnv ? stripProxyEnv(process.env) : process.env)
  const args = ['-J', '--no-playlist', '--no-warnings', ...YTDLP_UTF8_ARGS, ...(extra.cookieArgs ?? []), ...effective.args, url]

  const stdout = await runCapture(ytdlp, args, env, signal)
  let info: VideoInfo
  try {
    info = JSON.parse(stdout) as VideoInfo
  } catch {
    throw new Error('Could not parse video info from yt-dlp.')
  }

  const infoJsonPath = path.join(os.tmpdir(), `jsdw-info-${process.pid}-${Date.now()}.json`)
  await fs.writeFile(infoJsonPath, stdout, 'utf8')
  return {info, infoJsonPath}
}

export async function probePlaylist(
  ytdlp: string,
  url: string,
  extra: ExtraYtDlpOpts = {},
  signal?: AbortSignal,
): Promise<Array<{url: string; title?: string}>> {
  const effective = resolveEffectiveProxy(url, extra.proxy, extra.bypassRuProxy ?? true)
  const env = utf8ChildEnv(effective.stripEnv ? stripProxyEnv(process.env) : process.env)
  const args = ['--flat-playlist', '-J', '--no-warnings', ...YTDLP_UTF8_ARGS, ...(extra.cookieArgs ?? []), ...effective.args, url]

  const stdout = await runCapture(ytdlp, args, env, signal)
  let data: VideoInfo
  try {
    data = JSON.parse(stdout) as VideoInfo
  } catch {
    throw new Error('Could not parse playlist info from yt-dlp.')
  }

  const entries = data.entries ?? []
  const items: Array<{url: string; title?: string}> = []
  for (const entry of entries) {
    const rawUrl = entry.webpage_url ?? entry.url
    if (!rawUrl) continue
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      items.push({url: rawUrl, title: entry.title})
    }
  }
  return items
}

function runCapture(ytdlp: string, args: string[], env: NodeJS.ProcessEnv, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(ytdlp, args, {signal, env, windowsHide: true})
    let out = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => (out += chunk))
    child.stderr.on('data', (chunk: string) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', code => {
      if (code !== 0) {
        reject(new Error(cleanYtDlpError(stderr) || `yt-dlp exited with code ${code}`))
      } else {
        resolve(out)
      }
    })
  })
}

export type DownloadChoice = {
  id: string
  label: string
  kind: 'preset' | 'video' | 'audio'
  args: string[]
}

const MAX_VIDEO_CHOICES = 8

export function buildPresetChoice(preset: PresetMode, dict: Strings): DownloadChoice {
  if (preset === 'road') {
    return {
      id: 'road',
      kind: 'preset',
      label: `${dict.presetRoad} · ${dict.presetRoadSub}`,
      args: [
        '-f',
        'bv*[height<=720][vcodec^=avc]+ba[acodec^=mp4a]/bv*[height<=720][vcodec^=avc]+ba/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b[height<=720]/b',
        '-S',
        'vcodec:h264,res:720,acodec:m4a',
        '--merge-output-format',
        'mp4',
      ],
    }
  }
  if (preset === 'audio') {
    return {
      id: 'audio',
      kind: 'audio',
      label: dict.presetAudio,
      args: ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0'],
    }
  }
  return {
    id: 'best',
    kind: 'preset',
    label: dict.presetBest,
    args: ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4'],
  }
}

export function buildPresets(info: VideoInfo, dict: Strings): DownloadChoice[] {
  const formats = info.formats ?? []
  const audioOnly = formats.filter(f => f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none'))
  const bestAudio = [...audioOnly].sort((a, b) => (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0))[0]
  const audioSize = bestAudio?.filesize ?? bestAudio?.filesize_approx ?? 0

  const videos = formats.filter(f => f.vcodec && f.vcodec !== 'none' && f.height)
  const roadCandidates = videos.filter(f => (f.height ?? 0) <= 720)
  const bestRoad = [...roadCandidates].sort((a, b) => scoreRoad(b) - scoreRoad(a))[0]
  const roadMuxed = bestRoad?.acodec && bestRoad.acodec !== 'none'
  const roadSize = bestRoad ? (bestRoad.filesize ?? bestRoad.filesize_approx ?? 0) + (roadMuxed ? 0 : audioSize) : 0
  const roadSizeStr = roadSize > 0 ? ` · ~${formatBytes(roadSize)}` : ''

  const bestVideo = [...videos].sort((a, b) => scoreBest(b) - scoreBest(a))[0]
  const bestMuxed = bestVideo?.acodec && bestVideo.acodec !== 'none'
  const bestSize = bestVideo ? (bestVideo.filesize ?? bestVideo.filesize_approx ?? 0) + (bestMuxed ? 0 : audioSize) : 0
  const bestSizeStr = bestSize > 0 ? ` · ~${formatBytes(bestSize)}` : ''

  const audioSizeStr = audioSize > 0 ? ` · ~${formatBytes(audioSize)}` : ''

  const road = buildPresetChoice('road', dict)
  road.label = `${dict.presetRoad}${roadSizeStr}`

  const best = buildPresetChoice('best', dict)
  best.label = `${dict.presetBest}${bestSizeStr}`

  const audio = buildPresetChoice('audio', dict)
  audio.label = `${dict.presetAudio}${audioSizeStr}`

  return [road, best, audio]
}

export function buildChoices(info: VideoInfo, dict: Strings): DownloadChoice[] {
  const formats = info.formats ?? []
  const choices: DownloadChoice[] = []

  const audioOnly = formats.filter(f => f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none'))
  const bestAudio = [...audioOnly].sort((a, b) => (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0))[0]
  const audioSize = bestAudio?.filesize ?? bestAudio?.filesize_approx

  const videos = formats.filter(f => f.vcodec && f.vcodec !== 'none' && f.height)
  const heights = [...new Set(videos.map(f => f.height as number))].sort((a, b) => b - a)

  for (const height of heights.slice(0, MAX_VIDEO_CHOICES)) {
    const candidates = videos.filter(f => f.height === height)
    const best = [...candidates].sort((a, b) => scoreVideo(b) - scoreVideo(a))[0]!
    const muxed = best.acodec && best.acodec !== 'none'
    const size = (best.filesize ?? best.filesize_approx ?? 0) + (muxed ? 0 : audioSize ?? 0)
    const sizeLabel = size > 0 ? ` · ~${formatBytes(size)}` : ''
    choices.push({
      id: `h-${height}`,
      kind: 'video',
      label: `${height}p · mp4${sizeLabel}`,
      args: [
        '-f',
        `bv*[height=${height}]+ba/b[height=${height}]/bv*[height<=${height}]+ba/b`,
        '--merge-output-format',
        'mp4',
      ],
    })
  }

  if (choices.length === 0) {
    choices.push({
      id: 'best-fallback',
      kind: 'video',
      label: dict.bestAvailable,
      args: ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4'],
    })
  }

  const audioSizeLabel = audioSize ? ` · ~${formatBytes(audioSize)}` : ''
  choices.push({
    id: 'audio-manual',
    kind: 'audio',
    label: `${dict.audioOnly}${audioSizeLabel}`,
    args: ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0'],
  })

  return choices
}

function scoreVideo(f: RawFormat): number {
  let score = f.tbr ?? 0
  if (f.ext === 'mp4') score += 10_000
  if (f.vcodec?.startsWith('avc')) score += 5_000
  return score
}

function scoreRoad(f: RawFormat): number {
  let score = (f.height ?? 0) * 10 + (f.tbr ?? 0)
  if (f.vcodec?.startsWith('avc')) score += 50_000
  if (f.ext === 'mp4') score += 20_000
  return score
}

function scoreBest(f: RawFormat): number {
  return (f.height ?? 0) * 100_000 + (f.tbr ?? 0) + (f.ext === 'mp4' ? 1000 : 0)
}

export type DownloadProgress = {
  downloadedBytes: number
  totalBytes?: number
  speed?: number
  eta?: number
  part: number
  totalParts: number
}

export type DownloadHandlers = {
  onProgress: (progress: DownloadProgress) => void
  onProcessing: () => void
}

const PROGRESS_PREFIX = 'JSDW|'
const PROGRESS_TEMPLATE = `${PROGRESS_PREFIX}%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s`

let activeChild: ChildProcess | undefined
process.on('exit', () => activeChild?.kill('SIGTERM'))

export function download(
  opts: {
    ytdlp: string
    ffmpegLocation?: string
    url: string
    infoJsonPath?: string
    choice: DownloadChoice
    outDir: string
    cookieArgs?: string[]
    proxy?: string
    bypassRuProxy?: boolean
  },
  handlers: DownloadHandlers,
  signal?: AbortSignal,
): Promise<string> {
  const effective = resolveEffectiveProxy(opts.url, opts.proxy, opts.bypassRuProxy ?? true)
  const env = utf8ChildEnv(effective.stripEnv ? stripProxyEnv(process.env) : process.env)

  const args = [
    ...(opts.infoJsonPath ? ['--load-info-json', opts.infoJsonPath] : [opts.url]),
    ...opts.choice.args,
    ...(opts.cookieArgs ?? []),
    ...YTDLP_UTF8_ARGS,
    '--no-playlist',
    '--no-warnings',
    '--newline',
    '--no-quiet',
    '--progress',
    '--progress-template',
    `download:${PROGRESS_TEMPLATE}`,
    '--print',
    'after_move:filepath',
    '--no-simulate',
    '-o',
    path.join(opts.outDir, '%(title).100s [%(id)s].%(ext)s'),
    ...effective.args,
  ]
  if (opts.ffmpegLocation) args.push('--ffmpeg-location', opts.ffmpegLocation)

  return new Promise((resolve, reject) => {
    const child = spawn(opts.ytdlp, args, {signal, env, windowsHide: true})
    activeChild = child

    let stderr = ''
    let filepath = ''
    let part = 0
    let totalParts = 1
    let lastDownloaded = 0
    let buffer = ''
    const destinations: string[] = []

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line) continue
        if (line.startsWith(PROGRESS_PREFIX)) {
          const [downloaded, total, totalEstimate, speed, eta] = line.slice(PROGRESS_PREFIX.length).split('|')
          const downloadedBytes = toNumber(downloaded) ?? 0
          if (downloadedBytes < lastDownloaded) part++
          lastDownloaded = downloadedBytes
          handlers.onProgress({
            downloadedBytes,
            totalBytes: toNumber(total) ?? toNumber(totalEstimate),
            speed: toNumber(speed),
            eta: toNumber(eta),
            part,
            totalParts,
          })
        } else if (line.includes('Downloading 1 format(s):')) {
          totalParts = (line.split('format(s):')[1] ?? '').trim().split('+').length
        } else if (line.includes('[Merger]') || line.includes('[ExtractAudio]')) {
          const merging = /^\[Merger\] Merging formats into "(.+)"$/.exec(line)?.[1]
          const extracting = /^\[ExtractAudio\] Destination: (.+)$/.exec(line)?.[1]
          const target = merging ?? extracting
          if (target) destinations.push(target)
          handlers.onProcessing()
        } else if (line.startsWith('[download] Destination: ')) {
          destinations.push(line.slice('[download] Destination: '.length))
        } else if (path.isAbsolute(line)) {
          filepath = line
        }
      }
    })
    child.stderr.on('data', (chunk: string) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', code => {
      activeChild = undefined
      if (signal?.aborted) {
        void removePartials(destinations)
        reject(new Error('Download cancelled.'))
        return
      }
      if (code === 0 && filepath) {
        resolve(filepath)
      } else {
        reject(new Error(cleanYtDlpError(stderr) || `Download failed (yt-dlp exit code ${code}).`))
      }
    })
  })
}

function removePartials(destinations: string[]): Promise<unknown> {
  return Promise.allSettled(
    destinations
      .flatMap(dest => [dest, `${dest}.part`, `${dest}.ytdl`])
      .map(file => fs.rm(file, {force: true})),
  )
}

function toNumber(value: string | undefined): number | undefined {
  if (!value || value === 'NA' || value === 'None') return undefined
  const n = Number.parseFloat(value)
  return Number.isFinite(n) ? n : undefined
}

export function cleanYtDlpError(stderr: string): string {
  const lines = stderr
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.startsWith('ERROR:'))
  const last = lines.at(-1)
  return last ? last.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, '') : ''
}
