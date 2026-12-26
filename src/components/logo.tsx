import React, {useEffect, useMemo, useRef, useState} from 'react'
import {Box, Text} from 'ink'
import {type Theme, type ThemeMode, useTheme} from '../theme.js'

// Crisp 19-column pixel block art spelling "JS DW"
const DEFAULT_ART = [
  '  █ ▄▀▀   █▀▄ ▓   ▓',
  '▄ █ ▀▀▄   █ ▓ █ ▄ █',
  ' ▀  ▀▀    ▀▀   ▀ ▀ ',
]

// Preserves Anton's themed skins (genshin, cyberpunk, rdr) around the JS DW wordmark
const THEME_ART: Partial<Record<ThemeMode, string[]>> = {
  genshin: [
    '   ✦     █ ▄▀▀   █▀▄ ▓   ▓   ✦   ',
    ' ✦ ◈ ✦ ▄ █ ▀▀▄   █ ▓ █ ▄ █ ✦ ◈ ✦ ',
    '   ✦    ▀  ▀▀    ▀▀   ▀ ▀    ✦   ',
  ],
  cyberpunk: [
    '//█▀    █ ▄▀▀   █▀▄ ▓   ▓  ▀█//',
    '>>█   ▄ █ ▀▀▄   █ ▓ █ ▄ █   █<<',
    '//█▄   ▀  ▀▀    ▀▀   ▀ ▀   ▄█//',
  ],
  rdr: [
    '═★═     █ ▄▀▀   █▀▄ ▓   ▓   ═★═',
    '«◈»   ▄ █ ▀▀▄   █ ▓ █ ▄ █   «◈»',
    '═★═    ▀  ▀▀    ▀▀   ▀ ▀    ═★═',
  ],
}

const INTRO_MS = 900
const INTRO_SPREAD_MS = 550
const SWEEP_MS = 1000
const SWEEP_EVERY_MS = 7_000
const TILT = 2
const HALF = 2.4
const LIGHTER: Record<string, string> = {'█': '▒', '▓': '░'}
const HALF_BLOCKS = new Set(['▀', '▄'])
const ORNAMENTS = new Set(['✦', '◈', '★', '═', '«', '»', '/', '>', '<'])

const ease = (t: number) => 1 - Math.pow(1 - t, 3)

type Phase = 'intro' | 'idle' | 'sweep'

function baseColor(ch: string, theme: Theme): string | undefined {
  if (ORNAMENTS.has(ch)) return theme.secondaryAccent ?? theme.accent ?? theme.primary
  return theme.primary
}

function cellAt(
  ch: string,
  row: number,
  col: number,
  rows: number,
  cols: number,
  phase: Phase,
  t: number,
  delay: number,
  theme: Theme,
) {
  const color = baseColor(ch, theme)
  if (ch === ' ' || phase === 'idle') return {ch, color, dim: false}
  if (phase === 'intro') {
    const dt = t - delay
    if (dt < 0) return {ch: ' ', color, dim: false}
    if (dt < 110) {
      return {
        ch: HALF_BLOCKS.has(ch) || ORNAMENTS.has(ch) ? ch : '░',
        color: theme.gray,
        dim: theme.dimSecondary,
      }
    }
    if (dt < 220) {
      return {
        ch: HALF_BLOCKS.has(ch) || ORNAMENTS.has(ch) ? ch : '▒',
        color: theme.gray,
        dim: theme.dimSecondary,
      }
    }
    return {ch, color, dim: false}
  }
  const pMin = -TILT * rows - HALF
  const pMax = cols + HALF
  const p = pMin + ease(t / SWEEP_MS) * (pMax - pMin)
  const d = Math.abs(col - (rows - 1 - row) * TILT - p)
  if (d <= HALF && 1 - d / HALF > 0.35) {
    if (HALF_BLOCKS.has(ch)) return {ch, color: theme.gray, dim: theme.dimSecondary}
    return {ch: LIGHTER[ch] ?? ch, color: theme.accent ?? theme.primary, dim: false}
  }
  return {ch, color, dim: false}
}

function renderRow(
  rowChars: string[],
  row: number,
  rows: number,
  cols: number,
  phase: Phase,
  t: number,
  rowDelays: number[],
  theme: Theme,
) {
  const segments: Array<{text: string; color?: string; dim: boolean}> = []
  rowChars.forEach((ch, col) => {
    const cell = cellAt(ch, row, col, rows, cols, phase, t, rowDelays[col] ?? 0, theme)
    const last = segments[segments.length - 1]
    if (last && ((last.color === cell.color && last.dim === cell.dim) || cell.ch === ' ')) last.text += cell.ch
    else segments.push({text: cell.ch, color: cell.color, dim: cell.dim})
  })
  return segments.map((seg, i) => (
    <Text key={i} color={seg.color} dimColor={seg.dim}>
      {seg.text}
    </Text>
  ))
}

export function Logo({staticMode = false}: {staticMode?: boolean}) {
  const theme = useTheme()
  const animated = !staticMode && Boolean(process.stdout.isTTY)
  const grid = useMemo(() => (THEME_ART[theme.mode] ?? DEFAULT_ART).map(line => [...line]), [theme.mode])
  const delays = useMemo(() => grid.map(row => row.map(() => Math.random() * INTRO_SPREAD_MS)), [grid])
  const [phase, setPhase] = useState<Phase>(animated ? 'intro' : 'idle')
  const [t, setT] = useState(0)
  const prevMode = useRef(theme.mode)

  useEffect(() => {
    if (!animated) return
    if (prevMode.current !== theme.mode) {
      prevMode.current = theme.mode
      setT(0)
      setPhase('sweep')
    }
  }, [theme.mode, animated])

  useEffect(() => {
    if (!animated) return
    if (phase === 'idle') {
      const id = setTimeout(() => {
        setT(0)
        setPhase('sweep')
      }, SWEEP_EVERY_MS)
      return () => clearTimeout(id)
    }
    const duration = phase === 'intro' ? INTRO_MS : SWEEP_MS
    const start = Date.now()
    const id = setInterval(() => {
      const elapsed = Date.now() - start
      if (elapsed >= duration) {
        setT(0)
        setPhase('idle')
      } else {
        setT(elapsed)
      }
    }, 33)
    return () => clearInterval(id)
  }, [phase, animated])

  const rows = grid.length
  const cols = grid[0]?.length ?? 0

  return (
    <Box flexDirection="column" flexShrink={0}>
      {grid.map((rowChars, row) => (
        <Text key={row}>{renderRow(rowChars, row, rows, cols, phase, t, delays[row] ?? [], theme)}</Text>
      ))}
    </Box>
  )
}
