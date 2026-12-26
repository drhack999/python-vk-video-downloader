import React, {useMemo, useState} from 'react'
import os from 'node:os'
import path from 'node:path'
import {Box, Text, useInput} from 'ink'
import SelectInput, {type IndicatorProps, type ItemProps} from 'ink-select-input'
import type {Strings} from '../i18n.js'
import {nextLang} from '../i18n.js'
import {defaultOutDir, ensureDir, type AppConfig} from '../lib/config.js'
import {
  scanCookieCandidates,
  SUPPORTED_BROWSERS,
  validateCookiesFile,
  type SupportedBrowser,
} from '../lib/cookies.js'
import {shortenPath} from '../lib/format.js'
import {updateEngines, findGalleryDl} from '../lib/gallerydl.js'
import {createDesktopShortcut, ICON_IDS, themeForIcon, type IconId} from '../lib/shortcut.js'
import {REPO_SHORT} from '../lib/version.js'
import {findExistingYtDlp} from '../lib/ytdlp.js'
import {THEME_MODES, type ThemeMode, useTheme} from '../theme.js'
import {FramedInput} from './framed-input.js'
import {Panel} from './panel.js'
import {TextInput} from './text-input.js'

type SubView = 'menu' | 'outDir' | 'cookiesFile' | 'cookiesFileInput' | 'cookiesBrowser' | 'proxy' | 'theme' | 'iconStyle'

function Indicator({isSelected}: IndicatorProps) {
  const theme = useTheme()
  return (
    <Box marginRight={1}>
      <Text color={theme.accent ?? theme.primary}>{isSelected ? theme.icons.active : ' '}</Text>
    </Box>
  )
}

function Item({isSelected, label}: ItemProps) {
  const theme = useTheme()
  return (
    <Text color={isSelected ? theme.primary : theme.gray} bold={isSelected} dimColor={!isSelected && theme.dimSecondary}>
      {label}
    </Text>
  )
}

