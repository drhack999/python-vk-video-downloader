import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {t} from '../i18n.js'
import {isThemeMode, nextThemeMode, themeFor} from '../theme.js'
import {parseArgs} from './args.js'
import {findAutoCookiesFile, resolveCookies, validateCookiesFile} from './cookies.js'
import {translateYtDlpError} from './errors.js'
import {detectPlatform, extractUrls, isProbablyUrl, looksLikePlaylist} from './platforms.js'
import {buildChoices, buildPresetChoice, buildPresets} from './ytdlp.js'

test('parses single and multiple urls with VK/road options', () => {
  const parsed = parseArgs([
    '-o',
    'D:/Videos',
    '--cookies-from-browser',
    'firefox',
    '--preset',
    'road',
    '--theme=dark',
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
  assert.equal(parsed.themeMode, 'dark')
  assert.equal(parsed.lang, 'en')
  assert.equal(parsed.playlist, true)
  assert.equal(parsed.urls.length, 2)
})

test('rejects invalid CLI options', () => {
  assert.match(parseArgs(['--theme', 'sepia']).error ?? '', /unknown theme/)
  assert.match(parseArgs(['--preset', '4k']).error ?? '', /unknown preset/)
  assert.match(parseArgs(['--lang', 'de']).error ?? '', /unknown lang/)
  assert.match(parseArgs(['--cookies-from-browser', 'lynx']).error ?? '', /unsupported browser/)
  assert.match(parseArgs(['--nope']).error ?? '', /unknown option/)
})

test('detects VK, YouTube, Rutube and extracts multi-URL pastes', () => {
  assert.equal(detectPlatform('https://vkvideo.ru/video-123_456').label, 'VK Video')
  assert.equal(detectPlatform('https://m.vk.com/video1_2').label, 'VK Video')
  assert.equal(detectPlatform('https://youtu.be/abc').label, 'YouTube')
  assert.equal(detectPlatform('https://rutube.ru/video/xyz/').label, 'Rutube')
  assert.equal(isProbablyUrl('https://vk.com/video-1_2'), true)
  assert.equal(isProbablyUrl('not a url'), false)
  assert.equal(looksLikePlaylist('https://www.youtube.com/watch?v=abc&list=PL123'), true)
  assert.equal(looksLikePlaylist('https://vkvideo.ru/playlist/-123_45'), true)
  assert.equal(looksLikePlaylist('https://vkvideo.ru/video-123_456'), false)

  const urls = extractUrls(
    'https://vkvideo.ru/video-1_2\nhttps://youtu.be/abc, https://vkvideo.ru/video-1_2 junk https://rutube.ru/video/9/',
  )
  assert.deepEqual(urls, ['https://vkvideo.ru/video-1_2', 'https://youtu.be/abc', 'https://rutube.ru/video/9/'])
})

test('auto-discovers and validates Netscape cookies without exposing values', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vkdw-test-'))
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

test('translates VK auth, browser locked, and network errors into human hints', () => {
  const ru = t('ru')
  const en = t('en')
  assert.match(translateYtDlpError('This video is only available for registered users', ru), /vk_cookies\.txt/)
  assert.match(translateYtDlpError('Could not copy Chrome cookie database', ru), /закройте браузер/i)
  assert.match(translateYtDlpError('HTTP Error 403: Forbidden', en), /cookies expired/i)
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

test('cycles theme modes accurately', () => {
  assert.equal(isThemeMode('auto'), true)
  assert.equal(nextThemeMode('auto'), 'light')
  assert.equal(nextThemeMode('light'), 'dark')
  assert.equal(nextThemeMode('dark'), 'auto')
  assert.equal(themeFor('dark').background, '#18181b')
  assert.equal(themeFor('light').background, '#ffffff')
})
