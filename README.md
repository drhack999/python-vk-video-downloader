<div align="center">

<img src="assets/icons/cyber-minimal.png" alt="JS DW icon" width="112" height="112" />

# JS DW v3.0

**Терминальный загрузчик видео, фото и каруселей для VK Video, YouTube, Rutube, Pinterest, Instagram, TikTok и 1800+ сайтов.**  
Вставил ссылку. Проверил маршрут VPN. Забрал видео или всю карусель в оригинале.

[![Release](https://img.shields.io/badge/release-v3.0.2-0ea5e9?style=flat-square)](https://github.com/drhack999/js-dw/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Ink](https://img.shields.io/badge/TUI-Ink%20%2B%20React%2019-f4f4f5?style=flat-square)](https://github.com/vadimdemedes/ink)
[![Engines](https://img.shields.io/badge/engines-yt--dlp%20%2B%20gallery--dl-f59e0b?style=flat-square)](#движки-и-связка-yt-dlp--gallery-dl)

![Главный экран JS DW v3.0](docs/screenshots/home.png)

</div>

---

## Что нового в JS DW v3.0

- **Ребрендинг в `JS DW`** (`jsdw`, `js-dw` и алиас `dw` для обратной совместимости) с новым пиксельным логотипом, адресом `github.com/drhack999/js-dw` в `--help`, `--version` и подвале TUI, а также тихой фоновой проверкой обновлений (таймаут 3 сек, кэш 12 ч, без торможения старта).
- **Проверка IP, страны и Split-Tunneling (`Ctrl+N`)**: два независимых контура (Global VPN и прямой RU) с проверкой доступности YouTube / Instagram / TikTok, предупреждением для `RU`, `IR`, `CN` и маскированием IP (`185.22.*.*`) для безопасных скриншотов.
- **Умный обход прокси для RU-доменов (`Ctrl+S`)**: при включённом локальном прокси (например, `http://127.0.0.1:10808`) российские сайты автоматически идут напрямую на полной скорости, а YouTube, Instagram, TikTok, Pinterest и X идут через прокси.
- **Фото, карусели и слайдшоу (`gallery-dl` + `yt-dlp`)**: умный роутер по URL для Instagram (`/p/`, `/reel/`, `/stories/`), TikTok (`/photo/` + встроенный JSON-парсер в качестве фоллбэка), Pinterest (`pin.it`, `pinterest.*`, пины и доски) и фотоальбомов VK.
- **Темы оформления от Антона и 3 стиля под иконки**: помимо `auto`, `light` и `dark` доступны `cyber`, `obsidian`, `pixel-cyan` (под иконки `Cyber Minimal`, `3D Obsidian`, `Pixel Cyan` с переключателем и созданием ярлыка на Рабочем столе в `Ctrl+S`), а также скины Антона **Genshin Impact**, **Cyberpunk 2077** и **Red Dead Redemption** (`Ctrl+T` или выбор в `Ctrl+S`).
- **Живой прогресс в панели задач Windows (`OSC 9;4` + `ITaskbarList3`)**: в Windows Terminal используется `OSC 9;4`, а при запуске через `conhost.exe` (`start.bat` / ярлык из `Ctrl+S`) работает Win32-индикатор `ITaskbarList3` + `WM_SETICON`, чтобы на панели задач Windows 11 отображалась именно иконка `JS DW` (строго только в TTY, с автоочисткой при выходе).
- **Instagram без cookies + русская раскладка**: автоматический публичный GraphQL-фоллбэк (`PolarisLoggedOut`) для постов и каруселей, очистка трекинг-параметров (`?img_index=...&stkn=...`) и полная поддержка горячих клавиш на раскладке `ЙЦУКЕН`.
- **Обновление движков в один клик**: пункт «Обновить движки (`yt-dlp` / `gallery-dl`)» прямо в настройках (`Ctrl+S`).

---

## Скриншоты

### Проверка сети, IP и Split-Tunneling (`Ctrl+N`)
![Экран сети и маршрутизации](docs/screenshots/network.png)

### Фото-посты и смешанные карусели (`gallery-dl` + `yt-dlp`)
![Экран выбора для фото и карусели](docs/screenshots/gallery.png)

### Выбор пресета и ручной режим форматов
![Экран выбора пресета](docs/screenshots/presets.png)

### Пакетная очередь (видео + фото + RU и Global)
![Экран очереди и прогресса](docs/screenshots/queue.png)

### Иконки (`Cyber Minimal`, `3D Obsidian`, `Pixel Cyan`)
![Иконки JS DW](docs/final_icons.png)

### Светлая тема и тематические скины
![Светлая тема](docs/screenshots/light.png)
![Тема Cyberpunk 2077](docs/screenshots/cyberpunk.png)
![Тема Genshin Impact](docs/screenshots/genshin.png)

---

## JS DW для Android (APK + YouTube ReVanced)

Мобильная версия `JS DW` на **Kotlin + Jetpack Compose + Chaquopy (`Python 3.14`) + `yt-dlp` + `gallery-dl` + нативный `MediaMuxer`** (~46.4 MB, `arm64-v8a`, без тяжёлого `ffmpeg`):

- **Шторка поверх любого приложения** («Поделиться» -> `Скачать в JS DW`) и прямая привязка к кнопке **«Скачать» в YouTube ReVanced** (`com.jeslava.jsdw`).
- **Автоматическая вырезка рекламы (SponsorBlock)** по ключевым кадрам прямо на телефоне.
- **Выбор русской озвучки / дубляжа** на мультиязычных видео YouTube (MrBeast и др.).
- **Instagram `PolarisLoggedOut` без cookies**, TikTok `/photo/`, Pinterest, VK/Rutube/OK.ru/Dzen, диагностика IP (`Global` vs `RU`), локальные cookies без облачного бэкапа и 3 сменные иконки (`Cyber Minimal`, `3D Obsidian`, `Pixel Cyan`).

- **Подробный гайд, все скриншоты и пошаговая настройка ReVanced:** [docs/ANDROID.md](docs/ANDROID.md)
- **Официальное скачивание ReVanced:** [revanced.app](https://revanced.app/) / [ReVanced Manager (GitHub)](https://github.com/ReVanced/revanced-manager/releases/latest)

<table>
  <tr>
    <td align="center"><img src="docs/android/home.png" alt="Главная Android" width="180" /><br /><sub>Главная</sub></td>
    <td align="center"><img src="docs/android/share_mrbeast.png" alt="Шторка YouTube" width="180" /><br /><sub>24 озвучки и SponsorBlock</sub></td>
    <td align="center"><img src="docs/android/queue_sb.png" alt="Очередь Android" width="180" /><br /><sub>SponsorBlock -73s</sub></td>
    <td align="center"><img src="docs/android/settings.png" alt="Настройки Android" width="180" /><br /><sub>ReVanced и темы</sub></td>
  </tr>
</table>

---

## Поддерживаемые площадки

| Площадка | Видео | Фото / карусель | Движок | Прямой RU-обход | Примечание |
| --- | --- | --- | --- | --- | --- |
| **VK / VK Video** (`vk.com`, `vkvideo.ru`, `vk.ru`) | Да | Альбомы | `yt-dlp` / `gallery-dl` | Да | Для приватных видео и альбомов нужны cookies |
| **Rutube** (`rutube.ru`) | Да | Нет | `yt-dlp` | Да | Видео, shorts, плейлисты и каналы |
| **OK.ru** (`ok.ru`, `odnoklassniki.ru`) | Да | Нет | `yt-dlp` | Да | При сбоях разметки обновите движки в `Ctrl+S` |
| **Дзен** (`dzen.ru`) | Да | Нет | `yt-dlp` | Да | Длинные видео (на shorts возможны изменения API) |
| **Видео Mail.ru** (`my.mail.ru`) | Да | Нет | `yt-dlp` | Да | Нативный экстрактор |
| **Первый канал** (`1tv.ru`) | Да | Нет | `yt-dlp` | Да | Доступно с RU IP |
| **Смотрим** (`smotrim.ru`) | Да | Нет | `yt-dlp` | Да | Доступно с RU IP, возможны изменения разметки |
| **НТВ** (`ntv.ru`) | Да | Нет | `yt-dlp` | Да | Доступно с RU IP |
| **Boosty** (`boosty.to`) | Да | Нет | `yt-dlp` | По настройке прокси | Для платных постов нужны cookies |
| **Pikabu** (`pikabu.ru`) | Частично | Нет | `yt-dlp` (generic) | Да | Нативного экстрактора нет, работают встроенные плееры |
| **Yandex** (`yandex.ru`, `ya.ru`) | Да | Нет | `yt-dlp` | Да | Видео, Диск и Музыка |
| **YouTube / Shorts / Music** | Да | Нет | `yt-dlp` | Нет (прокси/VPN) | Лучшее качество, MP3, плейлисты |
| **Pinterest** (`pinterest.*`, `pin.it`) | Да | Пины и доски | `gallery-dl` / `yt-dlp` | Нет (прокси/VPN) | Оригинальное качество, работа Антона |
| **Instagram** (`/p/`, `/reel/`, `/stories/`) | Да | Да (все слайды) | `yt-dlp` / `gallery-dl` | Нет (прокси/VPN) | Смешанные карусели `01.jpg`, `02.mp4`, нужны cookies |
| **TikTok** (`/video/`, `/photo/`) | Да | Слайдшоу + звук | `yt-dlp` / `gallery-dl` + JSON | Нет (прокси/VPN) | Без водяного знака, встроенный фоллбэк-парсер |
| **X / Twitter** (`x.com`, `twitter.com`) | Да | Нет | `yt-dlp` | Нет (прокси/VPN) | Видео и клипы |
| **Reddit** (`reddit.com`, `v.redd.it`) | Да | Галереи | `yt-dlp` / `gallery-dl` | Нет (прокси/VPN) | Видео с аудио и фотогалереи |
| **Coub / Twitch / SoundCloud / Vimeo** | Да | Нет | `yt-dlp` | Нет (прокси/VPN) | Плюс ещё 1800+ сайтов из базы `yt-dlp` |

> **Ограничение DRM:** площадки с защитой DRM (**Кинопоиск, IVI, Okko, Kion, Wink**) намеренно не поддерживаются.

---

## Проверка IP, страны и Split-Tunneling (`Ctrl+N`)

При запуске `JS DW` в фоне (не блокируя интерфейс) проверяет два контура:

1. **Глобальный контур (YouTube, Instagram, TikTok, Pinterest):** опрашивает `ipwho.is` (фоллбэки: `free.freeipapi.com/api/v1/json`, `ipinfo.io/json`, `cloudflare.com/cdn-cgi/trace`, `api.country.is`) и проверяет доступность `youtube.com/generate_204`, `instagram.com`, `tiktok.com`. Если страна относится к `RU`, `IR` или `CN`, программа предупреждает, что зарубежные площадки могут быть недоступны.
2. **Российский контур (VK, Rutube, OK.ru):** опрашивает прямой `.ru`-эндпоинт `api.ipgeo.ru` (фоллбэк: `ipv4-internet.yandex.net/api/v0/ip` с проверкой против loopback/bogon IP) и определяет, какую страну видят российские сайты.

Возможные вердикты:
- **Split-Tunneling работает отлично:** Global IP не в `RU/IR/CN`, а RU IP определяется как `RU` (разные адреса).
- **Маршрутизация не разделена:** VK/Rutube тоже идут через VPN (добавьте `.ru`-домены в Direct или включите прокси-обход в `Ctrl+S`).
- **Прямое подключение (без VPN):** RU-сайты доступны напрямую, для YouTube / IG / TikTok / Pinterest включите VPN или укажите локальный прокси в `Ctrl+S`.

По умолчанию IP-адреса **маскируются** (`185.22.*.*`, `95.174.*.*`), чтобы можно было безопасно делать скриншоты. Нажмите `v` на экране `Ctrl+N`, чтобы временно показать полные адреса.

### Обход прокси внутри JS DW

В настройках (`Ctrl+S`) по умолчанию включён тумблер **«RU-сайты всегда напрямую»**. Если указан прокси (например, `http://127.0.0.1:10808`), то для `vk.com`, `vkvideo.ru`, `vk.ru`, `rutube.ru`, `ok.ru`, `dzen.ru`, `my.mail.ru`, `1tv.ru`, `smotrim.ru`, `ntv.ru`, `pikabu.ru`, `ya.ru` и `yandex.*` программа передаёт `--proxy ""` и очищает переменные окружения `HTTP_PROXY`/`HTTPS_PROXY`, пуская трафик напрямую.

---

## Установка

### Вариант 1: Готовый релиз для Windows (без Node.js и PATH)

1. Скачайте **`js-dw-v3.0.2-win-x64.zip`** (портативный комплект с `js-dw.exe`, `start.bat`, `bin/ffmpeg.exe`, `bin/gallery-dl.exe` и `icons/`) или отдельный **`js-dw-v3.0.2-win-x64.exe`** со страницы [GitHub Releases](https://github.com/drhack999/js-dw/releases/tag/v3.0.2).
2. Распакуйте в любую папку и запустите `start.bat` (или `js-dw.exe` в Windows Terminal).

При первом обращении к видео `yt-dlp.exe` автоматически загрузится в `%USERPROFILE%\.js-dw\bin`.

### Вариант 2: Из исходников (Node.js 20+)

```bash
git clone https://github.com/drhack999/js-dw.git
cd js-dw
npm install
npm run build
npm link
```

После `npm link` доступны команды `jsdw`, `js-dw` и `dw`.

---

## Использование

```bash
jsdw                                      # интерактивный TUI
jsdw https://vkvideo.ru/video-123_456     # выбор пресета или формата
jsdw https://pin.it/abc123                # пин или доска Pinterest
jsdw https://www.instagram.com/p/Cdemo/   # фото или смешанная карусель
jsdw https://www.tiktok.com/@u/photo/777  # слайдшоу TikTok + звук
jsdw --preset road https://youtu.be/...   # 720p H.264 MP4 в дорогу
jsdw --preset audio https://vk.com/...    # только аудио (MP3)
jsdw url1 url2 url3                       # пакетная очередь
jsdw --playlist https://...               # раскрыть плейлист в очередь
```

### Флаги CLI

| Флаг | Описание |
| --- | --- |
| `-o, --output <dir>` | Папка сохранения (по умолчанию `~/Downloads`) |
| `--cookies <path>` | Путь к Netscape-файлу `cookies.txt` |
| `--cookies-from-browser <name>` | `firefox`, `chrome`, `edge`, `yandex`, `brave`, `opera`, `safari` |
| `--proxy <url>` | HTTP/SOCKS5 прокси (например, `http://127.0.0.1:10808`) |
| `--no-ru-bypass` | Пускать RU-домены через указанный прокси |
| `--preset <road\|best\|audio>` | Быстрый запуск без меню выбора |
| `--playlist` | Раскрыть плейлист в очередь |
| `--theme <mode>` | `auto`, `light`, `dark`, `cyber`, `obsidian`, `pixel-cyan`, `genshin`, `cyberpunk`, `rdr` |
| `--lang <ru\|en>` | Язык интерфейса |
| `-h, --help` | Справка и ссылка на репозиторий |
| `-v, --version` | Версия и адрес `github.com/drhack999/js-dw` |

### Горячие клавиши в TUI

- `Enter` - подтвердить ссылку или запустить загрузку
- `Tab` - подставить ссылку (или несколько ссылок) из буфера обмена
- `↑ / ↓` - история последних ссылок или навигация
- `Ctrl+N` - экран «Сеть, IP и Split-Tunneling» (`r` обновить, `v` показать/скрыть IP, `s` настройки)
- `Ctrl+Q` - пакетная очередь
- `Ctrl+S` - настройки (папка, cookies, браузер, прокси, обход RU, обновление движков, тема, язык)
- `Ctrl+T` - переключить тему (`auto` / `light` / `dark` / `cyber` / `obsidian` / `pixel-cyan` / `genshin` / `cyberpunk` / `rdr`)
- `Ctrl+L` - переключить язык (`RU` / `EN`)
- Все горячие клавиши (`r`/`к`, `v`/`м`, `a`/`ф`, `d`/`в`, `p`/`з`, `x`/`ч`, `Ctrl+...`) работают и на русской раскладке `ЙЦУКЕН`!
- `Esc` - назад / отмена загрузки
- `Ctrl+C` - выход

Настройки, история и кэш проверки обновлений хранятся в `~/.config/js-dw/` (поддерживается чтение старого конфига из `~/.config/vk-video-downloader/`).

---

## Движки и связка `yt-dlp` + `gallery-dl`

- **`yt-dlp`** отвечает за видео, Shorts, аудио/MP3, плейлисты и 1800+ видеохостингов.
- **`gallery-dl`** (`gdl-org/builds`) отвечает за фото-посты, смешанные карусели, Instagram Stories, Pinterest-пины/доски, TikTok `/photo/` и фотоальбомы VK. Все слайды сохраняются по порядку (`01.jpg`, `02.mp4`, ...) в аккуратную подпапку.
- **Встроенный TikTok `/photo/` фоллбэк**: если `gallery-dl` не справился из-за изменений разметки, программа извлекает массив `imagePost.images` и `music.playUrl` напрямую из JSON страницы (`__UNIVERSAL_DATA_FOR_REHYDRATION__`).

---

## Cookies для VK, Instagram, Boosty и Pinterest

1. **Из браузера (проще всего):** откройте `Ctrl+S` -> «Режим cookies» -> `браузер`, выберите `firefox` (рекомендуется), `chrome`, `edge`, `yandex` и т.д. На Windows Chrome/Edge блокируют файл cookies, пока браузер открыт.
2. **Файл `vk_cookies.txt`:** экспортируйте cookies в формате **Netscape** через расширение `cookies.txt` и положите рядом с `js-dw.exe` (или выберите любой `.txt` файл в `Ctrl+S`).

> Никогда не публикуйте `vk_cookies.txt` или любые `*cookies*.txt` в GitHub и публичные чаты. Все эти маски добавлены в `.gitignore`.

---

## Разработка и сборка

```bash
npm run typecheck    # проверка типов TypeScript
npm test             # запуск модульных тестов
npm run build        # сборка dist/cli.js (tsup)
npm run build:sea    # сборка js-dw-v3.0.2-win-x64.exe и .zip в release/
```

---

## Участники и благодарности

- [Pablo Stanley](https://github.com/pablostanley) за архитектуру и дизайн [yoinks](https://github.com/pablostanley/yoinks) (MIT License).
- **Антон ([mamals5755-sketch](https://github.com/mamals5755-sketch))** за поддержку Pinterest и тематические скины (`Genshin Impact`, `Cyberpunk 2077`, `Red Dead Redemption`, PR #1).
- **drhack999** за `JS DW`, поддержку VK и RU-площадок, модуль Split-Tunneling / IP-диагностики, интеграцию `gallery-dl`, TikTok-фоллбэк и Windows-релизы.
- Командам [yt-dlp](https://github.com/yt-dlp/yt-dlp), [gallery-dl](https://github.com/mikf/gallery-dl) ([gdl-org/builds](https://github.com/gdl-org/builds)), [FFmpeg](https://ffmpeg.org) и [Ink](https://github.com/vadimdemedes/ink).

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE) с сохранением авторства `Pablo Stanley (yoinks)`, `drhack999` и `Anton (mamals5755-sketch)`.

Инструмент предназначен для личного архивирования контента. Соблюдайте правила платформ и авторские права.
