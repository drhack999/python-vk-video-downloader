package com.jeslava.jsdw.ui

import android.content.Intent
import android.net.Uri
import android.os.StatFs
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jeslava.jsdw.core.AppConfig
import com.jeslava.jsdw.core.AppLang
import com.jeslava.jsdw.core.AppThemeIcon
import com.jeslava.jsdw.core.CookiesMode
import com.jeslava.jsdw.core.DownloadCoordinator
import com.jeslava.jsdw.core.EngineVersions
import com.jeslava.jsdw.core.IconSwitcher
import com.jeslava.jsdw.core.UiStrings
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(
    coordinator: DownloadCoordinator,
    config: AppConfig,
    strings: UiStrings,
    engineVersions: EngineVersions
) {
    val p = LocalJsDwPalette.current
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    val isRu = config.lang == AppLang.RU

    var statusMsg by remember { mutableStateOf<String?>(null) }
    var webViewTarget by remember { mutableStateOf<String?>(null) }
    var busyEngine by remember { mutableStateOf(false) }

    val freeGb = remember(statusMsg) {
        runCatching {
            val st = StatFs(context.filesDir.absolutePath)
            "%.1f GB".format(st.availableBytes / (1024.0 * 1024.0 * 1024.0))
        }.getOrDefault("-")
    }

    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        coordinator.cookiesManager.importFromUri(uri)
            .onSuccess { name ->
                coordinator.updateConfig { it.copy(cookiesMode = CookiesMode.AUTO, importedCookieName = name) }
                statusMsg = "Imported $name"
            }
            .onFailure { err ->
                statusMsg = err.message ?: strings.errBadCookies
            }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(strings.settingsTitle, color = p.textPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)

        // Icon + theme selector
        val shape = RoundedCornerShape(p.cardRadius)
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(strings.iconAndThemeTitle, color = p.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    AppThemeIcon.entries.forEach { icon ->
                        val selected = config.themeIcon == icon
                        Surface(
                            color = if (selected) p.selectedBg else p.bg,
                            shape = RoundedCornerShape(p.buttonRadius),
                            border = BorderStroke(1.dp, if (selected) p.accent else p.border),
                            modifier = Modifier
                                .weight(1f)
                                .clickable {
                                    coordinator.updateConfig { it.copy(themeIcon = icon) }
                                    IconSwitcher.applyIcon(context, icon)
                                    statusMsg = "Icon: ${icon.labelEn}"
                                }
                        ) {
                            Column(
                                modifier = Modifier.padding(vertical = 10.dp, horizontal = 6.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Image(
                                    painter = painterResource(previewDrawableFor(icon)),
                                    contentDescription = icon.labelEn,
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                )
                                Text(
                                    text = icon.labelRu,
                                    color = if (selected) p.accent else p.textMuted,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Medium,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
        }

        // Language
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(strings.languageTitle, color = p.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                SegmentedToggle(
                    options = listOf("Русский", "English"),
                    selectedIndex = if (config.lang == AppLang.RU) 0 else 1,
                    onSelect = { idx -> coordinator.updateConfig { it.copy(lang = if (idx == 0) AppLang.RU else AppLang.EN) } }
                )
            }
        }

        // YouTube SponsorBlock + default dub language + ReVanced external downloader package
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (isRu) "YouTube: SponsorBlock и озвучка" else "YouTube: SponsorBlock & audio",
                    color = p.textPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (isRu) "Вырезать рекламу (SponsorBlock)" else "Remove ads (SponsorBlock)",
                            color = p.textPrimary,
                            fontSize = 13.sp
                        )
                        Text(
                            text = if (isRu) "sponsor, selfpromo, intro, outro, interaction" else "sponsor, selfpromo, intro, outro, interaction",
                            color = p.textMuted,
                            fontSize = 11.sp
                        )
                    }
                    Switch(
                        checked = config.sponsorBlockEnabled,
                        onCheckedChange = { checked -> coordinator.updateConfig { it.copy(sponsorBlockEnabled = checked) } },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = p.accentOn,
                            checkedTrackColor = p.accent
                        )
                    )
                }

                Text(
                    text = if (isRu) "Предпочитаемая озвучка (MrBeast и др.)" else "Preferred dub language",
                    color = p.textMuted,
                    fontSize = 12.sp
                )
                val langChoices = listOf("ru", "orig", "en")
                SegmentedToggle(
                    options = listOf("Русский", "Original", "English"),
                    selectedIndex = when (config.preferredAudioLang.lowercase()) {
                        "ru" -> 0
                        "en" -> 2
                        else -> 1
                    },
                    onSelect = { idx ->
                        val picked = if (langChoices[idx] == "orig") "" else langChoices[idx]
                        coordinator.updateConfig { it.copy(preferredAudioLang = picked) }
                    }
                )

                HorizontalDivider(color = p.border.copy(alpha = 0.55f))
                Text(
                    text = if (isRu) "Кнопка «Скачать» в YouTube ReVanced / Vanced:" else "ReVanced / Vanced external downloader:",
                    color = p.textPrimary,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Medium
                )
                Text(
                    text = if (isRu) {
                        "Настройки -> ReVanced -> Плеер -> Внешний загрузчик -> Пакет: com.jeslava.jsdw"
                    } else {
                        "Settings -> ReVanced -> Player -> External downloader -> Package: com.jeslava.jsdw"
                    },
                    color = p.textMuted,
                    fontSize = 11.5.sp,
                    lineHeight = 16.sp
                )
                SmallActionButton(
                    label = if (isRu) "Скопировать пакет com.jeslava.jsdw" else "Copy com.jeslava.jsdw",
                    modifier = Modifier.fillMaxWidth()
                ) {
                    clipboard.setText(AnnotatedString("com.jeslava.jsdw"))
                    statusMsg = if (isRu) "Скопировано: com.jeslava.jsdw" else "Copied: com.jeslava.jsdw"
                }
            }
        }

        // Cookies management
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(strings.cookiesTitle, color = p.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                    Text(coordinator.cookiesManager.summary(config), color = p.accent, fontSize = 12.sp)
                }
                val modes = listOf(CookiesMode.AUTO, CookiesMode.FILE, CookiesMode.NONE)
                SegmentedToggle(
                    options = listOf("auto", "file", "off"),
                    selectedIndex = modes.indexOf(config.cookiesMode).coerceAtLeast(0),
                    onSelect = { idx -> coordinator.updateConfig { it.copy(cookiesMode = modes[idx]) } }
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SmallActionButton(strings.importCookiesBtn, Modifier.weight(1f)) {
                        importLauncher.launch(arrayOf("text/plain", "*/*"))
                    }
                    SmallActionButton(strings.loginVkBtn, Modifier.weight(1f)) { webViewTarget = "vk" }
                    SmallActionButton(strings.loginIgBtn, Modifier.weight(1f)) { webViewTarget = "instagram" }
                }
                if (coordinator.cookiesManager.hasAnyCookies()) {
                    Text(
                        text = strings.clearCookiesBtn,
                        color = p.err,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.clickable {
                            coordinator.cookiesManager.clearAll()
                            coordinator.updateConfig { it.copy(importedCookieName = null) }
                            statusMsg = "Cookies cleared"
                        }
                    )
                }
                Text(strings.cookiesWarning, color = p.textMuted, fontSize = 11.5.sp, lineHeight = 16.sp)
            }
        }

        // Engines + updates + cache
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(strings.engineTitle, color = p.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                KeyValueLine("yt-dlp", engineVersions.ytDlp, p.accent)
                HorizontalDivider(color = p.border.copy(alpha = 0.55f))
                KeyValueLine("gallery-dl", engineVersions.galleryDl, p.accent)
                HorizontalDivider(color = p.border.copy(alpha = 0.55f))
                KeyValueLine("Python", engineVersions.python)
                HorizontalDivider(color = p.border.copy(alpha = 0.55f))
                KeyValueLine(strings.freeSpaceLabel, freeGb)

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SmallActionButton(
                        label = if (busyEngine) "..." else strings.updateEnginesBtn,
                        modifier = Modifier.weight(1f),
                        enabled = !busyEngine
                    ) {
                        scope.launch {
                            busyEngine = true
                            try {
                                statusMsg = coordinator.updatePythonEngines()
                            } finally {
                                busyEngine = false
                            }
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SmallActionButton(strings.checkAppUpdateBtn, Modifier.weight(1f)) {
                        scope.launch {
                            val info = coordinator.checkAppUpdates(force = true)
                            statusMsg = when {
                                info == null -> "Offline / GitHub unreachable"
                                info.hasUpdate -> "New version: ${info.latestVersion}"
                                else -> "Up to date (${info.currentVersion})"
                            }
                            if (info?.hasUpdate == true) {
                                runCatching {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(info.releaseUrl)))
                                }
                            }
                        }
                    }
                    SmallActionButton(strings.clearCacheBtn, Modifier.weight(1f)) {
                        val freed = coordinator.clearCache()
                        statusMsg = "Cache freed: ${freed / 1024} KB"
                    }
                }
            }
        }

        if (!statusMsg.isNullOrBlank()) {
            Text(
                text = statusMsg ?: "",
                color = p.ok,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.Medium
            )
        }

        Text(
            text = "JS DW v3.0.2 · Chaquopy 17.2 · MediaMuxer · github.com/drhack999/js-dw",
            color = p.textMuted,
            fontSize = 11.5.sp,
            modifier = Modifier.padding(bottom = 12.dp)
        )
    }

    webViewTarget?.let { target ->
        WebViewLoginDialog(
            target = target,
            cookiesManager = coordinator.cookiesManager,
            onDismiss = { webViewTarget = null },
            onSaved = { count ->
                coordinator.updateConfig { it.copy(cookiesMode = CookiesMode.AUTO) }
                statusMsg = "Saved $count cookies ($target)"
                webViewTarget = null
            }
        )
    }
}

@Composable
private fun SmallActionButton(
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    val p = LocalJsDwPalette.current
    val shape = RoundedCornerShape(p.buttonRadius)
    Surface(
        color = p.surfaceElevated,
        shape = shape,
        border = BorderStroke(1.dp, p.border),
        modifier = modifier.clickable(enabled = enabled, onClick = onClick)
    ) {
        Text(
            text = label,
            color = if (enabled) p.textPrimary else p.textMuted,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            maxLines = 1,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp)
        )
    }
}
