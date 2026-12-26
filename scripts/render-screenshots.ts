import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import React from 'react'
import {Box, renderToString, Text} from 'ink'
import {FramedInput} from '../src/components/framed-input.js'
import {Logo} from '../src/components/logo.js'
import {NetworkPanelView} from '../src/components/network-panel.js'
import {Panel} from '../src/components/panel.js'
import {ProgressBar} from '../src/components/progress-bar.js'
import {Shortcuts} from '../src/components/shortcuts.js'
import {t} from '../src/i18n.js'
import {defaultConfig} from '../src/lib/config.js'
import type {NetworkReport} from '../src/lib/network.js'
import {REPO_SHORT} from '../src/lib/version.js'
import {themeFor, ThemeProvider, type ThemeMode} from '../src/theme.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'docs', 'screenshots')
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsdw-shots-'))

function findBrowser(): string {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  throw new Error('No headless Chromium/Chrome/Edge browser found for screenshot rendering.')
}

const h = React.createElement
const dict = t('ru')

const Gap = ({lines = 1}: {lines?: number}) =>
  h(
    Box,
    {flexDirection: 'column', flexShrink: 0},
    ...Array.from({length: lines}, (_, i) => h(Text, {key: i}, ' ')),
  )

function ScreenFrame({
  mode,
  cols = 98,
  rows = 24,
  children,
}: {
  mode: ThemeMode
  cols?: number
  rows?: number
  children: React.ReactNode
}) {
  const theme = themeFor(mode)
  return h(
    ThemeProvider,
    {mode},
    h(
      Box,
      {
        width: cols,
        height: rows,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.background,
      },
      h(Box, {flexDirection: 'column', alignItems: 'center', flexShrink: 0}, children),
    ),
  )
}

function ansiToHtml(ansi: string, bg: string, fg: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const regex = /\x1b\[([0-9;]*)m/g
  let lastIdx = 0
  let bold = false
  let dim = false
  let inverse = false
  let curFg: string | null = null
  let curBg: string | null = null
  let out = ''

  const pushText = (text: string) => {
    if (!text) return
    const f = inverse ? curBg ?? bg : curFg ?? fg
    const b = inverse ? curFg ?? fg : curBg
    const styles: string[] = [`color:${f}`]
    if (b) styles.push(`background:${b}`)
    if (bold) styles.push('font-weight:700')
    if (dim) styles.push('opacity:0.55')
    out += `<span style="${styles.join(';')}">${esc(text)}</span>`
  }

  let match: RegExpExecArray | null
  while ((match = regex.exec(ansi)) !== null) {
    pushText(ansi.slice(lastIdx, match.index))
    lastIdx = regex.lastIndex
    const codes = match[1] === '' ? [0] : match[1]!.split(';').map(Number)
    for (let i = 0; i < codes.length; i++) {
      const c = codes[i]!
      if (c === 0) {
        bold = false
        dim = false
        inverse = false
        curFg = null
        curBg = null
      } else if (c === 1) bold = true
      else if (c === 2) dim = true
      else if (c === 7) inverse = true
      else if (c === 22) {
        bold = false
        dim = false
      } else if (c === 27) inverse = false
      else if (c === 39) curFg = null
      else if (c === 49) curBg = null
      else if (c === 38 && codes[i + 1] === 2) {
        curFg = `rgb(${codes[i + 2]},${codes[i + 3]},${codes[i + 4]})`
        i += 4
      } else if (c === 48 && codes[i + 1] === 2) {
        curBg = `rgb(${codes[i + 2]},${codes[i + 3]},${codes[i + 4]})`
        i += 4
      }
    }
  }
  pushText(ansi.slice(lastIdx))
  return out
}

function capture(
  browser: string,
  name: string,
  mode: ThemeMode,
  node: React.ReactElement,
  width = 1100,
  height = 500,
  cols = 98,
) {
  const theme = themeFor(mode)
  const bg = theme.background ?? '#18181b'
  const fg = theme.primary ?? '#f4f4f5'
  const raw = renderToString(node, {columns: cols})
  const htmlBody = ansiToHtml(raw, bg, fg)

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    background: ${bg};
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  pre {
    font-family: "Cascadia Mono", "Consolas", "DejaVu Sans Mono", monospace;
    font-size: 16px;
    line-height: 1.08;
    letter-spacing: 0px;
    white-space: pre;
    font-variant-ligatures: none;
  }
</style>
</head>
<body><pre>${htmlBody}</pre></body>
</html>`

  const htmlPath = path.join(tmpDir, `${name}.html`)
  const pngPath = path.join(outDir, `${name}.png`)
  fs.writeFileSync(htmlPath, html, 'utf8')
  execFileSync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    `--window-size=${width},${height}`,
    `--screenshot=${pngPath}`,
    `file:///${htmlPath.replace(/\\/g, '/')}`,
  ])
  console.log('SAVED:', pngPath)
}

