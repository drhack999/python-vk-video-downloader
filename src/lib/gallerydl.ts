import {spawn, type ChildProcess} from 'node:child_process'
import {createWriteStream} from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {APP_BIN_DIR, LEGACY_BIN_DIR} from './config.js'
import {resolveEffectiveProxy, stripProxyEnv} from './network.js'
import {extractSafeFolderSlug} from './router.js'
import {decodeSubprocessBytes, utf8ChildEnv} from './utf8.js'

const GALLERY_DL_RELEASE_BASE = 'https://github.com/gdl-org/builds/releases/latest/download'

function galleryDlAssetName(): string {
  if (process.platform === 'win32') {
    return process.arch === 'ia32' ? 'gallery-dl_windows_x86.exe' : 'gallery-dl_windows.exe'
  }
  if (process.platform === 'darwin') return 'gallery-dl_macos'
  return 'gallery-dl_linux'
}

function commandWorks(cmd: string, args: string[], timeoutMs = 10_000): Promise<boolean> {
  return new Promise(resolve => {
    let child
    try {
      child = spawn(cmd, args, {stdio: 'ignore', timeout: timeoutMs, windowsHide: true})
    } catch {
      resolve(false)
      return
    }
    child.on('error', () => resolve(false))
    child.on('close', code => resolve(code === 0))
  })
}

export async function findGalleryDl(): Promise<string | undefined> {
  if (await commandWorks('gallery-dl', ['--version'])) return 'gallery-dl'

  const localExe = process.platform === 'win32' ? 'gallery-dl.exe' : 'gallery-dl'
  const candidates = [
    path.join(path.dirname(process.execPath), 'bin', localExe),
    path.join(path.dirname(process.execPath), localExe),
    path.join(process.cwd(), 'bin', localExe),
    path.join(APP_BIN_DIR, localExe),
    path.join(LEGACY_BIN_DIR, localExe),
  ]

  for (const candidate of candidates) {
    if (await commandWorks(candidate, ['--version'])) return candidate
  }
  return undefined
}

export async function ensureGalleryDl(
  onStatus: (message: string) => void,
  fetchingText: string,
  signal?: AbortSignal,
): Promise<string> {
  const existing = await findGalleryDl()
  if (existing) return existing

  onStatus(fetchingText)
  await fs.mkdir(APP_BIN_DIR, {recursive: true})

  const localExe = process.platform === 'win32' ? 'gallery-dl.exe' : 'gallery-dl'
  const target = path.join(APP_BIN_DIR, localExe)
  const url = `${GALLERY_DL_RELEASE_BASE}/${galleryDlAssetName()}`

  const response = await fetch(url, {signal})
  if (!response.ok || !response.body) {
    throw new Error(`Could not download gallery-dl (${response.status}). Check your connection and try again.`)
  }

  const tmp = `${target}.download`
  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(tmp), {signal})
  await fs.chmod(tmp, 0o755)
  await fs.rename(tmp, target)
  return target
}

export type GalleryProgress = {
  downloadedCount: number
  lastFile?: string
}

export type GalleryDownloadResult = {
  folder: string
  files: string[]
}

let activeGalleryChild: ChildProcess | undefined
process.on('exit', () => activeGalleryChild?.kill('SIGTERM'))

