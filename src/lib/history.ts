import fs from 'node:fs'
import path from 'node:path'
import {CONFIG_DIR} from './config.js'

const HISTORY_FILE = path.join(CONFIG_DIR, 'history.json')
const LIMIT = 50

export function loadHistory(): string[] {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'))
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : []
  } catch {
    return []
  }
}

export function addToHistory(url: string): string[] {
  const next = [url, ...loadHistory().filter(entry => entry !== url)].slice(0, LIMIT)
  try {
    fs.mkdirSync(path.dirname(HISTORY_FILE), {recursive: true})
    fs.writeFileSync(HISTORY_FILE, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  } catch {
    // history is a nicety
  }
  return next
}
