package com.jeslava.jsdw

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jeslava.jsdw.core.EngineKind
import com.jeslava.jsdw.core.I18n
import com.jeslava.jsdw.core.Platforms
import com.jeslava.jsdw.core.ProbeResult
import com.jeslava.jsdw.core.UrlRouter
import com.jeslava.jsdw.ui.FormatPickerSheetContent
import com.jeslava.jsdw.ui.JsDwTheme
import com.jeslava.jsdw.ui.LocalJsDwPalette

/**
 * Translucent overlay bottom sheet triggered from Android's system Share menu,
 * allowing one-tap downloads without leaving the source app.
 */
class ShareSheetActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val sharedText = if (intent?.action == Intent.ACTION_SEND) {
            intent.getStringExtra(Intent.EXTRA_TEXT)
        } else null
        val url = Platforms.extractFirstUrl(sharedText)
        if (url == null) {
            Toast.makeText(this, "No URL found in shared text", Toast.LENGTH_SHORT).show()
            finish()
            return
        }

        val cleanUrl = UrlRouter.cleanMediaUrl(url)
        val app = application as JsDwApp
        val coordinator = app.coordinator

        setContent {
            val config by coordinator.config.collectAsState()
            val strings = I18n.of(config.lang)
            val route = remember(cleanUrl) { UrlRouter.routeUrl(cleanUrl) }

            var probe by remember {
                mutableStateOf<ProbeResult?>(
                    if (route.engine == EngineKind.GALLERY_DL || route.engine == EngineKind.HYBRID) {
                        ProbeResult(ok = true, title = route.platform.label, webpageUrl = cleanUrl)
                    } else null
                )
            }
            var error by remember { mutableStateOf<String?>(null) }

            LaunchedEffect(cleanUrl) {
                if (probe == null) {
                    val res = coordinator.probe(cleanUrl, expandPlaylist = false)
                    if (res.ok) {
                        probe = res
                    } else {
                        // Still allow quick preset enqueue even if metadata probe fails
                        probe = ProbeResult(ok = true, title = route.platform.label, webpageUrl = cleanUrl)
                        error = res.error
                    }
                }
            }

            JsDwTheme(config.themeIcon) {
                val p = LocalJsDwPalette.current
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.Black.copy(alpha = 0.42f))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null
                        ) { finish() },
                    contentAlignment = Alignment.BottomCenter
                ) {
                    Surface(
                        color = p.surface,
                        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .navigationBarsPadding()
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null
                            ) {}
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Box(
                                modifier = Modifier
                                    .padding(top = 10.dp, bottom = 6.dp)
                                    .width(36.dp)
                                    .size(width = 36.dp, height = 4.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(p.border)
                            )
                            val ready = probe
                            if (ready == null) {
                                Column(
                                    modifier = Modifier.padding(vertical = 32.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    CircularProgressIndicator(color = p.accent, strokeWidth = 2.dp)
                                    Text(route.platform.label, color = p.textMuted, fontSize = 13.sp)
                                }
                            } else {
                                if (!error.isNullOrBlank()) {
                                    Text(
                                        text = error?.take(120) ?: "",
                                        color = p.warn,
                                        fontSize = 11.5.sp,
                                        modifier = Modifier.padding(horizontal = 18.dp, vertical = 2.dp)
                                    )
                                }
                                FormatPickerSheetContent(
                                    url = cleanUrl,
                                    probe = ready,
                                    defaultPreset = config.defaultPreset,
                                    preferredAudioLang = config.preferredAudioLang,
                                    defaultSponsorBlock = config.sponsorBlockEnabled,
                                    strings = strings,
                                    onSubmit = { mode, label, audioLang, sponsorBlock ->
                                        coordinator.enqueue(cleanUrl, ready.title, mode, label, audioLang, sponsorBlock)
                                        Toast.makeText(
                                            this@ShareSheetActivity,
                                            "JS DW: ${label.substringBefore("·").trim()}",
                                            Toast.LENGTH_SHORT
                                        ).show()
                                        finish()
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