function renderHome(browser: string, file: string, mode: ThemeMode, netText: string, netColor: string | undefined) {
  const th = themeFor(mode)
  const activeTagline = th.tagline ? th.tagline.ru : dict.tagline
  capture(
    browser,
    file,
    mode,
    h(
      ScreenFrame,
      {mode, rows: 22},
      h(Logo, {staticMode: true}),
      h(Gap),
      h(Text, {color: th.primary}, activeTagline),
      h(Text, {color: th.gray}, dict.sites),
      h(Gap),
      h(
        FramedInput,
        {title: dict.pasteTitle, width: 64, button: dict.goButton},
        h(Text, null, h(Text, {inverse: true}, ' '), h(Text, {color: th.gray}, dict.placeholder)),
      ),
      h(Gap),
      h(
        Text,
        null,
        h(Text, {color: th.gray}, 'папка: ~\\Downloads  ·  cookies: vk_cookies.txt (auto)  ·  сеть: '),
        h(Text, {color: netColor}, netText),
      ),
      h(Gap, {lines: 2}),
      h(Shortcuts, {
        items: [
          ['↵', dict.hints.go],
          ['↑', dict.hints.history],
          ['^q', dict.hints.queue],
          ['^n', dict.hints.network],
          ['^s', dict.hints.settings],
          ['^t', mode],
          ['^l', 'RU'],
          ['^c', dict.hints.quit],
        ],
      }),
      h(Text, {color: th.gray}, REPO_SHORT),
    ),
    1120,
    490,
  )
}

