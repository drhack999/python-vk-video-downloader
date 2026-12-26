package com.jeslava.jsdw.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URI
import java.util.concurrent.TimeUnit

object NetworkService {
    private const val BROWSER_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    private val restrictedCountries = setOf("RU", "IR", "CN")

    val ruDirectDomains = listOf(
        "vk.com",
        "vkvideo.ru",
        "vk.ru",
        "m.vk.com",
        "rutube.ru",
        "ok.ru",
        "odnoklassniki.ru",
        "dzen.ru",
        "my.mail.ru",
        "video.mail.ru",
        "mail.ru",
        "1tv.ru",
        "smotrim.ru",
        "ntv.ru",
        "pikabu.ru",
        "ya.ru",
        "yandex.ru",
        "yandex.net"
    )

    private val yandexHostRegex = Regex("""(^|\.)yandex\.[a-z.]+$""")
    private val json = Json { ignoreUnknownKeys = true }

    private val baseClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(6, TimeUnit.SECONDS)
        .writeTimeout(6, TimeUnit.SECONDS)
        .followRedirects(false)
        .build()

    fun isRuDomain(hostname: String): Boolean {
        val host = hostname.lowercase().removePrefix("www.")
        if (host.isBlank()) return false
        if (yandexHostRegex.containsMatchIn(host)) return true
        return ruDirectDomains.any { host == it || host.endsWith(".$it") }
    }

    fun shouldBypassProxyForUrl(url: String, bypassRuProxy: Boolean): Boolean {
        if (!bypassRuProxy) return false
        return try {
            val host = URI(url).host ?: return false
            isRuDomain(host)
        } catch (_: Exception) {
            false
        }
    }

    fun resolveEffectiveProxy(url: String, proxyUrl: String, bypassRuProxy: Boolean): String {
        val clean = proxyUrl.trim()
        if (clean.isEmpty()) return ""
        return if (shouldBypassProxyForUrl(url, bypassRuProxy)) "" else clean
    }

    fun buildClient(proxyUrl: String, readTimeoutSec: Long = 25, followRedirects: Boolean = true): OkHttpClient {
        val builder = OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(readTimeoutSec, TimeUnit.SECONDS)
            .writeTimeout(readTimeoutSec, TimeUnit.SECONDS)
            .followRedirects(followRedirects)
            .followSslRedirects(followRedirects)

        val clean = proxyUrl.trim()
        if (clean.isNotEmpty()) {
            try {
                val uri = URI(if (clean.contains("://")) clean else "http://$clean")
                val host = uri.host
                val port = if (uri.port > 0) uri.port else 10808
                if (!host.isNullOrBlank()) {
                    val type = if (uri.scheme?.lowercase()?.startsWith("socks") == true) {
                        Proxy.Type.SOCKS
                    } else {
                        Proxy.Type.HTTP
                    }
                    builder.proxy(Proxy(type, InetSocketAddress(host, port)))
                }
            } catch (_: Exception) {
                // fallback to direct if proxy string is malformed
            }
        }
        return builder.build()
    }

