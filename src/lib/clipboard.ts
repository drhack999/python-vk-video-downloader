import {execFile} from 'node:child_process'

const COMMANDS: Array<[string, string[]]> =
  process.platform === 'darwin'
    ? [['pbpaste', []]]
    : process.platform === 'win32'
      ? [
          [
            'powershell',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $OutputEncoding=[System.Text.Encoding]::UTF8; $c = Get-Clipboard -Raw; if ($null -ne $c) { [Console]::Write($c) }',
            ],
          ],
        ]
      : [
          ['wl-paste', ['--no-newline']],
          ['xclip', ['-selection', 'clipboard', '-o']],
          ['xsel', ['--clipboard', '--output']],
        ]

function runCmd(cmd: string, args: string[], timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, {encoding: 'utf8', timeout, windowsHide: true}, (err, stdout) => {
      if (err) reject(err)
      else resolve(stdout ?? '')
    })
  })
}

export async function readClipboardAsync(): Promise<string> {
  for (const [command, args] of COMMANDS) {
    try {
      const out = await runCmd(command, args, process.platform === 'win32' ? 1500 : 600)
      if (out) return out
    } catch {
      // missing tool or empty clipboard
    }
  }
  return ''
}
