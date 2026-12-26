import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {t} from '../i18n.js'
import {isThemeMode, nextThemeMode, THEME_MODES, themeFor} from '../theme.js'
import {parseArgs} from './args.js'
import {findAutoCookiesFile, resolveCookies, validateCookiesFile} from './cookies.js'
import {translateYtDlpError} from './errors.js'
import {isHotkey, normalizeHotkey} from './hotkeys.js'
import {extractInstagramShortcode, parseInstagramGraphQlSlides, shortcodeToMediaId} from './instagram-fallback.js'
import {
  classifyRouting,
  isRestrictedCountry,
  isRuDomain,
  isValidPublicIp,
  maskIp,
  parseCloudflareTrace,
  resolveEffectiveProxy,
  shouldBypassProxyForUrl,
} from './network.js'
import {detectPlatform, extractUrls, isProbablyUrl, looksLikePlaylist} from './platforms.js'
import {buildGalleryChoices, cleanMediaUrl, extractSafeFolderSlug, isNoVideoError, routeUrl} from './router.js'
import {buildConhostShortcutSpec, isIconId, themeForIcon} from './shortcut.js'
import {formatOsc94} from './taskbar.js'
import {extractTikTokSlidesFromHtml} from './tiktok-photo.js'
import {decodeSubprocessBytes, hasReplacementChar, utf8ChildEnv} from './utf8.js'
import {isNewerVersion} from './update.js'
import {buildChoices, buildPresetChoice, buildPresets, YTDLP_UTF8_ARGS} from './ytdlp.js'

test('parses single and multiple urls with JS DW options including all themes', () => {
  const parsed = parseArgs([
    '-o',
    'D:/Videos',
    '--cookies-from-browser',
    'firefox',
    '--preset',
    'road',
    '--theme=cyberpunk',
    '--no-ru-bypass',
    '--lang',
    'en',
    '--playlist',
    'https://vkvideo.ru/video-123_456',
    'https://youtu.be/dQw4w9WgXcQ',
  ])
  assert.equal(parsed.error, undefined)
  assert.equal(parsed.outDir, 'D:/Videos')
  assert.equal(parsed.cookiesBrowser, 'firefox')
  assert.equal(parsed.preset, 'road')
  assert.equal(parsed.themeMode, 'cyberpunk')
  assert.equal(parsed.noRuBypass, true)
  assert.equal(parsed.lang, 'en')
  assert.equal(parsed.playlist, true)
  assert.equal(parsed.urls.length, 2)
})

test('rejects invalid CLI options and lists all valid themes', () => {
  const badTheme = parseArgs(['--theme', 'sepia']).error ?? ''
  assert.match(badTheme, /unknown theme/)
  assert.match(badTheme, /genshin/)
  assert.match(badTheme, /cyberpunk/)
  assert.match(badTheme, /rdr/)
  assert.match(parseArgs(['--preset', '4k']).error ?? '', /unknown preset/)
  assert.match(parseArgs(['--lang', 'de']).error ?? '', /unknown lang/)
  assert.match(parseArgs(['--cookies-from-browser', 'lynx']).error ?? '', /unsupported browser/)
  assert.match(parseArgs(['--nope']).error ?? '', /unknown option/)
})

