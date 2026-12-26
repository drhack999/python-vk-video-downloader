import fs from 'node:fs'
import path from 'node:path'
import {CONFIG_DIR} from './config.js'
import {RELEASES_API_URL, RELEASES_LATEST_URL, RELEASES_URL, VERSION} from './version.js'

const CACHE_FILE = path.join(CONFIG_DIR, 'update-cache.json')
const CACHE_TTL_MS = 12 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 3000

export type UpdateInfo = {
  currentVersion: string
  latestVersion: string
  releaseUrl: string
  hasUpdate: boolean
}

type UpdateCache = {
  checkedAt: number
  latestVersion: string
  releaseUrl: string
}

export function normalizeVersion(tag: string): string {
  return tag.trim().replace(/^v/i, '')
}

export function isNewerVersion(current: string, candidate: string): boolean {
  const cur = normalizeVersion(current).split('.').map(n => Number.parseInt(n, 10) || 0)
  const cand = normalizeVersion(candidate).split('.').map(n => Number.parseInt(n, 10) || 0)
  const len = Math.max(cur.length, cand.length, 3)
  for (let i = 0; i < len; i++) {
    const a = cur[i] ?? 0
    const b = cand[i] ?? 0
    if (b > a) return true
    if (b < a) return false
  }
  return false
}

function readCache(cacheFile: string, now: number): UpdateCache | undefined {
  try {
    const raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as Partial<UpdateCache>
    if (
      typeof raw.checkedAt === 'number' &&
      typeof raw.latestVersion === 'string' &&
      raw.latestVersion.trim() &&
      typeof raw.releaseUrl === 'string' &&
      now - raw.checkedAt >= 0 &&
      now - raw.checkedAt < CACHE_TTL_MS
    ) {
      return {
        checkedAt: raw.checkedAt,
        latestVersion: raw.latestVersion,
        releaseUrl: raw.releaseUrl,
      }
    }
  } catch {
    // missing or corrupt cache
  }
  return undefined
}

function writeCache(cacheFile: string, entry: UpdateCache): void {
  try {
    fs.mkdirSync(path.dirname(cacheFile), {recursive: true})
    fs.writeFileSync(cacheFile, `${JSON.stringify(entry, null, 2)}\n`, 'utf8')
  } catch {
    // best-effort cache
  }
}

export async function fetchLatestReleaseTag(
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<{latestVersion: string; releaseUrl: string} | undefined> {
  // Primary: GitHub Releases API
  try {
    const res = await fetch(RELEASES_API_URL, {
      headers: {Accept: 'application/vnd.github+json', 'User-Agent': `js-dw/${VERSION}`},
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.ok) {
      const data = (await res.json()) as {tag_name?: string; html_url?: string}
      if (typeof data.tag_name === 'string' && data.tag_name.trim()) {
        return {
          latestVersion: normalizeVersion(data.tag_name),
          releaseUrl: typeof data.html_url === 'string' && data.html_url ? data.html_url : RELEASES_URL,
        }
      }
    }
  } catch {
    // fall through to HEAD redirect fallback
  }

  // Fallback: HEAD /releases/latest avoids unauthenticated GitHub API rate limits
  try {
    const res = await fetch(RELEASES_LATEST_URL, {
      method: 'HEAD',
      redirect: 'manual',
      headers: {'User-Agent': `js-dw/${VERSION}`},
      signal: AbortSignal.timeout(timeoutMs),
    })
    const location = res.headers.get('location') ?? ''
    const match = /\/releases\/tag\/([^/?#]+)/i.exec(location)
    if (match?.[1]) {
      return {
        latestVersion: normalizeVersion(match[1]),
        releaseUrl: location.startsWith('http') ? location : RELEASES_URL,
      }
    }
  } catch {
    // offline or blocked
  }

  return undefined
}

export async function checkForUpdates(opts?: {
  currentVersion?: string
  cacheFile?: string
  force?: boolean
  timeoutMs?: number
}): Promise<UpdateInfo | undefined> {
  const currentVersion = opts?.currentVersion ?? VERSION
  const cacheFile = opts?.cacheFile ?? CACHE_FILE
  const now = Date.now()

  if (!opts?.force) {
    const cached = readCache(cacheFile, now)
    if (cached) {
      return {
        currentVersion,
        latestVersion: cached.latestVersion,
        releaseUrl: cached.releaseUrl,
        hasUpdate: isNewerVersion(currentVersion, cached.latestVersion),
      }
    }
  }

  const latest = await fetchLatestReleaseTag(opts?.timeoutMs ?? FETCH_TIMEOUT_MS)
  if (!latest) return undefined

  writeCache(cacheFile, {
    checkedAt: now,
    latestVersion: latest.latestVersion,
    releaseUrl: latest.releaseUrl,
  })

  return {
    currentVersion,
    latestVersion: latest.latestVersion,
    releaseUrl: latest.releaseUrl,
    hasUpdate: isNewerVersion(currentVersion, latest.latestVersion),
  }
}
