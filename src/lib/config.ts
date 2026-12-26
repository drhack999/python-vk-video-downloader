import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {isLang, type Lang} from '../i18n.js'
import {isThemeMode, type ThemeMode} from '../theme.js'
import {isCookiesMode, isSupportedBrowser, type CookiesMode, type SupportedBrowser} from './cookies.js'
import {isIconId, type IconId} from './shortcut.js'

export const PRESET_MODES = ['road', 'best', 'audio'] as const
export type PresetMode = (typeof PRESET_MODES)[number]

export function isPresetMode(value: unknown): value is PresetMode {
  return typeof value === 'string' && (PRESET_MODES as readonly string[]).includes(value)
}

export type AppConfig = {
  outDir: string
  cookiesMode: CookiesMode
  cookiesFile?: string
  cookiesBrowser?: SupportedBrowser
  proxy?: string
  bypassRuProxy: boolean
  theme: ThemeMode
  icon: IconId
  lang: Lang
  queuePreset: PresetMode
}

export const CONFIG_DIR = path.join(os.homedir(), '.config', 'js-dw')
export const LEGACY_CONFIG_DIR = path.join(os.homedir(), '.config', 'vk-video-downloader')
export const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json')
const LEGACY_CONFIG_FILE = path.join(LEGACY_CONFIG_DIR, 'config.json')

export const APP_BIN_DIR = path.join(os.homedir(), '.js-dw', 'bin')
export const LEGACY_BIN_DIR = path.join(os.homedir(), '.vk-video-downloader', 'bin')

export function defaultOutDir(): string {
  return path.join(os.homedir(), 'Downloads')
}

export function defaultConfig(): AppConfig {
  return {
    outDir: defaultOutDir(),
    cookiesMode: 'auto',
    bypassRuProxy: true,
    theme: 'cyber',
    icon: 'cyber-minimal',
    lang: 'ru',
    queuePreset: 'road',
  }
}

export function loadConfig(): AppConfig {
  const base = defaultConfig()
  const source = fs.existsSync(CONFIG_FILE) ? CONFIG_FILE : LEGACY_CONFIG_FILE
  try {
    const raw = JSON.parse(fs.readFileSync(source, 'utf8')) as Record<string, unknown>
    return {
      outDir: typeof raw.outDir === 'string' && raw.outDir.trim() ? raw.outDir : base.outDir,
      cookiesMode: isCookiesMode(raw.cookiesMode) ? raw.cookiesMode : base.cookiesMode,
      cookiesFile: typeof raw.cookiesFile === 'string' && raw.cookiesFile.trim() ? raw.cookiesFile : undefined,
      cookiesBrowser: isSupportedBrowser(raw.cookiesBrowser) ? raw.cookiesBrowser : undefined,
      proxy: typeof raw.proxy === 'string' && raw.proxy.trim() ? raw.proxy.trim() : undefined,
      bypassRuProxy: typeof raw.bypassRuProxy === 'boolean' ? raw.bypassRuProxy : base.bypassRuProxy,
      theme: isThemeMode(raw.theme) ? raw.theme : base.theme,
      icon: isIconId(raw.icon) ? raw.icon : base.icon,
      lang: isLang(raw.lang) ? raw.lang : base.lang,
      queuePreset: isPresetMode(raw.queuePreset) ? raw.queuePreset : base.queuePreset,
    }
  } catch {
    return base
  }
}

export function saveConfig(config: AppConfig): void {
  try {
    fs.mkdirSync(CONFIG_DIR, {recursive: true})
    fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`, 'utf8')
  } catch {
    // config persistence is best-effort
  }
}

export function ensureDir(dir: string): {ok: true; resolved: string} | {ok: false} {
  try {
    const expanded = dir.startsWith('~') ? path.join(os.homedir(), dir.slice(1)) : dir
    const resolved = path.resolve(expanded)
    fs.mkdirSync(resolved, {recursive: true})
    return {ok: true, resolved}
  } catch {
    return {ok: false}
  }
}
