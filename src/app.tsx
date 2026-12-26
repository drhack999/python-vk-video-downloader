import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import os from 'node:os'
import path from 'node:path'
import {Box, Text, useApp, useInput, useStdout} from 'ink'
import SelectInput, {type IndicatorProps, type ItemProps} from 'ink-select-input'
import Spinner from 'ink-spinner'
import {FramedInput} from './components/framed-input.js'
import {FullScreen} from './components/fullscreen.js'
import {Logo} from './components/logo.js'
import {NetworkPanel} from './components/network-panel.js'
import {Panel} from './components/panel.js'
import {ProgressBar} from './components/progress-bar.js'
import {presetShortLabel, QueuePanel, type QueueEntry} from './components/queue-panel.js'
import {SettingsPanel} from './components/settings-panel.js'
import {Shortcuts} from './components/shortcuts.js'
import {TextInput} from './components/text-input.js'
import {nextLang, t, type Strings} from './i18n.js'
import {clickTargetAt, findFrameRow, frameRowSpan, type ClickTarget} from './lib/click-map.js'
import {readClipboardAsync} from './lib/clipboard.js'
import {ensureDir, PRESET_MODES, saveConfig, type AppConfig, type PresetMode} from './lib/config.js'
import {findAutoCookiesFile, resolveCookies} from './lib/cookies.js'
import {translateYtDlpError} from './lib/errors.js'
import {formatBytes, formatDuration, formatEta, formatSpeed, shortenPath, truncate, wrapText} from './lib/format.js'
import {downloadWithGalleryDl, ensureGalleryDl} from './lib/gallerydl.js'
import {addToHistory, loadHistory} from './lib/history.js'
import {normalizeHotkey} from './lib/hotkeys.js'
import {downloadInstagramPublicFallback} from './lib/instagram-fallback.js'
import {diagnoseNetwork, type NetworkReport} from './lib/network.js'
import {detectPlatform, extractUrls, isProbablyUrl, looksLikePlaylist, type Platform} from './lib/platforms.js'
import {buildGalleryChoices, cleanMediaUrl, isNoVideoError, routeUrl, type GalleryChoice, type MediaRoute} from './lib/router.js'
import {findIconFile} from './lib/shortcut.js'
import {clearTaskbarProgress, setTaskbarError, setTaskbarIcon, setTaskbarIndeterminate, setTaskbarProgress} from './lib/taskbar.js'
import {downloadTikTokSlideshowFallback} from './lib/tiktok-photo.js'
import {checkForUpdates, type UpdateInfo} from './lib/update.js'
import {useMouseClick} from './lib/use-mouse-click.js'
import {
  buildChoices,
  buildPresetChoice,
  buildPresets,
  download,
  ensureYtDlp,
  findFfmpeg,
  probe,
  probePlaylist,
  type DownloadChoice,
  type DownloadProgress,
  type VideoInfo,
} from './lib/ytdlp.js'
import {nextThemeMode, ThemeProvider, useTheme} from './theme.js'

const Gap = ({lines = 1}: {lines?: number}) => (
  <Box flexDirection="column" flexShrink={0}>
    {Array.from({length: lines}, (_, i) => (
      <Text key={i}> </Text>
    ))}
  </Box>
)

function ChoiceIndicator({isSelected}: IndicatorProps) {
  const theme = useTheme()
  return (
    <Box marginRight={1}>
      <Text color={theme.accent ?? theme.primary}>{isSelected ? theme.icons.active : ' '}</Text>
    </Box>
  )
}

function ChoiceItem({isSelected, label}: ItemProps) {
  const theme = useTheme()
  return (
    <Text color={isSelected ? theme.primary : theme.gray} bold={isSelected} dimColor={!isSelected && theme.dimSecondary}>
      {label}
    </Text>
  )
}

function choiceGlyph(choice: DownloadChoice): string {
  if (choice.id === 'road') return '♦ '
  if (choice.id === 'best') return '▸ '
  if (choice.kind === 'audio') return '♪ '
  return '► '
}

function galleryChoiceGlyph(choice: GalleryChoice): string {
  if (choice.id === 'gallery-all') return '♦ '
  if (choice.id === 'gallery-mixed') return '▸ '
  if (choice.id === 'gallery-audio') return '♪ '
  return '► '
}

function formatMeta(progress: DownloadProgress, dict: Strings): string {
  const part = progress.totalParts > 1 ? dict.partLabel(progress.part + 1, progress.totalParts) : ''
  const speed = progress.speed ? formatSpeed(progress.speed) : ''
  const eta = progress.eta ? `${formatEta(progress.eta)} ${dict.leftSuffix}` : ''
  return `${part}${speed.padStart(10)}  ${eta.padEnd(12)}`
}

function indeterminateMeta(progress: DownloadProgress, dict: Strings): string {
  const part = progress.totalParts > 1 ? dict.partLabel(progress.part + 1, progress.totalParts) : ''
  const bytes = formatBytes(progress.downloadedBytes)
  const speed = progress.speed ? formatSpeed(progress.speed) : ''
  return `${part}${bytes.padStart(8)}  ${speed.padEnd(10)}`
}

function compactNetBadge(report: NetworkReport | null, loading: boolean, dict: Strings): {text: string; colorKey: 'ok' | 'warn' | 'err' | 'gray'} {
  if (loading && !report) return {text: dict.netChecking, colorKey: 'gray'}
  if (!report) return {text: dict.netBadgeOffline, colorKey: 'gray'}
  const g = report.global?.country ?? '??'
  const r = report.ru?.country ?? '??'
  if (report.verdict.status === 'split_ok') return {text: dict.netBadgeSplitOk(g, r), colorKey: 'ok'}
  if (report.verdict.status === 'not_split') return {text: dict.netBadgeNotSplit(g), colorKey: 'warn'}
  if (report.verdict.status === 'direct_ru') return {text: dict.netBadgeDirectRu(g), colorKey: 'warn'}
  if (report.verdict.status === 'restricted_other') return {text: dict.netBadgeDirectRu(g), colorKey: 'err'}
  if (report.verdict.status === 'global_only') return {text: dict.netBadgeGlobalOnly(g), colorKey: 'warn'}
  return {text: dict.netBadgeOffline, colorKey: 'err'}
}

function galleryHintFor(route: MediaRoute, dict: Strings): string {
  if (route.platform.key === 'pinterest') return dict.galleryHintPinterest
  if (route.platform.key === 'instagram') return dict.galleryHintInstagram
  if (route.platform.key === 'tiktok') return dict.galleryHintTikTok
  return dict.galleryHintVkAlbum
}

export type Outcome = {filepaths: string[]}

type Phase =
  | {name: 'input'; warning?: string}
  | {name: 'probing'; status: string}
  | {name: 'playlist'; url: string; entries: Array<{url: string; title?: string}>}
  | {name: 'picking'; subview: 'presets' | 'formats'}
  | {name: 'gallery-picking'; route: MediaRoute}
  | {
      name: 'gallery-downloading'
      label: string
      count: number
      status?: string
    }
  | {
      name: 'downloading'
      choice: DownloadChoice
      progress?: DownloadProgress
      processing: boolean
      refreshing?: boolean
    }
  | {name: 'queue'}
  | {
      name: 'batch-downloading'
      currentIndex: number
      total: number
      title: string
      platformLabel: string
      preset: PresetMode
      progress?: DownloadProgress
      processing: boolean
      okCount: number
      errCount: number
    }
  | {
      name: 'batch-done'
      total: number
      saved: string[]
      failed: Array<{url: string; error: string}>
    }
  | {name: 'done'; filepath: string; count?: number}
  | {name: 'error'; message: string}
  | {name: 'settings'}
  | {name: 'network'; returnTo: 'input' | 'settings' | 'queue'}

