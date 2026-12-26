import React from 'react'
import path from 'node:path'
import {render} from 'ink'
import {App, type Outcome} from '../src/app.js'
import {parseArgs} from '../src/lib/args.js'
import {captureFrames} from '../src/lib/click-map.js'
import {loadConfig} from '../src/lib/config.js'
import {APP_NAME, REPO_SHORT, VERSION} from '../src/lib/version.js'

const APP_DIR = path.dirname(process.execPath)

const HELP = `
  ${APP_NAME} v${VERSION} - video, photo & carousel downloader for your terminal.
  ${REPO_SHORT}

  Usage
    $ js-dw [url ...]
    $ jsdw [url ...]
    $ dw [url ...]

  Examples
    $ js-dw                                    (interactive TUI)
    $ js-dw https://vkvideo.ru/video-...       (straight to presets / format picker)
    $ js-dw https://pin.it/...                 (Pinterest pin / board via gallery-dl)
    $ js-dw --preset road https://youtu.be/... (720p H.264 MP4 for mobile)
    $ js-dw url1 url2 url3                     (open batch queue)

  Options
    -o, --output <dir>               output folder (default: ~/Downloads)
    --cookies <path>                 path to Netscape cookies.txt
    --cookies-from-browser <name>    firefox, chrome, edge, yandex, brave, opera, safari
    --proxy <url>                    HTTP/SOCKS5 proxy (e.g. http://127.0.0.1:10808)
    --no-ru-bypass                   send RU domains through proxy as well
    --preset <road|best|audio>       skip picker and download using preset
    --playlist                       expand playlist URL into batch queue
    --theme <mode>                   auto, light, dark, cyber, obsidian, pixel-cyan, genshin, cyberpunk, rdr
    --lang <ru|en>                   UI language for this run
    -h, --help                       show this help
    -v, --version                    show version

  Shortcuts inside TUI: Ctrl+N (Network/IP check), Ctrl+S (Settings), Ctrl+Q (Queue), Ctrl+T (Theme), Ctrl+L (RU/EN).
  Auto-detects vk_cookies.txt or cookies.txt next to the app or in the current folder.
  Based on yoinks (MIT License, Pablo Stanley). Powered by yt-dlp, gallery-dl & ffmpeg.
`

async function main() {
  const args = parseArgs(process.argv.slice(2))

  if (args.error) {
    console.error(`js-dw: ${args.error}\nTry "js-dw --help" for usage.`)
    process.exit(1)
  }

  if (args.help) {
    console.log(HELP)
    process.exit(0)
  }

  if (args.version) {
    console.log(`${APP_NAME} v${VERSION} (${REPO_SHORT})`)
    process.exit(0)
  }

  const config = loadConfig()
  if (args.outDir) config.outDir = path.resolve(args.outDir)
  if (args.cookiesFile) {
    config.cookiesMode = 'file'
    config.cookiesFile = path.resolve(args.cookiesFile)
  }
  if (args.cookiesBrowser) {
    config.cookiesMode = 'browser'
    config.cookiesBrowser = args.cookiesBrowser
  }
  if (args.proxy) config.proxy = args.proxy
  if (args.noRuBypass) config.bypassRuProxy = false
  if (args.themeMode) config.theme = args.themeMode
  if (args.lang) config.lang = args.lang
  if (args.preset) config.queuePreset = args.preset

  const isTTY = Boolean(process.stdout.isTTY)
  const enterAltScreen = () => process.stdout.write('\x1b[?1049h\x1b[H')
  const leaveAltScreen = () => process.stdout.write('\x1b[?1006l\x1b[?1000l\x1b[?1049l')

  if (isTTY) {
    enterAltScreen()
    process.on('exit', leaveAltScreen)
    for (const event of ['uncaughtException', 'unhandledRejection'] as const) {
      process.on(event, (error: unknown) => {
        leaveAltScreen()
        console.error(error)
        process.exit(1)
      })
    }
  }

  let outcome: Outcome = {filepaths: []}
  const {waitUntilExit} = render(
    <App
      initialConfig={config}
      initialUrls={args.urls}
      initialPreset={args.urls.length === 1 ? args.preset : undefined}
      forcePlaylist={args.playlist}
      appDir={APP_DIR}
      onOutcome={result => (outcome = result)}
    />,
    {stdout: captureFrames(process.stdout)},
  )

  await waitUntilExit()

  if (isTTY) leaveAltScreen()
  for (const file of outcome.filepaths) {
    console.log(`✓ ${file}`)
  }
}

void main()
