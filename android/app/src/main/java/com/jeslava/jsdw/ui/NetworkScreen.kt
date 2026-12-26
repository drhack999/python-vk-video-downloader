package com.jeslava.jsdw.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jeslava.jsdw.core.AppConfig
import com.jeslava.jsdw.core.DownloadCoordinator
import com.jeslava.jsdw.core.NetworkReport
import com.jeslava.jsdw.core.NetworkService
import com.jeslava.jsdw.core.RoutingStatus
import com.jeslava.jsdw.core.UiStrings

@Composable
fun NetworkScreen(
    coordinator: DownloadCoordinator,
    config: AppConfig,
    strings: UiStrings,
    report: NetworkReport?,
    isChecking: Boolean
) {
    val p = LocalJsDwPalette.current
    var proxyDraft by remember(config.proxyUrl) { mutableStateOf(config.proxyUrl) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(strings.networkTitle, color = p.textPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Text(
                text = if (config.maskIp) strings.maskIpShow else strings.maskIpHide,
                color = p.accent,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clickable { coordinator.updateConfig { it.copy(maskIp = !it.maskIp) } }
            )
        }

        val shape = RoundedCornerShape(p.cardRadius)
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                IpBlock(
                    label = strings.globalIpLabel,
                    probe = report?.global,
                    masked = config.maskIp
                )
                HorizontalDivider(color = p.border.copy(alpha = 0.7f))
                IpBlock(
                    label = strings.ruIpLabel,
                    probe = report?.ru,
                    masked = config.maskIp
                )
                HorizontalDivider(color = p.border.copy(alpha = 0.7f))

                val (verdictText, verdictColor) = when (report?.verdict?.status) {
                    RoutingStatus.SPLIT_OK -> strings.splitOkText to p.ok
                    RoutingStatus.NOT_SPLIT -> strings.notSplitText to p.warn
                    RoutingStatus.DIRECT_RU -> strings.directRuText to p.warn
                    RoutingStatus.RESTRICTED_OTHER -> strings.restrictedOtherText to p.err
                    RoutingStatus.GLOBAL_ONLY -> strings.globalOnlyText to p.accent
                    RoutingStatus.UNAVAILABLE -> strings.unavailableText to p.err
                    null -> "-" to p.textMuted
                }
                Text(verdictText, color = verdictColor, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }

        // Reachability list
        if (report != null && report.reachability.isNotEmpty()) {
            Surface(
                color = p.surface,
                shape = shape,
                border = BorderStroke(1.dp, p.border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                    report.reachability.forEachIndexed { idx, item ->
                        val valText = if (item.ok) "${item.statusCode ?: 200} · ${item.latencyMs}ms" else "blocked / timeout"
                        KeyValueLine(item.label, valText, if (item.ok) p.ok else p.err)
                        if (idx < report.reachability.lastIndex) {
                            HorizontalDivider(color = p.border.copy(alpha = 0.55f))
                        }
                    }
                }
            }
        }

        // Optional local proxy + RU direct bypass
        Surface(
            color = p.surface,
            shape = shape,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(strings.proxyLabel, color = p.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                OutlinedTextField(
                    value = proxyDraft,
                    onValueChange = { proxyDraft = it },
                    placeholder = { Text(strings.proxyHint, color = p.textMuted, fontSize = 12.5.sp) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = p.accent,
                        unfocusedBorderColor = p.border,
                        focusedTextColor = p.textPrimary,
                        unfocusedTextColor = p.textPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(strings.bypassRuLabel, color = p.textPrimary, fontSize = 13.sp)
                    Switch(
                        checked = config.bypassRuProxy,
                        onCheckedChange = { checked ->
                            coordinator.updateConfig { it.copy(bypassRuProxy = checked, proxyUrl = proxyDraft.trim()) }
                        },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = p.accentOn,
                            checkedTrackColor = p.accent
                        )
                    )
                }
                Text(
                    text = "RU direct: vk.com, vkvideo.ru, rutube.ru, ok.ru, dzen.ru, yandex.*",
                    color = p.textMuted,
                    fontSize = 11.5.sp
                )
            }
        }

        if (isChecking) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                CircularProgressIndicator(color = p.accent, strokeWidth = 2.dp)
            }
        } else {
            PrimaryButton(
                text = strings.checkIpBtn,
                onClick = {
                    coordinator.updateConfig { it.copy(proxyUrl = proxyDraft.trim()) }
                    coordinator.refreshNetwork()
                }
            )
        }
    }
}

@Composable
private fun IpBlock(label: String, probe: com.jeslava.jsdw.core.IpProbe?, masked: Boolean) {
    val p = LocalJsDwPalette.current
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label, color = p.textMuted, fontSize = 12.sp)
        if (probe == null) {
            Text("-", color = p.textMuted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        } else {
            val ip = if (masked) NetworkService.maskIp(probe.ip) else probe.ip
            Text(
                text = "${probe.country ?: "??"}  $ip",
                color = p.textPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold
            )
            val detail = listOfNotNull(probe.city, probe.source, "${probe.latencyMs}ms").joinToString(" · ")
            Text(detail, color = p.textMuted, fontSize = 11.5.sp)
        }
    }
}