    fun isValidPublicIp(ip: String): Boolean {
        val t = ip.trim()
        if (t.isEmpty()) return false
        if (Regex("""^\d{1,3}(\.\d{1,3}){3}$""").matches(t)) {
            val p = t.split('.').mapNotNull { it.toIntOrNull() }
            if (p.size != 4 || p.any { it !in 0..255 }) return false
            val (a, b) = p[0] to p[1]
            if (a == 0 || a == 10 || a == 127) return false
            if (a == 169 && b == 254) return false
            if (a == 172 && b in 16..31) return false
            if (a == 192 && b == 168) return false
            if (a == 198 && (b == 18 || b == 19)) return false
            if (a >= 224) return false
            return true
        }
        if (t.contains(':')) {
            val l = t.lowercase()
            if (l == "::" || l == "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80:")) return false
            return Regex("""^[0-9a-f:]+$""").matches(l)
        }
        return false
    }

    fun maskIp(ip: String): String {
        val t = ip.trim()
        if (Regex("""^\d{1,3}(\.\d{1,3}){3}$""").matches(t)) {
            val p = t.split('.')
            return "${p[0]}.${p[1]}.*.*"
        }
        if (t.contains(':')) {
            val p = t.split(':').filter { it.isNotEmpty() }
            return "${p.take(2).joinToString(":").ifEmpty { "::" }}:*"
        }
        return "*.*.*.*"
    }

    private fun cleanCountry(value: String?): String? {
        val u = value?.trim()?.uppercase() ?: return null
        return if (Regex("""^[A-Z]{2}$""").matches(u)) u else null
    }

    fun classifyRouting(global: IpProbe?, ru: IpProbe?): RoutingVerdict {
        if (global == null) return RoutingVerdict(RoutingStatus.UNAVAILABLE, false, false)
        val gC = global.country?.uppercase()
        val rC = ru?.country?.uppercase()
        val sameIp = ru != null && ru.ip == global.ip
        if (gC == "IR" || gC == "CN") return RoutingVerdict(RoutingStatus.RESTRICTED_OTHER, true, sameIp)
        if (gC == "RU") {
            return if (ru == null || rC == "RU") {
                RoutingVerdict(RoutingStatus.DIRECT_RU, true, sameIp)
            } else {
                RoutingVerdict(RoutingStatus.RESTRICTED_OTHER, true, sameIp)
            }
        }
        if (gC != null && gC in restrictedCountries) {
            return RoutingVerdict(RoutingStatus.RESTRICTED_OTHER, true, sameIp)
        }
        if (ru == null) return RoutingVerdict(RoutingStatus.GLOBAL_ONLY, false, false)
        if (sameIp) return RoutingVerdict(RoutingStatus.NOT_SPLIT, false, true)
        if (rC == "RU") return RoutingVerdict(RoutingStatus.SPLIT_OK, false, false)
        return RoutingVerdict(RoutingStatus.NOT_SPLIT, false, false)
    }

    private suspend fun getText(client: OkHttpClient, url: String, headers: Map<String, String> = emptyMap()): Pair<Int, Pair<String, Long>>? =
        withContext(Dispatchers.IO) {
            try {
                val reqBuilder = Request.Builder().url(url).get()
                for ((k, v) in headers) reqBuilder.header(k, v)
                val start = System.currentTimeMillis()
                client.newCall(reqBuilder.build()).execute().use { res ->
                    val ms = (System.currentTimeMillis() - start).coerceAtLeast(1)
                    val body = res.body?.string() ?: ""
                    res.code to (body to ms)
                }
            } catch (_: Exception) {
                null
            }
        }

    private suspend fun lookupCountry(client: OkHttpClient, ip: String): Triple<String?, String?, String?> {
        if (!isValidPublicIp(ip)) return Triple(null, null, null)
        // ipinfo.io
        getText(client, "https://ipinfo.io/$ip/json", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val c = cleanCountry(obj["country"]?.jsonPrimitive?.content)
                    if (c != null) return Triple(c, obj["city"]?.jsonPrimitive?.content, obj["org"]?.jsonPrimitive?.content)
                }
            }
        }
        // ipwho.is
        getText(client, "https://ipwho.is/$ip", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    if (obj["success"]?.jsonPrimitive?.booleanOrNull != false) {
                        val c = cleanCountry(obj["country_code"]?.jsonPrimitive?.content)
                        if (c != null) return Triple(c, obj["city"]?.jsonPrimitive?.content, null)
                    }
                }
            }
        }
        // api.country.is
        getText(client, "https://api.country.is/$ip", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val c = cleanCountry(obj["country"]?.jsonPrimitive?.content)
                    if (c != null) return Triple(c, null, null)
                }
            }
        }
        return Triple(null, null, null)
    }

    private suspend fun probeGlobalIp(client: OkHttpClient): IpProbe? {
        // 1. ipwho.is
        getText(client, "https://ipwho.is/", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val ok = obj["success"]?.jsonPrimitive?.booleanOrNull != false
                    val ip = obj["ip"]?.jsonPrimitive?.content ?: ""
                    if (ok && isValidPublicIp(ip)) {
                        return IpProbe(
                            ip = ip,
                            country = cleanCountry(obj["country_code"]?.jsonPrimitive?.content),
                            city = obj["city"]?.jsonPrimitive?.content,
                            org = obj["connection"]?.jsonObject?.get("isp")?.jsonPrimitive?.content,
                            source = "ipwho.is",
                            latencyMs = pair.second
                        )
                    }
                }
            }
        }
        // 2. free.freeipapi.com
        getText(client, "https://free.freeipapi.com/api/v1/json", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val ip = obj["ipAddress"]?.jsonPrimitive?.content ?: ""
                    if (isValidPublicIp(ip)) {
                        return IpProbe(
                            ip = ip,
                            country = cleanCountry(obj["countryCode"]?.jsonPrimitive?.content),
                            city = obj["cityName"]?.jsonPrimitive?.content,
                            org = obj["asnOrganization"]?.jsonPrimitive?.content,
                            source = "freeipapi",
                            latencyMs = pair.second
                        )
                    }
                }
            }
        }
        // 3. ipinfo.io
        getText(client, "https://ipinfo.io/json", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val ip = obj["ip"]?.jsonPrimitive?.content ?: ""
                    if (isValidPublicIp(ip)) {
                        return IpProbe(
                            ip = ip,
                            country = cleanCountry(obj["country"]?.jsonPrimitive?.content),
                            city = obj["city"]?.jsonPrimitive?.content,
                            org = obj["org"]?.jsonPrimitive?.content,
                            source = "ipinfo.io",
                            latencyMs = pair.second
                        )
                    }
                }
            }
        }
        // 4. Cloudflare trace
        getText(client, "https://www.cloudflare.com/cdn-cgi/trace")?.let { (code, pair) ->
            if (code in 200..299) {
                var ip: String? = null
                var loc: String? = null
                for (line in pair.first.lineSequence()) {
                    val idx = line.indexOf('=')
                    if (idx <= 0) continue
                    val k = line.substring(0, idx).trim()
                    val v = line.substring(idx + 1).trim()
                    if (k == "ip" && isValidPublicIp(v)) ip = v
                    if (k == "loc") loc = cleanCountry(v)
                }
                if (ip != null) {
                    return IpProbe(ip = ip, country = loc, source = "cloudflare", latencyMs = pair.second)
                }
            }
        }
        // 5. api.country.is
        getText(client, "https://api.country.is/", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val ip = obj["ip"]?.jsonPrimitive?.content ?: ""
                    if (isValidPublicIp(ip)) {
                        return IpProbe(
                            ip = ip,
                            country = cleanCountry(obj["country"]?.jsonPrimitive?.content),
                            source = "country.is",
                            latencyMs = pair.second
                        )
                    }
                }
            }
        }
        return null
    }

    private suspend fun probeRuIp(client: OkHttpClient, geoClient: OkHttpClient): IpProbe? {
        // 1. api.ipgeo.ru
        getText(client, "https://api.ipgeo.ru/", mapOf("Accept" to "application/json"))?.let { (code, pair) ->
            if (code in 200..299) {
                runCatching {
                    val obj = json.parseToJsonElement(pair.first).jsonObject
                    val ok = obj["ok"]?.jsonPrimitive?.booleanOrNull != false
                    val ip = obj["ip"]?.jsonPrimitive?.content ?: ""
                    if (ok && isValidPublicIp(ip)) {
                        val dc = cleanCountry(obj["country"]?.jsonPrimitive?.content)
                        val geo = if (dc != null) Triple(dc, null, null) else lookupCountry(geoClient, ip)
                        return IpProbe(
                            ip = ip,
                            country = geo.first,
                            city = geo.second,
                            org = geo.third,
                            source = "api.ipgeo.ru",
                            latencyMs = pair.second
                        )
                    }
                }
            }
        }
        // 2. ipv4-internet.yandex.net (requires Origin/Referer/UA or returns 127.0.0.1)
        getText(
            client,
            "https://ipv4-internet.yandex.net/api/v0/ip",
            mapOf(
                "User-Agent" to BROWSER_UA,
                "Origin" to "https://yandex.ru",
                "Referer" to "https://yandex.ru/internet/",
                "Accept" to "application/json, text/plain, */*"
            )
        )?.let { (code, pair) ->
            if (code in 200..299) {
                val ip = pair.first.trim().trim('"')
                if (isValidPublicIp(ip)) {
                    val geo = lookupCountry(geoClient, ip)
                    return IpProbe(
                        ip = ip,
                        country = geo.first,
                        city = geo.second,
                        org = geo.third,
                        source = "yandex.net",
                        latencyMs = pair.second
                    )
                }
            }
        }
        return null
    }

    private suspend fun probeEndpoint(
        client: OkHttpClient,
        key: String,
        label: String,
        url: String,
        headOnly: Boolean,
        accept: (Int) -> Boolean
    ): ReachabilityItem = withContext(Dispatchers.IO) {
        val start = System.currentTimeMillis()
        try {
            val rb = Request.Builder().url(url).header("User-Agent", BROWSER_UA)
            if (headOnly) rb.head() else rb.get()
            client.newCall(rb.build()).execute().use { res ->
                val ms = (System.currentTimeMillis() - start).coerceAtLeast(1)
                ReachabilityItem(key, label, accept(res.code), res.code, ms)
            }
        } catch (_: Exception) {
            val ms = (System.currentTimeMillis() - start).coerceAtLeast(1)
            ReachabilityItem(key, label, false, null, ms)
        }
    }

    suspend fun diagnose(proxyUrl: String = "", bypassRuProxy: Boolean = true): NetworkReport = coroutineScope {
        val globalClient = if (proxyUrl.isNotBlank()) buildClient(proxyUrl, readTimeoutSec = 5, followRedirects = false) else baseClient
        val ruClient = if (proxyUrl.isNotBlank() && !bypassRuProxy) globalClient else baseClient

        val g = async { probeGlobalIp(globalClient) }
        val r = async { probeRuIp(ruClient, globalClient) }
        val yt = async { probeEndpoint(globalClient, "youtube", "YouTube", "https://www.youtube.com/generate_204", false) { it == 204 || it in 200..399 } }
        val ig = async { probeEndpoint(globalClient, "instagram", "Instagram", "https://www.instagram.com/", true) { it in 200..499 } }
        val tt = async { probeEndpoint(globalClient, "tiktok", "TikTok", "https://www.tiktok.com/", true) { it in 200..499 } }

        val gRes = g.await()
        val rRes = r.await()
        NetworkReport(
            checkedAt = System.currentTimeMillis(),
            global = gRes,
            ru = rRes,
            reachability = listOf(yt.await(), ig.await(), tt.await()),
            verdict = classifyRouting(gRes, rRes)
        )
    }
}
