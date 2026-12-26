const utf8Strict = new TextDecoder('utf-8', {fatal: true})
const win1251 = new TextDecoder('windows-1251')

/**
 * Ensures Python-based Windows subprocesses (yt-dlp.exe, gallery-dl.exe)
 * emit UTF-8 on stdout/stderr instead of the ANSI system codepage (cp1251/cp866).
 */
export function utf8ChildEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return {
    ...baseEnv,
    PYTHONUTF8: '1',
    PYTHONIOENCODING: 'utf-8',
    PYTHONLEGACYWINDOWSSTDIO: '0',
  }
}

/**
 * Decodes subprocess bytes strictly as UTF-8, falling back to Windows-1251
 * for standalone PyInstaller binaries (e.g. gallery-dl.exe) that ignore PYTHONUTF8 on Windows.
 */
export function decodeSubprocessBytes(buf: Uint8Array): string {
  if (buf.length === 0) return ''
  try {
    return utf8Strict.decode(buf)
  } catch {
    return win1251.decode(buf)
  }
}

export function hasReplacementChar(text: string): boolean {
  return text.includes('\uFFFD')
}
