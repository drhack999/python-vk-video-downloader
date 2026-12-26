package com.jeslava.jsdw.core

import java.net.URI

object Platforms {
    private val entries: List<Pair<List<String>, PlatformInfo>> = listOf(
        listOf("vk.com", "vkvideo.ru", "vk.ru") to PlatformInfo("vk", "VK Video", "VK", ruDirect = true, supportsGallery = true, needsCookiesOften = true),
        listOf("rutube.ru") to PlatformInfo("rutube", "Rutube", "RT", ruDirect = true),
        listOf("ok.ru", "odnoklassniki.ru") to PlatformInfo("ok", "OK.ru", "OK", ruDirect = true),
        listOf("dzen.ru") to PlatformInfo("dzen", "Dzen", "DZ", ruDirect = true),
        listOf("my.mail.ru", "video.mail.ru") to PlatformInfo("mailru", "Mail.ru", "MR", ruDirect = true),
        listOf("1tv.ru") to PlatformInfo("1tv", "1tv.ru", "1T", ruDirect = true),
        listOf("smotrim.ru") to PlatformInfo("smotrim", "Smotrim", "SM", ruDirect = true),
        listOf("ntv.ru") to PlatformInfo("ntv", "NTV", "NT", ruDirect = true),
        listOf("pikabu.ru") to PlatformInfo("pikabu", "Pikabu", "PB", ruDirect = true),
        listOf("boosty.to") to PlatformInfo("boosty", "Boosty", "BS", needsCookiesOften = true),
        listOf("yandex.ru", "ya.ru", "yandex.net") to PlatformInfo("yandex", "Yandex", "YA", ruDirect = true),
        listOf("coub.com") to PlatformInfo("coub", "Coub", "CB"),
        listOf("youtube.com", "youtu.be", "music.youtube.com") to PlatformInfo("youtube", "YouTube", "YT"),
        listOf("pinterest.com", "pinterest.ru", "pin.it") to PlatformInfo("pinterest", "Pinterest", "PT", supportsGallery = true),
        listOf("instagram.com", "instagr.am") to PlatformInfo("instagram", "Instagram", "IG", supportsGallery = true, needsCookiesOften = true),
        listOf("threads.net", "threads.com") to PlatformInfo("threads", "Threads", "TH"),
        listOf("tiktok.com") to PlatformInfo("tiktok", "TikTok", "TT", supportsGallery = true),
        listOf("x.com", "twitter.com") to PlatformInfo("x", "X / Twitter", "X"),
        listOf("reddit.com", "redd.it", "v.redd.it") to PlatformInfo("reddit", "Reddit", "RD", supportsGallery = true),
        listOf("twitch.tv") to PlatformInfo("twitch", "Twitch", "TW"),
        listOf("soundcloud.com") to PlatformInfo("soundcloud", "SoundCloud", "SC"),
        listOf("vimeo.com") to PlatformInfo("vimeo", "Vimeo", "VM"),
        listOf("facebook.com", "fb.watch") to PlatformInfo("facebook", "Facebook", "FB")
    )

    private val urlRegex = Regex("""https?://[^\s"'<>]+""", RegexOption.IGNORE_CASE)

    fun detectPlatform(url: String): PlatformInfo {
        val host = try {
            URI(url.trim()).host?.lowercase()?.removePrefix("www.") ?: ""
        } catch (_: Exception) {
            ""
        }
        if (host.isBlank()) return PlatformInfo("unknown", "Unknown site", "??")
        if (host == "music.youtube.com") {
            return PlatformInfo("youtube-music", "YT Music", "YM")
        }
        for ((hosts, info) in entries) {
            if (hosts.any { host == it || host.endsWith(".$it") }) return info
        }
        if (Regex("""(^|\.)pinterest\.[a-z.]+$""").containsMatchIn(host)) {
            return PlatformInfo("pinterest", "Pinterest", "PT", supportsGallery = true)
        }
        if (Regex("""(^|\.)yandex\.[a-z.]+$""").containsMatchIn(host)) {
            return PlatformInfo("yandex", "Yandex", "YA", ruDirect = true)
        }
        return PlatformInfo("generic", host, "::")
    }

    fun extractFirstUrl(text: String?): String? {
        if (text.isNullOrBlank()) return null
        return urlRegex.find(text)?.value?.trimEnd('.', ',', ';', ')', ']')
    }

    fun extractUrls(text: String): List<String> {
        val seen = LinkedHashSet<String>()
        for (m in urlRegex.findAll(text)) {
            val clean = m.value.trimEnd('.', ',', ';', ')', ']')
            seen.add(clean)
        }
        return seen.toList()
    }
}
