package com.jeslava.jsdw.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.FormBody
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.math.BigInteger
import java.net.URI

/**
 * Direct HTTP fallbacks ported from desktop JS DW v3.0.2:
 * - Instagram anonymous PolarisLoggedOut GraphQL query (never sends user cookies)
 * - TikTok /photo/ slideshow parser (__UNIVERSAL_DATA_FOR_REHYDRATION__ / SIGI_STATE)
 */
object FallbackDownloaders {
    private const val ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
    private const val IG_APP_ID = "936619743392459"
    private const val IG_POST_DOC_ID = "27130156389949648"
    private const val BROWSER_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    private val json = Json { ignoreUnknownKeys = true }

    private fun extractInstagramShortcode(url: String): String? {
        return try {
            val uri = URI(url)
            val host = uri.host?.lowercase() ?: return null
            if (!host.contains("instagram.com") && !host.contains("instagr.am")) return null
            Regex("""^/(?:p|reel|reels|tv|share)/([A-Za-z0-9_-]+)""").find(uri.path ?: "")?.groupValues?.get(1)
        } catch (_: Exception) {
            null
        }
    }

    private fun shortcodeToMediaId(shortcode: String): String {
        var id = BigInteger.ZERO
        val base = BigInteger.valueOf(64L)
        for (ch in shortcode) {
            val idx = ALPHABET.indexOf(ch)
            require(idx >= 0) { "Invalid Instagram shortcode char: $ch" }
            id = id.multiply(base).add(BigInteger.valueOf(idx.toLong()))
        }
        return id.toString()
    }

