package com.jeslava.jsdw.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.jeslava.jsdw.core.AppConfig
import com.jeslava.jsdw.core.DownloadCoordinator
import com.jeslava.jsdw.core.EngineKind
import com.jeslava.jsdw.core.ErrorTranslator
import com.jeslava.jsdw.core.HistoryItem
import com.jeslava.jsdw.core.NetworkReport
import com.jeslava.jsdw.core.Platforms
import com.jeslava.jsdw.core.PresetMode
import com.jeslava.jsdw.core.ProbeResult
import com.jeslava.jsdw.core.RoutingStatus
import com.jeslava.jsdw.core.UiStrings
import com.jeslava.jsdw.core.UrlRouter
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    coordinator: DownloadCoordinator,
    config: AppConfig,
    strings: UiStrings,
    networkReport: NetworkReport?,
    history: List<HistoryItem>,
    onNavigateQueue: () -> Unit,
    onNavigateNetwork: () -> Unit
) {
    val p = LocalJsDwPalette.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    var inputUrl by remember { mutableStateOf("") }
    var clipboardUrl by remember { mutableStateOf<String?>(null) }
    var isProbing by remember { mutableStateOf(false) }
    var probeError by remember { mutableStateOf<String?>(null) }
    var activeProbe by remember { mutableStateOf<ProbeResult?>(null) }
    var activeUrl by remember { mutableStateOf("") }
    var showSheet by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        val raw = clipboard.getText()?.text
        clipboardUrl = Platforms.extractFirstUrl(raw)
    }

    val routeBadge = when (networkReport?.verdict?.status) {
        RoutingStatus.SPLIT_OK -> "${networkReport.global?.country ?: "GL"}/${networkReport.ru?.country ?: "RU"} split"
        RoutingStatus.DIRECT_RU -> "RU direct"
        RoutingStatus.NOT_SPLIT -> "${networkReport.global?.country ?: "GL"} no split"
        RoutingStatus.GLOBAL_ONLY -> "${networkReport.global?.country ?: "GL"} global"
        else -> "NL/RU ?"
    }

    fun startAnalyze(rawText: String) {
        val extracted = Platforms.extractFirstUrl(rawText) ?: rawText.trim()
        if (!extracted.startsWith("http")) {
            probeError = strings.errUnsupported
            return
        }
        val clean = UrlRouter.cleanMediaUrl(extracted)
        val route = UrlRouter.routeUrl(clean)
        activeUrl = clean
        probeError = null

        // Gallery and hybrid photo routes open picker sheet immediately without waiting for yt-dlp probe
        if (route.engine == EngineKind.GALLERY_DL || route.engine == EngineKind.HYBRID) {
            activeProbe = ProbeResult(
                ok = true,
                title = route.platform.label,
                webpageUrl = clean
            )
            showSheet = true
            return
        }

        scope.launch {
            isProbing = true
            try {
                val res = coordinator.probe(clean, expandPlaylist = false)
                if (res.ok) {
                    activeProbe = res
                    showSheet = true
                } else if (route.platform.supportsGallery && UrlRouter.isNoVideoError(res.error)) {
                    activeProbe = ProbeResult(ok = true, title = route.platform.label, webpageUrl = clean)
                    showSheet = true
                } else {
                    probeError = ErrorTranslator.translate(res.error, strings)
                }
            } finally {
                isProbing = false
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Header: wordmark + compact routing status
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Image(
                    painter = painterResource(previewDrawableFor(config.themeIcon)),
                    contentDescription = "JS DW",
                    modifier = Modifier
                        .size(28.dp)
                        .clip(RoundedCornerShape(7.dp))
                )
                Text(
                    text = "JS DW",
                    color = p.textPrimary,
                    fontSize = 19.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            Text(
                text = routeBadge,
                color = p.accent,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clickable(onClick = onNavigateNetwork)
            )
        }

        // Heading & sites
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(
                text = strings.homeTitle,
                color = p.textPrimary,
                fontSize = 23.sp,
                fontWeight = FontWeight.Bold,
                lineHeight = 28.sp
            )
            Text(
                text = strings.homeSites,
                color = p.textMuted,
                fontSize = 13.sp,
                lineHeight = 18.sp
            )
        }

        // URL input box
        val boxShape = RoundedCornerShape(p.cardRadius)
        Surface(
            color = p.surface,
            shape = boxShape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Box(modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp)) {
                    if (inputUrl.isEmpty()) {
                        Text(
                            text = strings.urlPlaceholder,
                            color = p.textMuted,
                            fontSize = 13.5.sp,
                            lineHeight = 19.sp
                        )
                    }
                    BasicTextField(
                        value = inputUrl,
                        onValueChange = {
                            inputUrl = it
                            probeError = null
                        },
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 13.5.sp, lineHeight = 19.sp),
                        cursorBrush = SolidColor(p.accent),
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                HorizontalDivider(color = p.border.copy(alpha = 0.7f))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    val clipPreview = clipboardUrl?.removePrefix("https://")?.removePrefix("http://")?.take(28)
                    Text(
                        text = if (clipPreview != null) "${strings.clipboardLabel} $clipPreview" else "${strings.clipboardLabel} -",
                        color = p.textMuted,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = strings.pasteBtn,
                        color = p.accent,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.clickable {
                            val pasted = clipboard.getText()?.text ?: return@clickable
                            clipboardUrl = Platforms.extractFirstUrl(pasted)
                            inputUrl = clipboardUrl ?: pasted.trim()
                        }
                    )
                }
            }
        }

        // Primary CTA
        if (isProbing) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .clip(RoundedCornerShape(p.buttonRadius))
                    .background(p.surfaceElevated),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(color = p.accent, strokeWidth = 2.dp, modifier = Modifier.size(22.dp))
            }
        } else {
            PrimaryButton(
                text = strings.analyzeBtn,
                onClick = {
                    val candidate = inputUrl.ifBlank { clipboardUrl ?: "" }
                    if (candidate.isNotBlank()) {
                        inputUrl = candidate
                        startAnalyze(candidate)
                    }
                }
            )
        }

        if (!probeError.isNullOrBlank()) {
            Text(
                text = probeError ?: "",
                color = p.err,
                fontSize = 12.5.sp,
                lineHeight = 17.sp
            )
        }

        // Default preset toggle
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(text = strings.defaultPresetLabel, color = p.textMuted, fontSize = 12.5.sp)
            val presets = listOf(PresetMode.ROAD, PresetMode.BEST, PresetMode.AUDIO)
            SegmentedToggle(
                options = listOf(strings.presetRoadShort, strings.presetBestShort, strings.presetAudioShort),
                selectedIndex = presets.indexOf(config.defaultPreset).coerceAtLeast(0),
                onSelect = { idx -> coordinator.updateConfig { it.copy(defaultPreset = presets[idx]) } }
            )
        }

        Spacer(Modifier.height(4.dp))

        // Compact metadata rows
        Column {
            val cookieSummary = coordinator.cookiesManager.summary(config)
            KeyValueLine(strings.cookiesRow, "${config.cookiesMode.id} · $cookieSummary")
            HorizontalDivider(color = p.border.copy(alpha = 0.55f))
            KeyValueLine(strings.storageRow, "Download / Pictures / JS DW")
            HorizontalDivider(color = p.border.copy(alpha = 0.55f))
            val recent = history.firstOrNull()
            KeyValueLine(
                strings.recentRow,
                if (recent != null) "${recent.platformLabel} · ${recent.title.take(22)}" else "-"
            )
        }
    }

    if (showSheet && activeProbe != null) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showSheet = false },
            sheetState = sheetState,
            containerColor = p.surface,
            contentColor = p.textPrimary
        ) {
            FormatPickerSheetContent(
                url = activeUrl,
                probe = activeProbe!!,
                defaultPreset = config.defaultPreset,
                preferredAudioLang = config.preferredAudioLang,
                defaultSponsorBlock = config.sponsorBlockEnabled,
                strings = strings,
                onSubmit = { mode, label, audioLang, sponsorBlock ->
                    coordinator.enqueue(activeUrl, activeProbe!!.title, mode, label, audioLang, sponsorBlock)
                    showSheet = false
                    inputUrl = ""
                    onNavigateQueue()
                }
            )
        }
    }
}

