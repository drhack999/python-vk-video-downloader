<div align="center">

# VK Video Downloader v2.0 (`dw`)

**Современный терминальный загрузчик видео для VK, YouTube, Rutube и 1800+ сайтов.**  
Вставил ссылку. Выбрал пресет «В дорогу» или нужный формат. Готово.

[![Release](https://img.shields.io/badge/release-v2.0.0-0ea5e9?style=flat-square)](https://github.com/drhack999/python-vk-video-downloader/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Ink](https://img.shields.io/badge/TUI-Ink%20%2B%20React%2019-f4f4f5?style=flat-square)](https://github.com/vadimdemedes/ink)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-52525b?style=flat-square)](#установка)

![Главный экран VK Video Downloader v2.0](docs/screenshots/home.png)

</div>

---

## Зачем v2.0

Старый консольный скрипт `dw.py` вырос в полноценное TUI-приложение на TypeScript + Ink (React для терминала), построенное на базе открытой архитектуры [pablostanley/yoinks](https://github.com/pablostanley/yoinks) (MIT License) и движка [yt-dlp](https://github.com/yt-dlp/yt-dlp).

- Полноценная поддержка **VK / VK Video** (включая приватные видео через `vk_cookies.txt` или cookies напрямую из браузера).
- Режим **«В дорогу»**: компактный `720p MP4 (H.264 + AAC)`, который воспроизводится на любом телефоне без огромного веса.
- **Пакетная загрузка и очередь**: вставляйте сразу несколько ссылок или целый плейлист и качайте за один проход с общим прогрессом.
- **Автоподхват буфера обмена** (`Tab`), история последних ссылок (`↑`/`↓`) и кликабельный интерфейс мышью.
- **Автоматическая работа без настройки окружения**: Windows-релиз содержит готовый `dw.exe` и встроенный `ffmpeg.exe`, а `yt-dlp` подгружается автоматически при первом запуске.
- **Темы и язык**: `auto` / `light` / `dark` (`Ctrl+T`) и переключение `RU / EN` (`Ctrl+L`).
- **Опциональный прокси** (HTTP/SOCKS5) для локальных клиентов вроде Xray/VLESS.

---

## Скриншоты

### Выбор пресета и ручной режим форматов
![Экран выбора пресета](docs/screenshots/presets.png)

### Очередь загрузки в дорогу
![Экран очереди и прогресса](docs/screenshots/queue.png)

### Светлая тема
![Светлая тема терминала](docs/screenshots/light.png)

---

## Установка

### Вариант 1: Готовый релиз для Windows (без Python, Node.js и PATH)

1. Скачайте архив `vk-video-downloader-v2.0.0-win-x64.zip` (или отдельный `vk-video-downloader-v2.0.0-win-x64.exe`) со страницы [GitHub Releases](https://github.com/drhack999/python-vk-video-downloader/releases/tag/v2.0.0).
2. Распакуйте в любую папку.
3. Запустите `start.bat` (или `dw.exe` в Windows Terminal).

В портативном архиве уже лежит `bin/ffmpeg.exe`. Утилита `yt-dlp.exe` скачается автоматически при первом запуске в `%USERPROFILE%\.vk-video-downloader\bin`.

### Вариант 2: Из исходников (Node.js 20+)

```bash
git clone https://github.com/drhack999/python-vk-video-downloader.git
cd python-vk-video-downloader
npm install
npm run build
npm link
```

После `npm link` программа доступна глобально командами `dw` и `vkdw`.

---

## Использование

```bash
dw                                       # интерактивный TUI
dw https://vkvideo.ru/video-123_456      # сразу к выбору пресета или формата
dw --preset road https://youtu.be/...    # 720p H.264 MP4 в дорогу без меню
dw --preset audio https://vk.com/...     # только аудио (MP3)
dw url1 url2 url3                        # открыть очередь пакетной загрузки
dw --playlist https://...                # разобрать плейлист в очередь
```

### Основные флаги CLI

| Флаг | Описание |
| --- | --- |
| `-o, --output <dir>` | Папка сохранения (по умолчанию системная `~/Downloads`) |
| `--cookies <path>` | Путь к Netscape-файлу `cookies.txt` |
| `--cookies-from-browser <name>` | `firefox`, `chrome`, `edge`, `yandex`, `brave`, `opera`, `safari` |
| `--proxy <url>` | HTTP/SOCKS5 прокси (например, `http://127.0.0.1:10808`) |
| `--preset <road\|best\|audio>` | Быстрый запуск без меню выбора |
| `--playlist` | Раскрыть ссылку на плейлист в очередь |
| `--theme <auto\|light\|dark>` | Тема интерфейса на текущий запуск |
| `--lang <ru\|en>` | Язык интерфейса на текущий запуск |
| `-h, --help` | Справка |
| `-v, --version` | Версия |

### Горячие клавиши в TUI

- `Enter` - подтвердить ссылку / запустить загрузку
- `Tab` - подставить ссылку (или несколько ссылок) из буфера обмена
- `↑ / ↓` - история последних ссылок или навигация по меню
- `Ctrl+Q` - открыть очередь загрузки
- `Ctrl+S` - настройки (папка, cookies, браузер, прокси, тема, язык)
- `Ctrl+T` - переключить тему (`auto` / `light` / `dark`)
- `Ctrl+L` - переключить язык (`RU` / `EN`)
- `Esc` - назад / отменить текущую загрузку
- `Ctrl+C` - выход

Настройки и история сохраняются локально в `~/.config/vk-video-downloader/`. Мышь также поддерживается: можно кликать по кнопке, пресетам, форматам, подсказкам в футере и логотипу (возврат домой).

---

## Cookies для приватных видео VK

Есть два удобных способа:

### 1. Из браузера (быстрее всего)
1. Нажмите `Ctrl+S` в приложении.
2. Переключите режим cookies на `браузер` и выберите `firefox`, `chrome`, `edge`, `yandex` или другой браузер.
3. Примечание: Chromium-браузеры (Chrome/Edge) на Windows блокируют файл базы cookies, пока открыты. Если видите ошибку доступа - закройте браузер, выберите Firefox или используйте файл `vk_cookies.txt`.

### 2. Файл `vk_cookies.txt`
1. Войдите в VK в браузере (удобнее всего в Firefox).
2. Экспортируйте cookies в формате **Netscape** через расширение `cookies.txt`.
3. Сохраните файл как `vk_cookies.txt` рядом с `dw.exe` (или в рабочей папке проекта) - программа найдёт его автоматически.
4. Либо укажите путь к любому `.txt` файлу в настройках (`Ctrl+S`) или через `--cookies <path>`.

> Никогда не публикуйте `vk_cookies.txt` в GitHub или публичных чатах. В этом репозитории `vk_cookies.txt`, `*cookies*.txt` и `.env` добавлены в `.gitignore`.

---

## Разработка и сборка

```bash
npm run typecheck    # проверка типов TypeScript
npm test             # запуск модульных тестов
npm run build        # сборка dist/cli.js (tsup)
npm run build:sea    # сборка standalone Windows .exe и портативного zip в release/
```

Сборка standalone `.exe` использует встроенный в Node.js 26 механизм Single Executable Applications (`--build-sea`).

---

## Благодарности

- [Pablo Stanley](https://github.com/pablostanley) за отличный дизайн и архитектуру [yoinks](https://github.com/pablostanley/yoinks) (MIT License).
- Команде [yt-dlp](https://github.com/yt-dlp/yt-dlp) за поддержку VK и 1800+ видеохостингов.
- [Ink](https://github.com/vadimdemedes/ink) и сообществу Open Source.

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE) с сохранением авторства `Pablo Stanley (yoinks)` и `drhack999`.

Инструмент предназначен для личного архивирования контента. Соблюдайте правила платформ и авторские права.
