package com.jeslava.jsdw.core

import android.content.Context
import com.chaquo.python.PyObject
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File

interface PyProgressCallback {
    fun onProgress(percent: Float, speed: String, eta: String, stage: String)
}

sealed class PyDownloadResult {
    data class SingleFiles(
        val files: List<File>,
        val title: String,
        val stem: String,
        val ext: String,
        val isAudio: Boolean,
        val needsAudioExtract: Boolean
    ) : PyDownloadResult()

    data class MuxNeeded(
        val videoFile: File,
        val audioFile: File,
        val outputExt: String,
        val title: String,
        val stem: String
    ) : PyDownloadResult()

    data class Error(val message: String) : PyDownloadResult()
}

class PythonBridge(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true }

    @Synchronized
    private fun module(): PyObject {
        if (!Python.isStarted()) {
            Python.start(AndroidPlatform(context))
        }
        return Python.getInstance().getModule("jsdw_engine")
    }

    suspend fun applyEnginePaths(ytdlpDir: String, gdlDir: String): EngineVersions = withContext(Dispatchers.IO) {
        runCatching {
            val raw = module().callAttr("set_engine_paths", ytdlpDir, gdlDir).toString()
            parseVersions(raw)
        }.getOrDefault(EngineVersions())
    }

    suspend fun getVersions(): EngineVersions = withContext(Dispatchers.IO) {
        runCatching {
            val raw = module().callAttr("get_versions").toString()
            parseVersions(raw)
        }.getOrDefault(EngineVersions())
    }

    private fun parseVersions(raw: String): EngineVersions {
        val obj = json.parseToJsonElement(raw).jsonObject
        return EngineVersions(
            ytDlp = obj["yt_dlp"]?.jsonPrimitive?.contentOrNull ?: "unknown",
            galleryDl = obj["gallery_dl"]?.jsonPrimitive?.contentOrNull ?: "unknown",
            python = obj["python"]?.jsonPrimitive?.contentOrNull ?: "3.14"
        )
    }

    fun cancel(jobId: String) {
        runCatching {
            if (Python.isStarted()) {
                Python.getInstance().getModule("jsdw_engine").callAttr("cancel_job", jobId)
            }
        }
    }

    suspend fun probeUrl(
        url: String,
        cookieFile: String,
        proxy: String,
        expandPlaylist: Boolean = false
    ): ProbeResult = withContext(Dispatchers.IO) {
        try {
            val raw = module().callAttr("probe_url", url, cookieFile, proxy, expandPlaylist).toString()
            val obj = json.parseToJsonElement(raw).jsonObject
            val ok = obj["ok"]?.jsonPrimitive?.booleanOrNull == true
            if (!ok) {
                return@withContext ProbeResult(ok = false, error = obj["error"]?.jsonPrimitive?.contentOrNull ?: "Probe failed")
            }
            val isPlaylist = obj["is_playlist"]?.jsonPrimitive?.booleanOrNull == true
            if (isPlaylist) {
                val entries = obj["entries"]?.jsonArray?.mapNotNull { el ->
                    val eo = el.jsonObject
                    val eu = eo["url"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                    PlaylistEntry(
                        url = eu,
                        title = eo["title"]?.jsonPrimitive?.contentOrNull ?: eu,
                        durationSec = eo["duration"]?.jsonPrimitive?.intOrNull ?: 0
                    )
                } ?: emptyList()
                return@withContext ProbeResult(
                    ok = true,
                    isPlaylist = true,
                    title = obj["title"]?.jsonPrimitive?.contentOrNull ?: "Playlist",
                    uploader = obj["uploader"]?.jsonPrimitive?.contentOrNull ?: "",
                    playlistCount = obj["playlist_count"]?.jsonPrimitive?.intOrNull ?: entries.size,
                    playlistEntries = entries
                )
            }
            val heights = obj["heights"]?.jsonArray?.mapNotNull { el ->
                val ho = el.jsonObject
                val h = ho["height"]?.jsonPrimitive?.intOrNull ?: return@mapNotNull null
                HeightOption(
                    height = h,
                    sizeLabel = ho["size_label"]?.jsonPrimitive?.contentOrNull ?: "",
                    progressive = ho["progressive"]?.jsonPrimitive?.booleanOrNull == true
                )
            } ?: emptyList()

            val audioTracks = obj["audio_tracks"]?.jsonArray?.mapNotNull { el ->
                val ao = el.jsonObject
                val lang = ao["lang"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                AudioTrackOption(
                    lang = lang,
                    label = ao["label"]?.jsonPrimitive?.contentOrNull ?: lang,
                    isOriginal = ao["is_original"]?.jsonPrimitive?.booleanOrNull == true,
                    isRussian = ao["is_russian"]?.jsonPrimitive?.booleanOrNull == true
                )
            } ?: emptyList()

            ProbeResult(
                ok = true,
                isPlaylist = false,
                title = obj["title"]?.jsonPrimitive?.contentOrNull ?: "Video",
                uploader = obj["uploader"]?.jsonPrimitive?.contentOrNull ?: "",
                durationSec = obj["duration"]?.jsonPrimitive?.intOrNull ?: 0,
                thumbnail = obj["thumbnail"]?.jsonPrimitive?.contentOrNull ?: "",
                webpageUrl = obj["webpage_url"]?.jsonPrimitive?.contentOrNull ?: url,
                heights = heights,
                audioTracks = audioTracks,
                roadSize = obj["road_size"]?.jsonPrimitive?.contentOrNull ?: "",
                bestSize = obj["best_size"]?.jsonPrimitive?.contentOrNull ?: "",
                audioSize = obj["audio_size"]?.jsonPrimitive?.contentOrNull ?: ""
            )
        } catch (e: Exception) {
            ProbeResult(ok = false, error = e.message ?: "Python error")
        }
    }

    suspend fun downloadYtdlp(
        jobId: String,
        url: String,
        outDir: File,
        mode: String,
        cookieFile: String,
        proxy: String,
        audioLang: String,
        callback: PyProgressCallback
    ): PyDownloadResult = withContext(Dispatchers.IO) {
        try {
            val raw = module().callAttr(
                "download_ytdlp",
                jobId,
                url,
                outDir.absolutePath,
                mode,
                cookieFile,
                proxy,
                audioLang,
                callback
            ).toString()
            val obj = json.parseToJsonElement(raw).jsonObject
            if (obj["ok"]?.jsonPrimitive?.booleanOrNull != true) {
                return@withContext PyDownloadResult.Error(obj["error"]?.jsonPrimitive?.contentOrNull ?: "yt-dlp failed")
            }
            val status = obj["status"]?.jsonPrimitive?.contentOrNull ?: "ok"
            val title = obj["title"]?.jsonPrimitive?.contentOrNull ?: "media"
            val stem = obj["stem"]?.jsonPrimitive?.contentOrNull ?: "jsdw_media"
            if (status == "mux_needed") {
                val vp = obj["video_path"]?.jsonPrimitive?.contentOrNull ?: ""
                val ap = obj["audio_path"]?.jsonPrimitive?.contentOrNull ?: ""
                val ext = obj["output_ext"]?.jsonPrimitive?.contentOrNull ?: "mp4"
                return@withContext PyDownloadResult.MuxNeeded(File(vp), File(ap), ext, title, stem)
            }
            val files = obj["files"]?.jsonArray?.mapNotNull {
                it.jsonPrimitive.contentOrNull?.let(::File)
            } ?: emptyList()
            val ext = obj["ext"]?.jsonPrimitive?.contentOrNull ?: "mp4"
            val isAudio = obj["is_audio"]?.jsonPrimitive?.booleanOrNull == true
            PyDownloadResult.SingleFiles(
                files = files,
                title = title,
                stem = stem,
                ext = ext,
                isAudio = isAudio,
                needsAudioExtract = status == "extract_audio"
            )
        } catch (e: Exception) {
            PyDownloadResult.Error(e.message ?: "Python execution failed")
        }
    }

    suspend fun downloadGallery(
        jobId: String,
        url: String,
        outDir: File,
        mode: String,
        cookieFile: String,
        proxy: String,
        callback: PyProgressCallback
    ): PyDownloadResult = withContext(Dispatchers.IO) {
        try {
            val raw = module().callAttr(
                "download_gallery",
                jobId,
                url,
                outDir.absolutePath,
                mode,
                cookieFile,
                proxy,
                callback
            ).toString()
            val obj = json.parseToJsonElement(raw).jsonObject
            if (obj["ok"]?.jsonPrimitive?.booleanOrNull != true) {
                return@withContext PyDownloadResult.Error(obj["error"]?.jsonPrimitive?.contentOrNull ?: "gallery-dl failed")
            }
            val files = obj["files"]?.jsonArray?.mapNotNull {
                it.jsonPrimitive.contentOrNull?.let(::File)
            } ?: emptyList()
            PyDownloadResult.SingleFiles(
                files = files,
                title = "",
                stem = UrlRouter.extractSafeFolderSlug(url),
                ext = "",
                isAudio = false,
                needsAudioExtract = false
            )
        } catch (e: Exception) {
            PyDownloadResult.Error(e.message ?: "gallery-dl error")
        }
    }
}