    private fun extractLsdToken(html: String): String? {
        val eqmc = Regex("""<script\b[^>]*\bid="__eqmc"[^>]*>([\s\S]*?)</script>""", RegexOption.IGNORE_CASE).find(html)
        if (eqmc != null) {
            runCatching {
                val obj = json.parseToJsonElement(eqmc.groupValues[1]).jsonObject
                val l = obj["l"]?.jsonPrimitive?.contentOrNull
                if (!l.isNullOrBlank()) return l
            }
        }
        return Regex("""\["LSD",\[\],\{"token":"([^"]+)"""").find(html)?.groupValues?.get(1)
    }

    private data class Slide(val url: String, val isVideo: Boolean, val ext: String)

    private fun inferExt(url: String, isVideo: Boolean, contentType: String?): String {
        if (isVideo) return "mp4"
        val ct = (contentType ?: "").lowercase()
        if (ct.contains("png")) return "png"
        if (ct.contains("webp")) return "webp"
        if (ct.contains("jpeg") || ct.contains("jpg")) return "jpg"
        if (Regex("""\.png(\?|$)""", RegexOption.IGNORE_CASE).containsMatchIn(url)) return "png"
        if (Regex("""\.webp(\?|$)""", RegexOption.IGNORE_CASE).containsMatchIn(url)) return "webp"
        return "jpg"
    }

    private fun bestUrlFromList(arr: JsonArray?): String? {
        if (arr == null || arr.isEmpty()) return null
        return arr.mapNotNull { it as? JsonObject }
            .mapNotNull { obj ->
                val u = obj["url"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                if (!u.startsWith("http")) return@mapNotNull null
                val area = (obj["width"]?.jsonPrimitive?.intOrNull ?: 0) * (obj["height"]?.jsonPrimitive?.intOrNull ?: 0)
                area to u
            }
            .maxByOrNull { it.first }
            ?.second
    }

    private fun parseIgSlides(payload: String, includeVideos: Boolean): List<Slide> {
        val root = json.parseToJsonElement(payload).jsonObject
        val data = root["data"]?.jsonObject ?: return emptyList()
        val media = (data["xig_polaris_media"] ?: data["xdt_shortcode_media"] ?: data["shortcode_media"])?.jsonObject
            ?: return emptyList()
        val inner = media["if_not_gated_logged_out"]?.jsonObject ?: media
        val carousel = inner["carousel_media"]?.jsonArray
        val rawItems = if (carousel != null && carousel.isNotEmpty()) {
            carousel.mapNotNull { it as? JsonObject }
        } else {
            listOf(inner)
        }
        val slides = mutableListOf<Slide>()
        for (item in rawItems) {
            val videoUrl = bestUrlFromList(item["video_versions"]?.jsonArray)
                ?: item["video_url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") }
            if (videoUrl != null) {
                if (includeVideos) slides.add(Slide(videoUrl, true, "mp4"))
                continue
            }
            val imgUrl = bestUrlFromList(item["image_versions2"]?.jsonObject?.get("candidates")?.jsonArray)
                ?: item["display_uri"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") }
                ?: item["display_url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") }
            if (imgUrl != null) {
                slides.add(Slide(imgUrl, false, inferExt(imgUrl, false, null)))
            }
        }
        return slides
    }

    suspend fun downloadInstagramPublic(
        url: String,
        outDir: File,
        proxyUrl: String,
        bypassRuProxy: Boolean,
        includeVideos: Boolean,
        onProgress: (Int, Int) -> Unit,
        isCancelled: () -> Boolean
    ): Result<List<File>> = withContext(Dispatchers.IO) {
        try {
            val shortcode = extractInstagramShortcode(url)
                ?: return@withContext Result.failure(IllegalArgumentException("Instagram 401: invalid post URL"))
            val mediaId = shortcodeToMediaId(shortcode)
            val effectiveProxy = NetworkService.resolveEffectiveProxy(url, proxyUrl, bypassRuProxy)
            val client = NetworkService.buildClient(effectiveProxy, readTimeoutSec = 25, followRedirects = true)
            val cleanUrl = "https://www.instagram.com/p/$shortcode/"

            // 1. Anonymous session cookies + LSD token (strictly no user cookies)
            val homeReq = Request.Builder()
                .url("https://www.instagram.com/")
                .header("User-Agent", BROWSER_UA)
                .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                .header("Accept-Language", "en-US,en;q=0.9")
                .build()

            val (cookieHeader, csrf, lsd) = client.newCall(homeReq).execute().use { res ->
                val setCookies = res.headers("Set-Cookie").map { it.substringBefore(';') }
                val cHeader = setCookies.joinToString("; ")
                val cToken = setCookies.firstOrNull { it.startsWith("csrftoken=") }?.substringAfter('=') ?: ""
                val token = extractLsdToken(res.body?.string() ?: "") ?: ""
                Triple(cHeader, cToken, token)
            }
            if (lsd.isBlank()) {
                return@withContext Result.failure(IllegalStateException("Instagram 401 Unauthorized: login required"))
            }

            // 2. PolarisLoggedOut GraphQL query
            val form = FormBody.Builder()
                .add("lsd", lsd)
                .add("variables", """{"media_id":"$mediaId"}""")
                .add("doc_id", IG_POST_DOC_ID)
                .add("fb_api_req_friendly_name", "PolarisLoggedOutDesktopWWWPostRootContentQuery")
                .add("fb_api_caller_class", "RelayModern")
                .add("server_timestamps", "true")
                .build()

            val gqlReqBuilder = Request.Builder()
                .url("https://www.instagram.com/api/graphql")
                .post(form)
                .header("User-Agent", BROWSER_UA)
                .header("Accept", "*/*")
                .header("Accept-Language", "en-US,en;q=0.9")
                .header("X-IG-App-ID", IG_APP_ID)
                .header("X-IG-WWW-Claim", "0")
                .header("X-FB-Friendly-Name", "PolarisLoggedOutDesktopWWWPostRootContentQuery")
                .header("X-FB-LSD", lsd)
                .header("X-CSRFToken", csrf)
                .header("X-Requested-With", "XMLHttpRequest")
                .header("Sec-Fetch-Site", "same-origin")
                .header("Sec-Fetch-Mode", "cors")
                .header("Sec-Fetch-Dest", "empty")
                .header("Origin", "https://www.instagram.com")
                .header("Referer", cleanUrl)
            if (cookieHeader.isNotBlank()) gqlReqBuilder.header("Cookie", cookieHeader)

            val gqlText = client.newCall(gqlReqBuilder.build()).execute().use { res ->
                if (res.code == 401 || res.code == 403) {
                    return@withContext Result.failure(IllegalStateException("Instagram ${res.code} Unauthorized: login required"))
                }
                res.body?.string() ?: ""
            }
            if (!gqlText.trimStart().startsWith("{")) {
                return@withContext Result.failure(IllegalStateException("Instagram 401 Unauthorized: login required"))
            }

            val slides = parseIgSlides(gqlText, includeVideos)
            if (slides.isEmpty()) {
                return@withContext Result.failure(IllegalStateException("Instagram 401 Unauthorized: post is private or requires login"))
            }

            outDir.mkdirs()
            val files = mutableListOf<File>()
            slides.forEachIndexed { idx, slide ->
                if (isCancelled()) return@withContext Result.failure(IllegalStateException("cancelled"))
                val req = Request.Builder()
                    .url(slide.url)
                    .header("User-Agent", BROWSER_UA)
                    .header("Referer", "https://www.instagram.com/")
                    .build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("HTTP ${res.code} downloading Instagram slide")
                    val ext = inferExt(slide.url, slide.isVideo, res.header("Content-Type"))
                    val file = File(outDir, "%02d.%s".format(idx + 1, ext))
                    res.body?.byteStream()?.use { inp -> FileOutputStream(file).use { out -> inp.copyTo(out) } }
                    files.add(file)
                }
                onProgress(files.size, slides.size)
            }
            Result.success(files)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun pickTikTokImageUrl(entry: JsonObject): String? {
        val nested = entry["imageURL"]?.jsonObject?.get("urlList")?.jsonArray
        nested?.firstOrNull { it.jsonPrimitive.contentOrNull?.startsWith("http") == true }?.let {
            return it.jsonPrimitive.content
        }
        val direct = entry["urlList"]?.jsonArray
        direct?.firstOrNull { it.jsonPrimitive.contentOrNull?.startsWith("http") == true }?.let {
            return it.jsonPrimitive.content
        }
        return null
    }

    suspend fun downloadTikTokSlideshow(
        url: String,
        outDir: File,
        proxyUrl: String,
        bypassRuProxy: Boolean,
        includeAudio: Boolean,
        onProgress: (Int, Int) -> Unit,
        isCancelled: () -> Boolean
    ): Result<List<File>> = withContext(Dispatchers.IO) {
        try {
            val effectiveProxy = NetworkService.resolveEffectiveProxy(url, proxyUrl, bypassRuProxy)
            val client = NetworkService.buildClient(effectiveProxy, readTimeoutSec = 25, followRedirects = true)

            val html = client.newCall(
                Request.Builder()
                    .url(url)
                    .header("User-Agent", BROWSER_UA)
                    .header("Referer", "https://www.tiktok.com/")
                    .build()
            ).execute().use { res ->
                if (!res.isSuccessful) error("HTTP ${res.code} loading TikTok page")
                res.body?.string() ?: ""
            }

            val itemStruct = runCatching {
                val m = Regex("""<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)</script>""", RegexOption.IGNORE_CASE).find(html)
                    ?: return@runCatching null
                val data = json.parseToJsonElement(m.groupValues[1]).jsonObject
                data["__DEFAULT_SCOPE__"]?.jsonObject
                    ?.get("webapp.video-detail")?.jsonObject
                    ?.get("itemInfo")?.jsonObject
                    ?.get("itemStruct")?.jsonObject
            }.getOrNull() ?: runCatching {
                val m = Regex("""<script[^>]*id="SIGI_STATE"[^>]*>([\s\S]*?)</script>""", RegexOption.IGNORE_CASE).find(html)
                    ?: return@runCatching null
                val data = json.parseToJsonElement(m.groupValues[1]).jsonObject
                data["ItemModule"]?.jsonObject?.values?.firstOrNull()?.jsonObject
            }.getOrNull()

            if (itemStruct == null) {
                return@withContext Result.failure(IllegalStateException("TikTok slideshow JSON not found"))
            }

            val images = itemStruct["imagePost"]?.jsonObject?.get("images")?.jsonArray
                ?.mapNotNull { it as? JsonObject }
                ?.mapNotNull { pickTikTokImageUrl(it) }
                ?: emptyList()
            val audioUrl = itemStruct["music"]?.jsonObject?.get("playUrl")?.jsonPrimitive?.contentOrNull
                ?.takeIf { it.startsWith("http") }

            if (images.isEmpty() && (!includeAudio || audioUrl == null)) {
                return@withContext Result.failure(IllegalStateException("TikTok slideshow images missing"))
            }

            outDir.mkdirs()
            val total = images.size + if (includeAudio && audioUrl != null) 1 else 0
            val files = mutableListOf<File>()

            images.forEachIndexed { idx, imgUrl ->
                if (isCancelled()) return@withContext Result.failure(IllegalStateException("cancelled"))
                val req = Request.Builder()
                    .url(imgUrl)
                    .header("User-Agent", BROWSER_UA)
                    .header("Referer", "https://www.tiktok.com/")
                    .build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("HTTP ${res.code} fetching TikTok image")
                    val ext = inferExt(imgUrl, false, res.header("Content-Type"))
                    val file = File(outDir, "%02d.%s".format(idx + 1, ext))
                    res.body?.byteStream()?.use { inp -> FileOutputStream(file).use { out -> inp.copyTo(out) } }
                    files.add(file)
                }
                onProgress(files.size, total)
            }

            if (includeAudio && audioUrl != null) {
                if (isCancelled()) return@withContext Result.failure(IllegalStateException("cancelled"))
                val req = Request.Builder()
                    .url(audioUrl)
                    .header("User-Agent", BROWSER_UA)
                    .header("Referer", "https://www.tiktok.com/")
                    .build()
                client.newCall(req).execute().use { res ->
                    if (res.isSuccessful) {
                        val ext = if ((res.header("Content-Type") ?: "").contains("mp4")) "m4a" else "mp3"
                        val file = File(outDir, "audio.$ext")
                        res.body?.byteStream()?.use { inp -> FileOutputStream(file).use { out -> inp.copyTo(out) } }
                        files.add(file)
                    }
                }
                onProgress(files.size, total)
            }
            Result.success(files)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
