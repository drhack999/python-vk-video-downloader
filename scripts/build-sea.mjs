import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const buildDir = path.join(root, 'build')
const releaseDir = path.join(root, 'release')
const portableDir = path.join(releaseDir, 'vk-video-downloader-v2.0.0-win-x64')
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version

fs.rmSync(buildDir, {recursive: true, force: true})
fs.rmSync(releaseDir, {recursive: true, force: true})
fs.mkdirSync(buildDir, {recursive: true})
fs.mkdirSync(portableDir, {recursive: true})

const esmBundle = path.join(buildDir, 'sea-entry.mjs')
const seaConfigPath = path.join(buildDir, 'sea-config.json')
const exeOut = path.join(portableDir, 'dw.exe')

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
    // Avoid pulling ink devtools into production SEA bundle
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
  // Fallback: copy dist bundle + node launcher bat
  fs.mkdirSync(path.join(portableDir, 'dist'), {recursive: true})
  fs.copyFileSync(path.join(root, 'dist', 'cli.js'), path.join(portableDir, 'dist', 'cli.js'))
  fs.copyFileSync(path.join(root, 'package.json'), path.join(portableDir, 'package.json'))
} else {
  // Also copy standalone dw.exe directly into release/ for one-file download
  fs.copyFileSync(exeOut, path.join(releaseDir, `vk-video-downloader-v${version}-win-x64.exe`))
}

// Bundle ffmpeg.exe from ffmpeg-static if present so users need zero PATH setup
const ffmpegStatic = path.join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
if (fs.existsSync(ffmpegStatic)) {
  fs.mkdirSync(path.join(portableDir, 'bin'), {recursive: true})
  fs.copyFileSync(ffmpegStatic, path.join(portableDir, 'bin', 'ffmpeg.exe'))
}

fs.writeFileSync(
  path.join(portableDir, 'start.bat'),
  [
    '@echo off',
    'chcp 65001 >nul',
    'title VK Video Downloader v2.0.0',
    seaBuilt ? '"%~dp0dw.exe" %*' : 'node "%~dp0dist\\cli.js" %*',
    'if errorlevel 1 pause',
    '',
  ].join('\r\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(portableDir, 'README-PORTABLE.txt'),
  [
    `vk-video-downloader v${version} (Windows x64 Portable)`,
    '====================================================',
    '',
    '1. Double-click start.bat (or run dw.exe from Windows Terminal / cmd).',
    '2. No Python, Node.js, or FFmpeg installation required.',
    '   - ffmpeg.exe is bundled in bin\\ffmpeg.exe.',
    '   - yt-dlp.exe is downloaded automatically on first run.',
    '3. For private VK videos:',
    '   - Place vk_cookies.txt right next to dw.exe (auto-detected), OR',
    '   - Press Ctrl+S inside the app and select cookies from browser (Firefox/Chrome/Edge/Yandex).',
    '4. Press Ctrl+Q for batch queue, Ctrl+T to switch theme, Ctrl+L for RU/EN.',
    '',
  ].join('\r\n'),
  'utf8',
)

fs.copyFileSync(path.join(root, 'LICENSE'), path.join(portableDir, 'LICENSE'))

console.log('[4/4] Creating zip archive...')
const zipPath = path.join(releaseDir, `vk-video-downloader-v${version}-win-x64.zip`)
// Small pause helps avoid transient AV locks on freshly copied executables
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

// Verify critical files made it into the archive
const listing = execFileSync('tar.exe', ['-t', '-f', zipPath], {encoding: 'utf8'})
for (const required of ['dw.exe', 'start.bat', 'bin/ffmpeg.exe']) {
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
