import type {Strings} from '../i18n.js'
import {detectPlatform, type Platform} from './platforms.js'

export type EngineKind = 'ytdlp' | 'gallery-dl' | 'hybrid'
export type MediaKind = 'video' | 'photo' | 'carousel' | 'album' | 'pin' | 'audio'

export type MediaRoute = {
  engine: EngineKind
  kind: MediaKind
  platform: Platform
  allowAudioExtract: boolean
  isCollection: boolean
}

export type GalleryChoice = {
  id: 'gallery-all' | 'gallery-mixed' | 'gallery-audio' | 'gallery-video'
  label: string
  mode: 'gallery-all' | 'gallery-mixed' | 'audio-only' | 'video-best'
}

export function routeUrl(url: string): MediaRoute {
  const platform = detectPlatform(url)
  let parsed: URL | undefined
  try {
    parsed = new URL(url)
  } catch {
    return {engine: 'ytdlp', kind: 'video', platform, allowAudioExtract: true, isCollection: false}
  }

  const p = parsed.pathname.toLowerCase()

  // Pinterest: pins, shortlinks, boards
  if (platform.key === 'pinterest') {
    const isSinglePin = p.startsWith('/pin/') || parsed.hostname.toLowerCase().endsWith('pin.it')
    return {
      engine: isSinglePin ? 'hybrid' : 'gallery-dl',
      kind: isSinglePin ? 'pin' : 'album',
      platform,
      allowAudioExtract: false,
      isCollection: !isSinglePin,
    }
  }

  // TikTok: /photo/ slideshows -> gallery-dl + built-in JSON fallback
  if (platform.key === 'tiktok') {
    if (/\/photo\/\d+/.test(p)) {
      return {
        engine: 'gallery-dl',
        kind: 'carousel',
        platform,
        allowAudioExtract: true,
        isCollection: true,
      }
    }
    return {
      engine: 'ytdlp',
      kind: 'video',
      platform,
      allowAudioExtract: true,
      isCollection: false,
    }
  }

  // Instagram: reels -> yt-dlp; stories -> gallery-dl; /p/ posts -> hybrid (photo/carousel/mixed)
  if (platform.key === 'instagram') {
    if (/^\/(reel|reels|tv)\//.test(p)) {
      return {
        engine: 'ytdlp',
        kind: 'video',
        platform,
        allowAudioExtract: true,
        isCollection: false,
      }
    }
    if (p.startsWith('/stories/')) {
      return {
        engine: 'gallery-dl',
        kind: 'carousel',
        platform,
        allowAudioExtract: false,
        isCollection: true,
      }
    }
    if (p.startsWith('/p/') || p.startsWith('/share/')) {
      return {
        engine: 'hybrid',
        kind: 'carousel',
        platform,
        allowAudioExtract: true,
        isCollection: true,
      }
    }
    return {
      engine: 'gallery-dl',
      kind: 'album',
      platform,
      allowAudioExtract: false,
      isCollection: true,
    }
  }

  // VK photo albums and single photos -> gallery-dl
  if (platform.key === 'vk') {
    if (/^\/(album|photo)-?\d+/.test(p) || /^\/albums-?\d+/.test(p)) {
      return {
        engine: 'gallery-dl',
        kind: 'album',
        platform,
        allowAudioExtract: false,
        isCollection: p.includes('album'),
      }
    }
  }

  // Reddit galleries
  if (platform.key === 'reddit' && p.startsWith('/gallery/')) {
    return {
      engine: 'gallery-dl',
      kind: 'carousel',
      platform,
      allowAudioExtract: false,
      isCollection: true,
    }
  }

  // SoundCloud audio
  if (platform.key === 'soundcloud' || platform.key === 'youtube-music') {
    return {
      engine: 'ytdlp',
      kind: 'audio',
      platform,
      allowAudioExtract: true,
      isCollection: false,
    }
  }

  return {
    engine: 'ytdlp',
    kind: 'video',
    platform,
    allowAudioExtract: true,
    isCollection: false,
  }
}

export function buildGalleryChoices(route: MediaRoute, dict: Strings): GalleryChoice[] {
  const choices: GalleryChoice[] = [
    {id: 'gallery-all', label: dict.galleryAllPhotos, mode: 'gallery-all'},
  ]

  if (route.kind === 'carousel' || route.kind === 'pin') {
    choices.push({id: 'gallery-mixed', label: dict.galleryMixedMedia, mode: 'gallery-mixed'})
  }

  if (route.allowAudioExtract) {
    choices.push({id: 'gallery-audio', label: dict.galleryAudioOnly, mode: 'audio-only'})
  }

  if (route.engine === 'hybrid') {
    choices.push({id: 'gallery-video', label: dict.galleryVideoOnly, mode: 'video-best'})
  }

  return choices
}

export function cleanMediaUrl(url: string): string {
  try {
    const u = new URL(url.trim())
    const host = u.hostname.toLowerCase()
    if (host.includes('instagram.com') || host.includes('instagr.am')) {
      const m = /^\/(p|reel|reels|tv|share)\/([A-Za-z0-9_-]+)/.exec(u.pathname)
      if (m?.[1] && m[2]) {
        return `https://www.instagram.com/${m[1]}/${m[2]}/`
      }
      // Strip tracking params on stories/profiles too
      for (const param of ['img_index', 'stkn', 'igsh', 'igshid', 'utm_source', 'utm_medium', 'utm_campaign']) {
        u.searchParams.delete(param)
      }
      return u.toString()
    }
    return url.trim()
  } catch {
    return url.trim()
  }
}

export function extractSafeFolderSlug(url: string): string {
  const cleaned = cleanMediaUrl(url)
  const platform = detectPlatform(cleaned)
  try {
    const u = new URL(cleaned)
    const parts = u.pathname.split('/').filter(Boolean)
    const tail = parts.at(-1) ?? parts.at(-2) ?? String(Date.now())
    const clean = tail.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40)
    return `${platform.key}-${clean || Date.now()}`
  } catch {
    return `${platform.key}-${Date.now()}`
  }
}

export function isNoVideoError(rawMessage: string): boolean {
  const lower = rawMessage.toLowerCase()
  return (
    lower.includes('no video could be found') ||
    lower.includes('no video formats found') ||
    lower.includes('there is no video') ||
    lower.includes('empty media response') ||
    lower.includes('unsupported url')
  )
}