async function main() {
  process.env.FORCE_COLOR = '3'
  delete process.env.NO_COLOR
  fs.mkdirSync(outDir, {recursive: true})
  const browser = findBrowser()

  try {
    // 1. Home (Dark, RU)
    renderHome(browser, 'home', 'dark', 'DE/RU split ok', themeFor('dark').ok)

    // 2. Presets picker (Dark, RU)
    {
      const th = themeFor('dark')
      const items = [
        {label: '◆ В дорогу · 720p MP4 · ~28 MB', active: true},
        {label: '▸ Максимум качества · MP4 · ~142 MB', active: false},
        {label: '♪ Только аудио · MP3 · ~3.4 MB', active: false},
        {label: '≡ Ручной выбор формата (6)', active: false},
      ]
      capture(
        browser,
        'presets',
        'dark',
        h(
          ScreenFrame,
          {mode: 'dark', rows: 22},
          h(Logo, {staticMode: true}),
          h(Gap),
          h(Text, {color: th.primary}, dict.tagline),
          h(Text, {color: th.gray}, dict.sites),
          h(Gap),
          h(
            Box,
            {width: 82},
            h(
              Box,
              {flexDirection: 'column', flexGrow: 1, flexBasis: 0, paddingTop: 1, paddingRight: 3},
              h(Text, {bold: true, color: th.primary}, 'Лекция: Архитектура сетей и'),
              h(Text, {bold: true, color: th.primary}, 'основы передачи данных'),
              h(Gap),
              h(Text, {color: th.gray}, '[VK] VK Video · 42:15 · ТехноКанал'),
              h(Text, {color: th.gray}, 'cookies: vk_cookies.txt (auto)'),
            ),
            h(
              Panel,
              {title: dict.downloadTitle, width: 44},
              ...items.map((it, i) =>
                h(
                  Text,
                  {key: i, bold: it.active, color: it.active ? th.primary : th.gray},
                  h(Text, {color: it.active ? th.accent : th.gray}, it.active ? `${th.icons.active} ` : '  '),
                  it.label,
                ),
              ),
            ),
          ),
          h(Gap, {lines: 2}),
          h(Shortcuts, {
            items: [
              ['↑↓', dict.hints.choose],
              ['↵', dict.hints.go],
              ['esc', dict.hints.back],
              ['^t', 'тема:dark'],
              ['^c', dict.hints.quit],
            ],
          }),
        ),
        1120,
        490,
      )
    }

    // 3. Batch queue (Dark, RU)
    {
      const th = themeFor('dark')
      capture(
        browser,
        'queue',
        'dark',
        h(
          ScreenFrame,
          {mode: 'dark', rows: 24},
          h(Logo, {staticMode: true}),
          h(Gap),
          h(Text, {color: th.primary}, dict.tagline),
          h(Gap),
          h(
            Box,
            {width: 74, justifyContent: 'space-between', marginBottom: 1},
            h(Text, {color: th.gray}, 'Пресет: ', h(Text, {bold: true, color: th.accent}, dict.presetRoad)),
            h(Text, {color: th.gray}, '[1/3] p'),
          ),
          h(
            Panel,
            {title: dict.queueTitle(5), width: 74},
            h(Text, {bold: true, color: th.primary}, h(Text, {color: th.accent}, `${th.icons.active} `), '1. [VK] vkvideo.ru/video-123456_789'),
            h(Text, {color: th.gray}, '  2. [YT] youtu.be/dQw4w9WgXcQ'),
            h(Text, {color: th.gray}, '  3. [PT] pin.it/demo12345'),
            h(Text, {color: th.gray}, '  4. [IG] instagram.com/p/CdemoCarousel/'),
            h(Text, {color: th.gray}, '  5. [RT] rutube.ru/video/sample-lecture/'),
          ),
          h(Gap),
          h(Text, {color: th.primary, bold: true}, 'очередь 2/5  ·  В дорогу · 720p MP4'),
          h(ProgressBar, {percent: 0.62, width: 34}),
          h(Text, {color: th.gray}, '   8.4 MB/s  00:18 ост.'),
          h(Gap),
          h(Shortcuts, {
            items: [
              ['↵', dict.hints.start],
              ['p', dict.presetRoad],
              ['a', '+url'],
              ['d', dict.hints.remove],
              ['^n', dict.hints.network],
              ['esc', dict.hints.back],
            ],
          }),
        ),
        1120,
        540,
      )
    }

    // 4. Network & IP Split-Tunneling panel (Dark, RU, strictly synthetic/masked IPs)
    {
      const th = themeFor('dark')
      const demoReport: NetworkReport = {
        checkedAt: Date.now(),
        global: {
          ip: '185.22.14.99',
          country: 'DE',
          city: 'Frankfurt',
          source: 'ipwho.is',
          latencyMs: 312,
        },
        ru: {
          ip: '95.174.10.20',
          country: 'RU',
          city: 'Moscow',
          source: 'api.ipgeo.ru',
          latencyMs: 248,
        },
        reachability: [
          {key: 'youtube', label: 'YouTube', ok: true, status: 204, latencyMs: 410},
          {key: 'instagram', label: 'Instagram', ok: true, status: 200, latencyMs: 820},
          {key: 'tiktok', label: 'TikTok', ok: true, status: 200, latencyMs: 690},
        ],
        verdict: {status: 'split_ok', restrictedGlobal: false, sameIp: false},
      }
      const cfg = {...defaultConfig(), proxy: 'http://127.0.0.1:10808', bypassRuProxy: true}
      capture(
        browser,
        'network',
        'dark',
        h(
          ScreenFrame,
          {mode: 'dark', rows: 27},
          h(Logo, {staticMode: true}),
          h(Gap),
          h(NetworkPanelView, {
            report: demoReport,
            loading: false,
            revealIp: false,
            config: cfg,
            dict,
            width: 78,
          }),
          h(Gap),
          h(Shortcuts, {
            items: [
              ['r', dict.hints.refresh],
              ['v', dict.hints.revealIp],
              ['s', dict.hints.settings],
              ['esc', dict.hints.back],
              ['^c', dict.hints.quit],
            ],
          }),
        ),
        1120,
        620,
      )
    }

    // 5. Gallery / Carousel picker (Dark, RU)
    {
      const th = themeFor('dark')
      const items = [
        {label: '◆ Все фото (оригинал)', active: true},
        {label: '▸ Видео + Фото (вся карусель)', active: false},
        {label: '♪ Только звук (MP3)', active: false},
        {label: '▶ Видео (максимум качества)', active: false},
      ]
      capture(
        browser,
        'gallery',
        'dark',
        h(
          ScreenFrame,
          {mode: 'dark', rows: 22},
          h(Logo, {staticMode: true}),
          h(Gap),
          h(Text, {color: th.primary}, dict.tagline),
          h(Gap),
          h(
            Box,
            {width: 82},
            h(
              Box,
              {flexDirection: 'column', flexGrow: 1, flexBasis: 0, paddingTop: 1, paddingRight: 3},
              h(Text, {bold: true, color: th.primary}, '[IG] Instagram'),
              h(Text, {color: th.gray}, 'instagram.com/p/CdemoCarousel/'),
              h(Gap),
              h(Text, {color: th.gray}, 'Все слайды сохраняются по порядку'),
              h(Text, {color: th.gray}, '(01.jpg, 02.mp4, ...) в подпапку.'),
              h(Text, {color: th.gray}, 'Для приватных нужны cookies (^s).'),
            ),
            h(
              Panel,
              {title: dict.galleryTitle, width: 44},
              ...items.map((it, i) =>
                h(
                  Text,
                  {key: i, bold: it.active, color: it.active ? th.primary : th.gray},
                  h(Text, {color: it.active ? th.accent : th.gray}, it.active ? `${th.icons.active} ` : '  '),
                  it.label,
                ),
              ),
            ),
          ),
          h(Gap, {lines: 2}),
          h(Shortcuts, {
            items: [
              ['↑↓', dict.hints.choose],
              ['↵', dict.hints.go],
              ['esc', dict.hints.back],
              ['^t', 'тема:dark'],
              ['^c', dict.hints.quit],
            ],
          }),
        ),
        1120,
        490,
      )
    }

    // 6. Light theme home
    renderHome(browser, 'light', 'light', 'DE/RU split ok', themeFor('light').ok)

    // 7. Anton's Cyberpunk 2077 theme
    renderHome(browser, 'cyberpunk', 'cyberpunk', 'DE/RU split ok', themeFor('cyberpunk').ok)

    // 8. Anton's Genshin Impact theme
    renderHome(browser, 'genshin', 'genshin', 'DE/RU split ok', themeFor('genshin').ok)
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true})
  }
}

void main()
