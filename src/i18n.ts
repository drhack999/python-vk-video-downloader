import type {ThemeMode} from './theme.js'
import {RELEASES_SHORT, REPO_SHORT} from './lib/version.js'

export const LANGS = ['ru', 'en'] as const
export type Lang = (typeof LANGS)[number]

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value)
}

export function nextLang(lang: Lang): Lang {
  return lang === 'ru' ? 'en' : 'ru'
}

export type Strings = {
  tagline: string
  sites: string
  pasteTitle: string
  placeholder: string
  goButton: string
  doneLabel: string
  clipboardSingle: string
  clipboardMulti: (count: number) => string
  clipboardAccepted: string
  invalidUrl: string
  warmingUp: string
  fetchingInfo: string
  fetchingPlaylist: string
  fetchingYtDlp: string
  fetchingGalleryDl: string
  galleryFallbackTikTok: string
  galleryDownloading: (count: number) => string
  galleryDoneHeading: (count: number) => string
  downloadTitle: string
  formatsTitle: string
  galleryTitle: string
  galleryAllPhotos: string
  galleryMixedMedia: string
  galleryAudioOnly: string
  galleryVideoOnly: string
  galleryHintPinterest: string
  galleryHintInstagram: string
  galleryHintTikTok: string
  galleryHintVkAlbum: string
  presetRoad: string
  presetRoadSub: string
  presetBest: string
  presetAudio: string
  presetManual: (count: number) => string
  backToPresets: string
  bestAvailable: string
  audioOnly: string
  startingDownload: string
  processing: string
  refreshing: string
  downloading: string
  partLabel: (part: number, total: number) => string
  leftSuffix: string
  doneHeading: string
  doneFileIn: string
  batchDoneHeading: (ok: number, total: number) => string
  batchFailedHeading: (failed: number) => string
  playlistTitle: string
  playlistPrompt: (count: number) => string
  playlistExpand: (count: number) => string
  playlistSingle: string
  queueTitle: (count: number) => string
  queueEmpty: string
  queueAddPlaceholder: string
  queueAddBtn: string
  queueStart: string
  queuePresetLabel: string
  queueClear: string
  queueProgress: (current: number, total: number) => string
  queuePending: string
  queueActive: string
  queueDone: string
  queueError: string
  settingsTitle: string
  settingOutDir: string
  settingCookies: string
  settingCookiesFile: string
  settingBrowser: string
  settingProxy: string
  settingBypassRu: string
  settingNetwork: string
  settingUpdateEngines: string
  settingIconStyle: string
  iconStyleTitle: string
  iconLabels: Record<'cyber-minimal' | 'obsidian-3d' | 'pixel-cyan', string>
  shortcutCreateBtn: string
  shortcutCreated: (p: string) => string
  shortcutFailed: (err: string) => string
  settingTheme: string
  settingLang: string
  settingBack: string
  themeTitle: string
  themes: Record<ThemeMode, string>
  onLabel: string
  offLabel: string
  enginesUpdating: string
  cookiesAuto: (file?: string) => string
  cookiesFile: (file?: string) => string
  cookiesBrowser: (browser: string) => string
  cookiesNone: string
  cookiesHintFile: string
  cookiesNotFound: string
  cookiesInvalid: string
  cookiesBrowserPick: string
  cookiesFilePick: string
  cookiesFileCustom: string
  cookiesFilePlaceholder: string
  outDirTitle: string
  outDirPlaceholder: string
  outDirQuickDownloads: string
  outDirQuickVideos: string
  outDirQuickCwd: string
  outDirInvalid: string
  proxyTitle: string
  proxyPlaceholder: string
  proxyHint: string
  proxyOff: string
  savedBadge: string
  folderBadge: string
  cookiesBadge: string
  proxyBadge: string
  netBadgeLabel: string
  netChecking: string
  netTitle: string
  netGlobalLabel: string
  netRuLabel: string
  netReachLabel: string
  netProxyLabel: string
  netBypassLabel: string
  netMaskOn: string
  netMaskOff: string
  netVerdictSplitOk: string
  netVerdictSplitOkTip: string
  netVerdictNotSplit: string
  netVerdictNotSplitTip: string
  netVerdictDirectRu: (country: string) => string
  netVerdictDirectRuTip: string
  netVerdictRestrictedOther: (country: string) => string
  netVerdictRestrictedOtherTip: string
  netVerdictGlobalOnly: string
  netVerdictGlobalOnlyTip: string
  netVerdictUnavailable: string
  netVerdictUnavailableTip: string
  netBadgeSplitOk: (g: string, r: string) => string
  netBadgeNotSplit: (g: string) => string
  netBadgeDirectRu: (c: string) => string
  netBadgeGlobalOnly: (g: string) => string
  netBadgeOffline: string
  updateAvailable: (version: string) => string
  repoFooter: string
  hints: {
    go: string
    quit: string
    history: string
    queue: string
    network: string
    settings: string
    choose: string
    back: string
    cancel: string
    retry: string
    theme: string
    lang: string
    paste: string
    remove: string
    start: string
    clear: string
    edit: string
    save: string
    refresh: string
    revealIp: string
  }
  errors: {
    instagramAuth: string
    vkAuth: string
    browserLocked: string
    badCookiesFile: string
    drmProtected: string
    geoBlocked: string
    geoOrNetwork: string
    outdatedExtractor: string
    photoOnlyNoVideo: string
    rateLimited: string
    unsupportedUrl: string
    ffmpegMissing: string
    playlistEmpty: string
    downloadCancelled: string
    genericPrefix: string
  }
}