let queueSeq = 1
function makeQueueEntries(urls: Array<string | {url: string; title?: string}>): QueueEntry[] {
  return urls.map(item => {
    const url = typeof item === 'string' ? item : item.url
    const title = typeof item === 'string' ? undefined : item.title
    return {
      id: `q-${queueSeq++}`,
      url,
      title,
      status: 'pending',
    }
  })
}

export type AppProps = {
  initialConfig: AppConfig
  initialUrls: string[]
  initialPreset?: PresetMode
  forcePlaylist?: boolean
  appDir: string
  onOutcome: (outcome: Outcome) => void
}

export function App({initialConfig, ...props}: AppProps) {
  const [config, setConfig] = useState<AppConfig>(initialConfig)

  const updateConfig = useCallback((next: AppConfig) => {
    setConfig(next)
    saveConfig(next)
  }, [])

  const cycleTheme = useCallback(() => {
    setConfig(prev => {
      const next = {...prev, theme: nextThemeMode(prev.theme)}
      saveConfig(next)
      return next
    })
  }, [])

  const cycleLang = useCallback(() => {
    setConfig(prev => {
      const next: AppConfig = {...prev, lang: nextLang(prev.lang)}
      saveConfig(next)
      return next
    })
  }, [])

  return (
    <ThemeProvider mode={config.theme}>
      <AppContent
        {...props}
        config={config}
        updateConfig={updateConfig}
        cycleTheme={cycleTheme}
        cycleLang={cycleLang}
      />
    </ThemeProvider>
  )
}

