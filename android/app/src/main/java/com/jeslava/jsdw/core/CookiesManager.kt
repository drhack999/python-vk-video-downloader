package com.jeslava.jsdw.core

import android.content.Context
import android.net.Uri
import android.webkit.CookieManager
import java.io.File

class CookiesManager(private val context: Context) {
    // Strictly inside noBackupFilesDir (never uploaded to Google Drive backup or device transfer)
    private val cookiesDir = File(context.noBackupFilesDir, "cookies").apply { mkdirs() }
    private val importedFile = File(cookiesDir, "cookies.txt")
    private val vkWebFile = File(cookiesDir, "vk_webview_cookies.txt")
    private val igWebFile = File(cookiesDir, "ig_webview_cookies.txt")
    private val mergedFile = File(cookiesDir, "active_merged.txt")

    fun resolveCookieFileForUrl(url: String, config: AppConfig): File? {
        if (config.cookiesMode == CookiesMode.NONE) return null
        val platform = Platforms.detectPlatform(url)
        if (config.cookiesMode == CookiesMode.FILE) {
            return if (importedFile.exists() && isValidNetscape(importedFile)) importedFile else null
        }
        // AUTO mode: pick platform WebView cookies first, else imported cookies.txt
        return when (platform.key) {
            "vk" -> firstValid(vkWebFile, importedFile)
            "instagram" -> firstValid(igWebFile, importedFile)
            else -> firstValid(importedFile, vkWebFile, igWebFile)
        }
    }

    private fun firstValid(vararg files: File): File? =
        files.firstOrNull { it.exists() && isValidNetscape(it) }

    fun summary(config: AppConfig): String {
        if (config.cookiesMode == CookiesMode.NONE) return "off"
        val parts = mutableListOf<String>()
        if (vkWebFile.exists() && vkWebFile.length() > 0) parts.add("VK")
        if (igWebFile.exists() && igWebFile.length() > 0) parts.add("IG")
        if (importedFile.exists() && importedFile.length() > 0) parts.add("cookies.txt")
        return if (parts.isEmpty()) "none" else parts.joinToString(", ")
    }

    fun hasAnyCookies(): Boolean =
        (vkWebFile.exists() && vkWebFile.length() > 0) ||
            (igWebFile.exists() && igWebFile.length() > 0) ||
            (importedFile.exists() && importedFile.length() > 0)

    fun importFromUri(uri: Uri): Result<String> {
        return try {
            val content = context.contentResolver.openInputStream(uri)?.use { stream ->
                stream.readBytes().toString(Charsets.UTF_8)
            } ?: return Result.failure(IllegalArgumentException("Empty file"))
            if (!looksLikeNetscape(content)) {
                return Result.failure(IllegalArgumentException("Not a valid Netscape cookies.txt"))
            }
            importedFile.writeText(content, Charsets.UTF_8)
            rebuildMerged()
            Result.success("cookies.txt")
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun exportFromWebView(target: String): Result<Int> {
        return try {
            val cm = CookieManager.getInstance()
            cm.flush()
            val domains = when (target) {
                "vk" -> listOf(
                    "https://vk.com" to ".vk.com",
                    "https://vkvideo.ru" to ".vkvideo.ru",
                    "https://vk.ru" to ".vk.ru",
                    "https://id.vk.com" to ".vk.com"
                )
                "instagram" -> listOf(
                    "https://www.instagram.com" to ".instagram.com",
                    "https://instagram.com" to ".instagram.com"
                )
                else -> return Result.failure(IllegalArgumentException("Unknown target"))
            }

            val seen = LinkedHashSet<String>()
            val lines = mutableListOf("# Netscape HTTP Cookie File")
            val expiry = (System.currentTimeMillis() / 1000L) + 180L * 86400L

            for ((url, cookieDomain) in domains) {
                val raw = cm.getCookie(url) ?: continue
                for (pair in raw.split(';')) {
                    val idx = pair.indexOf('=')
                    if (idx <= 0) continue
                    val name = pair.substring(0, idx).trim()
                    val value = pair.substring(idx + 1).trim()
                    if (name.isEmpty()) continue
                    val key = "$cookieDomain|$name"
                    if (!seen.add(key)) continue
                    lines.add("$cookieDomain\tTRUE\t/\tTRUE\t$expiry\t$name\t$value")
                }
            }

            val count = lines.size - 1
            if (count <= 0) {
                return Result.failure(IllegalStateException("No session cookies found yet"))
            }
            val outFile = if (target == "vk") vkWebFile else igWebFile
            outFile.writeText(lines.joinToString("\n") + "\n", Charsets.UTF_8)
            rebuildMerged()
            Result.success(count)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun clearAll() {
        listOf(importedFile, vkWebFile, igWebFile, mergedFile).forEach {
            if (it.exists()) it.delete()
        }
        try {
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
        } catch (_: Exception) {
            // ignore on non-WebView contexts
        }
    }

    private fun rebuildMerged() {
        val seen = LinkedHashSet<String>()
        val out = mutableListOf("# Netscape HTTP Cookie File")
        for (f in listOf(vkWebFile, igWebFile, importedFile)) {
            if (!f.exists()) continue
            f.forEachLine(Charsets.UTF_8) { line ->
                val t = line.trim()
                if (t.isNotEmpty() && !t.startsWith("#")) {
                    if (seen.add(t)) out.add(t)
                } else if (t.startsWith("#HttpOnly_")) {
                    if (seen.add(t)) out.add(t)
                }
            }
        }
        if (out.size > 1) {
            mergedFile.writeText(out.joinToString("\n") + "\n", Charsets.UTF_8)
        }
    }

    private fun isValidNetscape(file: File): Boolean {
        return try {
            if (!file.isFile || file.length() == 0L) return false
            val buf = ByteArray(minOf(2048L, file.length()).toInt())
            file.inputStream().use { it.read(buf) }
            looksLikeNetscape(buf.toString(Charsets.UTF_8))
        } catch (_: Exception) {
            false
        }
    }

    private fun looksLikeNetscape(sample: String): Boolean {
        for (line in sample.lineSequence()) {
            val t = line.trim()
            if (t.isEmpty()) continue
            if (t.lowercase().contains("netscape http cookie file")) return true
            if (t.startsWith("#HttpOnly_") && t.split('\t').size >= 7) return true
            if (!t.startsWith("#") && t.split('\t').size >= 7) return true
        }
        return false
    }
}