const ru: Strings = {
  tagline: 'JS DW · видео, фото и карусели с vk, youtube, pinterest, ig, tiktok',
  sites: 'vk video · rutube · ok.ru · dzen · youtube · pinterest · instagram · tiktok · +1800 сайтов',
  pasteTitle: 'Вставьте ссылку (или несколько через пробел)',
  placeholder: 'https://vkvideo.ru/... · https://youtu.be/... · https://pin.it/...',
  goButton: 'скачать',
  doneLabel: '↵ скачать ещё',
  clipboardSingle: 'ссылка в буфере обмена - Tab вставить',
  clipboardMulti: n => `${n} ссылок в буфере обмена - Tab в очередь`,
  clipboardAccepted: 'из буфера обмена - Enter продолжить',
  invalidUrl: 'не похоже на ссылку - вставьте полный URL с http:// или https://',
  warmingUp: 'подготовка...',
  fetchingInfo: 'получаю информацию о медиа...',
  fetchingPlaylist: 'разбираю плейлист...',
  fetchingYtDlp: 'первый запуск: скачиваю yt-dlp...',
  fetchingGalleryDl: 'первый запуск: скачиваю gallery-dl...',
  galleryFallbackTikTok: 'gallery-dl не справился - пробую прямой парсер TikTok...',
  galleryDownloading: n => `сохранено файлов: ${n}`,
  galleryDoneHeading: n => `✓ готово (${n} файлов): `,
  downloadTitle: 'Скачать',
  formatsTitle: 'Выбор формата',
  galleryTitle: 'Фото / карусель',
  galleryAllPhotos: 'Все фото (оригинал)',
  galleryMixedMedia: 'Видео + Фото (вся карусель)',
  galleryAudioOnly: 'Только звук (MP3)',
  galleryVideoOnly: 'Видео (максимум качества)',
  galleryHintPinterest: 'Pinterest: оригинальное качество пина или доски (gallery-dl / yt-dlp).',
  galleryHintInstagram: 'Instagram: все слайды по порядку в подпапку. Для приватных постов нужны cookies (^s).',
  galleryHintTikTok: 'TikTok слайдшоу: все фото без водяного знака + звук (gallery-dl / встроенный парсер).',
  galleryHintVkAlbum: 'VK фотоальбом: все снимки сохраняются в отдельную подпапку.',
  presetRoad: 'В дорогу · 720p MP4',
  presetRoadSub: 'H.264 + AAC',
  presetBest: 'Максимум качества · MP4',
  presetAudio: 'Только аудио · MP3',
  presetManual: n => `Ручной выбор формата (${n})`,
  backToPresets: '<- Назад к пресетам',
  bestAvailable: 'лучшее доступное · mp4',
  audioOnly: 'только аудио · mp3',
  startingDownload: ' запуск загрузки...',
  processing: ' сборка / конвертация...',
  refreshing: ' ссылка устарела - запрашиваю заново...',
  downloading: ' загрузка...',
  partLabel: (part, total) => (total > 1 ? `часть ${part}/${total}  ` : ''),
  leftSuffix: 'ост.',
  doneHeading: '✓ готово! ',
  doneFileIn: 'сохранено:',
  batchDoneHeading: (ok, total) => `✓ очередь завершена: ${ok}/${total}`,
  batchFailedHeading: n => `✗ ошибок: ${n}`,
  playlistTitle: 'Плейлист',
  playlistPrompt: n => `Найдено видео в плейлисте: ${n}. Как скачать?`,
  playlistExpand: n => `Добавить все ${n} видео в очередь`,
  playlistSingle: 'Только одно видео по ссылке',
  queueTitle: n => `Очередь (${n})`,
  queueEmpty: 'Очередь пуста. Вставьте ссылки ниже (через пробел).',
  queueAddPlaceholder: 'https://vkvideo.ru/... https://youtu.be/...',
  queueAddBtn: 'добавить',
  queueStart: 'скачать всё',
  queuePresetLabel: 'Пресет:',
  queueClear: 'очистить',
  queueProgress: (current, total) => `очередь ${current}/${total}`,
  queuePending: 'ждёт',
  queueActive: 'качается',
  queueDone: 'готово',
  queueError: 'ошибка',
  settingsTitle: 'Настройки',
  settingOutDir: 'Папка сохранения',
  settingCookies: 'Режим cookies',
  settingCookiesFile: 'Файл cookies',
  settingBrowser: 'Браузер для cookies',
  settingProxy: 'Прокси (HTTP/SOCKS5)',
  settingBypassRu: 'RU-сайты всегда напрямую',
  settingNetwork: 'Сеть, IP и Split-Tunneling (^n)',
  settingUpdateEngines: 'Обновить движки (yt-dlp / gallery-dl)',
  settingIconStyle: 'Иконка ярлыка и стиль',
  iconStyleTitle: 'Иконка ярлыка и стиль',
  iconLabels: {
    'cyber-minimal': 'Cyber Minimal (графит + cyan)',
    'obsidian-3d': '3D Obsidian (холодный обсидиан)',
    'pixel-cyan': 'Pixel Cyan (чёрный + неон)',
  },
  shortcutCreateBtn: 'Создать / обновить ярлык на Рабочем столе',
  shortcutCreated: p => `ярлык обновлён: ${p}`,
  shortcutFailed: err => `ошибка ярлыка: ${err}`,
  settingTheme: 'Тема',
  settingLang: 'Язык',
  settingBack: '<- Назад',
  themeTitle: 'Выбор оформления',
  themes: {
    auto: 'Авто (терминал)',
    light: 'Светлая',
    dark: 'Тёмная',
    cyber: 'Cyber Minimal',
    obsidian: '3D Obsidian',
    'pixel-cyan': 'Pixel Cyan',
    genshin: 'Genshin Impact',
    cyberpunk: 'Cyberpunk 2077',
    rdr: 'Red Dead Redemption',
  },
  onLabel: 'ВКЛ',
  offLabel: 'ВЫКЛ',
  enginesUpdating: 'обновляю yt-dlp и gallery-dl...',
  cookiesAuto: file => (file ? `авто (${file})` : 'авто (не найден)'),
  cookiesFile: file => (file ? `файл (${file})` : 'файл (не выбран)'),
  cookiesBrowser: browser => `браузер (${browser})`,
  cookiesNone: 'выключены',
  cookiesHintFile: 'Положите vk_cookies.txt рядом с программой или выберите файл в настройках.',
  cookiesNotFound: 'файл cookies не найден',
  cookiesInvalid: 'похоже, это не Netscape cookies.txt (экспортируйте через расширение cookies.txt)',
  cookiesBrowserPick: 'Выберите браузер (должен быть закрыт для Chrome/Edge)',
  cookiesFilePick: 'Выберите файл cookies или введите путь вручную',
  cookiesFileCustom: 'Ввести путь к .txt файлу...',
  cookiesFilePlaceholder: 'C:\\path\\to\\vk_cookies.txt',
  outDirTitle: 'Папка для скачивания',
  outDirPlaceholder: 'C:\\Users\\...\\Downloads',
  outDirQuickDownloads: 'Загрузки (~/Downloads)',
  outDirQuickVideos: 'Видео (~/Videos)',
  outDirQuickCwd: 'Текущая папка',
  outDirInvalid: 'не удалось создать или открыть папку',
  proxyTitle: 'Прокси (необязательно)',
  proxyPlaceholder: 'http://127.0.0.1:10808 или socks5://127.0.0.1:10808',
  proxyHint: 'Пусто = прямое подключение. RU-домены идут напрямую при включённом обходе.',
  proxyOff: 'выключен',
  savedBadge: 'настройки сохранены',
  folderBadge: 'папка',
  cookiesBadge: 'cookies',
  proxyBadge: 'прокси',
  netBadgeLabel: 'сеть',
  netChecking: 'проверка...',
  netTitle: 'Сеть, IP и Split-Tunneling',
  netGlobalLabel: 'Глобальный IP (YT/IG/TT/Pin)',
  netRuLabel: 'Российский IP (VK/Rutube)',
  netReachLabel: 'Доступность',
  netProxyLabel: 'Прокси в JS DW',
  netBypassLabel: 'Обход прокси для RU',
  netMaskOn: 'IP скрыты (v - показать)',
  netMaskOff: 'IP открыты (v - скрыть)',
  netVerdictSplitOk: 'Маршрутизация (Split-Tunneling) работает отлично',
  netVerdictSplitOkTip: 'YouTube/IG идут через VPN, VK/Rutube идут напрямую.',
  netVerdictNotSplit: 'Маршрутизация не разделена',
  netVerdictNotSplitTip: 'VK/Rutube тоже идут через VPN (возможны замедление или капча). Добавьте .ru в Direct.',
  netVerdictDirectRu: c => `Глобальный IP: ${c} - прямое подключение (без VPN)`,
  netVerdictDirectRuTip: 'RU-сайты ок. YouTube / Instagram / TikTok / Pinterest могут быть недоступны - включите VPN или прокси (^s).',
  netVerdictRestrictedOther: c => `Глобальный IP: ${c} - регион с ограничениями`,
  netVerdictRestrictedOtherTip: 'YouTube / Instagram / TikTok / Pinterest могут быть недоступны - включите VPN или прокси (^s).',
  netVerdictGlobalOnly: 'Глобальный контур ок, RU-сервис не ответил',
  netVerdictGlobalOnlyTip: 'YouTube/IG доступны. Проверьте прямой доступ к .ru или нажмите r для повтора.',
  netVerdictUnavailable: 'Не удалось определить IP (таймаут или нет сети)',
  netVerdictUnavailableTip: 'Проверьте интернет, VPN-клиент или настройки прокси в ^s.',
  netBadgeSplitOk: (g, r) => `${g}/${r} split ok`,
  netBadgeNotSplit: g => `${g} (без split)`,
  netBadgeDirectRu: c => `${c} (нужен VPN)`,
  netBadgeGlobalOnly: g => `${g}`,
  netBadgeOffline: 'офлайн',
  updateAvailable: v => `доступна версия v${v} · ${RELEASES_SHORT}`,
  repoFooter: REPO_SHORT,
  hints: {
    go: 'старт',
    quit: 'выход',
    history: 'история',
    queue: 'очередь',
    network: 'сеть/ip',
    settings: 'настройки',
    choose: 'выбор',
    back: 'назад',
    cancel: 'отмена',
    retry: 'повторить',
    theme: 'тема',
    lang: 'lang',
    paste: 'вставить',
    remove: 'удалить',
    start: 'скачать всё',
    clear: 'очистить',
    edit: 'изменить',
    save: 'сохранить',
    refresh: 'обновить',
    revealIp: 'показать IP',
  },
  errors: {
    instagramAuth:
      'Instagram требует вход: выберите браузер или файл cookies в Ctrl+S (лучше доп. аккаунт).',
    vkAuth:
      'Нет доступа или протухли cookies. Обновите vk_cookies.txt рядом с программой или включите cookies из браузера (^s). Для приватных постов IG/Boosty cookies обязательны.',
    browserLocked:
      'Не удалось прочитать базу cookies браузера. Полностью закройте Chrome/Edge, выберите Firefox или экспортируйте cookies.txt.',
    badCookiesFile:
      'Файл cookies не в формате Netscape. Экспортируйте его через расширение cookies.txt (например, в Firefox).',
    drmProtected:
      'Видео защищено DRM. Платные кинотеатры (Кинопоиск, IVI, Okko, Kion, Wink) не поддерживаются.',
    geoBlocked:
      'Доступ ограничен по региону (HTTP 451 / Geo). Проверьте IP и маршрутизацию (^n) или укажите прокси в настройках (^s).',
    geoOrNetwork:
      'Ошибка сети или таймаут. Проверьте соединение, VPN-клиент (^n) или локальный прокси в настройках (^s).',
    outdatedExtractor:
      'Похоже, движок устарел или площадка сменила разметку (частая ситуация для ok.ru, smotrim.ru, 1tv.ru, dzen.ru). Нажмите «Обновить движки» в настройках (^s).',
    photoOnlyNoVideo:
      'По ссылке нет видео (это фото-пост или слайдшоу). Используйте режим фото/карусели через gallery-dl.',
    rateLimited:
      'Платформа ограничила частоту запросов (HTTP 429). Подождите минуту или передайте cookies в настройках (^s).',
    unsupportedUrl:
      'Эта ссылка не поддерживается встроенными экстракторами (например, у Pikabu нет нативного экстрактора).',
    ffmpegMissing:
      'Не найден ffmpeg для склейки потоков или конвертации в MP3. Проверьте bin/ffmpeg.exe или выберите готовый MP4.',
    playlistEmpty: 'Не удалось получить список элементов из плейлиста. Если он приватный, проверьте cookies (^s).',
    downloadCancelled: 'Загрузка отменена.',
    genericPrefix: 'Ошибка: ',
  },
}

