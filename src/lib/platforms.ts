export type Platform = {
  key: string
  label: string
}

const PLATFORMS: Array<{hosts: string[]; platform: Platform}> = [
  {hosts: ['vk.com', 'vkvideo.ru', 'vk.ru'], platform: {key: 'vk', label: 'VK Video'}},
  {hosts: ['youtube.com', 'youtu.be', 'music.youtube.com'], platform: {key: 'youtube', label: 'YouTube'}},
  {hosts: ['pinterest.com', 'pinterest.ru', 'pin.it'], platform: {key: 'pinterest', label: 'Pinterest'}},
  {hosts: ['rutube.ru'], platform: {key: 'rutube', label: 'Rutube'}},
  {hosts: ['x.com', 'twitter.com'], platform: {key: 'x', label: 'X / Twitter'}},
  {hosts: ['instagram.com'], platform: {key: 'instagram', label: 'Instagram'}},
  {hosts: ['threads.net', 'threads.com'], platform: {key: 'threads', label: 'Threads'}},
  {hosts: ['tiktok.com'], platform: {key: 'tiktok', label: 'TikTok'}},
  {hosts: ['vimeo.com'], platform: {key: 'vimeo', label: 'Vimeo'}},
  {hosts: ['twitch.tv'], platform: {key: 'twitch', label: 'Twitch'}},
  {hosts: ['reddit.com'], platform: {key: 'reddit', label: 'Reddit'}},
  {hosts: ['facebook.com', 'fb.watch'], platform: {key: 'facebook', label: 'Facebook'}},
  {hosts: ['ok.ru'], platform: {key: 'ok', label: 'OK.ru'}},
  {hosts: ['dzen.ru'], platform: {key: 'dzen', label: 'Dzen'}},
]

export function detectPlatform(url: string): Platform {
  let hostname: string
  try {
    hostname = new URL(url).hostname.toLowerCase()
  } catch {
    return {key: 'unknown', label: 'Unknown site'}
  }

  for (const {hosts, platform} of PLATFORMS) {
    if (hosts.some(h => hostname === h || hostname.endsWith(`.${h}`))) {
      return platform
    }
  }

  if (/(^|\.)pinterest\.[a-z.]+$/.test(hostname)) {
    return {key: 'pinterest', label: 'Pinterest'}
  }

  return {key: 'generic', label: hostname.replace(/^www\./, '')}
}

export function isProbablyUrl(input: string): boolean {
  const trimmed = input.trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  try {
    const u = new URL(trimmed)
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname)
  } catch {
    return false
  }
}

/**
 * Extract unique valid http/https URLs from whitespace-, comma-, or newline-separated input.
 */
export function extractUrls(input: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const token of input.split(/[\s,;]+/)) {
    const cleaned = token.trim().replace(/^['"<]+|['">]+$/g, '')
    if (!isProbablyUrl(cleaned)) continue
    if (!seen.has(cleaned)) {
      seen.add(cleaned)
      result.push(cleaned)
    }
  }
  return result
}

export function looksLikePlaylist(url: string): boolean {
  try {
    const u = new URL(url)
    const host = u.hostname.toLowerCase()
    const path = u.pathname.toLowerCase()
    if (u.searchParams.has('list')) return true
    if (path.includes('/playlist')) return true
    if ((host.includes('vk.com') || host.includes('vkvideo.ru')) && path.includes('/videos-')) return true
    if (host.includes('vkvideo.ru') && path.includes('/@') && path.endsWith('/all')) return true
    return false
  } catch {
    return false
  }
}