package com.jeslava.jsdw.core

import kotlinx.serialization.Serializable

@Serializable
enum class AppThemeIcon(val id: String, val labelRu: String, val labelEn: String) {
    CYBER_MINIMAL("cyber-minimal", "Cyber Minimal", "Cyber Minimal"),
    OBSIDIAN_3D("obsidian-3d", "3D Obsidian", "3D Obsidian"),
    PIXEL_CYAN("pixel-cyan", "Pixel Cyan", "Pixel Cyan");

    companion object {
        fun fromId(id: String): AppThemeIcon = entries.firstOrNull { it.id == id } ?: CYBER_MINIMAL
    }
}

@Serializable
enum class AppLang(val code: String, val label: String) {
    RU("ru", "RU"),
    EN("en", "EN")
}

@Serializable
enum class PresetMode(val id: String) {
    ROAD("road"),
    BEST("best"),
    AUDIO("audio");

    companion object {
        fun fromId(id: String): PresetMode = entries.firstOrNull { it.id == id } ?: ROAD
    }
}

@Serializable
enum class CookiesMode(val id: String) {
    AUTO("auto"),
    FILE("file"),
    NONE("none")
}

@Serializable
data class AppConfig(
    val themeIcon: AppThemeIcon = AppThemeIcon.CYBER_MINIMAL,
    val lang: AppLang = AppLang.RU,
    val defaultPreset: PresetMode = PresetMode.ROAD,
    val cookiesMode: CookiesMode = CookiesMode.AUTO,
    val importedCookieName: String? = null,
    val proxyUrl: String = "",
    val bypassRuProxy: Boolean = true,
    val maskIp: Boolean = true,
    val activeYtdlpDir: String = "",
    val activeGdlDir: String = "",
    val sponsorBlockEnabled: Boolean = true,
    val sponsorBlockCategories: Set<String> = setOf("sponsor", "selfpromo", "interaction", "intro", "outro"),
    val preferredAudioLang: String = "ru"
)

data class PlatformInfo(
    val key: String,
    val label: String,
    val glyph: String,
    val ruDirect: Boolean = false,
    val supportsGallery: Boolean = false,
    val needsCookiesOften: Boolean = false
)

enum class EngineKind { YTDLP, GALLERY_DL, HYBRID }
enum class MediaKind { VIDEO, PHOTO, CAROUSEL, ALBUM, PIN, AUDIO }

data class MediaRoute(
    val engine: EngineKind,
    val kind: MediaKind,
    val platform: PlatformInfo,
    val allowAudioExtract: Boolean,
    val isCollection: Boolean
)

data class GalleryChoice(
    val id: String,
    val label: String,
    val mode: String
)

data class HeightOption(
    val height: Int,
    val sizeLabel: String,
    val progressive: Boolean
)

data class AudioTrackOption(
    val lang: String,
    val label: String,
    val isOriginal: Boolean,
    val isRussian: Boolean
)

data class ProbeResult(
    val ok: Boolean,
    val error: String = "",
    val isPlaylist: Boolean = false,
    val title: String = "",
    val uploader: String = "",
    val durationSec: Int = 0,
    val thumbnail: String = "",
    val webpageUrl: String = "",
    val heights: List<HeightOption> = emptyList(),
    val audioTracks: List<AudioTrackOption> = emptyList(),
    val roadSize: String = "",
    val bestSize: String = "",
    val audioSize: String = "",
    val playlistCount: Int = 0,
    val playlistEntries: List<PlaylistEntry> = emptyList()
)

data class PlaylistEntry(
    val url: String,
    val title: String,
    val durationSec: Int
)

enum class QueueState { QUEUED, ACTIVE, DONE, ERROR, CANCELLED }

@Serializable
data class HistoryItem(
    val id: String,
    val url: String,
    val title: String,
    val platformLabel: String,
    val modeLabel: String,
    val savedLocation: String,
    val fileCount: Int,
    val timestamp: Long
)

data class QueueTask(
    val id: String,
    val url: String,
    val title: String,
    val platform: PlatformInfo,
    val route: MediaRoute,
    val downloadMode: String, // road, best, audio, height:1080, gallery-all, gallery-mixed
    val modeLabel: String,
    val state: QueueState = QueueState.QUEUED,
    val progress: Float = 0f,
    val speedLabel: String = "",
    val etaLabel: String = "",
    val stageLabel: String = "",
    val detailText: String = "",
    val savedUri: String? = null,
    val savedMime: String? = null,
    val errorText: String? = null,
    val routeTag: String = "",
    val audioLang: String = "",
    val sponsorBlock: Boolean = false
)

data class IpProbe(
    val ip: String,
    val country: String? = null,
    val city: String? = null,
    val org: String? = null,
    val source: String,
    val latencyMs: Long
)

data class ReachabilityItem(
    val key: String,
    val label: String,
    val ok: Boolean,
    val statusCode: Int? = null,
    val latencyMs: Long
)

enum class RoutingStatus {
    SPLIT_OK,
    NOT_SPLIT,
    DIRECT_RU,
    RESTRICTED_OTHER,
    GLOBAL_ONLY,
    UNAVAILABLE
}

data class RoutingVerdict(
    val status: RoutingStatus,
    val restrictedGlobal: Boolean,
    val sameIp: Boolean
)

data class NetworkReport(
    val checkedAt: Long,
    val global: IpProbe?,
    val ru: IpProbe?,
    val reachability: List<ReachabilityItem>,
    val verdict: RoutingVerdict
)

data class UpdateInfo(
    val currentVersion: String,
    val latestVersion: String,
    val releaseUrl: String,
    val hasUpdate: Boolean
)

data class EngineVersions(
    val ytDlp: String = "...",
    val galleryDl: String = "...",
    val python: String = "3.14"
)