export function SettingsPanel({
  config,
  autoCookieFile,
  appDir,
  dict,
  width,
  onUpdate,
  onOpenNetwork,
  onClose,
}: {
  config: AppConfig
  autoCookieFile?: string
  appDir: string
  dict: Strings
  width: number
  onUpdate: (next: AppConfig) => void
  onOpenNetwork: () => void
  onClose: () => void
}) {
  const theme = useTheme()
  const isTTY = Boolean(process.stdin.isTTY)
  const [sub, setSub] = useState<SubView>('menu')
  const [textVal, setTextVal] = useState('')
  const [note, setNote] = useState<string | undefined>()
  const [updating, setUpdating] = useState(false)

  const candidates = useMemo(() => scanCookieCandidates({appDir}), [appDir, sub])

  useInput(
    (_input, key) => {
      if (key.escape) {
        setNote(undefined)
        if (sub === 'menu') onClose()
        else if (sub === 'cookiesFileInput') setSub('cookiesFile')
        else setSub('menu')
      }
    },
    {isActive: isTTY && !updating},
  )

  const cookiesValueLabel = (() => {
    if (config.cookiesMode === 'auto') {
      return dict.cookiesAuto(autoCookieFile ? path.basename(autoCookieFile) : undefined)
    }
    if (config.cookiesMode === 'file') {
      return dict.cookiesFile(config.cookiesFile ? path.basename(config.cookiesFile) : undefined)
    }
    if (config.cookiesMode === 'browser') {
      return dict.cookiesBrowser(config.cookiesBrowser ?? 'firefox')
    }
    return dict.cookiesNone
  })()

  const cookiesFileLabel = config.cookiesFile
    ? path.basename(config.cookiesFile)
    : autoCookieFile
      ? path.basename(autoCookieFile)
      : '-'

  const menuItems = [
    {key: 'outDir', value: 'outDir', label: `${dict.settingOutDir}: ${shortenPath(config.outDir, os.homedir(), 30)}`},
    {key: 'cookies', value: 'cookies', label: `${dict.settingCookies}: ${cookiesValueLabel}`},
    {key: 'cookiesFile', value: 'cookiesFile', label: `${dict.settingCookiesFile}: ${cookiesFileLabel}`},
    {key: 'browser', value: 'browser', label: `${dict.settingBrowser}: ${config.cookiesBrowser ?? 'firefox'}`},
    {key: 'proxy', value: 'proxy', label: `${dict.settingProxy}: ${config.proxy ?? dict.proxyOff}`},
    {
      key: 'bypassRu',
      value: 'bypassRu',
      label: `${dict.settingBypassRu}: ${config.bypassRuProxy ? dict.onLabel : dict.offLabel}`,
    },
    {key: 'network', value: 'network', label: dict.settingNetwork},
    {key: 'updateEngines', value: 'updateEngines', label: updating ? dict.enginesUpdating : dict.settingUpdateEngines},
    {key: 'iconStyle', value: 'iconStyle', label: `${dict.settingIconStyle}: ${dict.iconLabels[config.icon]}`},
    {key: 'theme', value: 'theme', label: `${dict.settingTheme}: ${dict.themes[config.theme]}`},
    {key: 'lang', value: 'lang', label: `${dict.settingLang}: ${config.lang.toUpperCase()}`},
    {key: 'back', value: 'back', label: dict.settingBack},
  ]

  const runEngineUpdate = async () => {
    if (updating) return
    setUpdating(true)
    setNote(dict.enginesUpdating)
    try {
      const [ytdlpPath, galleryDlPath] = await Promise.all([findExistingYtDlp(), findGalleryDl()])
      const res = await updateEngines(ytdlpPath, galleryDlPath)
      setNote(`${res.ytdlp} | ${res.galleryDl}`)
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err))
    } finally {
      setUpdating(false)
    }
  }

  const handleMenuSelect = (item: {value: string}) => {
    setNote(undefined)
    if (item.value === 'back') return onClose()
    if (item.value === 'outDir') {
      setTextVal(config.outDir)
      setSub('outDir')
    } else if (item.value === 'cookies') {
      const order: AppConfig['cookiesMode'][] = ['auto', 'file', 'browser', 'none']
      const next = order[(order.indexOf(config.cookiesMode) + 1) % order.length]!
      if (next === 'browser' && !config.cookiesBrowser) {
        onUpdate({...config, cookiesMode: 'browser', cookiesBrowser: 'firefox'})
      } else {
        onUpdate({...config, cookiesMode: next})
      }
    } else if (item.value === 'cookiesFile') {
      setSub('cookiesFile')
    } else if (item.value === 'browser') {
      setSub('cookiesBrowser')
    } else if (item.value === 'proxy') {
      setTextVal(config.proxy ?? '')
      setSub('proxy')
    } else if (item.value === 'bypassRu') {
      onUpdate({...config, bypassRuProxy: !config.bypassRuProxy})
      setNote(dict.savedBadge)
    } else if (item.value === 'network') {
      onOpenNetwork()
    } else if (item.value === 'updateEngines') {
      void runEngineUpdate()
    } else if (item.value === 'iconStyle') {
      setSub('iconStyle')
    } else if (item.value === 'theme') {
      setSub('theme')
    } else if (item.value === 'lang') {
      onUpdate({...config, lang: nextLang(config.lang)})
    }
  }

  const saveOutDir = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setSub('menu')
      return
    }
    const res = ensureDir(trimmed)
    if (!res.ok) {
      setNote(dict.outDirInvalid)
      return
    }
    onUpdate({...config, outDir: res.resolved})
    setNote(dict.savedBadge)
    setSub('menu')
  }

  const saveCookieFile = (raw: string) => {
    const trimmed = raw.trim().replace(/^["']|["']$/g, '')
    if (!trimmed) {
      onUpdate({...config, cookiesMode: 'auto', cookiesFile: undefined})
      setNote(dict.savedBadge)
      setSub('menu')
      return
    }
    const expanded = trimmed.startsWith('~') ? path.join(os.homedir(), trimmed.slice(1)) : trimmed
    const resolved = path.resolve(expanded)
    const check = validateCookiesFile(resolved)
    if (!check.ok) {
      setNote(check.reason === 'missing' ? dict.cookiesNotFound : dict.cookiesInvalid)
      return
    }
    onUpdate({...config, cookiesMode: 'file', cookiesFile: resolved})
    setNote(dict.savedBadge)
    setSub('menu')
  }

  const saveProxy = (raw: string) => {
    const trimmed = raw.trim()
    onUpdate({...config, proxy: trimmed || undefined})
    setNote(dict.savedBadge)
    setSub('menu')
  }

  const panelW = Math.max(50, Math.min(76, width))

  if (sub === 'outDir') {
    const quickItems = [
      {key: 'dl', value: defaultOutDir(), label: dict.outDirQuickDownloads},
      {key: 'vid', value: path.join(os.homedir(), 'Videos'), label: dict.outDirQuickVideos},
      {key: 'cwd', value: process.cwd(), label: `${dict.outDirQuickCwd} (${shortenPath(process.cwd(), os.homedir(), 28)})`},
      {key: 'back', value: '__back__', label: dict.settingBack},
    ]
    return (
      <Box flexDirection="column" alignItems="center">
        <FramedInput title={dict.outDirTitle} width={panelW - 4}>
          <TextInput
            value={textVal}
            onChange={setTextVal}
            onSubmit={saveOutDir}
            placeholder={dict.outDirPlaceholder}
            width={panelW - 10}
          />
        </FramedInput>
        <Box marginTop={1}>
          <Panel title={dict.settingsTitle} width={panelW}>
            <SelectInput
              isFocused={isTTY}
              indicatorComponent={Indicator}
              itemComponent={Item}
              items={quickItems}
              onSelect={item => {
                if (item.value === '__back__') setSub('menu')
                else saveOutDir(item.value)
              }}
            />
          </Panel>
        </Box>
        {note ? <Text color={theme.warn}>{note}</Text> : null}
      </Box>
    )
  }

  if (sub === 'cookiesFile') {
    const items = [
      ...candidates.map((file, idx) => ({
        key: `c-${idx}`,
        value: file,
        label: `${path.basename(file)}  (${shortenPath(path.dirname(file), os.homedir(), 26)})`,
      })),
      {key: 'custom', value: '__custom__', label: dict.cookiesFileCustom},
      {key: 'auto', value: '__auto__', label: `${dict.cookiesAuto(autoCookieFile ? path.basename(autoCookieFile) : undefined)}`},
      {key: 'back', value: '__back__', label: dict.settingBack},
    ]
    return (
      <Box flexDirection="column" alignItems="center">
        <Panel title={dict.cookiesFilePick} width={panelW}>
          <SelectInput
            isFocused={isTTY}
            indicatorComponent={Indicator}
            itemComponent={Item}
            items={items}
            onSelect={item => {
              setNote(undefined)
              if (item.value === '__back__') setSub('menu')
              else if (item.value === '__auto__') {
                onUpdate({...config, cookiesMode: 'auto', cookiesFile: undefined})
                setSub('menu')
              } else if (item.value === '__custom__') {
                setTextVal(config.cookiesFile ?? '')
                setSub('cookiesFileInput')
              } else {
                saveCookieFile(item.value)
              }
            }}
          />
        </Panel>
        {note ? <Text color={theme.warn}>{note}</Text> : null}
      </Box>
    )
  }

  if (sub === 'cookiesFileInput') {
    return (
      <Box flexDirection="column" alignItems="center">
        <FramedInput title={dict.cookiesFileCustom} width={panelW - 2}>
          <TextInput
            value={textVal}
            onChange={setTextVal}
            onSubmit={saveCookieFile}
            placeholder={dict.cookiesFilePlaceholder}
            width={panelW - 8}
          />
        </FramedInput>
        <Box marginTop={1}>
          <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.cookiesHintFile}</Text>
        </Box>
        {note ? <Text color={theme.warn}>{note}</Text> : null}
      </Box>
    )
  }

  if (sub === 'cookiesBrowser') {
    const items = [
      ...SUPPORTED_BROWSERS.map(b => ({
        key: b,
        value: b,
        label: b === 'firefox' ? 'firefox (recommended)' : b,
      })),
      {key: 'back', value: '__back__', label: dict.settingBack},
    ]
    return (
      <Box flexDirection="column" alignItems="center">
        <Panel title={dict.cookiesBrowserPick} width={panelW}>
          <SelectInput
            isFocused={isTTY}
            indicatorComponent={Indicator}
            itemComponent={Item}
            items={items}
            onSelect={item => {
              if (item.value === '__back__') setSub('menu')
              else {
                onUpdate({...config, cookiesMode: 'browser', cookiesBrowser: item.value as SupportedBrowser})
                setNote(dict.savedBadge)
                setSub('menu')
              }
            }}
          />
        </Panel>
      </Box>
    )
  }

  if (sub === 'iconStyle') {
    const items = [
      ...ICON_IDS.map(id => ({
        key: id,
        value: `icon:${id}`,
        label: `${id === config.icon ? `${theme.icons.ok} ` : '  '}${dict.iconLabels[id]}`,
      })),
      ...(process.platform === 'win32'
        ? [{key: 'shortcut', value: '__shortcut__', label: `▸ ${dict.shortcutCreateBtn}`}]
        : []),
      {key: 'back', value: '__back__', label: dict.settingBack},
    ]
    return (
      <Box flexDirection="column" alignItems="center">
        <Panel title={dict.iconStyleTitle} width={panelW}>
          <SelectInput
            isFocused={isTTY}
            indicatorComponent={Indicator}
            itemComponent={Item}
            items={items}
            onSelect={item => {
              setNote(undefined)
              if (item.value === '__back__') {
                setSub('menu')
              } else if (item.value === '__shortcut__') {
                void createDesktopShortcut(config.icon, appDir).then(res => {
                  if (res.ok) setNote(dict.shortcutCreated(shortenPath(res.shortcutPath, os.homedir(), 44)))
                  else setNote(dict.shortcutFailed(res.error))
                })
              } else if (item.value.startsWith('icon:')) {
                const icon = item.value.slice('icon:'.length) as IconId
                onUpdate({...config, icon, theme: themeForIcon(icon)})
                setNote(dict.savedBadge)
              }
            }}
          />
        </Panel>
        {note ? (
          <Box marginTop={1}>
            <Text color={theme.ok}>{`${theme.icons.ok} ${note}`}</Text>
          </Box>
        ) : null}
      </Box>
    )
  }

  if (sub === 'theme') {
    const items = [
      ...THEME_MODES.map(mode => ({
        key: mode,
        value: mode,
        label: `${mode === config.theme ? `${theme.icons.ok} ` : '  '}${dict.themes[mode]}`,
      })),
      {key: 'back', value: '__back__', label: dict.settingBack},
    ]
    return (
      <Box flexDirection="column" alignItems="center">
        <Panel title={dict.themeTitle} width={panelW}>
          <SelectInput
            isFocused={isTTY}
            indicatorComponent={Indicator}
            itemComponent={Item}
            items={items}
            onSelect={item => {
              if (item.value === '__back__') setSub('menu')
              else {
                onUpdate({...config, theme: item.value as ThemeMode})
                setNote(dict.savedBadge)
              }
            }}
          />
        </Panel>
      </Box>
    )
  }

  if (sub === 'proxy') {
    return (
      <Box flexDirection="column" alignItems="center">
        <FramedInput title={dict.proxyTitle} width={panelW - 2}>
          <TextInput
            value={textVal}
            onChange={setTextVal}
            onSubmit={saveProxy}
            placeholder={dict.proxyPlaceholder}
            width={panelW - 8}
          />
        </FramedInput>
        <Box marginTop={1}>
          <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.proxyHint}</Text>
        </Box>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" alignItems="center">
      <Panel title={dict.settingsTitle} width={panelW}>
        <SelectInput
          isFocused={isTTY && !updating}
          indicatorComponent={Indicator}
          itemComponent={Item}
          items={menuItems}
          onSelect={handleMenuSelect}
        />
      </Panel>
      {note ? (
        <Box marginTop={1}>
          <Text color={theme.ok}>{`${theme.icons.ok} ${note}`}</Text>
        </Box>
      ) : (
        <Box marginTop={1}>
          <Text color={theme.gray} dimColor={theme.dimSecondary}>{REPO_SHORT}</Text>
        </Box>
      )}
    </Box>
  )
}
