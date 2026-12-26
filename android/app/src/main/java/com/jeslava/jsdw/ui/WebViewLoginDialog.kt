package com.jeslava.jsdw.ui

import android.annotation.SuppressLint
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.jeslava.jsdw.core.CookiesManager

/**
 * Hardened HTTPS-only login WebView for exporting VK / Instagram session cookies
 * directly into app-private noBackupFilesDir/cookies/.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebViewLoginDialog(
    target: String,
    cookiesManager: CookiesManager,
    onDismiss: () -> Unit,
    onSaved: (Int) -> Unit
) {
    val p = LocalJsDwPalette.current
    val startUrl = if (target == "vk") "https://vk.com/" else "https://www.instagram.com/accounts/login/"
    val allowedSuffixes = if (target == "vk") {
        listOf("vk.com", "vk.ru", "vkvideo.ru", "id.vk.com", "userapi.com")
    } else {
        listOf("instagram.com", "facebook.com", "meta.com", "fbcdn.net")
    }

    var currentHost by remember { mutableStateOf(if (target == "vk") "vk.com" else "www.instagram.com") }
    var errorText by remember { mutableStateOf<String?>(null) }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(p.bg)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(p.surface)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Close",
                    color = p.textMuted,
                    fontSize = 13.sp,
                    modifier = Modifier.clickable(onClick = onDismiss)
                )
                Text(
                    text = "HTTPS · $currentHost",
                    color = p.ok,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 8.dp)
                )
                Text(
                    text = "Export",
                    color = p.accent,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable {
                        cookiesManager.exportFromWebView(target)
                            .onSuccess(onSaved)
                            .onFailure { errorText = it.message }
                    }
                )
            }

            if (!errorText.isNullOrBlank()) {
                Text(
                    text = errorText ?: "",
                    color = p.err,
                    fontSize = 12.sp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(p.surfaceElevated)
                        .padding(horizontal = 14.dp, vertical = 6.dp)
                )
            }

            AndroidView(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.allowFileAccess = false
                        settings.allowContentAccess = false
                        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                        CookieManager.getInstance().setAcceptCookie(true)
                        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                val u = request.url
                                if (!u.scheme.equals("https", ignoreCase = true)) return true
                                val host = u.host?.lowercase() ?: return true
                                val allowed = allowedSuffixes.any { host == it || host.endsWith(".$it") }
                                if (allowed) {
                                    currentHost = host
                                    return false
                                }
                                return true
                            }

                            override fun onPageFinished(view: WebView, url: String?) {
                                val host = runCatching { android.net.Uri.parse(url).host }.getOrNull()
                                if (!host.isNullOrBlank()) currentHost = host
                            }
                        }
                        loadUrl(startUrl)
                    }
                }
            )
        }
    }
}
