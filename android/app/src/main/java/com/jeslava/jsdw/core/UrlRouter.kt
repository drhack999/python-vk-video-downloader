package com.jeslava.jsdw.core

import java.net.URI

object UrlRouter {
    private val igShortcodeRegex = Regex("""^/(p|reel|reels|tv|share)/([A-Za-z0-9_-]+)""")
    private val igReelRegex = Regex("""^/(reel|reels|tv)/""")
    private val vkPhotoRegex = Regex("""^/(album|photo)-?\d+|^/albums-?\d+""")
    private val ttPhotoRegex = Regex("""/photo/\d+""")

    fun cleanMediaUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim()
        return try {
            val uri = URI(trimmed)
            val host = uri.host?.lowercase() ?: return trimmed
            if (host.contains("instagram.com") || host.contains("instagr.am")) {
                val path = uri.path ?: ""
                val m = igShortcodeRegex.find(path)
                if (m != null) {
                    return "https://www.instagram.com/${m.groupValues[1]}/${m.groupValues[2]}/"
                }
                val q = uri.rawQuery
                if (!q.isNullOrEmpty()) {
                    val drop = setOf("img_index", "stkn", "igsh", "igshid", "utm_source", "utm_medium", "utm_campaign")
                    val kept = q.split('&').filter { pair ->
                        val key = pair.substringBefore('=').lowercase()
                        key.isNotBlank() && key !in drop
                    }
                    val base = "https://${uri.host}$path"
                    return if (kept.isEmpty()) base else "$base?${kept.joinToString("&")}"
                }
            }
            trimmed
        } catch (_: Exception) {
            trimmed
        }
    }

    fun routeUrl(url: String): MediaRoute {
        val cleaned = cleanMediaUrl(url)
        val platform = Platforms.detectPlatform(cleaned)
        val uri = try {
            URI(cleaned)
        } catch (_: Exception) {
            return MediaRoute(EngineKind.YTDLP, MediaKind.VIDEO, platform, allowAudioExtract = true, isCollection = false)
        }
        val path = (uri.path ?: "").lowercase()
        val host = (uri.host ?: "").lowercase()

        if (platform.key == "pinterest") {
            val isPin = path.startsWith("/pin/") || host.endsWith("pin.it")
            return MediaRoute(
                engine = if (isPin) EngineKind.HYBRID else EngineKind.GALLERY_DL,
                kind = if (isPin) MediaKind.PIN else MediaKind.ALBUM,
                platform = platform,
                allowAudioExtract = false,
                isCollection = !isPin
            )
        }

        if (platform.key == "tiktok") {
            return if (ttPhotoRegex.containsMatchIn(path)) {
                MediaRoute(EngineKind.GALLERY_DL, MediaKind.CAROUSEL, platform, allowAudioExtract = true, isCollection = true)
            } else {
                MediaRoute(EngineKind.YTDLP, MediaKind.VIDEO, platform, allowAudioExtract = true, isCollection = false)
            }
        }

        if (platform.key == "instagram") {
            return when {
                igReelRegex.containsMatchIn(path) -> MediaRoute(EngineKind.YTDLP, MediaKind.VIDEO, platform, allowAudioExtract = true, isCollection = false)
                path.startsWith("/stories/") -> MediaRoute(EngineKind.GALLERY_DL, MediaKind.CAROUSEL, platform, allowAudioExtract = false, isCollection = true)
                path.startsWith("/p/") || path.startsWith("/share/") -> MediaRoute(EngineKind.HYBRID, MediaKind.CAROUSEL, platform, allowAudioExtract = true, isCollection = true)
                else -> MediaRoute(EngineKind.GALLERY_DL, MediaKind.ALBUM, platform, allowAudioExtract = false, isCollection = true)
            }
        }

        if (platform.key == "vk" && vkPhotoRegex.containsMatchIn(path)) {
            return MediaRoute(EngineKind.GALLERY_DL, MediaKind.ALBUM, platform, allowAudioExtract = false, isCollection = path.contains("album"))
        }

        if (platform.key == "reddit" && path.startsWith("/gallery/")) {
            return MediaRoute(EngineKind.GALLERY_DL, MediaKind.CAROUSEL, platform, allowAudioExtract = false, isCollection = true)
        }

        if (platform.key == "soundcloud" || platform.key == "youtube-music") {
            return MediaRoute(EngineKind.YTDLP, MediaKind.AUDIO, platform, allowAudioExtract = true, isCollection = false)
        }

        return MediaRoute(EngineKind.YTDLP, MediaKind.VIDEO, platform, allowAudioExtract = true, isCollection = false)
    }

    fun buildGalleryChoices(route: MediaRoute, s: UiStrings): List<GalleryChoice> {
        val list = mutableListOf(GalleryChoice("gallery-all", s.galleryAllPhotos, "gallery-all"))
        if (route.kind == MediaKind.CAROUSEL || route.kind == MediaKind.PIN) {
            list.add(GalleryChoice("gallery-mixed", s.galleryMixedMedia, "gallery-mixed"))
        }
        if (route.allowAudioExtract) {
            list.add(GalleryChoice("gallery-audio", s.galleryAudioOnly, "audio"))
        }
        if (route.engine == EngineKind.HYBRID) {
            list.add(GalleryChoice("gallery-video", s.galleryVideoOnly, "best"))
        }
        return list
    }

    fun extractSafeFolderSlug(url: String): String {
        val cleaned = cleanMediaUrl(url)
        val platform = Platforms.detectPlatform(cleaned)
        return try {
            val parts = (URI(cleaned).path ?: "").split('/').filter { it.isNotBlank() }
            val tail = parts.lastOrNull() ?: System.currentTimeMillis().toString()
            val clean = tail.replace(Regex("[^a-zA-Z0-9_-]+"), "_").trim('_').take(40)
            "${platform.key}-${clean.ifBlank { System.currentTimeMillis().toString() }}"
        } catch (_: Exception) {
            "${platform.key}-${System.currentTimeMillis()}"
        }
    }

    fun isNoVideoError(raw: String): Boolean {
        val lower = raw.lowercase()
        return lower.contains("no video could be found") ||
            lower.contains("no video formats found") ||
            lower.contains("there is no video") ||
            lower.contains("empty media response") ||
            lower.contains("unsupported url")
    }
}
