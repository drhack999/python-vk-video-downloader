import React, {createContext, type ReactNode, useContext} from 'react'

export const THEME_MODES = ['auto', 'light', 'dark'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

export type Theme = {
  mode: ThemeMode
  primary?: string
  accent?: string
  gray?: string
  dark?: string
  background?: string
  ok?: string
  warn?: string
  err?: string
  dimSecondary: boolean
  inverseButton: boolean
}

const themes: Record<ThemeMode, Theme> = {
  auto: {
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
