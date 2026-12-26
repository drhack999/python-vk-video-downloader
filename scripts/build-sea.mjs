import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const buildDir = path.join(root, 'build')
const releaseDir = path.join(root, 'release')
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version
const baseName = `js-dw-v${version}-win-x64`
const portableDir = path.join(releaseDir, baseName)

fs.rmSync(buildDir, {recursive: true, force: true})
fs.rmSync(releaseDir, {recursive: true, force: true})
fs.mkdirSync(buildDir, {recursive: true})
fs.mkdirSync(portableDir, {recursive: true})

const esmBundle = path.join(buildDir, 'sea-entry.mjs')
const seaConfigPath = path.join(buildDir, 'sea-config.json')
const exeOut = path.join(portableDir, 'js-dw.exe')

// Stub optional/external packages that are not available inside a single executable
const stubPlugin = {
  name: 'sea-stubs',
  setup(b) {
    b.onResolve({filter: /^(react-devtools-core|ffmpeg-static)$/}, args => ({
      path: args.path,
      namespace: 'sea-stub',
    }))
    b.onLoad({filter: /.*/, namespace: 'sea-stub'}, () => ({
      contents: 'export default null;',
      loader: 'js',
    }))
    b.onResolve({filter: /^\.\/devtools\.js$/}, args => {
      if (args.importer.includes('ink')) return {path: args.path, namespace: 'sea-stub'}
      return null
    })
  },
}

console.log('[1/4] Bundling ESM entry for Node SEA...')
await build({
  entryPoints: [path.join(root, 'scripts', 'sea-entry.tsx')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: esmBundle,
  jsx: 'automatic',
  banner: {
    js: 'import {createRequire as __seaCreateRequire} from "node:module"; const require = __seaCreateRequire(import.meta.url);',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.DEV': '"false"',
  },
  plugins: [stubPlugin],
})

const seaConfig = {
  main: esmBundle,
  output: exeOut,
  mainFormat: 'module',
  disableExperimentalSEAWarning: true,
  useSnapshot: false,
  useCodeCache: false,
}
fs.writeFileSync(seaConfigPath, `${JSON.stringify(seaConfig, null, 2)}\n`, 'utf8')

console.log('[2/4] Building standalone Windows executable with Node SEA...')
let seaBuilt = false
try {
  execFileSync(process.execPath, ['--build-sea', seaConfigPath], {stdio: 'inherit'})
  seaBuilt = fs.existsSync(exeOut)
} catch (err) {
  console.warn('Node --build-sea failed, falling back to portable JS launcher:', err instanceof Error ? err.message : String(err))
}

console.log('[3/4] Assembling portable package...')
if (!seaBuilt) {
  fs.mkdirSync(path.join(portableDir, 'dist'), {recursive: true})
  fs.copyFileSync(path.join(root, 'dist', 'cli.js'), path.join(portableDir, 'dist', 'cli.js'))
  fs.copyFileSync(path.join(root, 'package.json'), path.join(portableDir, 'package.json'))
} else {
  fs.copyFileSync(exeOut, path.join(releaseDir, `${baseName}.exe`))
}

const binOut = path.join(portableDir, 'bin')
fs.mkdirSync(binOut, {recursive: true})

// Bundle ffmpeg.exe from ffmpeg-static if present
const ffmpegStatic = path.join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
if (fs.existsSync(ffmpegStatic)) {
  fs.copyFileSync(ffmpegStatic, path.join(binOut, 'ffmpeg.exe'))
}

// Bundle standalone gallery-dl.exe if present in local bin/
const galleryDlLocal = path.join(root, 'bin', 'gallery-dl.exe')
if (fs.existsSync(galleryDlLocal)) {
  fs.copyFileSync(galleryDlLocal, path.join(binOut, 'gallery-dl.exe'))
}

fs.writeFileSync(
  path.join(portableDir, 'start.bat'),
  [
    '@echo off',
    'chcp 65001 >nul',
    `title JS DW v${version}`,
    seaBuilt ? '"%~dp0js-dw.exe" %*' : 'node "%~dp0dist\\cli.js" %*',
    'if errorlevel 1 pause',
    '',
  ].join('\r\n'),
  'utf8',
)

const hasGalleryDl = fs.existsSync(path.join(binOut, 'gallery-dl.exe'))
fs.writeFileSync(
  path.join(portableDir, 'README-PORTABLE.txt'),
  [
    `JS DW v${version} (Windows x64 Portable)`,
    'https://github.com/drhack999/js-dw',
    '====================================================',
    '',
    '1. Double-click start.bat (or run js-dw.exe from Windows Terminal / cmd).',
    '2. No Python, Node.js, or FFmpeg installation required.',
    '   - bin\\ffmpeg.exe is bundled.',
    hasGalleryDl
      ? '   - bin\\gallery-dl.exe is bundled (photos, carousels, Pinterest, IG, TikTok).'
      : '   - gallery-dl.exe downloads automatically on first photo/carousel link.',
    '   - yt-dlp.exe downloads automatically on first video link.',
    '3. For private VK / Instagram / Boosty media:',
    '   - Place vk_cookies.txt (or cookies.txt) right next to js-dw.exe, OR',
    '   - Press Ctrl+S -> Cookies mode -> browser (Firefox recommended).',
    '4. Hotkeys:',
    '   - Ctrl+N: Network, IP and Split-Tunneling check (RU/IR/CN warning, masked IPs)',
    '   - Ctrl+Q: Batch queue',
    '   - Ctrl+S: Settings (folder, cookies, proxy, RU bypass, update engines, theme)',
    '   - Ctrl+T: Switch theme (auto, light, dark, genshin, cyberpunk, rdr)',
    '   - Ctrl+L: Switch language (RU / EN)',
    '',
  ].join('\r\n'),
  'utf8',
)

fs.copyFileSync(path.join(root, 'LICENSE'), path.join(portableDir, 'LICENSE'))

console.log('[4/4] Creating zip archive...')
const zipPath = path.join(releaseDir, `${baseName}.zip`)
await new Promise(r => setTimeout(r, 1500))
try {
  execFileSync('tar.exe', ['-a', '-c', '-f', zipPath, '-C', portableDir, '.'], {stdio: 'inherit'})
} catch {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${portableDir}\\*' -DestinationPath '${zipPath}' -CompressionLevel Optimal -Force`,
    ],
    {stdio: 'inherit'},
  )
}

const listing = execFileSync('tar.exe', ['-t', '-f', zipPath], {encoding: 'utf8'})
for (const required of ['js-dw.exe', 'start.bat', 'bin/ffmpeg.exe', 'LICENSE', 'README-PORTABLE.txt']) {
  if (!listing.includes(required)) {
    throw new Error(`Archive verification failed: missing ${required} in ${zipPath}`)
  }
}

console.log('DONE! Release artifacts:')
for (const entry of fs.readdirSync(releaseDir)) {
  const full = path.join(releaseDir, entry)
  const stat = fs.statSync(full)
  if (stat.isFile()) {
    console.log(`  - ${entry} (${(stat.size / (1024 * 1024)).toFixed(1)} MB)`)
  }
}
