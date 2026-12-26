/**
 * Windows Terminal / ConEmu taskbar progress via OSC 9;4 escape sequences.
 * state: 0 = hidden, 1 = normal, 2 = error, 3 = indeterminate
 */
export function formatOsc94(state: 0 | 1 | 2 | 3, percent = 0): string {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)))
  return `\x1b]9;4;${state};${clamped}\x07`
}

let exitHookRegistered = false

function writeOsc(seq: string): void {
  if (!process.stdout.isTTY) return
  try {
    process.stdout.write(seq)
  } catch {
    // best-effort terminal UI enhancement
  }
}

export function ensureTaskbarCleanup(): void {
  if (exitHookRegistered || !process.stdout.isTTY) return
  exitHookRegistered = true
  process.on('exit', () => {
    writeOsc(formatOsc94(0, 0))
  })
}

export function setTaskbarProgress(percent: number): void {
  ensureTaskbarCleanup()
  writeOsc(formatOsc94(1, percent))
}

export function setTaskbarIndeterminate(): void {
  ensureTaskbarCleanup()
  writeOsc(formatOsc94(3, 0))
}

export function setTaskbarError(): void {
  ensureTaskbarCleanup()
  writeOsc(formatOsc94(2, 100))
}

export function clearTaskbarProgress(): void {
  writeOsc(formatOsc94(0, 0))
}
