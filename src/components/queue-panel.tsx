import React, {useState} from 'react'
import {Box, Text, useInput} from 'ink'
import type {Strings} from '../i18n.js'
import {PRESET_MODES, type PresetMode} from '../lib/config.js'
import {truncate} from '../lib/format.js'
import {isHotkey} from '../lib/hotkeys.js'
import {detectPlatform, extractUrls} from '../lib/platforms.js'
import {useTheme} from '../theme.js'
import {FramedInput} from './framed-input.js'
import {Panel} from './panel.js'
import {TextInput} from './text-input.js'

export type QueueEntry = {
  id: string
  url: string
  title?: string
  status: 'pending' | 'active' | 'done' | 'error'
  filepath?: string
  error?: string
}

export function presetShortLabel(preset: PresetMode, dict: Strings): string {
  if (preset === 'road') return dict.presetRoad
  if (preset === 'best') return dict.presetBest
  return dict.presetAudio
}

export function QueuePanel({
  items,
  preset,
  dict,
  width,
  onAddUrls,
  onRemoveAt,
  onClear,
  onCyclePreset,
  onStart,
  onBack,
  inputMode,
  setInputMode,
}: {
  items: QueueEntry[]
  preset: PresetMode
  dict: Strings
  width: number
  onAddUrls: (urls: string[]) => void
  onRemoveAt: (index: number) => void
  onClear: () => void
  onCyclePreset: () => void
  onStart: () => void
  onBack: () => void
  inputMode: boolean
  setInputMode: (active: boolean) => void
}) {
  const theme = useTheme()
  const [selected, setSelected] = useState(0)
  const [draft, setDraft] = useState('')
  const [warning, setWarning] = useState<string | undefined>()

  const safeSelected = Math.min(selected, Math.max(0, items.length - 1))
  const windowSize = 7
  const scrollStart = Math.max(0, Math.min(safeSelected - Math.floor(windowSize / 2), items.length - windowSize))
  const visible = items.slice(scrollStart, scrollStart + windowSize)

  useInput(
    (input, key) => {
      if (inputMode) {
        if (key.escape) {
          setWarning(undefined)
          if (items.length > 0) setInputMode(false)
          else onBack()
        }
        return
      }
      if (key.escape) {
        onBack()
        return
      }
      if (key.upArrow || isHotkey(input, 'k')) {
        setSelected(s => Math.max(0, s - 1))
      } else if (key.downArrow || isHotkey(input, 'j')) {
        setSelected(s => Math.min(Math.max(0, items.length - 1), s + 1))
      } else if (isHotkey(input, 'a')) {
        setWarning(undefined)
        setInputMode(true)
      } else if (isHotkey(input, 'd') || key.delete || key.backspace) {
        if (items.length > 0) {
          onRemoveAt(safeSelected)
          setSelected(s => Math.max(0, Math.min(s, items.length - 2)))
        }
      } else if (isHotkey(input, 'p')) {
        onCyclePreset()
      } else if (isHotkey(input, 'x')) {
        onClear()
        setInputMode(true)
      } else if (key.return && items.length > 0) {
        onStart()
      }
    },
    {isActive: Boolean(process.stdin.isTTY)},
  )

  const handleSubmit = (val: string) => {
    const trimmed = val.trim()
    if (!trimmed) {
      if (items.length > 0) {
        setInputMode(false)
        setWarning(undefined)
      }
      return
    }
    const urls = extractUrls(trimmed)
    if (urls.length === 0) {
      setWarning(dict.invalidUrl)
      return
    }
    setWarning(undefined)
    setDraft('')
    onAddUrls(urls)
    setInputMode(false)
  }

  const panelW = Math.max(48, Math.min(72, width))

  return (
    <Box flexDirection="column" alignItems="center">
      <Box width={panelW} justifyContent="space-between" marginBottom={1}>
        <Text color={theme.gray} dimColor={theme.dimSecondary}>
          {`${dict.queuePresetLabel} `}
          <Text bold color={theme.accent ?? theme.primary}>{presetShortLabel(preset, dict)}</Text>
        </Text>
        <Text color={theme.gray} dimColor={theme.dimSecondary}>
          {`[${PRESET_MODES.indexOf(preset) + 1}/${PRESET_MODES.length}] p`}
        </Text>
      </Box>

      <Panel title={dict.queueTitle(items.length)} width={panelW}>
        {items.length === 0 ? (
          <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.queueEmpty}</Text>
        ) : (
          visible.map((entry, idx) => {
            const realIndex = scrollStart + idx
            const isSel = !inputMode && realIndex === safeSelected
            const platform = detectPlatform(entry.url)
            const display = entry.title ? entry.title : entry.url.replace(/^https?:\/\//, '')
            const rowText = `${realIndex + 1}. [${platform.glyph}] ${truncate(display, panelW - 18)}`
            return (
              <Text key={entry.id} color={isSel ? theme.primary : theme.gray} bold={isSel} dimColor={!isSel && theme.dimSecondary}>
                {`${isSel ? theme.icons.active : ' '} ${rowText}`}
              </Text>
            )
          })
        )}
        {items.length > windowSize ? (
          <Text color={theme.gray} dimColor={theme.dimSecondary}>{`  ... ${items.length - windowSize} more`}</Text>
        ) : null}
      </Panel>

      <Box marginTop={1}>
        {inputMode ? (
          <FramedInput title={dict.queueAddBtn} width={panelW - 12} button={dict.queueAddBtn}>
            <TextInput
              value={draft}
              onChange={setDraft}
              onSubmit={handleSubmit}
              placeholder={dict.queueAddPlaceholder}
              width={panelW - 18}
              isActive={inputMode && Boolean(process.stdin.isTTY)}
            />
          </FramedInput>
        ) : (
          <Box gap={3}>
            <Box
              borderStyle={theme.borderStyle}
              borderColor={theme.accent ?? theme.primary}
              borderBackgroundColor={theme.background}
              paddingX={2}
            >
              <Text bold color={theme.primary}>{`Enter ${dict.queueStart}`}</Text>
            </Box>
            <Box
              borderStyle={theme.borderStyle}
              borderColor={theme.borderColor ?? theme.gray}
              borderDimColor={theme.dimSecondary}
              borderBackgroundColor={theme.background}
              paddingX={2}
            >
              <Text color={theme.gray} dimColor={theme.dimSecondary}>{`a +url`}</Text>
            </Box>
          </Box>
        )}
      </Box>

      {warning ? (
        <Box marginTop={1}>
          <Text color={theme.warn}>{`${theme.icons.err} ${warning}`}</Text>
        </Box>
      ) : null}
    </Box>
  )
}
