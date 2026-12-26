import {execFile} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type {ThemeMode} from '../theme.js'

export const ICON_IDS = ['cyber-minimal', 'obsidian-3d', 'pixel-cyan'] as const
export type IconId = (typeof ICON_IDS)[number]

export function isIconId(value: unknown): value is IconId {
  return typeof value === 'string' && (ICON_IDS as readonly string[]).includes(value)
}

export function themeForIcon(icon: IconId): ThemeMode {
  if (icon === 'obsidian-3d') return 'obsidian'
  if (icon === 'pixel-cyan') return 'pixel-cyan'
  return 'cyber'
}

export function findIconFile(icon: IconId, appDir?: string): string | undefined {
  const filename = `${icon}.ico`
  const execDir = path.dirname(process.execPath)
  const candidates = [
    path.join(execDir, 'icons', filename),
    path.join(execDir, 'assets', 'icons', filename),
    appDir ? path.join(appDir, 'icons', filename) : undefined,
    appDir ? path.join(appDir, 'assets', 'icons', filename) : undefined,
    path.join(process.cwd(), 'icons', filename),
    path.join(process.cwd(), 'assets', 'icons', filename),
  ].filter((p): p is string => Boolean(p))

  for (const c of candidates) {
    try {
      if (fs.statSync(c).isFile()) return path.resolve(c)
    } catch {
      // continue searching
    }
  }
  return undefined
}

export type ShortcutSpec = {
  targetPath: string
  arguments: string
  workingDirectory: string
  iconPath?: string
  shortcutPath: string
}

/**
 * Pure builder for Windows Desktop shortcut targeting conhost.exe so Windows 11
 * shows the custom JS DW icon on the taskbar instead of Windows Terminal's ">_".
 */
export function buildConhostShortcutSpec(opts: {
  execPath: string
  appDir: string
  iconPath?: string
  systemRoot?: string
  homedir?: string
  existsSync?: (p: string) => boolean
}): ShortcutSpec {
  const exists = opts.existsSync ?? fs.existsSync
  const sysRoot = opts.systemRoot ?? process.env.SystemRoot ?? 'C:\\Windows'
  const conhost = path.join(sysRoot, 'System32', 'conhost.exe')
  const execDir = path.dirname(opts.execPath)
  const exeName = path.basename(opts.execPath).toLowerCase()
  const isBundledExe = exeName === 'js-dw.exe' || exeName.startsWith('js-dw-v')
  const bundledNextToApp = path.join(opts.appDir, 'js-dw.exe')
  const distCli = path.join(opts.appDir, 'dist', 'cli.js')

  let appArgs: string
  let workingDirectory = execDir

  if (isBundledExe) {
    appArgs = `"${opts.execPath}"`
    workingDirectory = execDir
  } else if (exists(bundledNextToApp)) {
    appArgs = `"${bundledNextToApp}"`
    workingDirectory = opts.appDir
  } else if (exists(distCli)) {
    appArgs = `"${opts.execPath}" "${distCli}"`
    workingDirectory = opts.appDir
  } else {
    appArgs = `"${opts.execPath}"`
    workingDirectory = opts.appDir
  }

  return {
    targetPath: conhost,
    arguments: appArgs,
    workingDirectory,
    iconPath: opts.iconPath,
    shortcutPath: path.join(opts.homedir ?? os.homedir(), 'Desktop', 'JS DW.lnk'),
  }
}

function escapePsSingle(value: string): string {
  return value.replace(/'/g, "''")
}

export function createDesktopShortcut(
  icon: IconId,
  appDir: string,
): Promise<{ok: true; shortcutPath: string; iconPath?: string} | {ok: false; error: string}> {
  if (process.platform !== 'win32') {
    return Promise.resolve({ok: false, error: 'Desktop shortcuts are supported on Windows only.'})
  }

  const iconPath = findIconFile(icon, appDir)
  const spec = buildConhostShortcutSpec({
    execPath: process.execPath,
    appDir,
    iconPath,
  })

  const lines = [
    "$ws = New-Object -ComObject WScript.Shell",
    `$s = $ws.CreateShortcut('${escapePsSingle(spec.shortcutPath)}')`,
    `$s.TargetPath = '${escapePsSingle(spec.targetPath)}'`,
    `$s.Arguments = '${escapePsSingle(spec.arguments)}'`,
    `$s.WorkingDirectory = '${escapePsSingle(spec.workingDirectory)}'`,
    "$s.Description = 'JS DW - Terminal Media Downloader'",
    spec.iconPath ? `$s.IconLocation = '${escapePsSingle(spec.iconPath)},0'` : '',
    '$s.Save()',
  ].filter(Boolean)

  return new Promise(resolve => {
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', lines.join('; ')],
      {timeout: 15_000, windowsHide: true},
      (err, _stdout, stderr) => {
        if (err) {
          resolve({ok: false, error: (stderr || err.message).trim()})
        } else {
          resolve({ok: true, shortcutPath: spec.shortcutPath, iconPath})
        }
      },
    )
  })
}
