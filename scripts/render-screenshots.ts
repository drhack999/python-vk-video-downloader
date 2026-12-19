import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import React from 'react'
import {Box, renderToString, Text} from 'ink'
import {FramedInput} from '../src/components/framed-input.js'
import {Logo} from '../src/components/logo.js'
import {Panel} from '../src/components/panel.js'
import {ProgressBar} from '../src/components/progress-bar.js'
import {Shortcuts} from '../src/components/shortcuts.js'
import {t} from '../src/i18n.js'
import {themeFor, ThemeProvider} from '../src/theme.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'docs', 'screenshots')
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vkdw-shots-'))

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
  cols = 96,
  rows = 22,
  children,
}: {
  mode: 'dark' | 'light'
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

function capture(browser: string, name: string, mode: 'dark' | 'light', node: React.ReactElement, width = 1060, height = 470) {
  const theme = themeFor(mode)
  const bg = theme.background ?? '#18181b'
  const fg = theme.primary ?? '#f4f4f5'
  const raw = renderToString(node, {columns: 96})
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
    font-size: 16.5px;
    line-height: 1.06;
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

async function main() {
  process.env.FORCE_COLOR = '3'
  delete process.env.NO_COLOR
  fs.mkdirSync(outDir, {recursive: true})
  const browser = findBrowser()

  try {
    // 1. Home screen (Dark, RU)
    {
      const th = themeFor('dark')
      capture(
        browser,
        'home',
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
            FramedInput,
            {title: dict.pasteTitle, width: 62, button: dict.goButton},
            h(Text, null, h(Text, {inverse: true}, ' '), h(Text, {color: th.gray}, dict.placeholder)),
          ),
          h(Gap),
          h(Text, {color: th.accent}, dict.clipboardSingle),
          h(Gap, {lines: 2}),
          h(Shortcuts, {
            items: [
              ['↵', dict.hints.go],
              ['↑', dict.hints.history],
              ['^q', dict.hints.queue],
              ['^s', dict.hints.settings],
              ['^t', 'тема:dark'],
              ['^l', 'RU'],
              ['^c', dict.hints.quit],
            ],
          }),
        ),
        1060,
        460,
      )
    }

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
              h(Text, {color: th.gray}, '▸ VK Video · 42:15 · ТехноКанал'),
              h(Text, {color: th.gray}, 'cookies: vk_cookies.txt (auto)'),
            ),
            h(
              Panel,
              {title: dict.downloadTitle, width: 44},
              ...items.map((it, i) =>
                h(
                  Text,
                  {key: i, bold: it.active, color: it.active ? th.primary : th.gray},
                  h(Text, {color: it.active ? th.accent : th.gray}, it.active ? '❯ ' : '  '),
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
        1060,
        460,
      )
    }

    // 3. Batch queue & progress (Dark, RU)
    {
      const th = themeFor('dark')
      capture(
        browser,
        'queue',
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
            {width: 72, justifyContent: 'space-between', marginBottom: 1},
            h(Text, {color: th.gray}, 'Пресет: ', h(Text, {bold: true, color: th.accent}, dict.presetRoad)),
            h(Text, {color: th.gray}, '[1/3] p'),
          ),
          h(
            Panel,
            {title: dict.queueTitle(3), width: 72},
            h(Text, {bold: true, color: th.primary}, h(Text, {color: th.accent}, '❯ '), '1. [VK Video] vkvideo.ru/video-123456_789'),
            h(Text, {color: th.gray}, '  2. [YouTube] youtu.be/dQw4w9WgXcQ'),
            h(Text, {color: th.gray}, '  3. [Rutube] rutube.ru/video/sample-lecture/'),
          ),
          h(Gap),
          h(Text, {color: th.primary, bold: true}, 'очередь 2/3  ·  В дорогу · 720p MP4'),
          h(ProgressBar, {percent: 0.62, width: 34}),
          h(Text, {color: th.gray}, '   8.4 MB/s  00:18 ост.'),
          h(Gap),
          h(Shortcuts, {
            items: [
              ['↵', dict.hints.start],
              ['p', dict.presetRoad],
              ['a', '+url'],
              ['d', dict.hints.remove],
              ['esc', dict.hints.back],
              ['^c', dict.hints.quit],
            ],
          }),
        ),
        1060,
        500,
      )
    }

    // 4. Light theme home
    {
      const th = themeFor('light')
      capture(
        browser,
        'light',
        'light',
        h(
          ScreenFrame,
          {mode: 'light', rows: 22},
          h(Logo, {staticMode: true}),
          h(Gap),
          h(Text, {color: th.primary}, dict.tagline),
          h(Text, {color: th.gray}, dict.sites),
          h(Gap),
          h(
            FramedInput,
            {title: dict.pasteTitle, width: 62, button: dict.goButton},
            h(Text, null, h(Text, {inverse: true}, ' '), h(Text, {color: th.gray}, dict.placeholder)),
          ),
          h(Gap),
          h(Text, {color: th.gray}, 'папка: ~\\Downloads  ·  cookies: vk_cookies.txt (auto)'),
          h(Gap, {lines: 2}),
          h(Shortcuts, {
            items: [
              ['↵', dict.hints.go],
              ['↑', dict.hints.history],
              ['^q', dict.hints.queue],
              ['^s', dict.hints.settings],
              ['^t', 'тема:light'],
              ['^l', 'RU'],
              ['^c', dict.hints.quit],
            ],
          }),
        ),
        1060,
        460,
      )
    }
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true})
  }
}

void main()
