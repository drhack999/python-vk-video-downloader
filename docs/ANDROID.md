# JS DW для Android

Мобильная версия загрузчика **JS DW** (Kotlin + Jetpack Compose + Chaquopy `Python 3.14` + `yt-dlp` + `gallery-dl` + нативный `MediaMuxer`).

- **Размер APK:** около 46.4 MB (`arm64-v8a`, без встроенного `ffmpeg`).
- **Совместимость:** Android 8.0+ (проверено на Redmi Note 12, HyperOS 2, Android 15; все нативные `.so` выровнены на 16 KB).
- **Возможности:** видео/M4A с YouTube, VK Video, Rutube, OK.ru, Dzen и др., фото и карусели с Instagram (включая анонимный `PolarisLoggedOut` без cookies), TikTok `/photo/` и Pinterest, диагностика IP (`Global` vs `RU` split-tunneling), обход прокси для RU-доменов, безопасные cookies без облачного бэкапа, обновление `yt-dlp`/`gallery-dl` прямо внутри приложения, 3 переключаемые иконки и темы (`Cyber Minimal`, `3D Obsidian`, `Pixel Cyan`).

> Готовый файл APK публикуется на странице [GitHub Releases](https://github.com/drhack999/js-dw/releases) (или собирается из папки [`android/`](../android)).

---

## Скриншоты приложения

<table>
  <tr>
    <td align="center">
      <img src="android/home.png" alt="Главная JS DW Android" width="240" /><br />
      <sub>Главная (Cyber Minimal)</sub>
    </td>
    <td align="center">
      <img src="android/share_mrbeast.png" alt="Выбор озвучки и SponsorBlock" width="240" /><br />
      <sub>Шторка YouTube: 24 озвучки и SponsorBlock</sub>
    </td>
    <td align="center">
      <img src="android/share_instagram.png" alt="Instagram PolarisLoggedOut" width="240" /><br />
      <sub>Шторка Instagram (без cookies)</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="android/queue_sb.png" alt="Очередь и SponsorBlock" width="240" /><br />
      <sub>Очередь: MP4, RU, SponsorBlock -73s</sub>
    </td>
    <td align="center">
      <img src="android/network.png" alt="Сеть и маршруты" width="240" /><br />
      <sub>Проверка IP и Split-Tunneling</sub>
    </td>
    <td align="center">
      <img src="android/settings.png" alt="Настройки JS DW Android" width="240" /><br />
      <sub>Настройки: темы, SponsorBlock, ReVanced</sub>
    </td>
  </tr>
</table>

---

## Подключение к кнопке «Скачать» в YouTube ReVanced

Вместо сторонних загрузчиков вроде YTDLnis или Seal можно подключить **JS DW** прямо к кнопке «Скачать» под видео в **YouTube ReVanced**. Тогда при нажатии будет сразу открываться компактная нижняя шторка поверх ролика с выбором качества, русской озвучки и вырезкой рекламы через SponsorBlock.

### Где скачать YouTube ReVanced (официальные ссылки)

Используйте только официальные источники:
- Официальный сайт ReVanced: **https://revanced.app/**
- Официальный ReVanced Manager на GitHub: **https://github.com/ReVanced/revanced-manager/releases/latest**

> Осторожно: проекты ReVanced не распространяют готовые APK через сторонние сайты вроде `revanced.net`, `revanced.io` и похожие домены. Официальный ReVanced Manager скачивается только с `revanced.app` или `github.com/ReVanced`.

### Пошаговая настройка (1 минута)

Перед началом откройте **JS DW -> Настройки -> YouTube: SponsorBlock и озвучка** и нажмите **«Скопировать пакет `com.jeslava.jsdw`»** (или просто введите его вручную на шаге 4).

<table>
  <tr>
    <td align="center" width="25%">
      <img src="android/revanced_step1_settings.jpg" alt="Шаг 1: Настройки YouTube" width="200" /><br />
      <sub><b>Шаг 1.</b> Откройте Настройки YouTube и выберите <b>ReVanced -> Настройки</b></sub>
    </td>
    <td align="center" width="25%">
      <img src="android/revanced_step2_player.jpg" alt="Шаг 2: Меню ReVanced" width="200" /><br />
      <sub><b>Шаг 2.</b> В списке нажмите <b>Плеер</b></sub>
    </td>
    <td align="center" width="25%">
      <img src="android/revanced_step3_downloader.jpg" alt="Шаг 3: Плеер" width="200" /><br />
      <sub><b>Шаг 3.</b> Выберите <b>Внешний загрузчик</b></sub>
    </td>
    <td align="center" width="25%">
      <img src="android/revanced_step4_package.jpg" alt="Шаг 4: Имя пакета" width="200" /><br />
      <sub><b>Шаг 4.</b> Включите кнопку, выберите <b>Другое</b>, введите <code>com.jeslava.jsdw</code> и нажмите <b>ОК</b></sub>
    </td>
  </tr>
</table>

1. В YouTube ReVanced откройте профиль -> **Настройки** -> **ReVanced -> Настройки**.
2. Перейдите в раздел **Плеер**.
3. Откройте пункт **Внешний загрузчик**.
4. Включите переключатель **«Показать кнопку внешнего загрузчика»**.
5. Нажмите **«Имя пакета загрузчика»**, выберите **«Другое»**, вставьте **`com.jeslava.jsdw`** и нажмите **ОК**.

Готово. Теперь кнопка загрузки под любым видео в YouTube ReVanced сразу откроет нижнюю шторку **JS DW** поверх плеера.

> В любых других приложениях (VK, Instagram, TikTok, Pinterest, браузер) достаточно нажать **«Поделиться»** и выбрать **«Скачать в JS DW»**.

---

## Вырезка рекламы (SponsorBlock) и выбор озвучки

- **SponsorBlock:** при скачивании с YouTube приложение автоматически запрашивает сегменты (`sponsor`, `selfpromo`, `interaction`, `intro`, `outro`) у `sponsor.ajay.app` и вырезает их на устройстве через `MediaMuxer` по ключевым кадрам без перекодирования. Отключить можно в **Настройках** или прямо в шторке конкретного ролика.
- **Выбор озвучки / дубляжа:** если у ролика несколько аудиодорожек (например, у MrBeast), в нижней шторке появляется строка **«Озвучка (N)»**. По умолчанию автоматически выбирается **Русский** (если он есть у видео), при этом приложение принудительно склеивает видео с выбранной дорожкой через `MediaMuxer`, чтобы не скачивался английский дубляж. Язык по умолчанию меняется в **Настройках** (`Русский` / `Original` / `English`).

---

## Cookies и безопасность

- Поддерживается импорт Netscape `cookies.txt` и встроенный HTTPS-only WebView-логин для VK и Instagram.
- Для Instagram рекомендуется использовать дополнительный аккаунт.
- Все файлы cookies и настройки прокси хранятся только в `noBackupFilesDir`, облачное резервное копирование Android (`allowBackup="false"`, `data_extraction_rules.xml`, `backup_rules.xml`) полностью отключено.

---

## Сборка APK из исходников

Требования: JDK 17+, Android SDK (`compileSdk 35`), Python `3.14` (путь настраивается в `android/app/build.gradle.kts` в блоке `chaquopy { defaultConfig { buildPython(...) } }`).

```bash
cd android
./gradlew assembleDebug
```

Готовый APK появится в `android/app/build/outputs/apk/debug/app-debug.apk`.
