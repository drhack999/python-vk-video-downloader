import type {Strings} from '../i18n.js'

export function translateYtDlpError(rawMessage: string, dict: Strings): string {
  const lower = rawMessage.toLowerCase()

  if (
    lower.includes('could not copy') && lower.includes('cookie') ||
    lower.includes('failed to decrypt') ||
    lower.includes('database is locked') ||
    (lower.includes('permission') && lower.includes('cookie'))
  ) {
    return dict.errors.browserLocked
  }

  if (lower.includes('does not look like a netscape') || lower.includes('netscape format cookies')) {
    return dict.errors.badCookiesFile
  }

  if (
    lower.includes('only available for registered users') ||
    lower.includes('video is private') ||
    lower.includes('this video is private') ||
    lower.includes('login required') ||
    lower.includes('sign in to confirm') ||
    lower.includes('sign in') ||
    lower.includes('access denied') ||
    lower.includes('http error 403') ||
    lower.includes('cookies') && lower.includes('expired') ||
    lower.includes('forbidden') ||
    (lower.includes('vk') && lower.includes('empty media response')) ||
    (lower.includes('vk') && lower.includes('unable to extract'))
  ) {
    return dict.errors.vkAuth
  }

  if (lower.includes('ffmpeg') && (lower.includes('not installed') || lower.includes('not found'))) {
    return dict.errors.ffmpegMissing
  }

  if (
    lower.includes('timed out') ||
    lower.includes('connection reset') ||
    lower.includes('connection refused') ||
    lower.includes('unable to connect to proxy') ||
    lower.includes('geo') ||
    lower.includes('not available in your country') ||
    lower.includes('network is unreachable')
  ) {
    return `${dict.errors.geoOrNetwork}\n(${rawMessage})`
  }

  if (lower.includes('cancelled')) {
    return dict.errors.downloadCancelled
  }

  return `${dict.errors.genericPrefix}${rawMessage}`
}
