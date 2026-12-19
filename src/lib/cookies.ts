import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const COOKIES_MODES = ['auto', 'file', 'browser', 'none'] as const
export type CookiesMode = (typeof COOKIES_MODES)[number]

export const SUPPORTED_BROWSERS = ['firefox', 'chrome', 'edge', 'yandex', 'brave', 'opera', 'safari'] as const
export type SupportedBrowser = (typeof SUPPORTED_BROWSERS)[number]

export function isCookiesMode(value: unknown): value is CookiesMode {
  return typeof value === 'string' && (COOKIES_MODES as readonly string[]).includes(value)
}

export function isSupportedBrowser(value: unknown): value is SupportedBrowser {
  return typeof value === 'string' && (SUPPORTED_BROWSERS as readonly string[]).includes(value.toLowerCase())
}

const DEFAULT_COOKIE_NAMES = ['vk_cookies.txt', 'cookies.txt']

export function findAutoCookiesFile(opts: {cwd?: string; execDir?: string; appDir?: string} = {}): string | undefined {
  const dirs = [
    opts.cwd ?? process.cwd(),
    opts.execDir ?? path.dirname(process.execPath),
    opts.appDir,
  ].filter((d): d is string => Boolean(d))

  const seen = new Set<string>()
  for (const dir of dirs) {
    const resolvedDir = path.resolve(dir)
    if (seen.has(resolvedDir)) continue
    seen.add(resolvedDir)
    for (const name of DEFAULT_COOKIE_NAMES) {
      const candidate = path.join(resolvedDir, name)
      try {
        if (fs.statSync(candidate).isFile()) return candidate
      } catch {
        // missing or inaccessible
      }
    }
  }
  return undefined
}

export function scanCookieCandidates(opts: {cwd?: string; execDir?: string; appDir?: string; homedir?: string} = {}): string[] {
  const dirs = [
    opts.cwd ?? process.cwd(),
    opts.execDir ?? path.dirname(process.execPath),
    opts.appDir,
    path.join(opts.homedir ?? os.homedir(), 'Downloads'),
  ].filter((d): d is string => Boolean(d))

  const found: string[] = []
  const seen = new Set<string>()

  for (const dir of dirs) {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, {withFileTypes: true})
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isFile()) continue
      const lower = entry.name.toLowerCase()
      if (!lower.endsWith('.txt')) continue
      if (lower === 'vk_cookies.txt' || lower === 'cookies.txt' || lower.includes('cookie')) {
        const full = path.resolve(dir, entry.name)
        if (!seen.has(full.toLowerCase())) {
          seen.add(full.toLowerCase())
          found.push(full)
        }
      }
    }
  }

  return found
}

/**
 * Lightly validate that a file exists and resembles a Netscape cookies.txt file.
 * Never returns or logs any cookie contents.
 */
export function validateCookiesFile(filepath: string): {ok: true} | {ok: false; reason: 'missing' | 'invalid'} {
  try {
    const stat = fs.statSync(filepath)
    if (!stat.isFile() || stat.size === 0) return {ok: false, reason: 'missing'}
    const fd = fs.openSync(filepath, 'r')
    try {
      const buf = Buffer.alloc(Math.min(2048, stat.size))
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0)
      const sample = buf.subarray(0, bytesRead).toString('utf8')
      const lines = sample.split(/\r?\n/)
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        if (trimmed.toLowerCase().includes('netscape http cookie file')) return {ok: true}
        if (trimmed.startsWith('#HttpOnly_') && trimmed.split('\t').length >= 7) return {ok: true}
        if (!trimmed.startsWith('#') && trimmed.split('\t').length >= 7) return {ok: true}
      }
      return {ok: false, reason: 'invalid'}
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return {ok: false, reason: 'missing'}
  }
}

export type ResolvedCookies = {
  args: string[]
  source: 'auto' | 'file' | 'browser' | 'none'
  label: string
  filePath?: string
  browser?: SupportedBrowser
  warning?: 'missing' | 'invalid'
}

export function resolveCookies(
  config: {cookiesMode: CookiesMode; cookiesFile?: string; cookiesBrowser?: SupportedBrowser},
  searchDirs: {cwd?: string; execDir?: string; appDir?: string} = {},
): ResolvedCookies {
  if (config.cookiesMode === 'none') {
    return {args: [], source: 'none', label: 'off'}
  }

  if (config.cookiesMode === 'browser' && config.cookiesBrowser) {
    return {
      args: ['--cookies-from-browser', config.cookiesBrowser],
      source: 'browser',
      label: config.cookiesBrowser,
      browser: config.cookiesBrowser,
    }
  }

  if (config.cookiesMode === 'file') {
    const file = config.cookiesFile
    if (!file) return {args: [], source: 'file', label: '', warning: 'missing'}
    const check = validateCookiesFile(file)
    if (!check.ok) {
      return {
        args: [],
        source: 'file',
        label: path.basename(file),
        filePath: file,
        warning: check.reason,
      }
    }
    return {
      args: ['--cookies', file],
      source: 'file',
      label: path.basename(file),
      filePath: file,
    }
  }

  // auto mode
  const autoFile = findAutoCookiesFile(searchDirs)
  if (!autoFile) {
    return {args: [], source: 'auto', label: ''}
  }
  const check = validateCookiesFile(autoFile)
  if (!check.ok) {
    return {
      args: [],
      source: 'auto',
      label: path.basename(autoFile),
      filePath: autoFile,
      warning: check.reason,
    }
  }
  return {
    args: ['--cookies', autoFile],
    source: 'auto',
    label: path.basename(autoFile),
    filePath: autoFile,
  }
}