export async function downloadWithGalleryDl(
  opts: {
    galleryDl: string
    url: string
    outDir: string
    cookieArgs?: string[]
    proxy?: string
    bypassRuProxy?: boolean
    includeVideos?: boolean
    subfolder?: string
  },
  handlers: {
    onProgress: (progress: GalleryProgress) => void
  },
  signal?: AbortSignal,
): Promise<GalleryDownloadResult> {
  const folderName = opts.subfolder ?? extractSafeFolderSlug(opts.url)
  const targetDir = path.join(opts.outDir, folderName)
  await fs.mkdir(targetDir, {recursive: true})

  const effectiveProxy = resolveEffectiveProxy(opts.url, opts.proxy, opts.bypassRuProxy ?? true)
  const env = utf8ChildEnv(effectiveProxy.stripEnv ? stripProxyEnv(process.env) : process.env)

  const args: string[] = [
    '--config-ignore',
    '--no-mtime',
    '--no-colors',
    '-D',
    targetDir,
    '-f',
    '{num:>02}.{extension}',
    '-o',
    `extractor.pinterest.videos=${opts.includeVideos === false ? 'false' : 'true'}`,
    '-o',
    'extractor.instagram.sleep=1.5',
    ...effectiveProxy.args,
  ]

  // Adapt yt-dlp cookie args (--cookies / --cookies-from-browser) to gallery-dl flags
  if (opts.cookieArgs && opts.cookieArgs.length > 0) {
    args.push(...opts.cookieArgs)
  }

  if (opts.includeVideos === false) {
    args.push('--filter', "extension not in ('mp4', 'webm', 'mov', 'mkv', 'm4v')")
  }

  args.push(opts.url)

  return new Promise((resolve, reject) => {
    const child = spawn(opts.galleryDl, args, {signal, env, windowsHide: true})
    activeGalleryChild = child

    let stdoutBuf: Buffer = Buffer.alloc(0)
    const stderrChunks: Buffer[] = []
    const files: string[] = []

    const pushLine = (raw: string) => {
      const line = raw.trim()
      if (!line) return
      // gallery-dl prints downloaded file paths to stdout; skipped existing files start with "# "
      const cleaned = line.startsWith('# ') ? line.slice(2).trim() : line
      if (path.isAbsolute(cleaned) || /^[a-zA-Z]:[\\/]/.test(cleaned)) {
        if (!files.includes(cleaned)) {
          files.push(cleaned)
          handlers.onProgress({downloadedCount: files.length, lastFile: cleaned})
        }
      }
    }

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBuf = Buffer.concat([stdoutBuf, chunk])
      let nl = stdoutBuf.indexOf(0x0a)
      while (nl !== -1) {
        const lineBuf = stdoutBuf.subarray(0, nl)
        stdoutBuf = stdoutBuf.subarray(nl + 1)
        pushLine(decodeSubprocessBytes(lineBuf))
        nl = stdoutBuf.indexOf(0x0a)
      }
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk)
    })

    child.on('error', err => {
      activeGalleryChild = undefined
      reject(err)
    })

    child.on('close', code => {
      activeGalleryChild = undefined
      if (stdoutBuf.length > 0) pushLine(decodeSubprocessBytes(stdoutBuf))
      if (signal?.aborted) {
        reject(new Error('Download cancelled.'))
        return
      }
      if (code === 0 && files.length > 0) {
        resolve({folder: targetDir, files})
        return
      }
      const stderr = decodeSubprocessBytes(Buffer.concat(stderrChunks))
      const errText = cleanGalleryDlError(stderr) || `gallery-dl exited with code ${code}`
      reject(new Error(files.length === 0 && code === 0 ? 'No media files found for this link.' : errText))
    })
  })
}

export function cleanGalleryDlError(stderr: string): string {
  const lines = stderr
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('['))
  const bracketed = stderr
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.includes('[error]') || l.includes('Error:'))
  return bracketed.at(-1) ?? lines.at(-1) ?? ''
}

function runText(cmd: string, args: string[], timeoutMs = 60_000, signal?: AbortSignal): Promise<{code: number; output: string}> {
  return new Promise(resolve => {
    let child
    try {
      child = spawn(cmd, args, {timeout: timeoutMs, signal, env: utf8ChildEnv(process.env), windowsHide: true})
    } catch (err) {
      resolve({code: 1, output: err instanceof Error ? err.message : String(err)})
      return
    }
    const outChunks: Buffer[] = []
    const errChunks: Buffer[] = []
    child.stdout?.on('data', (chunk: Buffer) => outChunks.push(chunk))
    child.stderr?.on('data', (chunk: Buffer) => errChunks.push(chunk))
    child.on('error', err => resolve({code: 1, output: err.message}))
    child.on('close', code => {
      const combined = [decodeSubprocessBytes(Buffer.concat(outChunks)), decodeSubprocessBytes(Buffer.concat(errChunks))]
        .filter(Boolean)
        .join('\n')
      resolve({code: code ?? 1, output: combined.trim()})
    })
  })
}

export type EngineUpdateResult = {
  ytdlp: string
  galleryDl: string
}

export async function updateEngines(
  ytdlpPath: string | undefined,
  galleryDlPath: string | undefined,
  signal?: AbortSignal,
): Promise<EngineUpdateResult> {
  const summarize = (name: string, res: {code: number; output: string}, pipHint: string) => {
    const lower = res.output.toLowerCase()
    if (lower.includes('installed') && lower.includes('pip')) {
      return `${name}: pip (${pipHint})`
    }
    if (lower.includes('rate limit') || lower.includes('403')) {
      return `${name}: GitHub API limit (try later)`
    }
    if (res.code === 0) {
      const last = res.output.split(/\r?\n/).filter(Boolean).at(-1) ?? 'up to date'
      return `${name}: OK (${last.slice(0, 48)})`
    }
    const last = res.output.split(/\r?\n/).filter(Boolean).at(-1) ?? `exit ${res.code}`
    return `${name}: ${last.slice(0, 56)}`
  }

  let ytdlpMsg = 'yt-dlp: not installed'
  if (ytdlpPath) {
    const r = await runText(ytdlpPath, ['-U'], 90_000, signal)
    ytdlpMsg = summarize('yt-dlp', r, 'python -m pip install -U yt-dlp')
  }

  let gdlMsg = 'gallery-dl: not installed'
  if (galleryDlPath) {
    const r = await runText(galleryDlPath, ['-U'], 90_000, signal)
    gdlMsg = summarize('gallery-dl', r, 'python -m pip install -U gallery-dl')
  }

  return {ytdlp: ytdlpMsg, galleryDl: gdlMsg}
}