test('detects RU and global platforms and extracts multi-URL pastes', () => {
  assert.equal(detectPlatform('https://vkvideo.ru/video-123_456').label, 'VK Video')
  assert.equal(detectPlatform('https://m.vk.com/video1_2').label, 'VK Video')
  assert.equal(detectPlatform('https://rutube.ru/video/xyz/').label, 'Rutube')
  assert.equal(detectPlatform('https://ok.ru/video/123').label, 'OK.ru')
  assert.equal(detectPlatform('https://dzen.ru/video/watch/123').label, 'Dzen')
  assert.equal(detectPlatform('https://my.mail.ru/mail/user/video/1/2.html').label, 'Mail.ru')
  assert.equal(detectPlatform('https://www.1tv.ru/shows/demo').label, '1tv.ru')
  assert.equal(detectPlatform('https://smotrim.ru/video/123').label, 'Smotrim')
  assert.equal(detectPlatform('https://www.ntv.ru/video/123/').label, 'NTV')
  assert.equal(detectPlatform('https://pikabu.ru/story/demo_123').label, 'Pikabu')
  assert.equal(detectPlatform('https://boosty.to/author/posts/123').label, 'Boosty')
  assert.equal(detectPlatform('https://coub.com/view/abc').label, 'Coub')
  assert.equal(detectPlatform('https://www.twitch.tv/videos/123').label, 'Twitch')
  assert.equal(detectPlatform('https://soundcloud.com/user/track').label, 'SoundCloud')
  assert.equal(detectPlatform('https://youtu.be/abc').label, 'YouTube')
  assert.equal(detectPlatform('https://music.youtube.com/watch?v=abc').label, 'YT Music')
  assert.equal(detectPlatform('https://pin.it/abc123').label, 'Pinterest')
  assert.equal(detectPlatform('https://ru.pinterest.com/pin/12345/').label, 'Pinterest')
  assert.equal(detectPlatform('https://www.instagram.com/p/Cxyz/').label, 'Instagram')
  assert.equal(detectPlatform('https://www.tiktok.com/@u/photo/712345').label, 'TikTok')
  assert.equal(detectPlatform('https://www.reddit.com/r/pics/comments/1/').label, 'Reddit')
  assert.equal(detectPlatform('https://x.com/user/status/123').label, 'X / Twitter')

  assert.equal(isProbablyUrl('https://vk.com/video-1_2'), true)
  assert.equal(isProbablyUrl('not a url'), false)
  assert.equal(looksLikePlaylist('https://www.youtube.com/watch?v=abc&list=PL123'), true)
  assert.equal(looksLikePlaylist('https://vkvideo.ru/playlist/-123_45'), true)
  assert.equal(looksLikePlaylist('https://rutube.ru/plst/12345/'), true)
  assert.equal(looksLikePlaylist('https://vkvideo.ru/video-123_456'), false)

  const urls = extractUrls(
    'https://vkvideo.ru/video-1_2\nhttps://youtu.be/abc, https://vkvideo.ru/video-1_2 junk https://rutube.ru/video/9/',
  )
  assert.deepEqual(urls, ['https://vkvideo.ru/video-1_2', 'https://youtu.be/abc', 'https://rutube.ru/video/9/'])
})

test('routes URLs between yt-dlp, gallery-dl, and hybrid modes', () => {
  assert.equal(routeUrl('https://vkvideo.ru/video-123_456').engine, 'ytdlp')
  assert.equal(routeUrl('https://vk.com/album-123_456').engine, 'gallery-dl')
  assert.equal(routeUrl('https://www.youtube.com/watch?v=abc').engine, 'ytdlp')
  assert.equal(routeUrl('https://www.instagram.com/reel/abc/').engine, 'ytdlp')
  assert.equal(routeUrl('https://www.instagram.com/p/abc/').engine, 'hybrid')
  assert.equal(routeUrl('https://www.instagram.com/stories/user/123/').engine, 'gallery-dl')
  assert.equal(routeUrl('https://www.tiktok.com/@user/video/123').engine, 'ytdlp')
  const ttPhoto = routeUrl('https://www.tiktok.com/@user/photo/777')
  assert.equal(ttPhoto.engine, 'gallery-dl')
  assert.equal(ttPhoto.kind, 'carousel')
  assert.equal(ttPhoto.allowAudioExtract, true)
  const pin = routeUrl('https://pin.it/xyz123')
  assert.equal(pin.engine, 'hybrid')
  assert.equal(pin.kind, 'pin')
  const pinBoard = routeUrl('https://www.pinterest.com/user/my-board/')
  assert.equal(pinBoard.engine, 'gallery-dl')
  assert.equal(pinBoard.kind, 'album')

  const ttChoices = buildGalleryChoices(ttPhoto, t('ru'))
  assert.equal(ttChoices.some(c => c.id === 'gallery-all'), true)
  assert.equal(ttChoices.some(c => c.id === 'gallery-audio'), true)
  assert.equal(extractSafeFolderSlug('https://www.tiktok.com/@user/photo/777'), 'tiktok-777')
})

test('extracts TikTok slideshow images and audio from embedded JSON', () => {
  const universalHtml = `<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({
    __DEFAULT_SCOPE__: {
      'webapp.video-detail': {
        itemInfo: {
          itemStruct: {
            desc: 'Test Slides',
            imagePost: {
              images: [
                {imageURL: {urlList: ['https://cdn.example.com/01.webp']}},
                {urlList: ['https://cdn.example.com/02.jpg']},
              ],
            },
            music: {playUrl: 'https://cdn.example.com/sound.mp3'},
          },
        },
      },
    },
  })}</script></html>`
  const parsed = extractTikTokSlidesFromHtml(universalHtml)
  assert.ok(parsed)
  assert.equal(parsed.title, 'Test Slides')
  assert.deepEqual(parsed.images, ['https://cdn.example.com/01.webp', 'https://cdn.example.com/02.jpg'])
  assert.equal(parsed.audioUrl, 'https://cdn.example.com/sound.mp3')

  assert.equal(extractTikTokSlidesFromHtml('<html>no json here</html>'), null)
})