const en: Strings = {
  tagline: 'JS DW · video, photos & carousels from vk, youtube, pinterest, ig, tiktok',
  sites: 'vk video · rutube · ok.ru · dzen · youtube · pinterest · instagram · tiktok · +1800 sites',
  pasteTitle: 'Paste a link (or multiple separated by spaces)',
  placeholder: 'https://vkvideo.ru/... · https://youtu.be/... · https://pin.it/...',
  goButton: 'grab',
  doneLabel: '↵ grab another',
  clipboardSingle: 'link in clipboard - Tab to paste',
  clipboardMulti: n => `${n} links in clipboard - Tab to queue`,
  clipboardAccepted: 'from clipboard - Enter to continue',
  invalidUrl: 'does not look like a link - paste a full http:// or https:// url',
  warmingUp: 'warming up...',
  fetchingInfo: 'fetching media info...',
  fetchingPlaylist: 'reading playlist...',
  fetchingYtDlp: 'first run: downloading yt-dlp...',
  fetchingGalleryDl: 'first run: downloading gallery-dl...',
  galleryFallbackTikTok: 'gallery-dl failed - trying built-in TikTok parser...',
  galleryDownloading: n => `saved files: ${n}`,
  galleryDoneHeading: n => `✓ done (${n} files): `,
  downloadTitle: 'Download',
  formatsTitle: 'Pick format',
  galleryTitle: 'Photo / carousel',
  galleryAllPhotos: 'All photos (original)',
  galleryMixedMedia: 'Video + Photos (full carousel)',
  galleryAudioOnly: 'Audio only (MP3)',
  galleryVideoOnly: 'Video (best quality)',
  galleryHintPinterest: 'Pinterest: original pin or board media (gallery-dl / yt-dlp).',
  galleryHintInstagram: 'Instagram: saves all slides in order to a subfolder. Private posts need cookies (^s).',
  galleryHintTikTok: 'TikTok slideshow: watermark-free photos + audio (gallery-dl / built-in parser).',
  galleryHintVkAlbum: 'VK album: downloads all photos into a dedicated subfolder.',
  presetRoad: 'For the road · 720p MP4',
  presetRoadSub: 'H.264 + AAC',
  presetBest: 'Best quality · MP4',
  presetAudio: 'Audio only · MP3',
  presetManual: n => `Choose format manually (${n})`,
  backToPresets: '<- Back to presets',
  bestAvailable: 'best available · mp4',
  audioOnly: 'audio only · mp3',
  startingDownload: ' starting download...',
  processing: ' merging / converting...',
  refreshing: ' link expired - refreshing...',
  downloading: ' downloading...',
  partLabel: (part, total) => (total > 1 ? `part ${part}/${total}  ` : ''),
  leftSuffix: 'left',
  doneHeading: '✓ done! ',
  doneFileIn: 'saved:',
  batchDoneHeading: (ok, total) => `✓ queue complete: ${ok}/${total}`,
  batchFailedHeading: n => `✗ failed: ${n}`,
  playlistTitle: 'Playlist',
  playlistPrompt: n => `Found ${n} items in playlist. How should we download?`,
  playlistExpand: n => `Add all ${n} items to queue`,
  playlistSingle: 'Download only this single link',
  queueTitle: n => `Queue (${n})`,
  queueEmpty: 'Queue is empty. Paste links below (space-separated).',
  queueAddPlaceholder: 'https://vkvideo.ru/... https://youtu.be/...',
  queueAddBtn: 'add',
  queueStart: 'download all',
  queuePresetLabel: 'Preset:',
  queueClear: 'clear',
  queueProgress: (current, total) => `queue ${current}/${total}`,
  queuePending: 'queued',
  queueActive: 'active',
  queueDone: 'done',
  queueError: 'error',
  settingsTitle: 'Settings',
  settingOutDir: 'Output folder',
  settingCookies: 'Cookies mode',
  settingCookiesFile: 'Cookies file',
  settingBrowser: 'Cookies browser',
  settingProxy: 'Proxy (HTTP/SOCKS5)',
  settingBypassRu: 'Bypass proxy for RU sites',
  settingNetwork: 'Network, IP & Split-Tunneling (^n)',
  settingUpdateEngines: 'Update engines (yt-dlp / gallery-dl)',
  settingIconStyle: 'Shortcut icon & style',
  iconStyleTitle: 'Shortcut icon & style',
  iconLabels: {
    'cyber-minimal': 'Cyber Minimal (graphite + cyan)',
    'obsidian-3d': '3D Obsidian (cool obsidian)',
    'pixel-cyan': 'Pixel Cyan (black + neon)',
  },
  shortcutCreateBtn: 'Create / update Desktop shortcut',
  shortcutCreated: p => `shortcut updated: ${p}`,
  shortcutFailed: err => `shortcut error: ${err}`,
  settingTheme: 'Theme',
  settingLang: 'Language',
  settingBack: '<- Back',
  themeTitle: 'Choose theme',
  themes: {
    auto: 'Auto (terminal)',
    light: 'Light',
    dark: 'Dark',
    cyber: 'Cyber Minimal',
    obsidian: '3D Obsidian',
    'pixel-cyan': 'Pixel Cyan',
    genshin: 'Genshin Impact',
    cyberpunk: 'Cyberpunk 2077',
    rdr: 'Red Dead Redemption',
  },
  onLabel: 'ON',
  offLabel: 'OFF',
  enginesUpdating: 'updating yt-dlp and gallery-dl...',
  cookiesAuto: file => (file ? `auto (${file})` : 'auto (not found)'),
  cookiesFile: file => (file ? `file (${file})` : 'file (not set)'),
  cookiesBrowser: browser => `browser (${browser})`,
  cookiesNone: 'off',
  cookiesHintFile: 'Place vk_cookies.txt next to the app or pick a file in settings.',
  cookiesNotFound: 'cookies file not found',
  cookiesInvalid: 'does not look like a Netscape cookies.txt file',
  cookiesBrowserPick: 'Select browser (close Chrome/Edge before reading cookies)',
  cookiesFilePick: 'Select a cookies file or enter a path manually',
  cookiesFileCustom: 'Enter path to .txt file...',
  cookiesFilePlaceholder: 'C:\\path\\to\\vk_cookies.txt',
  outDirTitle: 'Download folder',
  outDirPlaceholder: 'C:\\Users\\...\\Downloads',
  outDirQuickDownloads: 'Downloads (~/Downloads)',
  outDirQuickVideos: 'Videos (~/Videos)',
  outDirQuickCwd: 'Current folder',
  outDirInvalid: 'could not create or open folder',
  proxyTitle: 'Proxy (optional)',
  proxyPlaceholder: 'http://127.0.0.1:10808 or socks5://127.0.0.1:10808',
  proxyHint: 'Leave empty for direct connection. RU domains bypass proxy when enabled.',
  proxyOff: 'off',
  savedBadge: 'settings saved',
  folderBadge: 'folder',
  cookiesBadge: 'cookies',
  proxyBadge: 'proxy',
  netBadgeLabel: 'net',
  netChecking: 'checking...',
  netTitle: 'Network, IP & Split-Tunneling',
  netGlobalLabel: 'Global IP (YT/IG/TT/Pin)',
  netRuLabel: 'Russian IP (VK/Rutube)',
  netReachLabel: 'Reachability',
  netProxyLabel: 'App proxy',
  netBypassLabel: 'RU direct bypass',
  netMaskOn: 'IPs masked (v - reveal)',
  netMaskOff: 'IPs visible (v - mask)',
  netVerdictSplitOk: 'Split-Tunneling is working properly',
  netVerdictSplitOkTip: 'YouTube/IG go through VPN, VK/Rutube go direct.',
  netVerdictNotSplit: 'Traffic is not split',
  netVerdictNotSplitTip: 'VK/Rutube also exit via VPN (possible slowdowns or captcha). Add .ru domains to Direct.',
  netVerdictDirectRu: c => `Global IP: ${c} - direct connection (no VPN)`,
  netVerdictDirectRuTip: 'RU sites ok. YouTube / Instagram / TikTok / Pinterest may be blocked - enable VPN or proxy (^s).',
  netVerdictRestrictedOther: c => `Global IP: ${c} - restricted region`,
  netVerdictRestrictedOtherTip: 'YouTube / Instagram / TikTok / Pinterest may be blocked - enable VPN or proxy (^s).',
  netVerdictGlobalOnly: 'Global OK, RU endpoint did not respond',
  netVerdictGlobalOnlyTip: 'YouTube/IG are reachable. Check direct access to .ru sites or press r to retry.',
  netVerdictUnavailable: 'Could not detect IP (timeout or offline)',
  netVerdictUnavailableTip: 'Check your connection, VPN client, or proxy settings in ^s.',
  netBadgeSplitOk: (g, r) => `${g}/${r} split ok`,
  netBadgeNotSplit: g => `${g} (no split)`,
  netBadgeDirectRu: c => `${c} (need VPN)`,
  netBadgeGlobalOnly: g => `${g}`,
  netBadgeOffline: 'offline',
  updateAvailable: v => `update available: v${v} · ${RELEASES_SHORT}`,
  repoFooter: REPO_SHORT,
  hints: {
    go: 'go',
    quit: 'quit',
    history: 'history',
    queue: 'queue',
    network: 'net/ip',
    settings: 'settings',
    choose: 'choose',
    back: 'back',
    cancel: 'cancel',
    retry: 'retry',
    theme: 'theme',
    lang: 'lang',
    paste: 'paste',
    remove: 'remove',
    start: 'start all',
    clear: 'clear',
    edit: 'edit',
    save: 'save',
    refresh: 'refresh',
    revealIp: 'reveal IP',
  },
  errors: {
    instagramAuth:
      'Instagram requires login: pick a browser or cookies file in Ctrl+S (burner account recommended).',
    vkAuth:
      'Access denied or cookies expired. Refresh vk_cookies.txt next to the app or enable browser cookies (^s). Private IG/Boosty posts require cookies.',
    browserLocked:
      'Could not read browser cookies database. Fully close Chrome/Edge, try Firefox, or export cookies.txt.',
    badCookiesFile:
      'Cookies file is not in Netscape format. Export it using a cookies.txt browser extension.',
    drmProtected:
      'Content is DRM-protected. Streaming services (Kinopoisk, IVI, Okko, Kion, Wink) are not supported.',
    geoBlocked:
      'Regional restriction (HTTP 451 / Geo). Check your IP & routing (^n) or configure a proxy in settings (^s).',
    geoOrNetwork:
      'Network error or timeout. Check connection, VPN client (^n), or local proxy in settings (^s).',
    outdatedExtractor:
      'Engine may be outdated or site layout changed (common on ok.ru, smotrim.ru, 1tv.ru, dzen.ru). Run "Update engines" in settings (^s).',
    photoOnlyNoVideo:
      'No video found at this link (photo post or slideshow). Use gallery-dl photo/carousel mode.',
    rateLimited:
      'Rate limited by platform (HTTP 429). Wait a minute or pass cookies in settings (^s).',
    unsupportedUrl:
      'URL is not supported by built-in extractors (note: Pikabu has no native yt-dlp extractor).',
    ffmpegMissing:
      'ffmpeg is missing for stream merging or MP3 conversion. Check bin/ffmpeg.exe or pick a single-file MP4.',
    playlistEmpty: 'Could not extract playlist items. If it is private, check cookies (^s).',
    downloadCancelled: 'Download cancelled.',
    genericPrefix: 'Error: ',
  },
}

const DICTS: Record<Lang, Strings> = {ru, en}

export function t(lang: Lang): Strings {
  return DICTS[lang]
}
