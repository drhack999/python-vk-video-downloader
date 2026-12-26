package com.jeslava.jsdw.core

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request
import java.io.File

@Serializable
private data class UpdateCache(
    val checkedAt: Long,
    val latestVersion: String,
    val releaseUrl: String
)

class UpdateChecker(context: Context) {
    private val cacheFile = File(context.cacheDir, "update_cache.json")
    private val json = Json { ignoreUnknownKeys = true }
    private val apiUrl = "https://api.github.com/repos/drhack999/js-dw/releases/latest"
    private val latestUrl = "https://github.com/drhack999/js-dw/releases/latest"
    private val ttlMs = 12L * 60L * 60L * 1000L

    private fun normalize(tag: String): String = tag.trim().removePrefix("v").removePrefix("V")

    private fun isNewer(current: String, candidate: String): Boolean {
        val c1 = normalize(current).split('.').map { it.toIntOrNull() ?: 0 }
        val c2 = normalize(candidate).split('.').map { it.toIntOrNull() ?: 0 }
        val len = maxOf(c1.size, c2.size, 3)
        for (i in 0 until len) {
            val a = c1.getOrElse(i) { 0 }
            val b = c2.getOrElse(i) { 0 }
            if (b > a) return true
            if (b < a) return false
        }
        return false
    }

    suspend fun check(currentVersion: String, proxyUrl: String = "", force: Boolean = false): UpdateInfo? =
        withContext(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            if (!force && cacheFile.exists()) {
                runCatching {
                    val cached = json.decodeFromString<UpdateCache>(cacheFile.readText(Charsets.UTF_8))
                    if (now - cached.checkedAt in 0 until ttlMs) {
                        return@withContext UpdateInfo(
                            currentVersion,
                            cached.latestVersion,
                            cached.releaseUrl,
                            isNewer(currentVersion, cached.latestVersion)
                        )
                    }
                }
            }

            val client = NetworkService.buildClient(proxyUrl, readTimeoutSec = 5, followRedirects = false)

            // Primary: GitHub API
            runCatching {
                val req = Request.Builder()
                    .url(apiUrl)
                    .header("Accept", "application/vnd.github+json")
                    .header("User-Agent", "js-dw/$currentVersion")
                    .build()
                client.newCall(req).execute().use { res ->
                    if (res.isSuccessful) {
                        val obj = json.parseToJsonElement(res.body?.string() ?: "").jsonObject
                        val tag = obj["tag_name"]?.jsonPrimitive?.content ?: ""
                        val url = obj["html_url"]?.jsonPrimitive?.content ?: latestUrl
                        if (tag.isNotBlank()) {
                            val ver = normalize(tag)
                            saveCache(now, ver, url)
                            return@withContext UpdateInfo(currentVersion, ver, url, isNewer(currentVersion, ver))
                        }
                    }
                }
            }

            // Fallback: HEAD redirect
            runCatching {
                val req = Request.Builder()
                    .url(latestUrl)
                    .head()
                    .header("User-Agent", "js-dw/$currentVersion")
                    .build()
                client.newCall(req).execute().use { res ->
                    val loc = res.header("Location") ?: ""
                    val match = Regex("""/releases/tag/([^/?#]+)""", RegexOption.IGNORE_CASE).find(loc)
                    if (match != null) {
                        val ver = normalize(match.groupValues[1])
                        val url = if (loc.startsWith("http")) loc else latestUrl
                        saveCache(now, ver, url)
                        return@withContext UpdateInfo(currentVersion, ver, url, isNewer(currentVersion, ver))
                    }
                }
            }
            null
        }

    private fun saveCache(now: Long, ver: String, url: String) {
        runCatching {
            cacheFile.writeText(json.encodeToString(UpdateCache(now, ver, url)), Charsets.UTF_8)
        }
    }
}
