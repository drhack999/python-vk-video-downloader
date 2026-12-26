import {isLang, type Lang} from '../i18n.js'
import {isThemeMode, THEME_MODES, type ThemeMode} from '../theme.js'
import {isPresetMode, type PresetMode} from './config.js'
import {isSupportedBrowser, type SupportedBrowser} from './cookies.js'

export type CliArgs = {
  help: boolean
  version: boolean
  urls: string[]
  outDir?: string
  cookiesFile?: string
  cookiesBrowser?: SupportedBrowser
  proxy?: string
  noRuBypass?: boolean
  preset?: PresetMode
  themeMode?: ThemeMode
  lang?: Lang
  playlist: boolean
  error?: string
}

const VALID_THEMES = THEME_MODES.join(', ')

export function parseArgs(args: string[]): CliArgs {
  const result: CliArgs = {help: false, version: false, urls: [], playlist: false}

  const readValue = (index: number, flag: string): [string | undefined, number] => {
    const val = args[index + 1]
    if (!val) {
      result.error = `${flag} requires a value`
      return [undefined, index]
    }
    return [val, index + 1]
  }

  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!
    if (arg === '-h' || arg === '--help') {
      result.help = true
    } else if (arg === '-v' || arg === '--version') {
      result.version = true
    } else if (arg === '--playlist') {
      result.playlist = true
    } else if (arg === '--no-ru-bypass') {
      result.noRuBypass = true
    } else if (arg === '-o' || arg === '--output') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      result.outDir = val
      index = next
    } else if (arg.startsWith('--output=')) {
      result.outDir = arg.slice('--output='.length)
    } else if (arg === '--cookies') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      result.cookiesFile = val
      index = next
    } else if (arg.startsWith('--cookies=')) {
      result.cookiesFile = arg.slice('--cookies='.length)
    } else if (arg === '--cookies-from-browser') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      if (!isSupportedBrowser(val)) return {...result, error: `unsupported browser "${val}"`}
      result.cookiesBrowser = val.toLowerCase() as SupportedBrowser
      index = next
    } else if (arg.startsWith('--cookies-from-browser=')) {
      const val = arg.slice('--cookies-from-browser='.length)
      if (!isSupportedBrowser(val)) return {...result, error: `unsupported browser "${val}"`}
      result.cookiesBrowser = val.toLowerCase() as SupportedBrowser
    } else if (arg === '--proxy') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      result.proxy = val
      index = next
    } else if (arg.startsWith('--proxy=')) {
      result.proxy = arg.slice('--proxy='.length)
    } else if (arg === '--preset') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      if (!isPresetMode(val)) return {...result, error: `unknown preset "${val}" - use road, best, or audio`}
      result.preset = val
      index = next
    } else if (arg.startsWith('--preset=')) {
      const val = arg.slice('--preset='.length)
      if (!isPresetMode(val)) return {...result, error: `unknown preset "${val}" - use road, best, or audio`}
      result.preset = val
    } else if (arg === '--theme') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      if (!isThemeMode(val)) return {...result, error: `unknown theme "${val}" - use ${VALID_THEMES}`}
      result.themeMode = val
      index = next
    } else if (arg.startsWith('--theme=')) {
      const val = arg.slice('--theme='.length)
      if (!isThemeMode(val)) return {...result, error: `unknown theme "${val}" - use ${VALID_THEMES}`}
      result.themeMode = val
    } else if (arg === '--lang') {
      const [val, next] = readValue(index, arg)
      if (!val) return result
      if (!isLang(val)) return {...result, error: `unknown lang "${val}" - use ru or en`}
      result.lang = val
      index = next
    } else if (arg.startsWith('--lang=')) {
      const val = arg.slice('--lang='.length)
      if (!isLang(val)) return {...result, error: `unknown lang "${val}" - use ru or en`}
      result.lang = val
    } else if (arg.startsWith('-')) {
      return {...result, error: `unknown option "${arg}"`}
    } else {
      result.urls.push(arg)
    }
  }

  return result
}
