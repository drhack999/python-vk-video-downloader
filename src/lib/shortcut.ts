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

  const execDir = path.dirname(process.execPath)
  const exeName = path.basename(process.execPath).toLowerCase()
  const isBundledExe = exeName === 'js-dw.exe' || exeName.startsWith('js-dw-v')
  const bundledNextToApp = path.join(appDir, 'js-dw.exe')
  const startBat = path.join(appDir, 'start.bat')
  const distCli = path.join(appDir, 'dist', 'cli.js')

  let targetPath = process.execPath
  let args = ''
  let workDir = execDir

  if (isBundledExe) {
    targetPath = process.execPath
    workDir = execDir
  } else if (fs.existsSync(bundledNextToApp)) {
    targetPath = bundledNextToApp
    workDir = appDir
  } else if (fs.existsSync(startBat)) {
    targetPath = startBat
    workDir = appDir
  } else if (fs.existsSync(distCli)) {
    targetPath = process.execPath
    args = `"${distCli}"`
    workDir = appDir
  }

  const iconPath = findIconFile(icon, appDir)
  const shortcutPath = path.join(os.homedir(), 'Desktop', 'JS DW.lnk')

  const lines = [
    "$ws = New-Object -ComObject WScript.Shell",
    `$s = $ws.CreateShortcut('${escapePsSingle(shortcutPath)}')`,
    `$s.TargetPath = '${escapePsSingle(targetPath)}'`,
    args ? `$s.Arguments = '${escapePsSingle(args)}'` : "$s.Arguments = ''",
    `$s.WorkingDirectory = '${escapePsSingle(workDir)}'`,
    "$s.Description = 'JS DW - Terminal Media Downloader'",
    iconPath ? `$s.IconLocation = '${escapePsSingle(iconPath)},0'` : '',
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
          resolve({ok: true, shortcutPath, iconPath})
        }
      },
    )
  })
}
