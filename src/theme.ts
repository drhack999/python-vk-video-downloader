import React, {createContext, type ReactNode, useContext} from 'react'

export const THEME_MODES = [
  'auto',
  'light',
  'dark',
  'cyber',
  'obsidian',
  'pixel-cyan',
  'genshin',
  'cyberpunk',
  'rdr',
] as const
export type ThemeMode = (typeof THEME_MODES)[number]

export type ThemeBorderStyle =
  | 'single'
  | 'double'
  | 'round'
  | 'bold'
  | 'singleDouble'
  | 'doubleSingle'
  | 'classic'

export type Theme = {
  mode: ThemeMode
  primary?: string
  accent?: string
  secondaryAccent?: string
  borderColor?: string
  titleColor?: string
  gray?: string
  dark?: string
  background?: string
  ok?: string
  warn?: string
  err?: string
  dimSecondary: boolean
  inverseButton: boolean
  borderStyle: ThemeBorderStyle
  titleDecor: {
    left: string
    right: string
  }
  progress: {
    filled: string
    empty: string
    head?: string
  }
  icons: {
    ok: string
    warn: string
    err: string
    active: string
  }
  tagline?: {
    ru: string
    en: string
  }
}

const DEFAULT_DECOR = {
  borderStyle: 'round' as ThemeBorderStyle,
  titleDecor: {left: '', right: ''},
  progress: {filled: '█', empty: '░'},
  icons: {ok: '√', warn: '!', err: '×', active: '>'},
}

const themes: Record<ThemeMode, Theme> = {
  auto: {
    ...DEFAULT_DECOR,
    mode: 'auto',
    primary: undefined,
    accent: 'cyan',
    gray: undefined,
    dark: undefined,
    background: undefined,
    ok: 'green',
    warn: 'yellow',
    err: 'red',
    dimSecondary: true,
    inverseButton: true,
  },
  light: {
    ...DEFAULT_DECOR,
    mode: 'light',
    primary: '#18181b',
    accent: '#0369a1',
    gray: '#52525b',
    dark: '#ffffff',
    background: '#ffffff',
    ok: '#15803d',
    warn: '#b45309',
    err: '#b91c1c',
    dimSecondary: false,
    inverseButton: false,
  },
  dark: {
    ...DEFAULT_DECOR,
    mode: 'dark',
    primary: '#f4f4f5',
    accent: '#38bdf8',
    gray: '#a1a1aa',
    dark: '#18181b',
    background: '#18181b',
    ok: '#4ade80',
    warn: '#fbbf24',
    err: '#f87171',
    dimSecondary: false,
    inverseButton: false,
  },
  cyber: {
    ...DEFAULT_DECOR,
    mode: 'cyber',
    primary: '#f8fafc',
    accent: '#38bdf8',
    secondaryAccent: '#0ea5e9',
    borderColor: '#334155',
    titleColor: '#38bdf8',
    gray: '#94a3b8',
    dark: '#0b0d12',
    background: '#0b0d12',
    ok: '#22d3ee',
    warn: '#fbbf24',
    err: '#f87171',
    dimSecondary: false,
    inverseButton: false,
    progress: {filled: '█', empty: '░', head: '▸'},
  },
  obsidian: {
    ...DEFAULT_DECOR,
    mode: 'obsidian',
    primary: '#f1f5f9',
    accent: '#93c5fd',
    secondaryAccent: '#cbd5e1',
    borderColor: '#475569',
    titleColor: '#e2e8f0',
    gray: '#94a3b8',
    dark: '#0d0e12',
    background: '#0d0e12',
    ok: '#6ee7b7',
    warn: '#fcd34d',
    err: '#fca5a5',
    dimSecondary: false,
    inverseButton: false,
    progress: {filled: '▓', empty: '░', head: '▸'},
  },
  'pixel-cyan': {
    ...DEFAULT_DECOR,
    mode: 'pixel-cyan',
    primary: '#f4f4f5',
    accent: '#00e5ff',
    secondaryAccent: '#38bdf8',
    borderColor: '#0284c7',
    titleColor: '#00e5ff',
    gray: '#8b95a5',
    dark: '#06080b',
    background: '#06080b',
    ok: '#00f5a0',
    warn: '#facc15',
    err: '#fb7185',
    dimSecondary: false,
    inverseButton: false,
    borderStyle: 'single',
    progress: {filled: '█', empty: '·', head: '▌'},
  },
  genshin: {
    mode: 'genshin',
    primary: '#f3ebd8',
    accent: '#e6c27a',
    secondaryAccent: '#74c2a8',
    borderColor: '#b89b5e',
    titleColor: '#e6c27a',
    gray: '#8f9bb8',
    dark: '#161b2e',
    background: '#161b2e',
    ok: '#74c2a8',
    warn: '#f2b84b',
    err: '#e86a6a',
    dimSecondary: false,
    inverseButton: false,
    borderStyle: 'double',
    titleDecor: {left: '* ', right: ' *'},
    progress: {filled: '━', empty: '·', head: '*'},
    icons: {ok: '*', warn: '♦', err: '×', active: '►'},
    tagline: {
      ru: '* Архив Тейвата · Телепортация видео *',
      en: '* Teyvat Archive · Video Waypoint *',
    },
  },
  cyberpunk: {
    mode: 'cyberpunk',
    primary: '#fcee0a',
    accent: '#00f0ff',
    secondaryAccent: '#ff2a6d',
    borderColor: '#ff2a6d',
    titleColor: '#00f0ff',
    gray: '#7a829e',
    dark: '#0b0c15',
    background: '#0b0c15',
    ok: '#05ffa1',
    warn: '#fcee0a',
    err: '#ff2a6d',
    dimSecondary: false,
    inverseButton: false,
    borderStyle: 'bold',
    titleDecor: {left: '[ // ', right: ' ]'},
    progress: {filled: '▓', empty: '░', head: '▸'},
    icons: {ok: '■', warn: '▲', err: '×', active: '»'},
    tagline: {
      ru: '// NETRUNNER DECK v2.077 · ПЕРЕХВАТ ПОТОКА //',
      en: '// NETRUNNER DECK v2.077 · STREAM BREACH //',
    },
  },
  rdr: {
    mode: 'rdr',
    primary: '#f0dfc8',
    accent: '#c9382b',
    secondaryAccent: '#d4a259',
    borderColor: '#a67c47',
    titleColor: '#d4a259',
    gray: '#9e8975',
    dark: '#1c1410',
    background: '#1c1410',
    ok: '#8ab17d',
    warn: '#d4a259',
    err: '#e04838',
    dimSecondary: false,
    inverseButton: false,
    borderStyle: 'singleDouble',
    titleDecor: {left: '* ', right: ' *'},
    progress: {filled: '═', empty: '─', head: '♦'},
    icons: {ok: '*', warn: '!', err: '×', active: '*'},
    tagline: {
      ru: '* ВЕСТНИК ФРОНТИРА · ДОСТАВКА ВИДЕО *',
      en: '* FRONTIER DISPATCH · VIDEO BOUNTY *',
    },
  },
}

const ThemeContext = createContext<Theme>(themes.auto)

export function themeFor(mode: ThemeMode): Theme {
  return themes[mode]
}

export function ThemeProvider({mode, children}: {mode: ThemeMode; children: ReactNode}) {
  return React.createElement(ThemeContext.Provider, {value: themeFor(mode)}, children)
}

export function useTheme(): Theme {
  return useContext(ThemeContext)
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value)
}

export function nextThemeMode(mode: ThemeMode): ThemeMode {
  return THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length]!
}
