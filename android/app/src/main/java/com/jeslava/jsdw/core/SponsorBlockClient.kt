package com.jeslava.jsdw.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request
import java.net.URI
import java.net.URLEncoder

data class SkipSegment(
    val startSec: Double,
    val endSec: Double,
    val category: String
)

object SponsorBlockClient {
    private val json = Json { ignoreUnknownKeys = true }

    fun extractYouTubeVideoId(url: String): String? {
        return try {
            val uri = URI(url.trim())
            val host = uri.host?.lowercase()?.removePrefix("www.")?.removePrefix("m.") ?: return null
            if (host == "youtu.be") {
                return uri.path?.trim('/')?.substringBefore('/')?.takeIf { it.length in 6..20 }
            }
            if (host == "youtube.com" || host == "music.youtube.com") {
                val query = uri.rawQuery ?: ""
                if (query.isNotBlank()) {
                    for (pair in query.split('&')) {
                        val k = pair.substringBefore('=')
                        if (k == "v") {
                            val v = pair.substringAfter('=', "").takeIf { it.length in 6..20 }
                            if (v != null) return v
                        }
                    }
                }
                val path = uri.path ?: ""
                val m = Regex("""^/(?:shorts|live|embed)/([A-Za-z0-9_-]{6,20})""").find(path)
                if (m != null) return m.groupValues[1]
            }
            null
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchSkipSegments(
        url: String,
        categories: Set<String>,
        proxyUrl: String = ""
    ): List<SkipSegment> = withContext(Dispatchers.IO) {
        if (categories.isEmpty()) return@withContext emptyList()
        val videoId = extractYouTubeVideoId(url) ?: return@withContext emptyList()
        try {
            val catsJson = categories.joinToString(",", "[", "]") { "\"$it\"" }
            val encodedCats = URLEncoder.encode(catsJson, "UTF-8")
            val apiUrl = "https://sponsor.ajay.app/api/skipSegments?videoID=$videoId&categories=$encodedCats"
            val client = NetworkService.buildClient(proxyUrl, readTimeoutSec = 5, followRedirects = true)
            val req = Request.Builder()
                .url(apiUrl)
                .header("Accept", "application/json")
                .header("User-Agent", "js-dw/3.0.2")
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@withContext emptyList()
                val body = res.body?.string() ?: return@withContext emptyList()
                val arr = json.parseToJsonElement(body).jsonArray
                val raw = arr.mapNotNull { el ->
                    val obj = el.jsonObject
                    val action = obj["actionType"]?.jsonPrimitive?.content ?: "skip"
                    if (action != "skip") return@mapNotNull null
                    val seg = obj["segment"]?.jsonArray ?: return@mapNotNull null
                    if (seg.size < 2) return@mapNotNull null
                    val s = seg[0].jsonPrimitive.doubleOrNull ?: return@mapNotNull null
                    val e = seg[1].jsonPrimitive.doubleOrNull ?: return@mapNotNull null
                    if (e <= s + 0.3) return@mapNotNull null
                    val cat = obj["category"]?.jsonPrimitive?.content ?: "sponsor"
                    SkipSegment(s, e, cat)
                }
                mergeSegments(raw)
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun mergeSegments(segments: List<SkipSegment>): List<SkipSegment> {
        if (segments.isEmpty()) return emptyList()
        val sorted = segments.sortedBy { it.startSec }
        val merged = mutableListOf<SkipSegment>()
        for (seg in sorted) {
            val last = merged.lastOrNull()
            if (last != null && seg.startSec <= last.endSec + 0.25) {
                merged[merged.lastIndex] = last.copy(endSec = maxOf(last.endSec, seg.endSec))
            } else {
                merged.add(seg)
            }
        }
        return merged
    }
}
