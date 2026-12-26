package com.jeslava.jsdw.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jeslava.jsdw.core.AppConfig
import com.jeslava.jsdw.core.DownloadCoordinator
import com.jeslava.jsdw.core.HistoryItem
import com.jeslava.jsdw.core.NetworkReport
import com.jeslava.jsdw.core.NetworkService
import com.jeslava.jsdw.core.QueueState
import com.jeslava.jsdw.core.QueueTask
import com.jeslava.jsdw.core.RoutingStatus
import com.jeslava.jsdw.core.UiStrings

@Composable
fun QueueScreen(
    coordinator: DownloadCoordinator,
    config: AppConfig,
    strings: UiStrings,
    tasks: List<QueueTask>,
    history: List<HistoryItem>,
    networkReport: NetworkReport?,
    onNavigateNetwork: () -> Unit
) {
    val p = LocalJsDwPalette.current
    val context = LocalContext.current

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg)
            .padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 14.dp, bottom = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = strings.queueTitle,
                    color = p.textPrimary,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = strings.checkIpBtn,
                    color = p.accent,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.clickable { coordinator.refreshNetwork() }
                )
            }
        }

        // Compact network summary card
        item {
            val shape = RoundedCornerShape(p.cardRadius)
            Surface(
                color = p.surface,
                shape = shape,
                border = BorderStroke(1.dp, p.border),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onNavigateNetwork)
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val gIp = networkReport?.global?.let {
                        val ip = if (config.maskIp) NetworkService.maskIp(it.ip) else it.ip
                        "${it.country ?: "??"} $ip"
                    } ?: "-"
                    val rIp = networkReport?.ru?.let {
                        val ip = if (config.maskIp) NetworkService.maskIp(it.ip) else it.ip
                        "${it.country ?: "??"} $ip"
                    } ?: "-"

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(strings.globalIpLabel, color = p.textMuted, fontSize = 12.sp)
                        Text(gIp, color = p.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(strings.ruIpLabel, color = p.textMuted, fontSize = 12.sp)
                        Text(rIp, color = p.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    HorizontalDivider(color = p.border.copy(alpha = 0.7f))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        val statusText = when (networkReport?.verdict?.status) {
                            RoutingStatus.SPLIT_OK -> strings.splitOkText
                            RoutingStatus.DIRECT_RU -> strings.directRuText
                            RoutingStatus.NOT_SPLIT -> strings.notSplitText
                            else -> strings.bypassRuLabel
                        }
                        val statusColor = when (networkReport?.verdict?.status) {
                            RoutingStatus.SPLIT_OK -> p.ok
                            RoutingStatus.NOT_SPLIT, RoutingStatus.DIRECT_RU -> p.warn
                            else -> p.textMuted
                        }
                        Text(
                            text = statusText,
                            color = statusColor,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f)
                        )
                        Switch(
                            checked = config.bypassRuProxy,
                            onCheckedChange = { checked -> coordinator.updateConfig { it.copy(bypassRuProxy = checked) } },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = p.accentOn,
                                checkedTrackColor = p.accent
                            )
                        )
                    }
                }
            }
        }

        // Queue header
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${strings.navQueue} (${tasks.size})", color = p.textMuted, fontSize = 12.5.sp)
                if (tasks.any { it.state != QueueState.ACTIVE && it.state != QueueState.QUEUED }) {
                    Text(
                        text = strings.clearDone,
                        color = p.accent,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.clickable { coordinator.clearFinished() }
                    )
                }
            }
        }

        if (tasks.isEmpty()) {
            item {
                Text(
                    text = strings.queueEmpty,
                    color = p.textMuted,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(vertical = 12.dp)
                )
            }
        } else {
            items(tasks, key = { it.id }) { task ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${task.platform.glyph}: ${task.title}",
                            color = p.textPrimary,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        val (label, color) = when (task.state) {
                            QueueState.ACTIVE -> "${(task.progress * 100).toInt()}%" to p.accent
                            QueueState.QUEUED -> strings.stateQueued to p.textMuted
                            QueueState.DONE -> strings.stateDone to p.ok
                            QueueState.ERROR -> strings.stateError to p.err
                            QueueState.CANCELLED -> strings.stateCancelled to p.warn
                        }
                        Text(
                            text = label,
                            color = color,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(start = 10.dp)
                        )
                    }

                    if (task.state == QueueState.ACTIVE) {
                        ThinProgressBar(task.progress)
                        val meta = listOf(task.speedLabel, task.etaLabel.takeIf { it.isNotBlank() }?.let { "ETA $it" }, task.routeTag)
                            .filter { !it.isNullOrBlank() }
                            .joinToString(" · ")
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(meta.ifBlank { task.stageLabel }, color = p.textMuted, fontSize = 11.5.sp)
                            Text(
                                text = strings.cancel,
                                color = p.err,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                modifier = Modifier.clickable { coordinator.cancelTask(task.id) }
                            )
                        }
                    } else if (task.state == QueueState.DONE) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(
                                text = task.detailText,
                                color = p.textMuted,
                                fontSize = 11.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            if (!task.savedUri.isNullOrBlank()) {
                                Text(
                                    text = strings.open,
                                    color = p.accent,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier
                                        .padding(start = 10.dp)
                                        .clickable {
                                            runCatching {
                                                val intent = Intent(Intent.ACTION_VIEW).apply {
                                                    setDataAndType(Uri.parse(task.savedUri), task.savedMime ?: "*/*")
                                                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                                }
                                                context.startActivity(intent)
                                            }
                                        }
                                )
                            }
                        }
                    } else if (task.state == QueueState.ERROR || task.state == QueueState.CANCELLED) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(
                                text = task.errorText ?: "",
                                color = if (task.state == QueueState.ERROR) p.err else p.textMuted,
                                fontSize = 11.5.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = strings.retry,
                                color = p.accent,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .padding(start = 10.dp)
                                    .clickable { coordinator.retryTask(task.id) }
                            )
                        }
                    } else {
                        Text(
                            text = "${task.modeLabel}${if (task.routeTag.isNotBlank()) " · ${task.routeTag}" else ""}",
                            color = p.textMuted,
                            fontSize = 11.5.sp
                        )
                    }
                    HorizontalDivider(color = p.border.copy(alpha = 0.5f))
                }
            }
        }

        if (history.isNotEmpty()) {
            item {
                Text(
                    text = "${strings.historyTitle} (${history.size})",
                    color = p.textMuted,
                    fontSize = 12.5.sp,
                    modifier = Modifier.padding(top = 6.dp)
                )
            }
            items(history.take(10), key = { "h_${it.id}" }) { h ->
                Column(modifier = Modifier.padding(vertical = 2.dp)) {
                    Text(
                        text = "${h.platformLabel} · ${h.title}",
                        color = p.textPrimary,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${h.modeLabel} · ${h.fileCount} · ${h.savedLocation}",
                        color = p.textMuted,
                        fontSize = 11.5.sp
                    )
                }
            }
        }

        item { androidx.compose.foundation.layout.Spacer(Modifier.padding(bottom = 16.dp)) }
    }
}
