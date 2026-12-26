import type {Strings} from '../i18n.js'

export function translateYtDlpError(rawMessage: string, dict: Strings): string {
  const lower = rawMessage.toLowerCase()

  if (
    (lower.includes('could not copy') && lower.includes('cookie')) ||
    lower.includes('failed to decrypt') ||
    lower.includes('database is locked') ||
    (lower.includes('permission') && lower.includes('cookie')) ||
    lower.includes('errno 13')
  ) {
    return dict.errors.browserLocked
  }

  if (lower.includes('does not look like a netscape') || lower.includes('netscape format cookies')) {
    return dict.errors.badCookiesFile
  }

  if (
    lower.includes('drm') ||
    lower.includes('widevine') ||
    lower.includes('playready') ||
    lower.includes('fairplay') ||
    lower.includes('protected content')
  ) {
    return dict.errors.drmProtected
  }

  if (
    lower.includes('http error 451') ||
    lower.includes('not available in your country') ||
    lower.includes('geo-restricted') ||
    lower.includes('geo restricted') ||
    lower.includes('blocked in your country') ||
    lower.includes('unavailable for legal reasons') ||
    lower.includes('geo')
  ) {
    return dict.errors.geoBlocked
  }

  if (
    lower.includes('the json object must be str, bytes or bytearray, not dict') ||
    (lower.includes('odnoklassniki') && lower.includes('unable to extract')) ||
    lower.includes('unable to extract json-ld') ||
    lower.includes('unable to extract playlist url') ||
    lower.includes('feeddata') ||
    lower.includes('jsondecodeerror') ||
    lower.includes('i/o operation on closed file') ||
    lower.includes('please report this issue')
  ) {
    return `${dict.errors.outdatedExtractor}\n(${rawMessage})`
  }

  if (
    lower.includes('no video could be found') ||
    lower.includes('no video formats found') ||
    lower.includes('there is no video')
  ) {
    return dict.errors.photoOnlyNoVideo
  }

  if (lower.includes('429') || lower.includes('too many requests') || lower.includes('rate limit')) {
    return dict.errors.rateLimited
  }

  if (
    lower.includes('instagram') &&
    (lower.includes('401') || lower.includes('unauthorized') || lower.includes('login required') || lower.includes('private'))
  ) {
    return dict.errors.instagramAuth
  }

  if (lower.includes('401 unauthorized') || lower.includes('http error 401')) {
    return dict.errors.vkAuth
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
    (lower.includes('cookies') && lower.includes('expired')) ||
    lower.includes('forbidden') ||
    lower.includes('challenge.html') ||
    (lower.includes('vk') && lower.includes('empty media response')) ||
    (lower.includes('vk') && lower.includes('unable to extract'))
  ) {
    return dict.errors.vkAuth
  }

  if (lower.includes('ffmpeg') && (lower.includes('not installed') || lower.includes('not found'))) {
    return dict.errors.ffmpegMissing
  }

  if (lower.includes('unsupported url')) {
    return `${dict.errors.unsupportedUrl}\n(${rawMessage})`
  }

  if (
    lower.includes('timed out') ||
    lower.includes('connection reset') ||
    lower.includes('connection refused') ||
    lower.includes('unable to connect to proxy') ||
    lower.includes('network is unreachable') ||
    lower.includes('econnreset')
  ) {
    return `${dict.errors.geoOrNetwork}\n(${rawMessage})`
  }

  if (lower.includes('cancelled')) {
    return dict.errors.downloadCancelled
  }

  return `${dict.errors.genericPrefix}${rawMessage}`
}
