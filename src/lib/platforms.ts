export type Platform = {
  key: string
  label: string
  glyph: string
  ruDirect?: boolean
  supportsGallery?: boolean
  needsCookiesOften?: boolean
}

const PLATFORMS: Array<{hosts: string[]; platform: Platform}> = [
  {hosts: ['vk.com', 'vkvideo.ru', 'vk.ru'], platform: {key: 'vk', label: 'VK Video', glyph: 'VK', ruDirect: true, supportsGallery: true, needsCookiesOften: true}},
  {hosts: ['rutube.ru'], platform: {key: 'rutube', label: 'Rutube', glyph: 'RT', ruDirect: true}},
  {hosts: ['ok.ru', 'odnoklassniki.ru'], platform: {key: 'ok', label: 'OK.ru', glyph: 'OK', ruDirect: true}},
  {hosts: ['dzen.ru'], platform: {key: 'dzen', label: 'Dzen', glyph: 'DZ', ruDirect: true}},
  {hosts: ['my.mail.ru', 'video.mail.ru'], platform: {key: 'mailru', label: 'Mail.ru', glyph: 'MR', ruDirect: true}},
  {hosts: ['1tv.ru'], platform: {key: '1tv', label: '1tv.ru', glyph: '1T', ruDirect: true}},
  {hosts: ['smotrim.ru'], platform: {key: 'smotrim', label: 'Smotrim', glyph: 'SM', ruDirect: true}},
  {hosts: ['ntv.ru'], platform: {key: 'ntv', label: 'NTV', glyph: 'NT', ruDirect: true}},
  {hosts: ['pikabu.ru'], platform: {key: 'pikabu', label: 'Pikabu', glyph: 'PB', ruDirect: true}},
  {hosts: ['boosty.to'], platform: {key: 'boosty', label: 'Boosty', glyph: 'BS', needsCookiesOften: true}},
  {hosts: ['yandex.ru', 'ya.ru', 'yandex.net'], platform: {key: 'yandex', label: 'Yandex', glyph: 'YA', ruDirect: true}},
  {hosts: ['coub.com'], platform: {key: 'coub', label: 'Coub', glyph: 'CB'}},
  {hosts: ['youtube.com', 'youtu.be', 'music.youtube.com'], platform: {key: 'youtube', label: 'YouTube', glyph: 'YT'}},
  {hosts: ['pinterest.com', 'pinterest.ru', 'pin.it'], platform: {key: 'pinterest', label: 'Pinterest', glyph: 'PT', supportsGallery: true}},
  {hosts: ['instagram.com', 'instagr.am'], platform: {key: 'instagram', label: 'Instagram', glyph: 'IG', supportsGallery: true, needsCookiesOften: true}},
  {hosts: ['threads.net', 'threads.com'], platform: {key: 'threads', label: 'Threads', glyph: 'TH'}},
  {hosts: ['tiktok.com'], platform: {key: 'tiktok', label: 'TikTok', glyph: 'TT', supportsGallery: true}},
  {hosts: ['x.com', 'twitter.com'], platform: {key: 'x', label: 'X / Twitter', glyph: 'X '}},
  {hosts: ['reddit.com', 'redd.it', 'v.redd.it'], platform: {key: 'reddit', label: 'Reddit', glyph: 'RD', supportsGallery: true}},
  {hosts: ['twitch.tv'], platform: {key: 'twitch', label: 'Twitch', glyph: 'TW'}},
  {hosts: ['soundcloud.com'], platform: {key: 'soundcloud', label: 'SoundCloud', glyph: 'SC'}},
  {hosts: ['vimeo.com'], platform: {key: 'vimeo', label: 'Vimeo', glyph: 'VM'}},
  {hosts: ['facebook.com', 'fb.watch'], platform: {key: 'facebook', label: 'Facebook', glyph: 'FB'}},
]

export function detectPlatform(url: string): Platform {
  let hostname: string
  try {
    hostname = new URL(url).hostname.toLowerCase()
  } catch {
    return {key: 'unknown', label: 'Unknown site', glyph: '??'}
  }

  if (hostname === 'music.youtube.com') {
    return {key: 'youtube-music', label: 'YT Music', glyph: 'YM'}
  }

  for (const {hosts, platform} of PLATFORMS) {
    if (hosts.some(h => hostname === h || hostname.endsWith(`.${h}`))) {
      return platform
    }
  }

  if (/(^|\.)pinterest\.[a-z.]+$/.test(hostname)) {
    return {key: 'pinterest', label: 'Pinterest', glyph: 'PT', supportsGallery: true}
  }

  if (/(^|\.)yandex\.[a-z.]+$/.test(hostname)) {
    return {key: 'yandex', label: 'Yandex', glyph: 'YA', ruDirect: true}
  }

  return {key: 'generic', label: hostname.replace(/^www\./, ''), glyph: '::'}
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
    const p = u.pathname.toLowerCase()
    if (u.searchParams.has('list')) return true
    if (p.includes('/playlist') || p.includes('/plst/')) return true
    if ((host.includes('vk.com') || host.includes('vkvideo.ru') || host.includes('vk.ru')) && p.includes('/videos-')) {
      return true
    }
    if (host.includes('vkvideo.ru') && p.includes('/@') && p.endsWith('/all')) return true
    if (host.includes('rutube.ru') && (p.includes('/channel/') || p.includes('/video/person/'))) return true
    return false
  } catch {
    return false
  }
}
