import type {ThemeMode} from './theme.js'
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
  downloadTitle: string
  formatsTitle: string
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
  settingBrowser: string
  settingProxy: string
  settingTheme: string
  themeTitle: string
  themes: Record<ThemeMode, string>
  settingLang: string
  settingBack: string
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
  hints: {
    go: string
    quit: string
    history: string
    queue: string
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
  }
  errors: {
    vkAuth: string
    browserLocked: string
    badCookiesFile: string
    geoOrNetwork: string
    ffmpegMissing: string
    playlistEmpty: string
    downloadCancelled: string
    genericPrefix: string
  }
}

const ru: Strings = {
  tagline: 'vk, youtube и 1800+ сайтов. вставил. скачал. в дорогу.',
  sites: 'vk video · youtube · pinterest · rutube · x · instagram · tiktok · +1800 сайтов',
  pasteTitle: 'Вставьте ссылку (или несколько через пробел)',
  placeholder: 'https://vkvideo.ru/... · https://youtu.be/... · https://pin.it/...',  goButton: 'скачать',
  doneLabel: '↵ скачать ещё',
  clipboardSingle: 'ссылка в буфере обмена - ⇥ вставить',
  clipboardMulti: n => `${n} ссылок в буфере обмена - ⇥ в очередь`,
  clipboardAccepted: 'из буфера обмена - ↵ продолжить',
  invalidUrl: 'не похоже на ссылку - вставьте полный URL с http:// или https://',
  warmingUp: 'подготовка...',
  fetchingInfo: 'получаю информацию о видео...',
  fetchingPlaylist: 'разбираю плейлист...',
  fetchingYtDlp: 'первый запуск: скачиваю yt-dlp...',
  downloadTitle: 'Скачать',
  formatsTitle: 'Выбор формата',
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
  doneFileIn: 'файл сохранён:',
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
  settingBrowser: 'Браузер для cookies',
  settingProxy: 'Прокси (HTTP/SOCKS5)',
  settingTheme: 'Тема',
  themeTitle: 'Выбор оформления',
  themes: {
  auto: 'Авто (терминал)',
  light: 'Светлая',
  dark: 'Тёмная',
  genshin: '✦ Genshin Impact',
  cyberpunk: 'Cyberpunk 2077',
  rdr: '★ Red Dead Redemption',
  },
  settingLang: 'Язык',
  settingBack: '<- Назад',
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
  proxyHint: 'Оставьте пустым для прямого соединения. Подходит для локального Xray/VLESS.',
  proxyOff: 'выключен',
  savedBadge: 'настройки сохранены',
  folderBadge: 'папка',
  cookiesBadge: 'cookies',
  proxyBadge: 'прокси',
  hints: {
    go: 'старт',
    quit: 'выход',
    history: 'история',
    queue: 'очередь',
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
  },
  errors: {
    vkAuth:
      'Нет доступа к видео (нужна авторизация или протухли cookies). Обновите vk_cookies.txt рядом с программой или включите cookies из браузера в настройках (^s).',
    browserLocked:
      'Не удалось прочитать базу cookies браузера. Полностью закройте браузер (Chrome/Edge блокируют файл), либо выберите Firefox, либо экспортируйте vk_cookies.txt.',
    badCookiesFile:
      'Файл cookies не в формате Netscape. Экспортируйте его через расширение cookies.txt (например, в Firefox) в vk_cookies.txt.',
    geoOrNetwork:
      'Ошибка сети или ограничение доступа по региону. Проверьте интернет или укажите локальный прокси в настройках (^s).',
    ffmpegMissing:
      'Не найден ffmpeg для склейки потоков или конвертации в MP3. Проверьте установку ffmpeg или используйте готовый MP4-формат.',
    playlistEmpty: 'Не удалось получить список видео из плейлиста. Если он приватный, проверьте cookies (^s).',
    downloadCancelled: 'Загрузка отменена.',
    genericPrefix: 'Ошибка: ',
  },
}

const en: Strings = {
  tagline: 'vk, youtube & 1800+ sites. paste. grab. go.',
  sites: 'vk video · youtube · pinterest · rutube · x · instagram · tiktok · +1800 more',
  pasteTitle: 'Paste a link (or multiple separated by spaces)',
  placeholder: 'https://vkvideo.ru/... · https://youtu.be/... · https://pin.it/...',
  goButton: 'grab',
  doneLabel: '↵ grab another',
  clipboardSingle: 'link in clipboard - ⇥ to paste',
  clipboardMulti: n => `${n} links in clipboard - ⇥ to queue`,
  clipboardAccepted: 'from clipboard - ↵ to continue',
  invalidUrl: 'does not look like a link - paste a full http:// or https:// url',
  warmingUp: 'warming up...',
  fetchingInfo: 'fetching video info...',
  fetchingPlaylist: 'reading playlist...',
  fetchingYtDlp: 'first run: downloading yt-dlp...',
  downloadTitle: 'Download',
  formatsTitle: 'Pick format',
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
  doneFileIn: 'saved to:',
  batchDoneHeading: (ok, total) => `✓ queue complete: ${ok}/${total}`,
  batchFailedHeading: n => `✗ failed: ${n}`,
  playlistTitle: 'Playlist',
  playlistPrompt: n => `Found ${n} videos in playlist. How should we download?`,
  playlistExpand: n => `Add all ${n} videos to queue`,
  playlistSingle: 'Download only this single video',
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
  settingBrowser: 'Cookies browser',
  settingProxy: 'Proxy (HTTP/SOCKS5)',
  settingTheme: 'Theme',
  themeTitle: 'Choose theme',
  themes: {
  auto: 'Auto (terminal)',
  light: 'Light',
  dark: 'Dark',
  genshin: '✦ Genshin Impact',
  cyberpunk: 'Cyberpunk 2077',
  rdr: '★ Red Dead Redemption',
  },
  settingLang: 'Language',
  settingBack: '<- Back',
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
  proxyHint: 'Leave empty for direct connection. Useful for local Xray/VLESS.',
  proxyOff: 'off',
  savedBadge: 'settings saved',
  folderBadge: 'folder',
  cookiesBadge: 'cookies',
  proxyBadge: 'proxy',
  hints: {
    go: 'go',
    quit: 'quit',
    history: 'history',
    queue: 'queue',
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
  },
  errors: {
    vkAuth:
      'Access denied (login required or cookies expired). Refresh vk_cookies.txt next to the app or switch to browser cookies in settings (^s).',
    browserLocked:
      'Could not read browser cookies database. Fully close Chrome/Edge, try Firefox, or export vk_cookies.txt instead.',
    badCookiesFile:
      'Cookies file is not in Netscape format. Export it using a cookies.txt browser extension.',
    geoOrNetwork:
      'Network error or regional block. Check connection or configure a local proxy in settings (^s).',
    ffmpegMissing:
      'ffmpeg is missing for stream merging or MP3 conversion. Install ffmpeg or pick a single-file MP4 format.',
    playlistEmpty: 'Could not extract playlist items. If it is private, check cookies (^s).',
    downloadCancelled: 'Download cancelled.',
    genericPrefix: 'Error: ',
  },
}

const DICTS: Record<Lang, Strings> = {ru, en}

export function t(lang: Lang): Strings {
  return DICTS[lang]
}
