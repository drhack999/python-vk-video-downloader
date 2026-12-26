import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {rcedit} from 'rcedit'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const buildDir = path.join(root, 'build')
const releaseDir = path.join(root, 'release')
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version
const baseName = `js-dw-v${version}-win-x64`
const portableDir = path.join(releaseDir, baseName)
const iconsSrcDir = path.join(root, 'assets', 'icons')
const defaultIconPath = path.join(iconsSrcDir, 'cyber-minimal.ico')

fs.rmSync(buildDir, {recursive: true, force: true})
fs.rmSync(releaseDir, {recursive: true, force: true})
fs.mkdirSync(buildDir, {recursive: true})
fs.mkdirSync(portableDir, {recursive: true})

const esmBundle = path.join(buildDir, 'sea-entry.mjs')
const seaConfigPath = path.join(buildDir, 'sea-config.json')
const seaBlobPath = path.join(buildDir, 'sea-prep.blob')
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

console.log('[1/5] Bundling ESM entry for Node SEA...')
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
  output: seaBlobPath,
  mainFormat: 'module',
  disableExperimentalSEAWarning: true,
  useSnapshot: false,
  useCodeCache: false,
}
fs.writeFileSync(seaConfigPath, `${JSON.stringify(seaConfig, null, 2)}\n`, 'utf8')

console.log('[2/5] Generating SEA blob...')
let seaBuilt = false
try {
  execFileSync(process.execPath, ['--experimental-sea-config', seaConfigPath], {stdio: 'inherit'})
  if (!fs.existsSync(seaBlobPath)) throw new Error('SEA blob was not generated.')

  console.log('[3/5] Branding node.exe copy with rcedit BEFORE postject SEA injection...')
  fs.copyFileSync(process.execPath, exeOut)

  if (fs.existsSync(defaultIconPath)) {
    await rcedit(exeOut, {
      icon: defaultIconPath,
      'file-version': `${version}.0`,
      'product-version': `${version}.0`,
      'version-string': {
        ProductName: 'JS DW',
        FileDescription: 'JS DW - Terminal Media Downloader',
        CompanyName: 'drhack999',
        OriginalFilename: 'js-dw.exe',
        InternalFilename: 'js-dw',
        LegalCopyright: 'MIT License - Pablo Stanley (yoinks), drhack999, Anton (mamals5755-sketch)',
      },
    })
  } else {
    console.warn('Warning: default icon not found at', defaultIconPath)
  }

  console.log('[3.5/5] Injecting SEA blob with postject...')
  const postjectCli = path.join(root, 'node_modules', 'postject', 'dist', 'cli.js')
  execFileSync(
    process.execPath,
    [
      postjectCli,
      exeOut,
      'NODE_SEA_BLOB',
      seaBlobPath,
      '--sentinel-fuse',
      'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
    ],
    {stdio: 'inherit'},
  )

  seaBuilt = fs.existsSync(exeOut)
} catch (err) {
  console.warn(
    'rcedit + postject SEA pipeline failed, falling back to plain --build-sea:',
    err instanceof Error ? err.message : String(err),
  )
  // Fallback to native --build-sea (still runnable, without custom icon)
  try {
    const fallbackConfig = {...seaConfig, output: exeOut}
    const fallbackPath = path.join(buildDir, 'sea-config-fallback.json')
    fs.writeFileSync(fallbackPath, `${JSON.stringify(fallbackConfig, null, 2)}\n`, 'utf8')
    execFileSync(process.execPath, ['--build-sea', fallbackPath], {stdio: 'inherit'})
    seaBuilt = fs.existsSync(exeOut)
  } catch (err2) {
    console.warn('Fallback --build-sea also failed:', err2 instanceof Error ? err2.message : String(err2))
  }
}

console.log('[4/5] Assembling portable package...')
if (!seaBuilt) {
  fs.mkdirSync(path.join(portableDir, 'dist'), {recursive: true})
  fs.copyFileSync(path.join(root, 'dist', 'cli.js'), path.join(portableDir, 'dist', 'cli.js'))
  fs.copyFileSync(path.join(root, 'package.json'), path.join(portableDir, 'package.json'))
} else {
  fs.copyFileSync(exeOut, path.join(releaseDir, `${baseName}.exe`))
}

const binOut = path.join(portableDir, 'bin')
fs.mkdirSync(binOut, {recursive: true})

const ffmpegStatic = path.join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
if (fs.existsSync(ffmpegStatic)) {
  fs.copyFileSync(ffmpegStatic, path.join(binOut, 'ffmpeg.exe'))
}

const galleryDlLocal = path.join(root, 'bin', 'gallery-dl.exe')
if (fs.existsSync(galleryDlLocal)) {
  fs.copyFileSync(galleryDlLocal, path.join(binOut, 'gallery-dl.exe'))
}

// Copy all 3 selectable icons (.ico + .png) into portable package for Desktop shortcut switcher
const iconsOut = path.join(portableDir, 'icons')
if (fs.existsSync(iconsSrcDir)) {
  fs.mkdirSync(iconsOut, {recursive: true})
  for (const entry of fs.readdirSync(iconsSrcDir)) {
    if (entry.endsWith('.ico') || entry.endsWith('.png')) {
      fs.copyFileSync(path.join(iconsSrcDir, entry), path.join(iconsOut, entry))
    }
  }
}

fs.writeFileSync(
  path.join(portableDir, 'start.bat'),
  [
    '@echo off',
    'chcp 65001 >nul',
    `title JS DW v${version}`,
    seaBuilt
      ? 'if "%~1"=="" (\r\n  start "" "%SystemRoot%\\System32\\conhost.exe" "%~dp0js-dw.exe"\r\n) else (\r\n  "%~dp0js-dw.exe" %*\r\n)'
      : 'node "%~dp0dist\\cli.js" %*',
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
    '   - icons\\ contains Cyber Minimal, 3D Obsidian, and Pixel Cyan .ico files.',
    '3. For private VK / Instagram / Boosty media:',
    '   - Place vk_cookies.txt (or cookies.txt) right next to js-dw.exe, OR',
    '   - Press Ctrl+S -> Cookies mode -> browser (Firefox recommended).',
    '4. Hotkeys (work on both English QWERTY and Russian keyboard layout):',
    '   - Ctrl+N: Network, IP and Split-Tunneling check (RU/IR/CN warning, masked IPs)',
    '   - Ctrl+Q: Batch queue',
    '   - Ctrl+S: Settings (folder, cookies, proxy, RU bypass, icon/shortcut, update engines)',
    '   - Ctrl+T: Switch theme (auto, light, dark, cyber, obsidian, pixel-cyan, genshin, cyberpunk, rdr)',
    '   - Ctrl+L: Switch language (RU / EN)',
    '',
  ].join('\r\n'),
  'utf8',
)

fs.copyFileSync(path.join(root, 'LICENSE'), path.join(portableDir, 'LICENSE'))

console.log('[5/5] Creating zip archive...')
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
for (const required of [
  'js-dw.exe',
  'start.bat',
  'bin/ffmpeg.exe',
  'icons/cyber-minimal.ico',
  'icons/obsidian-3d.ico',
  'icons/pixel-cyan.ico',
  'LICENSE',
  'README-PORTABLE.txt',
]) {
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