test('classifies restricted countries, split-tunnel verdicts, and masks IPs', () => {
  assert.equal(isRestrictedCountry('RU'), true)
  assert.equal(isRestrictedCountry('ir'), true)
  assert.equal(isRestrictedCountry('CN'), true)
  assert.equal(isRestrictedCountry('HU'), false)
  assert.equal(isRestrictedCountry('DE'), false)

  assert.equal(isValidPublicIp('127.0.0.1'), false)
  assert.equal(isValidPublicIp('198.19.0.1'), false)
  assert.equal(isValidPublicIp('192.168.1.5'), false)
  assert.equal(isValidPublicIp('10.0.0.2'), false)
  assert.equal(isValidPublicIp('185.22.14.99'), true)
  assert.equal(maskIp('185.22.14.99'), '185.22.*.*')
  assert.equal(maskIp('2001:db8:85a3::1'), '2001:db8:*')

  const trace = parseCloudflareTrace('ip=185.22.14.99\nloc=DE\ncolo=FRA\n')
  assert.deepEqual(trace, {ip: '185.22.14.99', country: 'DE'})

  const gVpn = {ip: '185.22.14.99', country: 'DE', source: 'ipwho.is', latencyMs: 120}
  const rDirect = {ip: '95.174.10.20', country: 'RU', source: 'api.ipgeo.ru', latencyMs: 250}
  const rSameVpn = {ip: '185.22.14.99', country: 'DE', source: 'api.ipgeo.ru', latencyMs: 300}
  const gRu = {ip: '95.174.10.20', country: 'RU', source: 'ipwho.is', latencyMs: 200}
  const gIr = {ip: '2.144.1.2', country: 'IR', source: 'ipwho.is', latencyMs: 200}

  assert.equal(classifyRouting(gVpn, rDirect).status, 'split_ok')
  assert.equal(classifyRouting(gVpn, rSameVpn).status, 'not_split')
  assert.equal(classifyRouting(gRu, rDirect).status, 'direct_ru')
  assert.equal(classifyRouting(gIr, null).status, 'restricted_other')
  assert.equal(classifyRouting(gVpn, null).status, 'global_only')
  assert.equal(classifyRouting(null, null).status, 'unavailable')
})

test('bypasses proxy for RU domains when enabled and proxies global domains', () => {
  const ruUrls = [
    'https://vk.com/video-1_2',
    'https://vkvideo.ru/video-1_2',
    'https://rutube.ru/video/abc/',
    'https://ok.ru/video/123',
    'https://dzen.ru/video/watch/123',
    'https://my.mail.ru/mail/a/video/1/2.html',
    'https://1tv.ru/shows/demo',
    'https://smotrim.ru/video/123',
    'https://ntv.ru/video/123/',
    'https://pikabu.ru/story/x',
    'https://yandex.ru/video/preview/1',
    'https://disk.yandex.kz/i/abc',
  ]
  for (const u of ruUrls) {
    assert.equal(shouldBypassProxyForUrl(u, true), true, `expected RU bypass for ${u}`)
    const eff = resolveEffectiveProxy(u, 'http://127.0.0.1:10808', true)
    assert.equal(eff.mode, 'direct-bypass')
    assert.deepEqual(eff.args, ['--proxy', ''])
    assert.equal(eff.stripEnv, true)
  }

  assert.equal(isRuDomain('youtube.com'), false)
  assert.equal(shouldBypassProxyForUrl('https://youtu.be/abc', true), false)
  assert.equal(shouldBypassProxyForUrl('https://www.instagram.com/p/abc/', true), false)
  assert.equal(shouldBypassProxyForUrl('https://www.tiktok.com/@u/photo/1', true), false)
  assert.equal(shouldBypassProxyForUrl('https://pin.it/abc', true), false)

  const ytEff = resolveEffectiveProxy('https://youtu.be/abc', 'http://127.0.0.1:10808', true)
  assert.equal(ytEff.mode, 'proxy')
  assert.deepEqual(ytEff.args, ['--proxy', 'http://127.0.0.1:10808'])
  assert.equal(ytEff.stripEnv, false)

  const ruWithBypassOff = resolveEffectiveProxy('https://vk.com/video-1_2', 'http://127.0.0.1:10808', false)
  assert.equal(ruWithBypassOff.mode, 'proxy')
})

