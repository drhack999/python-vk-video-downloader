import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'assets', 'variants')
fs.mkdirSync(outDir, {recursive: true})

function findBrowser() {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  throw new Error('No headless Chromium/Chrome/Edge browser found.')
}

// Crisp pixel bitmap matching src/components/logo.tsx ("JS DW" wordmark)
// 1 = solid white block, 2 = halftone dither block, 3 = cyan accent block
const JS_ROWS = [
  '00001100111111',
  '00001101111111',
  '00001101100000',
  '11001100111100',
  '11001100000110',
  '11001101111110',
  '01111001111100',
]

const DW_ROWS = [
  '11111001100011',
  '11002101100011',
  '11002101101011',
  '11002101101011',
  '11002101111111',
  '11001101110111',
  '11111000100010',
]

function buildSvgPixels({variant, size = 1024}) {
  const pad = variant === 2 ? 40 : 0
  const rx = 224
  const bg = '#0D0E11'
  const white = '#F4F4F5'
  const dither = '#B4B4BE'
  const accent = '#38BDF8'

  // Grid: 14 cols wide, 7+2+7 = 16 rows tall (centered cleanly inside 1024x1024 squircle)
  const cols = 14
  const totalRows = 16
  const scale = variant === 2 ? 42 : 46
  const gap = 4
  const gridW = cols * scale
  const gridH = totalRows * scale
  const offsetX = (size - gridW) / 2
  const offsetY = (size - gridH) / 2 - (variant === 3 ? 18 : 0)

  const rects = []

  const drawBlock = (r, c, ch, rowOffset) => {
    if (ch === '0') return
    const x = offsetX + c * scale
    const y = offsetY + (r + rowOffset) * scale
    const s = scale - gap
    if (ch === '1') {
      rects.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="4" fill="${white}"/>`)
    } else if (ch === '2') {
      // Halftone dither pattern to echo the ▓ shade block in the TUI logo
      const sub = Math.floor(s / 3)
      rects.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="4" fill="#2A2D36"/>`)
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 3; sx++) {
          if ((sx + sy) % 2 === 0) {
            rects.push(
              `<rect x="${x + sx * sub + 1}" y="${y + sy * sub + 1}" width="${sub - 1}" height="${sub - 1}" rx="1" fill="${dither}"/>`,
            )
          }
        }
      }
    }
  }

  // Slight pixel color accent in Variant 3 on top-left halftone / download bar
  JS_ROWS.forEach((row, r) => [...row].forEach((ch, c) => drawBlock(r, c, ch, 0)))
  DW_ROWS.forEach((row, r) => [...row].forEach((ch, c) => drawBlock(r, c, ch, 9)))

  let extra = ''
  if (variant === 1) {
    // Subtle dark halftone background grid texture inside squircle
    const dots = []
    for (let y = 96; y < size - 64; y += 44) {
      for (let x = 96; x < size - 64; x += 44) {
        dots.push(`<circle cx="${x}" cy="${y}" r="2.2" fill="#20232B"/>`)
      }
    }
    extra = `<g clip-path="url(#sq)" opacity="0.65">${dots.join('')}</g>`
  } else if (variant === 2) {
    // Thin crisp architectural frame border inside squircle
    extra = `
      <rect x="${pad + 34}" y="${pad + 34}" width="${size - (pad + 34) * 2}" height="${size - (pad + 34) * 2}" rx="164" fill="none" stroke="#3F4451" stroke-width="6"/>
      <rect x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" rx="${rx - 18}" fill="none" stroke="#23262F" stroke-width="4"/>
    `
  } else if (variant === 3) {
    // Crisp cyan accent bar + subtle pixel corner glow + progress bar echo under JS DW
    const barY = offsetY + gridH + 54
    const barW = gridW - 4
    const filledW = Math.round(barW * 0.68)
    extra = `
      <rect x="${offsetX}" y="${barY}" width="${barW}" height="24" rx="12" fill="#1F2430"/>
      <rect x="${offsetX}" y="${barY}" width="${filledW}" height="24" rx="12" fill="${accent}"/>
      <rect x="64" y="64" width="${size - 128}" height="${size - 128}" rx="176" fill="none" stroke="url(#cyanRim)" stroke-width="5"/>
    `
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <clipPath id="sq">
      <rect x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" rx="${variant === 2 ? rx - 18 : rx}"/>
    </clipPath>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#14161B"/>
      <stop offset="100%" stop-color="${bg}"/>
    </linearGradient>
    <linearGradient id="cyanRim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.85"/>
      <stop offset="50%" stop-color="#272A34" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0.5"/>
    </linearGradient>
  </defs>
  <rect x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" rx="${variant === 2 ? rx - 18 : rx}" fill="url(#bgGrad)"/>
  ${extra}
  <g clip-path="url(#sq)">${rects.join('')}</g>
</svg>`
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsdw-icons-'))
try {
  const browser = findBrowser()
  for (const v of [1, 2, 3]) {
    const svg = buildSvgPixels({variant: v})
    const html = `<!doctype html><html><head><meta charset="utf-8"/><style>*{margin:0;padding:0}html,body{width:1024px;height:1024px;background:transparent;overflow:hidden}</style></head><body>${svg}</body></html>`
    const htmlPath = path.join(tmpDir, `v${v}.html`)
    const pngPath = path.join(outDir, `variant-${v}.png`)
    fs.writeFileSync(htmlPath, html, 'utf8')
    execFileSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      '--window-size=1024,1024',
      `--screenshot=${pngPath}`,
      `file:///${htmlPath.replace(/\\/g, '/')}`,
    ])
    console.log('SAVED:', pngPath)
  }
} finally {
  fs.rmSync(tmpDir, {recursive: true, force: true})
}