function AppContent({
  initialUrls,
  initialPreset,
  forcePlaylist,
  appDir,
  onOutcome,
  config,
  updateConfig,
  cycleTheme,
  cycleLang,
}: {
  initialUrls: string[]
  initialPreset?: PresetMode
  forcePlaylist?: boolean
  appDir: string
  onOutcome: (outcome: Outcome) => void
  config: AppConfig
  updateConfig: (next: AppConfig) => void
  cycleTheme: () => void
  cycleLang: () => void
}) {
  const theme = useTheme()
  const dict = useMemo(() => t(config.lang), [config.lang])
  const {exit} = useApp()
  const {stdout} = useStdout()

  const [url, setUrl] = useState(initialUrls.length === 1 ? initialUrls[0]! : '')
  const [urlInput, setUrlInput] = useState('')
  const [clipboardUrls, setClipboardUrls] = useState<string[]>([])
  const [history, setHistory] = useState<string[]>(loadHistory)
  const [platform, setPlatform] = useState<Platform>()
  const [info, setInfo] = useState<VideoInfo>()
  const [presets, setPresets] = useState<DownloadChoice[]>([])
  const [choices, setChoices] = useState<DownloadChoice[]>([])
  const [queue, setQueue] = useState<QueueEntry[]>(() => (initialUrls.length > 1 ? makeQueueEntries(initialUrls) : []))
  const [queueInputMode, setQueueInputMode] = useState(false)
  const [netReport, setNetReport] = useState<NetworkReport | null>(null)
  const [netLoading, setNetLoading] = useState(false)
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | undefined>()

  const [phase, setPhase] = useState<Phase>(() => {
    if (initialUrls.length > 1) return {name: 'queue'}
    if (initialUrls.length === 1) return {name: 'probing', status: t(config.lang).warmingUp}
    return {name: 'input'}
  })

  const ytdlpRef = useRef('')
  const galleryDlRef = useRef('')
  const ffmpegRef = useRef<string | undefined>(undefined)
  const ffmpegCheckedRef = useRef(false)
  const infoJsonRef = useRef<string | undefined>(undefined)
  const abortRef = useRef<AbortController | undefined>(undefined)
  const highlightRef = useRef(0)
  const bootStartedRef = useRef(false)

  const autoCookieFile = useMemo(() => findAutoCookiesFile({appDir}), [appDir, phase.name])
  const resolvedCookies = useMemo(() => resolveCookies(config, {appDir}), [config, appDir, phase.name])

  const columns = stdout?.columns && stdout.columns > 0 ? stdout.columns : 80
  const boxWidth = Math.max(24, Math.min(66, columns - 16))
  const contentWidth = Math.max(40, Math.min(columns - 4, 82))

  const refreshNetwork = useCallback(() => {
    setNetLoading(true)
    void diagnoseNetwork()
      .then(report => setNetReport(report))
      .catch(() => setNetReport(null))
      .finally(() => setNetLoading(false))
  }, [])

  // Non-blocking background startup checks: clipboard, network routing, and release updates
  useEffect(() => {
    if (!process.stdout.isTTY) return
    let active = true
    if (initialUrls.length === 0) {
      void readClipboardAsync().then(raw => {
        if (!active || !raw) return
        const urls = extractUrls(raw)
        if (urls.length > 0) setClipboardUrls(urls)
      })
    }
    setNetLoading(true)
    void diagnoseNetwork()
      .then(report => {
        if (active) setNetReport(report)
      })
      .catch(() => {
        if (active) setNetReport(null)
      })
      .finally(() => {
        if (active) setNetLoading(false)
      })
    void checkForUpdates().then(res => {
      if (active && res?.hasUpdate) setUpdateInfo(res)
    })
    return () => {
      active = false
    }
  }, [initialUrls.length])

  // Apply selected icon to the live conhost.exe taskbar window on Windows 11
  useEffect(() => {
    if (!process.stdout.isTTY || process.platform !== 'win32') return
    const iconPath = findIconFile(config.icon, appDir)
    if (iconPath) setTaskbarIcon(iconPath)
  }, [appDir, config.icon])

  // Mirror active download progress onto taskbar icon (OSC 9;4 in WT, Win32 ITaskbarList3 in conhost.exe)
  useEffect(() => {
    if (phase.name === 'downloading') {
      if (phase.processing) setTaskbarProgress(100)
      else if (phase.progress?.totalBytes) {
        setTaskbarProgress((phase.progress.downloadedBytes / phase.progress.totalBytes) * 100)
      } else {
        setTaskbarIndeterminate()
      }
      return
    }
    if (phase.name === 'gallery-downloading') {
      setTaskbarIndeterminate()
      return
    }
    if (phase.name === 'batch-downloading') {
      const part = phase.progress?.totalBytes ? phase.progress.downloadedBytes / phase.progress.totalBytes : 0
      setTaskbarProgress(((phase.currentIndex + part) / Math.max(1, phase.total)) * 100)
      return
    }
    if (phase.name === 'error' || (phase.name === 'batch-done' && phase.failed.length > 0)) {
      setTaskbarError()
      return
    }
    clearTaskbarProgress()
  }, [phase])

  const getFfmpeg = useCallback(async () => {
    if (ffmpegCheckedRef.current) return ffmpegRef.current
    const found = await findFfmpeg()
    ffmpegRef.current = found
    ffmpegCheckedRef.current = true
    return found
  }, [])

  const runGalleryDownload = useCallback(
    async (targetUrl: string, route: MediaRoute, choice: GalleryChoice) => {
      const controller = new AbortController()
      abortRef.current = controller
      const dirRes = ensureDir(config.outDir)
      if (!dirRes.ok) {
        setPhase({name: 'error', message: dict.outDirInvalid})
        return
      }

      // Audio-only from TikTok /photo/ or Instagram /p/
      if (choice.mode === 'audio-only') {
        if (route.platform.key === 'tiktok') {
          setPhase({name: 'gallery-downloading', label: choice.label, count: 0, status: dict.galleryFallbackTikTok})
          try {
            const res = await downloadTikTokSlideshowFallback(
              {
                url: targetUrl,
                outDir: dirRes.resolved,
                proxy: config.proxy,
                bypassRuProxy: config.bypassRuProxy,
                includeAudio: true,
              },
              {onProgress: count => setPhase({name: 'gallery-downloading', label: choice.label, count})},
              controller.signal,
            )
            const audio = res.files.find(f => f.endsWith('.mp3')) ?? res.folder
            onOutcome({filepaths: [audio]})
            setHistory(addToHistory(targetUrl))
            setPhase({name: 'done', filepath: audio, count: res.files.length})
            return
          } catch {
            // Fall through to yt-dlp audio extraction
          }
        }
        try {
          const ytdlp =
            ytdlpRef.current ||
            (await ensureYtDlp(status => setPhase({name: 'probing', status}), dict.fetchingYtDlp, controller.signal))
          ytdlpRef.current = ytdlp
          const ffmpegLocation = await getFfmpeg()
          const audioChoice = buildPresetChoice('audio', dict)
          setPhase({name: 'downloading', choice: audioChoice, processing: false})
          const filepath = await download(
            {
              ytdlp,
              ffmpegLocation,
              url: targetUrl,
              choice: audioChoice,
              outDir: dirRes.resolved,
              cookieArgs: resolvedCookies.args,
              proxy: config.proxy,
              bypassRuProxy: config.bypassRuProxy,
            },
            {
              onProgress: progress =>
                setPhase(prev => (prev.name === 'downloading' ? {...prev, progress, processing: false} : prev)),
              onProcessing: () => setPhase(prev => (prev.name === 'downloading' ? {...prev, processing: true} : prev)),
            },
            controller.signal,
          )
          onOutcome({filepaths: [filepath]})
          setHistory(addToHistory(targetUrl))
          setPhase({name: 'done', filepath})
        } catch (err) {
          if (controller.signal.aborted) return
          setPhase({name: 'error', message: translateYtDlpError(err instanceof Error ? err.message : String(err), dict)})
        }
        return
      }

      // Video-best from hybrid routes (Pinterest pin / Instagram /p/)
      if (choice.mode === 'video-best') {
        try {
          const ytdlp =
            ytdlpRef.current ||
            (await ensureYtDlp(status => setPhase({name: 'probing', status}), dict.fetchingYtDlp, controller.signal))
          ytdlpRef.current = ytdlp
          const ffmpegLocation = await getFfmpeg()
          const bestChoice = buildPresetChoice('best', dict)
          setPhase({name: 'downloading', choice: bestChoice, processing: false})
          const filepath = await download(
            {
              ytdlp,
              ffmpegLocation,
              url: targetUrl,
              choice: bestChoice,
              outDir: dirRes.resolved,
              cookieArgs: resolvedCookies.args,
              proxy: config.proxy,
              bypassRuProxy: config.bypassRuProxy,
            },
            {
              onProgress: progress =>
                setPhase(prev => (prev.name === 'downloading' ? {...prev, progress, processing: false} : prev)),
              onProcessing: () => setPhase(prev => (prev.name === 'downloading' ? {...prev, processing: true} : prev)),
            },
            controller.signal,
          )
          onOutcome({filepaths: [filepath]})
          setHistory(addToHistory(targetUrl))
          setPhase({name: 'done', filepath})
          return
        } catch (err) {
          if (controller.signal.aborted) return
          const msg = err instanceof Error ? err.message : String(err)
          if (!isNoVideoError(msg) && route.platform.key !== 'instagram' && route.platform.key !== 'pinterest') {
            setPhase({name: 'error', message: translateYtDlpError(msg, dict)})
            return
          }
          // Photo-only post: transparently fall through to gallery-dl below
        }
      }

      setPhase({name: 'gallery-downloading', label: choice.label, count: 0})
      try {
        const galleryDl =
          galleryDlRef.current ||
          (await ensureGalleryDl(
            status => setPhase({name: 'probing', status}),
            dict.fetchingGalleryDl,
            controller.signal,
          ))
        galleryDlRef.current = galleryDl

        const result = await downloadWithGalleryDl(
          {
            galleryDl,
            url: targetUrl,
            outDir: dirRes.resolved,
            cookieArgs: resolvedCookies.args,
            proxy: config.proxy,
            bypassRuProxy: config.bypassRuProxy,
            includeVideos: choice.mode !== 'gallery-all',
          },
          {
            onProgress: p =>
              setPhase({name: 'gallery-downloading', label: choice.label, count: p.downloadedCount}),
          },
          controller.signal,
        )
        onOutcome({filepaths: result.files})
        setHistory(addToHistory(targetUrl))
        setPhase({name: 'done', filepath: result.folder, count: result.files.length})
      } catch (err) {
        if (controller.signal.aborted) return
        // Built-in public Instagram GraphQL fallback when gallery-dl gets 401 without IG cookies
        if (route.platform.key === 'instagram') {
          setPhase({
            name: 'gallery-downloading',
            label: choice.label,
            count: 0,
            status: 'gallery-dl -> public Instagram fallback...',
          })
          try {
            const fb = await downloadInstagramPublicFallback(
              {
                url: cleanMediaUrl(targetUrl),
                outDir: dirRes.resolved,
                proxy: config.proxy,
                bypassRuProxy: config.bypassRuProxy,
                includeVideos: choice.mode !== 'gallery-all',
              },
              {
                onProgress: count =>
                  setPhase({name: 'gallery-downloading', label: choice.label, count}),
              },
              controller.signal,
            )
            onOutcome({filepaths: fb.files})
            setHistory(addToHistory(cleanMediaUrl(targetUrl)))
            setPhase({name: 'done', filepath: fb.folder, count: fb.files.length})
            return
          } catch (fbErr) {
            if (controller.signal.aborted) return
            const msg = fbErr instanceof Error ? fbErr.message : String(fbErr)
            setPhase({name: 'error', message: translateYtDlpError(msg, dict)})
            return
          }
        }
        // Built-in TikTok slideshow JSON fallback when gallery-dl fails
        if (route.platform.key === 'tiktok') {
          setPhase({
            name: 'gallery-downloading',
            label: choice.label,
            count: 0,
            status: dict.galleryFallbackTikTok,
          })
          try {
            const fb = await downloadTikTokSlideshowFallback(
              {
                url: targetUrl,
                outDir: dirRes.resolved,
                proxy: config.proxy,
                bypassRuProxy: config.bypassRuProxy,
                includeAudio: choice.mode !== 'gallery-all',
              },
              {
                onProgress: count =>
                  setPhase({name: 'gallery-downloading', label: choice.label, count}),
              },
              controller.signal,
            )
            onOutcome({filepaths: fb.files})
            setHistory(addToHistory(targetUrl))
            setPhase({name: 'done', filepath: fb.folder, count: fb.files.length})
            return
          } catch (fbErr) {
            if (controller.signal.aborted) return
            const msg = fbErr instanceof Error ? fbErr.message : String(fbErr)
            setPhase({name: 'error', message: translateYtDlpError(msg, dict)})
            return
          }
        }
        const msg = err instanceof Error ? err.message : String(err)
        setPhase({name: 'error', message: translateYtDlpError(msg, dict)})
      }
    },
    [config.bypassRuProxy, config.outDir, config.proxy, dict, getFfmpeg, onOutcome, resolvedCookies.args],
  )

  const runSingleDownload = useCallback(
    async (targetUrl: string, choice: DownloadChoice, infoJsonPath?: string) => {
      const controller = new AbortController()
      abortRef.current = controller
      setPhase({name: 'downloading', choice, processing: false})
      const dirRes = ensureDir(config.outDir)
      if (!dirRes.ok) {
        setPhase({name: 'error', message: dict.outDirInvalid})
        return
      }
      const handlers = {
        onProgress: (progress: DownloadProgress) =>
          setPhase(prev => (prev.name === 'downloading' ? {...prev, progress, processing: false} : prev)),
        onProcessing: () => setPhase(prev => (prev.name === 'downloading' ? {...prev, processing: true} : prev)),
      }
      try {
        const ytdlp =
          ytdlpRef.current ||
          (await ensureYtDlp(status => setPhase({name: 'probing', status}), dict.fetchingYtDlp, controller.signal))
        ytdlpRef.current = ytdlp
        const ffmpegLocation = await getFfmpeg()
        const base = {
          ytdlp,
          ffmpegLocation,
          url: targetUrl,
          choice,
          outDir: dirRes.resolved,
          cookieArgs: resolvedCookies.args,
          proxy: config.proxy,
          bypassRuProxy: config.bypassRuProxy,
        }
        let filepath: string
        if (infoJsonPath) {
          try {
            filepath = await download({...base, infoJsonPath}, handlers, controller.signal)
          } catch (err) {
            if (controller.signal.aborted) throw err
            setPhase(prev =>
              prev.name === 'downloading' ? {...prev, progress: undefined, refreshing: true} : prev,
            )
            filepath = await download(base, handlers, controller.signal)
          }
        } else {
          filepath = await download(base, handlers, controller.signal)
        }
        onOutcome({filepaths: [filepath]})
        setHistory(addToHistory(targetUrl))
        setPhase({name: 'done', filepath})
      } catch (err) {
        if (controller.signal.aborted) return
        const msg = err instanceof Error ? err.message : String(err)
        setPhase({name: 'error', message: translateYtDlpError(msg, dict)})
      }
    },
    [config.bypassRuProxy, config.outDir, config.proxy, dict, getFfmpeg, onOutcome, resolvedCookies.args],
  )

  const startProbe = useCallback(
    async (rawUrl: string, skipPlaylistPrompt = false, autoPreset?: PresetMode) => {
      const targetUrl = cleanMediaUrl(rawUrl)
      const route = routeUrl(targetUrl)
      setUrl(targetUrl)
      setPlatform(route.platform)

      // Route photo/carousel/album/pin URLs to gallery/hybrid picker right away (instant, no yt-dlp probe failure!)
      if (!autoPreset && (route.engine === 'gallery-dl' || route.engine === 'hybrid')) {
        highlightRef.current = 0
        setPhase({name: 'gallery-picking', route})
        return
      }

      const controller = new AbortController()
      abortRef.current = controller
      setPhase({name: 'probing', status: dict.warmingUp})
      try {
        const ytdlp =
          ytdlpRef.current ||
          (await ensureYtDlp(status => setPhase({name: 'probing', status}), dict.fetchingYtDlp, controller.signal))
        ytdlpRef.current = ytdlp
        if (controller.signal.aborted) return

        if (!skipPlaylistPrompt && (forcePlaylist || looksLikePlaylist(targetUrl))) {
          setPhase({name: 'probing', status: dict.fetchingPlaylist})
          try {
            const entries = await probePlaylist(
              ytdlp,
              targetUrl,
              {cookieArgs: resolvedCookies.args, proxy: config.proxy, bypassRuProxy: config.bypassRuProxy},
              controller.signal,
            )
            if (controller.signal.aborted) return
            if (entries.length > 1) {
              setPhase({name: 'playlist', url: targetUrl, entries})
              return
            }
          } catch {
            // Fall through to single-item probe
          }
        }

        if (autoPreset) {
          if (route.engine === 'gallery-dl' || route.engine === 'hybrid') {
            const mode =
              autoPreset === 'audio'
                ? 'audio-only'
                : route.engine === 'gallery-dl' || route.platform.key === 'instagram'
                  ? 'gallery-mixed'
                  : 'video-best'
            await runGalleryDownload(targetUrl, route, {
              id: mode === 'audio-only' ? 'gallery-audio' : mode === 'video-best' ? 'gallery-video' : 'gallery-mixed',
              label:
                mode === 'audio-only'
                  ? dict.galleryAudioOnly
                  : mode === 'video-best'
                    ? dict.galleryVideoOnly
                    : dict.galleryMixedMedia,
              mode,
            })
            return
          }
          const choice = buildPresetChoice(autoPreset, dict)
          await runSingleDownload(targetUrl, choice)
          return
        }

        setPhase({name: 'probing', status: dict.fetchingInfo})
        const {info: videoInfo, infoJsonPath} = await probe(
          ytdlp,
          targetUrl,
          {cookieArgs: resolvedCookies.args, proxy: config.proxy, bypassRuProxy: config.bypassRuProxy},
          controller.signal,
        )
        if (controller.signal.aborted) return
        infoJsonRef.current = infoJsonPath
        setInfo(videoInfo)
        setPresets(buildPresets(videoInfo, dict))
        setChoices(buildChoices(videoInfo, dict))
        highlightRef.current = 0
        setPhase({name: 'picking', subview: 'presets'})
      } catch (err) {
        if (controller.signal.aborted) return
        const msg = err instanceof Error ? err.message : String(err)
        // Auto-fallback to gallery/photo picker if yt-dlp says there is no video on supported platforms
        if (route.platform.supportsGallery && isNoVideoError(msg)) {
          highlightRef.current = 0
          setPhase({name: 'gallery-picking', route: {...route, engine: 'gallery-dl', kind: 'carousel'}})
          return
        }
        setPhase({name: 'error', message: translateYtDlpError(msg, dict)})
      }
    },
    [config.bypassRuProxy, config.proxy, dict, forcePlaylist, resolvedCookies.args, runGalleryDownload, runSingleDownload],
  )

  const startBatchDownload = useCallback(
    async (entries: QueueEntry[]) => {
      if (entries.length === 0) return
      const controller = new AbortController()
      abortRef.current = controller
      const dirRes = ensureDir(config.outDir)
      if (!dirRes.ok) {
        setPhase({name: 'error', message: dict.outDirInvalid})
        return
      }
      const preset = config.queuePreset
      const choice = buildPresetChoice(preset, dict)
      setPhase({
        name: 'batch-downloading',
        currentIndex: 0,
        total: entries.length,
        title: entries[0]!.title ?? entries[0]!.url,
        platformLabel: detectPlatform(entries[0]!.url).label,
        preset,
        processing: false,
        okCount: 0,
        errCount: 0,
      })

      const ffmpegLocation = await getFfmpeg()
      const saved: string[] = []
      const failed: Array<{url: string; error: string}> = []

      for (let i = 0; i < entries.length; i++) {
        if (controller.signal.aborted) break
        const entry = entries[i]!
        const route = routeUrl(entry.url)
        setPhase({
          name: 'batch-downloading',
          currentIndex: i,
          total: entries.length,
          title: entry.title ?? entry.url,
          platformLabel: route.platform.label,
          preset,
          processing: false,
          okCount: saved.length,
          errCount: failed.length,
        })
        try {
          if (route.engine === 'gallery-dl' || (route.engine === 'hybrid' && preset !== 'audio')) {
            const galleryDl =
              galleryDlRef.current ||
              (await ensureGalleryDl(
                status => setPhase({name: 'probing', status}),
                dict.fetchingGalleryDl,
                controller.signal,
              ))
            galleryDlRef.current = galleryDl
            try {
              const gRes = await downloadWithGalleryDl(
                {
                  galleryDl,
                  url: entry.url,
                  outDir: dirRes.resolved,
                  cookieArgs: resolvedCookies.args,
                  proxy: config.proxy,
                  bypassRuProxy: config.bypassRuProxy,
                  includeVideos: true,
                },
                {onProgress: () => undefined},
                controller.signal,
              )
              saved.push(gRes.folder)
            } catch (gErr) {
              if (route.platform.key === 'instagram') {
                const fb = await downloadInstagramPublicFallback(
                  {
                    url: cleanMediaUrl(entry.url),
                    outDir: dirRes.resolved,
                    proxy: config.proxy,
                    bypassRuProxy: config.bypassRuProxy,
                    includeVideos: true,
                  },
                  undefined,
                  controller.signal,
                )
                saved.push(fb.folder)
              } else if (route.platform.key === 'tiktok') {
                const fb = await downloadTikTokSlideshowFallback(
                  {
                    url: entry.url,
                    outDir: dirRes.resolved,
                    proxy: config.proxy,
                    bypassRuProxy: config.bypassRuProxy,
                    includeAudio: true,
                  },
                  undefined,
                  controller.signal,
                )
                saved.push(fb.folder)
              } else {
                throw gErr
              }
            }
          } else {
            const ytdlp =
              ytdlpRef.current ||
              (await ensureYtDlp(
                status => setPhase({name: 'probing', status}),
                dict.fetchingYtDlp,
                controller.signal,
              ))
            ytdlpRef.current = ytdlp
            const filepath = await download(
              {
                ytdlp,
                ffmpegLocation,
                url: entry.url,
                choice,
                outDir: dirRes.resolved,
                cookieArgs: resolvedCookies.args,
                proxy: config.proxy,
                bypassRuProxy: config.bypassRuProxy,
              },
              {
                onProgress: progress =>
                  setPhase(prev =>
                    prev.name === 'batch-downloading' ? {...prev, progress, processing: false} : prev,
                  ),
                onProcessing: () =>
                  setPhase(prev => (prev.name === 'batch-downloading' ? {...prev, processing: true} : prev)),
              },
              controller.signal,
            )
            saved.push(filepath)
          }
          setHistory(addToHistory(entry.url))
        } catch (err) {
          if (controller.signal.aborted) return
          const msg = err instanceof Error ? err.message : String(err)
          failed.push({url: entry.url, error: translateYtDlpError(msg, dict)})
        }
      }

      if (controller.signal.aborted) return
      onOutcome({filepaths: saved})
      if (failed.length === 0) setQueue([])
      setPhase({name: 'batch-done', total: entries.length, saved, failed})
    },
    [config.bypassRuProxy, config.outDir, config.proxy, config.queuePreset, dict, getFfmpeg, onOutcome, resolvedCookies.args],
  )

  useEffect(() => {
    if (bootStartedRef.current) return
    bootStartedRef.current = true
    if (initialUrls.length === 1) {
      void startProbe(initialUrls[0]!, false, initialPreset)
    }
  }, [initialPreset, initialUrls, startProbe])

  const resetToInput = useCallback(() => {
    setUrl('')
    setUrlInput('')
    setPlatform(undefined)
    setInfo(undefined)
    setPresets([])
    setChoices([])
    setQueueInputMode(false)
    setPhase({name: 'input'})
  }, [])

  const cancelRun = useCallback(() => {
    abortRef.current?.abort()
    const keepUrl = url
    resetToInput()
    if (keepUrl) setUrlInput(keepUrl)
  }, [resetToInput, url])

  const openQueue = useCallback(() => {
    setQueueInputMode(queue.length === 0)
    setPhase({name: 'queue'})
  }, [queue.length])

  const openSettings = useCallback(() => {
    if (phase.name === 'error' && url) setUrlInput(url)
    setPhase({name: 'settings'})
  }, [phase.name, url])

  const openNetwork = useCallback(() => {
    const returnTo: 'input' | 'settings' | 'queue' =
      phase.name === 'settings' || phase.name === 'queue' ? phase.name : 'input'
    if (phase.name === 'error' && url) setUrlInput(url)
    setPhase({name: 'network', returnTo})
    if (!netLoading) refreshNetwork()
  }, [netLoading, phase.name, refreshNetwork, url])

  const addUrlsToQueue = useCallback((urls: string[]) => {
    setQueue(prev => {
      const existing = new Set(prev.map(p => p.url))
      const fresh = urls.filter(u => !existing.has(u))
      return [...prev, ...makeQueueEntries(fresh)]
    })
  }, [])

  const cycleQueuePreset = useCallback(() => {
    const idx = PRESET_MODES.indexOf(config.queuePreset)
    const next = PRESET_MODES[(idx + 1) % PRESET_MODES.length]!
    updateConfig({...config, queuePreset: next})
  }, [config, updateConfig])

  useInput(
    (input, key) => {
      const k = normalizeHotkey(input)
      if (key.ctrl && k === 't') {
        cycleTheme()
        return
      }
      if (key.ctrl && k === 'l') {
        cycleLang()
        return
      }
      if (key.ctrl && k === 'n' && (phase.name === 'input' || phase.name === 'error' || phase.name === 'queue')) {
        openNetwork()
        return
      }
      if (key.ctrl && k === 's' && (phase.name === 'input' || phase.name === 'error' || phase.name === 'queue')) {
        openSettings()
        return
      }
      if (key.ctrl && k === 'q' && phase.name === 'input') {
        openQueue()
        return
      }
      if (key.escape) {
        if (phase.name === 'picking') {
          if (phase.subview === 'formats') {
            highlightRef.current = 0
            setPhase({name: 'picking', subview: 'presets'})
          } else {
            resetToInput()
          }
        } else if (
          phase.name === 'gallery-picking' ||
          phase.name === 'playlist' ||
          phase.name === 'error' ||
          phase.name === 'done' ||
          phase.name === 'batch-done'
        ) {
          resetToInput()
        } else if (
          phase.name === 'probing' ||
          phase.name === 'downloading' ||
          phase.name === 'gallery-downloading' ||
          phase.name === 'batch-downloading'
        ) {
          cancelRun()
        }
      }
      if (key.return && (phase.name === 'error' || phase.name === 'done' || phase.name === 'batch-done')) {
        resetToInput()
      }
    },
    {isActive: Boolean(process.stdin.isTTY) && phase.name !== 'settings' && phase.name !== 'network'},
  )

  const handleUrlSubmit = (value: string) => {
    const urls = extractUrls(value)
    if (urls.length === 0) {
      setPhase({name: 'input', warning: dict.invalidUrl})
      return
    }
    if (urls.length > 1) {
      const cleaned = urls.map(cleanMediaUrl)
      addUrlsToQueue(cleaned)
      setUrlInput('')
      setQueueInputMode(false)
      setPhase({name: 'queue'})
      return
    }
    void startProbe(cleanMediaUrl(urls[0]!))
  }

  const clipboardOffered = clipboardUrls.length > 0 && urlInput === ''
  const clipboardAccepted = clipboardUrls.length === 1 && urlInput === clipboardUrls[0]

  const pickingItems = useMemo(() => {
    if (phase.name !== 'picking') return []
    if (phase.subview === 'presets') {
      return [
        ...presets.map((p, idx) => ({key: p.id, value: `preset:${idx}`, label: `${choiceGlyph(p)}${p.label}`})),
        {key: 'manual', value: 'manual', label: `≡ ${dict.presetManual(choices.length)}`},
      ]
    }
    return [
      ...choices.map((c, idx) => ({key: c.id, value: `choice:${idx}`, label: `${choiceGlyph(c)}${c.label}`})),
      {key: 'back', value: 'back', label: dict.backToPresets},
    ]
  }, [choices, dict, phase, presets])

  const galleryChoices = useMemo(
    () => (phase.name === 'gallery-picking' ? buildGalleryChoices(phase.route, dict) : []),
    [dict, phase],
  )

  const handlePick = (item: {value: string}) => {
    if (item.value === 'manual') {
      highlightRef.current = 0
      setPhase({name: 'picking', subview: 'formats'})
      return
    }
    if (item.value === 'back') {
      highlightRef.current = 0
      setPhase({name: 'picking', subview: 'presets'})
      return
    }
    if (item.value.startsWith('preset:')) {
      const choice = presets[Number(item.value.slice('preset:'.length))]
      if (choice) void runSingleDownload(url, choice, infoJsonRef.current)
      return
    }
    if (item.value.startsWith('choice:')) {
      const choice = choices[Number(item.value.slice('choice:'.length))]
      if (choice) void runSingleDownload(url, choice, infoJsonRef.current)
    }
  }

  let hints: Array<[string, string]> = []
  if (phase.name === 'input') {
    hints = [['Enter', dict.hints.go]]
    if (history.length > 0) hints.push(['↑', dict.hints.history])
    hints.push(['^q', `${dict.hints.queue}${queue.length > 0 ? `(${queue.length})` : ''}`])
    hints.push(['^n', dict.hints.network])
    hints.push(['^s', dict.hints.settings])
    hints.push(['^t', config.theme])
    hints.push(['^l', config.lang.toUpperCase()])
    hints.push(['^c', dict.hints.quit])
  } else if (
    phase.name === 'probing' ||
    phase.name === 'downloading' ||
    phase.name === 'gallery-downloading' ||
    phase.name === 'batch-downloading'
  ) {
    hints = [
      ['esc', dict.hints.cancel],
      ['^t', `${dict.hints.theme}:${config.theme}`],
      ['^c', dict.hints.quit],
    ]
  } else if (phase.name === 'picking' || phase.name === 'gallery-picking' || phase.name === 'playlist') {
    hints = [
      ['↑↓', dict.hints.choose],
      ['Enter', dict.hints.go],
      ['esc', dict.hints.back],
      ['^t', `${dict.hints.theme}:${config.theme}`],
      ['^c', dict.hints.quit],
    ]
  } else if (phase.name === 'queue') {
    hints = [
      ['Enter', dict.hints.start],
      ['p', presetShortLabel(config.queuePreset, dict)],
      ['a', '+url'],
      ['d', dict.hints.remove],
      ['x', dict.hints.clear],
      ['^n', dict.hints.network],
      ['esc', dict.hints.back],
      ['^c', dict.hints.quit],
    ]
  } else if (phase.name === 'network') {
    hints = [
      ['r', dict.hints.refresh],
      ['v', dict.hints.revealIp],
      ['s', dict.hints.settings],
      ['esc', dict.hints.back],
      ['^c', dict.hints.quit],
    ]
  } else if (phase.name === 'settings') {
    hints = [
      ['↑↓', dict.hints.choose],
      ['Enter', dict.hints.save],
      ['esc', dict.hints.back],
      ['^c', dict.hints.quit],
    ]
  } else if (phase.name === 'error') {
    hints = [
      ['Enter', dict.hints.retry],
      ['^n', dict.hints.network],
      ['^s', dict.hints.settings],
      ['^t', `${dict.hints.theme}:${config.theme}`],
      ['^c', dict.hints.quit],
    ]
  } else {
    hints = [
      ['Enter', dict.hints.go],
      ['^c', dict.hints.quit],
    ]
  }

  const activeTagline = theme.tagline ? theme.tagline[config.lang] : dict.tagline

  const clickTargets: ClickTarget[] = []
  if (phase.name === 'input') {
    clickTargets.push({match: `  ${dict.goButton}  `, padY: 1, action: () => handleUrlSubmit(urlInput)})
  }
  if (phase.name === 'picking') {
    for (const item of pickingItems) {
      clickTargets.push({match: item.label, action: () => handlePick(item)})
    }
  }
  if (phase.name === 'gallery-picking') {
    for (const item of galleryChoices) {
      clickTargets.push({
        match: `${galleryChoiceGlyph(item)}${item.label}`,
        action: () => void runGalleryDownload(url, phase.route, item),
      })
    }
  }
  if (phase.name === 'done' || phase.name === 'batch-done') {
    clickTargets.push({match: dict.doneLabel, padX: 4, padY: 1, action: resetToInput})
  }
  if (phase.name === 'queue' && !queueInputMode) {
    clickTargets.push({match: `Enter ${dict.queueStart}`, padX: 2, padY: 1, action: () => void startBatchDownload(queue)})
    clickTargets.push({match: 'a +url', padX: 2, padY: 1, action: () => setQueueInputMode(true)})
  }
  for (const [key, label] of hints) {
    let action: (() => void) | undefined
    if (key === '^c') action = () => exit()
    else if (key === '^t') action = cycleTheme
    else if (key === '^l') action = cycleLang
    else if (key === '^s') action = openSettings
    else if (key === '^n') action = openNetwork
    else if (key === '^q') action = openQueue
    else if (key === 'esc') {
      action =
        phase.name === 'probing' ||
        phase.name === 'downloading' ||
        phase.name === 'gallery-downloading' ||
        phase.name === 'batch-downloading'
          ? cancelRun
          : phase.name === 'picking' && phase.subview === 'formats'
            ? () => setPhase({name: 'picking', subview: 'presets'})
            : resetToInput
    } else if (key === 'Enter') {
      if (phase.name === 'input') action = () => handleUrlSubmit(urlInput)
      else if (phase.name === 'error' || phase.name === 'done' || phase.name === 'batch-done') action = resetToInput
      else if (phase.name === 'queue' && !queueInputMode && queue.length > 0)
        action = () => void startBatchDownload(queue)
      else if (phase.name === 'picking') {
        const picked = pickingItems[highlightRef.current]
        if (picked) action = () => handlePick(picked)
      } else if (phase.name === 'gallery-picking') {
        const picked = galleryChoices[highlightRef.current]
        if (picked) action = () => void runGalleryDownload(url, phase.route, picked)
      }
    }
    if (action) clickTargets.push({match: `${key} ${label}`, action})
  }

  useMouseClick(
    (x, y) => {
      const taglineRow = findFrameRow(activeTagline)
      if (taglineRow > 3 && y - 1 >= taglineRow - 4 && y - 1 <= taglineRow - 2) {
        const span = frameRowSpan(y - 1)
        if (span && x >= span[0] - 1 && x <= span[1] + 1) {
          if (
            phase.name === 'probing' ||
            phase.name === 'downloading' ||
            phase.name === 'gallery-downloading' ||
            phase.name === 'batch-downloading'
          ) {
            cancelRun()
          } else if (phase.name !== 'input') {
            resetToInput()
          }
          return
        }
      }
      clickTargetAt(x, y, clickTargets)?.action()
    },
    Boolean(process.stdin.isTTY),
  )

  const cookiesStatusText = (() => {
    if (resolvedCookies.source === 'browser' && resolvedCookies.browser) {
      return resolvedCookies.browser
    }
    if (resolvedCookies.warning === 'invalid') return dict.cookiesInvalid
    if (resolvedCookies.warning === 'missing') return dict.cookiesNotFound
    if (resolvedCookies.filePath) {
      return `${path.basename(resolvedCookies.filePath)}${resolvedCookies.source === 'auto' ? ' (auto)' : ''}`
    }
    return dict.cookiesNone
  })()

  const netBadge = compactNetBadge(netReport, netLoading, dict)
  const netBadgeColor =
    netBadge.colorKey === 'ok'
      ? theme.ok
      : netBadge.colorKey === 'warn'
        ? theme.warn
        : netBadge.colorKey === 'err'
          ? theme.err
          : theme.gray

  return (
    <FullScreen>
      <Logo />
      <Gap />
      <Text color={theme.primary}>{activeTagline}</Text>
      <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.sites}</Text>
      <Gap />

      {phase.name === 'input' && (
        <Box flexDirection="column" alignItems="center">
          <FramedInput title={dict.pasteTitle} width={boxWidth} button={dict.goButton}>
            <TextInput
              value={urlInput}
              onChange={setUrlInput}
              onSubmit={handleUrlSubmit}
              placeholder={dict.placeholder}
              width={boxWidth - 6}
              history={history}
              submitOnPaste={val => isProbablyUrl(val)}
              onTab={() => {
                if (!clipboardOffered) return
                if (clipboardUrls.length === 1) {
                  setUrlInput(clipboardUrls[0]!)
                } else if (clipboardUrls.length > 1) {
                  addUrlsToQueue(clipboardUrls)
                  setQueueInputMode(false)
                  setPhase({name: 'queue'})
                }
              }}
            />
          </FramedInput>
          <Gap />
          {phase.warning ? (
            <Text color={theme.warn}>{`${theme.icons.err} ${phase.warning}`}</Text>
          ) : clipboardOffered ? (
            <Text color={theme.accent ?? theme.primary}>
              {clipboardUrls.length > 1 ? dict.clipboardMulti(clipboardUrls.length) : dict.clipboardSingle}
            </Text>
          ) : clipboardAccepted ? (
            <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.clipboardAccepted}</Text>
          ) : (
            <Text>
              <Text color={theme.gray} dimColor={theme.dimSecondary}>
                {`${dict.folderBadge}: ${shortenPath(config.outDir, os.homedir(), 22)}  ·  ${dict.cookiesBadge}: ${cookiesStatusText}  ·  ${dict.netBadgeLabel}: `}
              </Text>
              <Text color={netBadgeColor}>{netBadge.text}</Text>
              {config.proxy ? (
                <Text color={theme.gray} dimColor={theme.dimSecondary}>{`  ·  ${dict.proxyBadge}: on`}</Text>
              ) : null}
            </Text>
          )}
          {updateInfo?.hasUpdate ? (
            <Text color={theme.accent ?? theme.primary}>{dict.updateAvailable(updateInfo.latestVersion)}</Text>
          ) : null}
        </Box>
      )}

      {phase.name === 'probing' && (
        <Box flexDirection="column" alignItems="center">
          <FramedInput title={platform ? platform.label : dict.pasteTitle} width={boxWidth} button={dict.goButton} buttonDim>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {truncate(url, boxWidth - 8)}
            </Text>
          </FramedInput>
        </Box>
      )}

      {phase.name === 'playlist' && (
        <Box flexDirection="column" alignItems="center">
          <Panel title={dict.playlistTitle} width={Math.min(contentWidth, 64)}>
            <Box marginBottom={1}>
              <Text color={theme.primary}>{dict.playlistPrompt(phase.entries.length)}</Text>
            </Box>
            <SelectInput
              isFocused={Boolean(process.stdin.isTTY)}
              indicatorComponent={ChoiceIndicator}
              itemComponent={ChoiceItem}
              items={[
                {key: 'expand', value: 'expand', label: `≡ ${dict.playlistExpand(phase.entries.length)}`},
                {key: 'single', value: 'single', label: `▸ ${dict.playlistSingle}`},
              ]}
              onSelect={item => {
                if (item.value === 'expand') {
                  setQueue(makeQueueEntries(phase.entries))
                  setQueueInputMode(false)
                  setPhase({name: 'queue'})
                } else {
                  void startProbe(phase.url, true)
                }
              }}
            />
          </Panel>
        </Box>
      )}

      {phase.name === 'gallery-picking' && (
        <Box width={contentWidth}>
          <Box flexDirection="column" flexGrow={1} flexBasis={0} paddingTop={1} paddingRight={3}>
            <Text bold color={theme.primary}>{`[${phase.route.platform.glyph}] ${phase.route.platform.label}`}</Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>{truncate(url, Math.max(18, contentWidth - 46))}</Text>
            <Gap />
            {wrapText(galleryHintFor(phase.route, dict), Math.max(16, contentWidth - 46)).map((line, idx) => (
              <Text key={idx} color={theme.gray} dimColor={theme.dimSecondary}>{line}</Text>
            ))}
            {resolvedCookies.filePath || resolvedCookies.browser ? (
              <Text color={theme.gray} dimColor={theme.dimSecondary}>
                {`${dict.cookiesBadge}: ${cookiesStatusText}`}
              </Text>
            ) : null}
          </Box>
          <Panel title={dict.galleryTitle} width={44}>
            <SelectInput
              isFocused={Boolean(process.stdin.isTTY)}
              indicatorComponent={ChoiceIndicator}
              itemComponent={ChoiceItem}
              items={galleryChoices.map(c => ({key: c.id, value: c.id, label: `${galleryChoiceGlyph(c)}${c.label}`}))}
              onSelect={item => {
                const picked = galleryChoices.find(c => c.id === item.value)
                if (picked) void runGalleryDownload(url, phase.route, picked)
              }}
              onHighlight={item => {
                const idx = galleryChoices.findIndex(c => c.id === item.value)
                if (idx >= 0) highlightRef.current = idx
              }}
            />
          </Panel>
        </Box>
      )}

      {phase.name === 'gallery-downloading' && (
        <Box flexDirection="column" alignItems="center">
          <Text color={theme.primary} bold>{`${platform ? `[${platform.glyph}] ${platform.label} · ` : ''}${phase.label}`}</Text>
          <Gap />
          <Text>
            <Text color={theme.accent ?? theme.primary}>
              <Spinner type="dots" />
            </Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {` ${phase.status ?? dict.galleryDownloading(phase.count)}`}
            </Text>
          </Text>
        </Box>
      )}

      {phase.name === 'picking' && platform && (
        <Box width={contentWidth}>
          <Box flexDirection="column" flexGrow={1} flexBasis={0} paddingTop={1} paddingRight={3}>
            {wrapText(info?.title ?? url, Math.max(12, contentWidth - 45)).map((line, idx) => (
              <Text key={idx} bold color={theme.primary}>
                {line}
              </Text>
            ))}
            <Gap />
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {`▸ ${platform.label}`}
              {info?.duration ? ` · ${formatDuration(info.duration)}` : ''}
              {info?.uploader ? ` · ${truncate(info.uploader, 22)}` : ''}
            </Text>
            {resolvedCookies.filePath || resolvedCookies.browser ? (
              <Text color={theme.gray} dimColor={theme.dimSecondary}>
                {`${dict.cookiesBadge}: ${cookiesStatusText}`}
              </Text>
            ) : null}
          </Box>
          <Panel title={phase.subview === 'presets' ? dict.downloadTitle : dict.formatsTitle} width={42}>
            <SelectInput
              key={phase.subview}
              isFocused={Boolean(process.stdin.isTTY)}
              indicatorComponent={ChoiceIndicator}
              itemComponent={ChoiceItem}
              items={pickingItems}
              onSelect={handlePick}
              onHighlight={item => {
                const idx = pickingItems.findIndex(i => i.value === item.value)
                if (idx >= 0) highlightRef.current = idx
              }}
            />
          </Panel>
        </Box>
      )}

      {phase.name === 'downloading' && (
        <Box flexDirection="column" alignItems="center">
          <Text color={theme.gray} dimColor={theme.dimSecondary}>
            {info?.title ? `${truncate(info.title, 44)} · ` : ''}
            {phase.choice.label}
          </Text>
          <Gap />
          {phase.processing ? (
            <>
              <ProgressBar percent={1} />
              <Gap />
              <Text>
                <Text color={theme.accent ?? theme.primary}>
                  <Spinner type="dots" />
                </Text>
                <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.processing}</Text>
              </Text>
            </>
          ) : phase.progress?.totalBytes ? (
            <>
              <ProgressBar percent={phase.progress.downloadedBytes / phase.progress.totalBytes} />
              <Gap />
              <Text color={theme.gray} dimColor={theme.dimSecondary}>{formatMeta(phase.progress, dict)}</Text>
            </>
          ) : phase.progress ? (
            <>
              <Text>
                <Text color={theme.accent ?? theme.primary}>
                  <Spinner type="dots" />
                </Text>
                <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.downloading}</Text>
              </Text>
              <Gap />
              <Text color={theme.gray} dimColor={theme.dimSecondary}>{indeterminateMeta(phase.progress, dict)}</Text>
            </>
          ) : (
            <>
              <ProgressBar percent={0} />
              <Gap />
              <Text>
                <Text color={theme.accent ?? theme.primary}>
                  <Spinner type="dots" />
                </Text>
                <Text color={theme.gray} dimColor={theme.dimSecondary}>
                  {phase.refreshing ? dict.refreshing : dict.startingDownload}
                </Text>
              </Text>
            </>
          )}
        </Box>
      )}

      {phase.name === 'queue' && (
        <QueuePanel
          items={queue}
          preset={config.queuePreset}
          dict={dict}
          width={contentWidth}
          onAddUrls={addUrlsToQueue}
          onRemoveAt={idx => setQueue(prev => prev.filter((_, i) => i !== idx))}
          onClear={() => setQueue([])}
          onCyclePreset={cycleQueuePreset}
          onStart={() => void startBatchDownload(queue)}
          onBack={resetToInput}
          inputMode={queueInputMode}
          setInputMode={setQueueInputMode}
        />
      )}

      {phase.name === 'batch-downloading' && (
        <Box flexDirection="column" alignItems="center">
          <Text color={theme.primary} bold>
            {`${dict.queueProgress(phase.currentIndex + 1, phase.total)}  ·  ${presetShortLabel(phase.preset, dict)}`}
          </Text>
          <ProgressBar
            percent={
              (phase.currentIndex + (phase.progress?.totalBytes ? phase.progress.downloadedBytes / phase.progress.totalBytes : 0)) /
              phase.total
            }
            width={34}
          />
          <Gap />
          <Text color={theme.gray} dimColor={theme.dimSecondary}>
            {`[${phase.platformLabel}] ${truncate(phase.title, 48)}`}
          </Text>
          <Gap />
          {phase.processing ? (
            <Text>
              <Text color={theme.accent ?? theme.primary}>
                <Spinner type="dots" />
              </Text>
              <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.processing}</Text>
            </Text>
          ) : phase.progress?.totalBytes ? (
            <>
              <ProgressBar percent={phase.progress.downloadedBytes / phase.progress.totalBytes} width={34} />
              <Text color={theme.gray} dimColor={theme.dimSecondary}>{formatMeta(phase.progress, dict)}</Text>
            </>
          ) : (
            <Text>
              <Text color={theme.accent ?? theme.primary}>
                <Spinner type="dots" />
              </Text>
              <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.startingDownload}</Text>
            </Text>
          )}
          <Gap />
          <Text color={theme.gray} dimColor={theme.dimSecondary}>
            {`${theme.icons.ok} ${phase.okCount}   ${theme.icons.err} ${phase.errCount}`}
          </Text>
        </Box>
      )}

      {phase.name === 'batch-done' && (
        <Box flexDirection="column" alignItems="center" width={Math.min(contentWidth, 72)}>
          <Text bold color={phase.failed.length > 0 ? theme.warn : theme.ok}>
            {dict.batchDoneHeading(phase.saved.length, phase.total)}
          </Text>
          {phase.saved.slice(0, 5).map((file, idx) => (
            <Text key={idx} color={theme.gray} dimColor={theme.dimSecondary}>
              {`${theme.icons.ok} ${shortenPath(file, os.homedir(), 62)}`}
            </Text>
          ))}
          {phase.saved.length > 5 ? (
            <Text color={theme.gray} dimColor={theme.dimSecondary}>{`... +${phase.saved.length - 5}`}</Text>
          ) : null}
          {phase.failed.length > 0 ? (
            <Box flexDirection="column" alignItems="center" marginTop={1}>
              <Text color={theme.err}>{dict.batchFailedHeading(phase.failed.length)}</Text>
              {wrapText(phase.failed[0]!.error, 64).map((line, i) => (
                <Text key={i} color={theme.gray} dimColor={theme.dimSecondary}>{line}</Text>
              ))}
            </Box>
          ) : null}
          <Gap />
          <Box
            borderStyle={theme.borderStyle}
            borderColor={theme.borderColor ?? theme.gray}
            borderDimColor={theme.dimSecondary}
            borderBackgroundColor={theme.background}
            paddingX={3}
          >
            <Text bold color={theme.primary}>{dict.doneLabel}</Text>
          </Box>
        </Box>
      )}

      {phase.name === 'done' && (
        <Box flexDirection="column" alignItems="center">
          <Text>
            <Text bold color={theme.ok}>
              {phase.count && phase.count > 1 ? dict.galleryDoneHeading(phase.count) : dict.doneHeading}
            </Text>
            <Text color={theme.primary}>{dict.doneFileIn}</Text>
          </Text>
          <Text color={theme.gray} dimColor={theme.dimSecondary}>
            {shortenPath(phase.filepath, os.homedir(), 62)}
          </Text>
          <Gap />
          <Box
            borderStyle={theme.borderStyle}
            borderColor={theme.borderColor ?? theme.gray}
            borderDimColor={theme.dimSecondary}
            borderBackgroundColor={theme.background}
            paddingX={3}
          >
            <Text bold color={theme.primary}>{dict.doneLabel}</Text>
          </Box>
        </Box>
      )}

      {phase.name === 'error' && (
        <Box flexDirection="column" alignItems="center" width={Math.max(20, Math.min(columns - 6, 72))}>
          {wrapText(`${theme.icons.err} ${phase.message}`, Math.max(20, Math.min(columns - 8, 68))).map((line, idx) => (
            <Text
              key={idx}
              bold={idx === 0}
              color={idx === 0 ? theme.err : theme.gray}
              dimColor={idx > 0 && theme.dimSecondary}
            >
              {line}
            </Text>
          ))}
        </Box>
      )}

      {phase.name === 'settings' && (
        <SettingsPanel
          config={config}
          autoCookieFile={autoCookieFile}
          appDir={appDir}
          dict={dict}
          width={contentWidth}
          onUpdate={updateConfig}
          onOpenNetwork={openNetwork}
          onClose={() => setPhase({name: 'input'})}
        />
      )}

      {phase.name === 'network' && (
        <NetworkPanel
          report={netReport}
          loading={netLoading}
          config={config}
          dict={dict}
          width={contentWidth}
          onRefresh={refreshNetwork}
          onOpenSettings={() => setPhase({name: 'settings'})}
          onBack={() =>
            setPhase(
              phase.returnTo === 'settings'
                ? {name: 'settings'}
                : phase.returnTo === 'queue'
                  ? {name: 'queue'}
                  : {name: 'input'},
            )
          }
        />
      )}

      {hints.length > 0 ? (
        <>
          <Gap lines={2} />
          <Shortcuts
            items={hints}
            leading={
              phase.name === 'probing' ? (
                <Text>
                  <Text color={theme.accent ?? theme.primary}>
                    <Spinner type="dots" />
                  </Text>
                  <Text color={theme.gray} dimColor={theme.dimSecondary}>{` ${phase.status}`}</Text>
                </Text>
              ) : undefined
            }
          />
          {phase.name === 'input' ? (
            <Text color={theme.gray} dimColor={theme.dimSecondary}>{dict.repoFooter}</Text>
          ) : null}
        </>
      ) : null}
    </FullScreen>
  )
}