test('compares release versions for background update check', () => {
  assert.equal(isNewerVersion('3.0.0', 'v3.0.1'), true)
  assert.equal(isNewerVersion('3.0.0', '3.1.0'), true)
  assert.equal(isNewerVersion('3.0.0', '4.0.0'), true)
  assert.equal(isNewerVersion('3.0.0', 'v3.0.0'), false)
  assert.equal(isNewerVersion('3.1.0', '3.0.9'), false)
})

test('auto-discovers and validates Netscape cookies without exposing values', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jsdw-test-'))
  try {
    const valid = path.join(tmp, 'vk_cookies.txt')
    fs.writeFileSync(valid, '# Netscape HTTP Cookie File\n.example.com\tTRUE\t/\tTRUE\t2000000000\tsid\tdummy\n')
    const invalid = path.join(tmp, 'bad_cookies.txt')
    fs.writeFileSync(invalid, 'just random text without tabs\n')

    assert.equal(findAutoCookiesFile({cwd: tmp, execDir: tmp}), valid)
    assert.deepEqual(validateCookiesFile(valid), {ok: true})
    assert.deepEqual(validateCookiesFile(invalid), {ok: false, reason: 'invalid'})

    const autoResolved = resolveCookies({cookiesMode: 'auto'}, {cwd: tmp, execDir: tmp})
    assert.deepEqual(autoResolved.args, ['--cookies', valid])
    assert.equal(autoResolved.source, 'auto')

    const browserResolved = resolveCookies({cookiesMode: 'browser', cookiesBrowser: 'firefox'}, {cwd: tmp})
    assert.deepEqual(browserResolved.args, ['--cookies-from-browser', 'firefox'])

    const noneResolved = resolveCookies({cookiesMode: 'none'}, {cwd: tmp})
    assert.deepEqual(noneResolved.args, [])
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true})
  }
})

test('translates auth, geo, DRM, outdated extractor, photo-only, and network errors', () => {
  const ru = t('ru')
  const en = t('en')
  assert.match(translateYtDlpError('This video is only available for registered users', ru), /vk_cookies\.txt/)
  assert.match(translateYtDlpError('Could not copy Chrome cookie database', ru), /закройте Chrome\/Edge/i)
  assert.match(translateYtDlpError('HTTP Error 403: Forbidden', en), /cookies expired/i)
  assert.match(translateYtDlpError('This content is DRM protected (widevine)', ru), /Кинопоиск/i)
  assert.match(translateYtDlpError('HTTP Error 451: Unavailable For Legal Reasons', en), /Regional restriction/i)
  assert.match(
    translateYtDlpError('the JSON object must be str, bytes or bytearray, not dict', ru),
    /ok\.ru/i,
  )
  assert.match(translateYtDlpError('No video could be found in this post', ru), /gallery-dl/i)
  assert.match(translateYtDlpError('HTTP Error 429: Too Many Requests', en), /429/)
  assert.match(translateYtDlpError('Unsupported URL: https://pikabu.ru/story/123', ru), /Pikabu/i)
  assert.match(translateYtDlpError('Connection timed out', en), /proxy/i)
})

test('builds road, best, audio presets and manual choices with sizes', () => {
  const info = {
    title: 'Demo',
    formats: [
      {format_id: '137', ext: 'mp4', vcodec: 'avc1.640028', acodec: 'none', height: 1080, tbr: 2500, filesize: 50_000_000},
      {format_id: '136', ext: 'mp4', vcodec: 'avc1.4d401f', acodec: 'none', height: 720, tbr: 1200, filesize: 20_000_000},
      {format_id: '140', ext: 'm4a', vcodec: 'none', acodec: 'mp4a.40.2', abr: 128, filesize: 3_000_000},
    ],
  }
  const presets = buildPresets(info, t('ru'))
  assert.equal(presets.length, 3)
  assert.match(presets[0]!.label, /В дорогу.*720p/)
  assert.match(presets[0]!.label, /~22 MB/)
  assert.equal(buildPresetChoice('road', t('en')).args.includes('vcodec:h264,res:720,acodec:m4a'), true)

  const choices = buildChoices(info, t('en'))
  assert.equal(choices.length, 3)
  assert.match(choices[0]!.label, /1080p/)
  assert.match(choices[1]!.label, /720p/)
  assert.match(choices[2]!.label, /audio only/)
})