@Composable
fun FormatPickerSheetContent(
    url: String,
    probe: ProbeResult,
    defaultPreset: PresetMode,
    preferredAudioLang: String = "ru",
    defaultSponsorBlock: Boolean = true,
    strings: UiStrings,
    onSubmit: (mode: String, label: String, audioLang: String, sponsorBlock: Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalJsDwPalette.current
    val route = remember(url) { UrlRouter.routeUrl(url) }
    val isGalleryMode = route.engine == EngineKind.GALLERY_DL || route.engine == EngineKind.HYBRID
    val isYouTube = route.platform.key == "youtube" || route.platform.key == "youtube-music"
    val isRuUi = strings.navDownload == "Загрузка"

    var showManualHeights by remember { mutableStateOf(false) }
    var useSponsorBlock by remember(defaultSponsorBlock) { mutableStateOf(defaultSponsorBlock && isYouTube) }
    var selectedAudioLang by remember(probe.audioTracks, preferredAudioLang) {
        mutableStateOf(
            when {
                probe.audioTracks.isEmpty() -> ""
                preferredAudioLang.isNotBlank() && probe.audioTracks.any {
                    it.lang.equals(preferredAudioLang, ignoreCase = true) ||
                        it.lang.substringBefore('-').equals(preferredAudioLang.substringBefore('-'), ignoreCase = true)
                } -> probe.audioTracks.first {
                    it.lang.equals(preferredAudioLang, ignoreCase = true) ||
                        it.lang.substringBefore('-').equals(preferredAudioLang.substringBefore('-'), ignoreCase = true)
                }.lang
                else -> probe.audioTracks.firstOrNull { it.isOriginal }?.lang ?: probe.audioTracks.first().lang
            }
        )
    }

    val options: List<Triple<String, String, Pair<String, String>>> = remember(probe, route, strings, showManualHeights) {
        if (isGalleryMode) {
            UrlRouter.buildGalleryChoices(route, strings).map { ch ->
                val sub = when {
                    ch.mode == "gallery-all" && route.platform.key == "instagram" -> strings.shareFallbackIg
                    ch.mode == "gallery-all" && route.platform.key == "tiktok" -> strings.shareFallbackTikTok
                    else -> route.platform.label
                }
                Triple(ch.mode, ch.label, sub to "")
            }
        } else if (showManualHeights && probe.heights.isNotEmpty()) {
            probe.heights.map { h ->
                Triple("height:${h.height}", "${h.height}p MP4", (if (h.progressive) "progressive" else "MediaMuxer") to h.sizeLabel)
            } + listOf(Triple("audio", strings.presetAudioTitle, strings.presetAudioSub to probe.audioSize))
        } else {
            buildList {
                add(Triple("road", strings.presetRoadTitle, strings.presetRoadSub to probe.roadSize))
                add(Triple("best", strings.presetBestTitle, strings.presetBestSub to probe.bestSize))
                add(Triple("audio", strings.presetAudioTitle, strings.presetAudioSub to probe.audioSize))
                if (probe.heights.isNotEmpty()) {
                    val countWord = if (strings.navDownload == "Загрузка") "шт." else "options"
                    add(Triple("__manual__", strings.manualFormatTitle, "${probe.heights.size} $countWord" to ""))
                }
            }
        }
    }

    var selectedMode by remember(options, defaultPreset) {
        mutableStateOf(
            when {
                isGalleryMode -> options.firstOrNull()?.first ?: "gallery-all"
                options.any { it.first == defaultPreset.id } -> defaultPreset.id
                else -> options.firstOrNull()?.first ?: "road"
            }
        )
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = 18.dp, end = 18.dp, top = 4.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (probe.thumbnail.isNotBlank()) {
                AsyncImage(
                    model = probe.thumbnail,
                    contentDescription = probe.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(width = 78.dp, height = 52.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.surfaceElevated)
                )
            } else {
                Box(
                    modifier = Modifier
                        .size(width = 62.dp, height = 46.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.surfaceElevated),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = route.platform.glyph,
                        color = p.accent,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = probe.title.ifBlank { route.platform.label },
                    color = p.textPrimary,
                    fontSize = 14.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                val dur = if (probe.durationSec > 0) {
                    val m = probe.durationSec / 60
                    val s = probe.durationSec % 60
                    " · %d:%02d".format(m, s)
                } else ""
                val ruTag = if (route.platform.ruDirect) " · RU" else ""
                Text(
                    text = "${route.platform.label}$dur$ruTag",
                    color = p.textMuted,
                    fontSize = 12.sp
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            options.forEach { (mode, title, subTrail) ->
                RadioOptionRow(
                    title = title,
                    subtitle = subTrail.first,
                    trailing = subTrail.second,
                    selected = selectedMode == mode,
                    onClick = {
                        if (mode == "__manual__") {
                            showManualHeights = true
                        } else {
                            selectedMode = mode
                        }
                    }
                )
            }
        }

        // Audio dub selector when YouTube video has multiple language tracks (e.g. MrBeast)
        if (!isGalleryMode && probe.audioTracks.size >= 2) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = if (isRuUi) "Озвучка (${probe.audioTracks.size})" else "Audio track (${probe.audioTracks.size})",
                    color = p.textMuted,
                    fontSize = 12.sp
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    probe.audioTracks.forEach { track ->
                        val selected = selectedAudioLang == track.lang
                        Surface(
                            color = if (selected) p.selectedBg else p.bg,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, if (selected) p.accent else p.border),
                            modifier = Modifier.clickable { selectedAudioLang = track.lang }
                        ) {
                            Text(
                                text = track.label,
                                color = if (selected) p.accent else p.textPrimary,
                                fontSize = 12.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                maxLines = 1,
                                modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp)
                            )
                        }
                    }
                }
            }
        }

        // SponsorBlock cut toggle for YouTube
        if (!isGalleryMode && isYouTube) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (isRuUi) "Вырезать рекламу (SponsorBlock)" else "Cut ads (SponsorBlock)",
                        color = p.textPrimary,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        text = if (isRuUi) "Спонсоры, самореклама, интро и аутро" else "Sponsors, self-promo, intro & outro",
                        color = p.textMuted,
                        fontSize = 11.sp
                    )
                }
                Switch(
                    checked = useSponsorBlock,
                    onCheckedChange = { useSponsorBlock = it },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = p.accentOn,
                        checkedTrackColor = p.accent
                    )
                )
            }
        }

        val activeLabel = options.firstOrNull { it.first == selectedMode }?.second ?: strings.downloadBtn
        PrimaryButton(
            text = "${strings.downloadBtn}: ${activeLabel.substringBefore("·").trim()}",
            onClick = { onSubmit(selectedMode, activeLabel, selectedAudioLang, useSponsorBlock) }
        )

        Text(
            text = if (isGalleryMode) strings.saveHintPictures else strings.saveHintMedia,
            color = p.textMuted,
            fontSize = 11.5.sp,
            modifier = Modifier.align(Alignment.CenterHorizontally)
        )
    }
}
