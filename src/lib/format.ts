export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function truncate(text: string, max: number): string {
  if (max <= 1) return text.slice(0, Math.max(0, max))
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function shortenPath(filepath: string, homedir: string, max = 60): string {
  const normalizedHome = homedir.replace(/[\\/]+$/, '')
  const pretty =
    normalizedHome && filepath.toLowerCase().startsWith(normalizedHome.toLowerCase())
      ? `~${filepath.slice(normalizedHome.length)}`
      : filepath
  if (pretty.length <= max) return pretty
  const ext = /\.\w{1,5}$/.exec(pretty)?.[0] ?? ''
  if (max <= ext.length + 4) return truncate(pretty, max)
  const keepStart = Math.max(6, Math.floor((max - ext.length - 1) * 0.4))
  const keepEnd = Math.max(6, max - keepStart - 1)
  return `${pretty.slice(0, keepStart)}…${pretty.slice(pretty.length - keepEnd)}`
}

export function wrapText(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  const limit = Math.max(8, width)
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line) {
      if (word.length <= limit) line = word
      else {
        lines.push(word.slice(0, limit))
        line = word.slice(limit)
      }
    } else if (line.length + 1 + word.length <= limit) {
      line += ` ${word}`
    } else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

export function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return ''
  return `${formatBytes(bytesPerSecond)}/s`
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  return formatDuration(seconds)
}