test('cycles all nine theme modes including icon themes and Anton skins', () => {
  assert.deepEqual(
    [...THEME_MODES],
    ['auto', 'light', 'dark', 'cyber', 'obsidian', 'pixel-cyan', 'genshin', 'cyberpunk', 'rdr'],
  )
  assert.equal(isThemeMode('cyber'), true)
  assert.equal(isThemeMode('obsidian'), true)
  assert.equal(isThemeMode('pixel-cyan'), true)
  assert.equal(isThemeMode('genshin'), true)
  assert.equal(isThemeMode('cyberpunk'), true)
  assert.equal(isThemeMode('rdr'), true)
  assert.equal(nextThemeMode('auto'), 'light')
  assert.equal(nextThemeMode('light'), 'dark')
  assert.equal(nextThemeMode('dark'), 'cyber')
  assert.equal(nextThemeMode('cyber'), 'obsidian')
  assert.equal(nextThemeMode('obsidian'), 'pixel-cyan')
  assert.equal(nextThemeMode('pixel-cyan'), 'genshin')
  assert.equal(nextThemeMode('genshin'), 'cyberpunk')
  assert.equal(nextThemeMode('cyberpunk'), 'rdr')
  assert.equal(nextThemeMode('rdr'), 'auto')
  assert.equal(themeFor('dark').background, '#18181b')
  assert.equal(themeFor('light').background, '#ffffff')
  assert.equal(themeFor('cyber').background, '#0b0d12')
  assert.equal(themeFor('obsidian').background, '#0d0e12')
  assert.equal(themeFor('pixel-cyan').background, '#06080b')
  assert.equal(themeFor('cyberpunk').background, '#0b0c15')

  assert.equal(isIconId('cyber-minimal'), true)
  assert.equal(isIconId('obsidian-3d'), true)
  assert.equal(isIconId('pixel-cyan'), true)
  assert.equal(themeForIcon('cyber-minimal'), 'cyber')
  assert.equal(themeForIcon('obsidian-3d'), 'obsidian')
  assert.equal(themeForIcon('pixel-cyan'), 'pixel-cyan')

  assert.equal(formatOsc94(1, 42.6), '\x1b]9;4;1;43\x07')
  assert.equal(formatOsc94(1, 150), '\x1b]9;4;1;100\x07')
  assert.equal(formatOsc94(2, 100), '\x1b]9;4;2;100\x07')
  assert.equal(formatOsc94(0, 0), '\x1b]9;4;0;0\x07')

  const spec = buildConhostShortcutSpec({
    execPath: 'C:\\Apps\\JS-DW\\js-dw.exe',
    appDir: 'C:\\Apps\\JS-DW',
    iconPath: 'C:\\Apps\\JS-DW\\icons\\obsidian-3d.ico',
    systemRoot: 'C:\\Windows',
    homedir: 'C:\\Users\\Demo',
  })
  assert.equal(spec.targetPath, 'C:\\Windows\\System32\\conhost.exe')
  assert.equal(spec.arguments, '"C:\\Apps\\JS-DW\\js-dw.exe"')
  assert.equal(spec.workingDirectory, 'C:\\Apps\\JS-DW')
  assert.equal(spec.iconPath, 'C:\\Apps\\JS-DW\\icons\\obsidian-3d.ico')
  assert.equal(spec.shortcutPath, 'C:\\Users\\Demo\\Desktop\\JS DW.lnk')

  // Verify placeholder stays compact and all theme icons use Consolas-safe glyphs
  assert.ok(t('ru').placeholder.length <= 50, `RU placeholder too long: ${t('ru').placeholder.length}`)
  assert.ok(t('en').placeholder.length <= 50, `EN placeholder too long: ${t('en').placeholder.length}`)
  const missingInConsolas = /[\u25C6\u276F\u2713\u2717\u2726\u25C8\u2756\u2727\u25A3\u2715\u2605\u2716\u21B5]/
  for (const m of THEME_MODES) {
    const th = themeFor(m)
    for (const [k, v] of Object.entries(th.icons)) {
      assert.equal(missingInConsolas.test(v), false, `Theme ${m} icon.${k} has glyph missing in Consolas: ${v}`)
    }
  }
})

