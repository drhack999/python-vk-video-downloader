package com.jeslava.jsdw.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.automirrored.outlined.List
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jeslava.jsdw.core.DownloadCoordinator
import com.jeslava.jsdw.core.I18n

private data class NavTab(val label: String, val icon: ImageVector)

@Composable
fun MainScreen(coordinator: DownloadCoordinator) {
    val config by coordinator.config.collectAsState()
    val tasks by coordinator.tasks.collectAsState()
    val history by coordinator.history.collectAsState()
    val networkReport by coordinator.networkReport.collectAsState()
    val isCheckingNetwork by coordinator.isCheckingNetwork.collectAsState()
    val engineVersions by coordinator.engineVersions.collectAsState()
    val strings = I18n.of(config.lang)

    var tabIndex by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        coordinator.refreshNetwork()
    }

    JsDwTheme(config.themeIcon) {
        val p = LocalJsDwPalette.current
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(p.bg)
                .statusBarsPadding()
        ) {
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when (tabIndex) {
                    0 -> HomeScreen(
                        coordinator = coordinator,
                        config = config,
                        strings = strings,
                        networkReport = networkReport,
                        history = history,
                        onNavigateQueue = { tabIndex = 1 },
                        onNavigateNetwork = { tabIndex = 2 }
                    )
                    1 -> QueueScreen(
                        coordinator = coordinator,
                        config = config,
                        strings = strings,
                        tasks = tasks,
                        history = history,
                        networkReport = networkReport,
                        onNavigateNetwork = { tabIndex = 2 }
                    )
                    2 -> NetworkScreen(
                        coordinator = coordinator,
                        config = config,
                        strings = strings,
                        report = networkReport,
                        isChecking = isCheckingNetwork
                    )
                    else -> SettingsScreen(
                        coordinator = coordinator,
                        config = config,
                        strings = strings,
                        engineVersions = engineVersions
                    )
                }
            }

            val tabs = listOf(
                NavTab(strings.navDownload, Icons.Outlined.Download),
                NavTab(strings.navQueue, Icons.AutoMirrored.Outlined.List),
                NavTab(strings.navNetwork, Icons.Outlined.Public),
                NavTab(strings.navSettings, Icons.Outlined.Settings)
            )
            HorizontalDivider(color = p.navBorder)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(p.navBg)
                    .navigationBarsPadding()
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                tabs.forEachIndexed { idx, tab ->
                    val selected = idx == tabIndex
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clickable { tabIndex = idx }
                            .padding(vertical = 2.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = tab.icon,
                            contentDescription = tab.label,
                            tint = if (selected) p.accent else p.textMuted,
                            modifier = Modifier.size(21.dp)
                        )
                        Text(
                            text = tab.label,
                            color = if (selected) p.accent else p.textMuted,
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}
