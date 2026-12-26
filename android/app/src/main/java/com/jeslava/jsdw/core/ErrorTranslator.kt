package com.jeslava.jsdw.core

object ErrorTranslator {
    fun translate(raw: String, s: UiStrings): String {
        val lower = raw.lowercase()
        if ((lower.contains("could not copy") && lower.contains("cookie")) ||
            lower.contains("failed to decrypt") ||
            lower.contains("database is locked") ||
            (lower.contains("permission") && lower.contains("cookie")) ||
            lower.contains("errno 13")
        ) return s.errBrowserLocked

        if (lower.contains("does not look like a netscape") || lower.contains("netscape format cookies")) {
            return s.errBadCookies
        }
        if (lower.contains("drm") || lower.contains("widevine") || lower.contains("playready") || lower.contains("fairplay") || lower.contains("protected content")) {
            return s.errDrm
        }
        if (lower.contains("http error 451") || lower.contains("not available in your country") || lower.contains("geo-restricted") || lower.contains("geo restricted") || lower.contains("blocked in your country") || lower.contains("unavailable for legal reasons")) {
            return s.errGeo
        }
        if (lower.contains("the json object must be str, bytes or bytearray, not dict") ||
            (lower.contains("odnoklassniki") && lower.contains("unable to extract")) ||
            lower.contains("unable to extract json-ld") ||
            lower.contains("unable to extract playlist url") ||
            lower.contains("feeddata") ||
            lower.contains("jsondecodeerror") ||
            lower.contains("i/o operation on closed file") ||
            lower.contains("please report this issue")
        ) return "${s.errOutdated} ($raw)"

        if (lower.contains("no video could be found") || lower.contains("no video formats found") || lower.contains("there is no video")) {
            return s.errPhotoOnly
        }
        if (lower.contains("429") || lower.contains("too many requests") || lower.contains("rate limit")) {
            return s.errRateLimit
        }
        if (lower.contains("instagram") && (lower.contains("401") || lower.contains("unauthorized") || lower.contains("login required") || lower.contains("private"))) {
            return s.errIgAuth
        }
        if (lower.contains("401 unauthorized") || lower.contains("http error 401")) {
            return s.errVkAuth
        }
        if (lower.contains("only available for registered users") ||
            lower.contains("video is private") ||
            lower.contains("this video is private") ||
            lower.contains("login required") ||
            lower.contains("sign in to confirm") ||
            lower.contains("sign in") ||
            lower.contains("access denied") ||
            lower.contains("http error 403") ||
            (lower.contains("cookies") && lower.contains("expired")) ||
            lower.contains("forbidden") ||
            lower.contains("challenge.html") ||
            (lower.contains("vk") && lower.contains("empty media response")) ||
            (lower.contains("vk") && lower.contains("unable to extract"))
        ) return s.errVkAuth

        if (lower.contains("unsupported url")) return "${s.errUnsupported} ($raw)"
        if (lower.contains("timed out") || lower.contains("connection reset") || lower.contains("connection refused") || lower.contains("unable to connect to proxy") || lower.contains("network is unreachable") || lower.contains("econnreset")) {
            return "${s.errNetwork} ($raw)"
        }
        if (lower == "cancelled" || lower.contains("download cancelled")) return s.errCancelled
        return "${s.errPrefix}$raw"
    }
}