test('normalizes Russian ЙЦУКЕН hotkeys to QWERTY', () => {
  const pairs: Array<[string, string]> = [
    ['м', 'v'],
    ['М', 'v'],
    ['к', 'r'],
    ['ф', 'a'],
    ['в', 'd'],
    ['з', 'p'],
    ['й', 'q'],
    ['ы', 's'],
    ['т', 'n'],
    ['е', 't'],
    ['д', 'l'],
    ['у', 'e'],
    ['с', 'c'],
    ['ч', 'x'],
    ['л', 'k'],
    ['о', 'j'],
    ['v', 'v'],
    ['R', 'r'],
  ]
  for (const [input, expected] of pairs) {
    assert.equal(normalizeHotkey(input), expected, `${input} -> ${expected}`)
    assert.equal(isHotkey(input, expected), true)
  }
})

test('cleans Instagram tracking params, parses PolarisLoggedOut slides, and translates 401', () => {
  assert.equal(
    cleanMediaUrl('https://www.instagram.com/p/DcT54VgCNG0/?img_index=1&stkn=ZWVsbjdtMzNsdjJ2'),
    'https://www.instagram.com/p/DcT54VgCNG0/',
  )
  assert.equal(extractInstagramShortcode('https://www.instagram.com/p/DcT54VgCNG0/?img_index=1'), 'DcT54VgCNG0')
  assert.equal(shortcodeToMediaId('DcT54VgCNG0'), '3968770256671396276')

  const slides = parseInstagramGraphQlSlides({
    data: {
      xig_polaris_media: {
        if_not_gated_logged_out: {
          carousel_media: [
            {code: 'S1', image_versions2: {candidates: [{url: 'https://cdn.example.com/1.jpg', width: 1080, height: 1350}]}},
            {code: 'S2', video_versions: [{url: 'https://cdn.example.com/2.mp4', width: 720, height: 1280}]},
          ],
        },
      },
    },
  })
  assert.equal(slides.length, 2)
  assert.equal(slides[0]!.ext, 'jpg')
  assert.equal(slides[1]!.isVideo, true)
  assert.equal(slides[1]!.ext, 'mp4')

  const photosOnly = parseInstagramGraphQlSlides(
    {
      data: {
        xig_polaris_media: {
          if_not_gated_logged_out: {
            carousel_media: [
              {code: 'S1', display_uri: 'https://cdn.example.com/1.jpg'},
              {code: 'S2', video_versions: [{url: 'https://cdn.example.com/2.mp4'}]},
            ],
          },
        },
      },
    },
    false,
  )
  assert.equal(photosOnly.length, 1)

  assert.match(
    translateYtDlpError("[instagram][error] HttpError: '401 Unauthorized' for 'https://www.instagram.com/api/v1/media/1/info/'", t('ru')),
    /Instagram требует вход.*Ctrl\+S/,
  )
  assert.match(
    translateYtDlpError("Instagram 401 Unauthorized: login required", t('en')),
    /Instagram requires login.*Ctrl\+S/,
  )
})

test('preserves UTF-8 env and flags for Cyrillic yt-dlp/gallery-dl output', () => {
  const env = utf8ChildEnv({PATH: 'C:\\Windows'})
  assert.equal(env.PYTHONUTF8, '1')
  assert.equal(env.PYTHONIOENCODING, 'utf-8')
  assert.equal(env.PYTHONLEGACYWINDOWSSTDIO, '0')
  assert.equal(env.PATH, 'C:\\Windows')
  assert.deepEqual([...YTDLP_UTF8_ARGS], ['--encoding', 'utf-8'])
  const ruSample = 'Братишкин СМОТРИТ - НАКАЗАЛ ШКОЛЬНИКА за ЧИТЫ в Standoff 2 [MhuownYplYc].mp4'
  assert.equal(hasReplacementChar(ruSample), false)
  assert.equal(hasReplacementChar('broken \uFFFD title'), true)
  assert.equal(decodeSubprocessBytes(Buffer.from(ruSample, 'utf8')), ruSample)
  assert.equal(decodeSubprocessBytes(Buffer.from([0xd2, 0xe5, 0xf1, 0xf2])), 'Тест')
  assert.equal(isNoVideoError('Instagram sent an empty media response'), true)
})
