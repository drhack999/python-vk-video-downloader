package com.jeslava.jsdw.core

import android.content.Context
import android.content.Intent
import android.os.Build
import com.jeslava.jsdw.service.DownloadService
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

class DownloadCoordinator(
    private val context: Context,
    private val configStore: ConfigStore,
    val cookiesManager: CookiesManager,
    val pythonBridge: PythonBridge,
    val engineUpdater: EngineUpdater,
    val updateChecker: UpdateChecker
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _config = MutableStateFlow(configStore.loadConfig())
    val config: StateFlow<AppConfig> = _config.asStateFlow()

    private val _tasks = MutableStateFlow<List<QueueTask>>(emptyList())
    val tasks: StateFlow<List<QueueTask>> = _tasks.asStateFlow()

    private val _history = MutableStateFlow(configStore.loadHistory())
    val history: StateFlow<List<HistoryItem>> = _history.asStateFlow()

    private val _networkReport = MutableStateFlow<NetworkReport?>(null)
    val networkReport: StateFlow<NetworkReport?> = _networkReport.asStateFlow()

    private val _engineVersions = MutableStateFlow(EngineVersions())
    val engineVersions: StateFlow<EngineVersions> = _engineVersions.asStateFlow()

    private val _updateInfo = MutableStateFlow<UpdateInfo?>(null)
    val updateInfo: StateFlow<UpdateInfo?> = _updateInfo.asStateFlow()

    private val _isCheckingNetwork = MutableStateFlow(false)
    val isCheckingNetwork: StateFlow<Boolean> = _isCheckingNetwork.asStateFlow()

    private val workerRunning = AtomicBoolean(false)
    private var activeJob: Job? = null
    @Volatile
    private var activeTaskId: String? = null
    @Volatile
    private var cancelledIds = mutableSetOf<String>()

    init {
        scope.launch {
            val cfg = _config.value
            val versions = if (cfg.activeYtdlpDir.isNotBlank() || cfg.activeGdlDir.isNotBlank()) {
                pythonBridge.applyEnginePaths(cfg.activeYtdlpDir, cfg.activeGdlDir)
            } else {
                pythonBridge.getVersions()
            }
            _engineVersions.value = versions
        }
    }

    fun strings(): UiStrings = I18n.of(_config.value.lang)

    fun updateConfig(transform: (AppConfig) -> AppConfig) {
        val next = transform(_config.value)
        _config.value = next
        configStore.saveConfig(next)
    }

    fun refreshNetwork() {
        if (_isCheckingNetwork.value) return
        scope.launch {
            _isCheckingNetwork.value = true
            try {
                val cfg = _config.value
                _networkReport.value = NetworkService.diagnose(cfg.proxyUrl, cfg.bypassRuProxy)
            } finally {
                _isCheckingNetwork.value = false
            }
        }
    }

    suspend fun probe(url: String, expandPlaylist: Boolean = false): ProbeResult {
        val cfg = _config.value
        val cleaned = UrlRouter.cleanMediaUrl(url)
        val cookieFile = cookiesManager.resolveCookieFileForUrl(cleaned, cfg)?.absolutePath ?: ""
        val effectiveProxy = NetworkService.resolveEffectiveProxy(cleaned, cfg.proxyUrl, cfg.bypassRuProxy)
        return pythonBridge.probeUrl(cleaned, cookieFile, effectiveProxy, expandPlaylist)
    }

    fun enqueue(
        url: String,
        title: String,
        mode: String,
        modeLabel: String,
        audioLang: String = "",
        sponsorBlock: Boolean = false
    ): QueueTask {
        val cleaned = UrlRouter.cleanMediaUrl(url)
        val route = UrlRouter.routeUrl(cleaned)
        val cfg = _config.value
        val effectiveProxy = NetworkService.resolveEffectiveProxy(cleaned, cfg.proxyUrl, cfg.bypassRuProxy)
        val routeTag = when {
            route.platform.ruDirect && cfg.bypassRuProxy -> "RU direct"
            effectiveProxy.isNotBlank() -> "proxy"
            else -> ""
        }
        val task = QueueTask(
            id = UUID.randomUUID().toString(),
            url = cleaned,
            title = title.ifBlank { route.platform.label },
            platform = route.platform,
            route = route,
            downloadMode = mode,
            modeLabel = modeLabel,
            routeTag = routeTag,
            audioLang = audioLang,
            sponsorBlock = sponsorBlock
        )
        _tasks.update { listOf(task) + it }
        kickWorker()
        return task
    }

    fun cancelTask(taskId: String) {
        synchronized(cancelledIds) { cancelledIds.add(taskId) }
        pythonBridge.cancel(taskId)
        if (activeTaskId == taskId) {
            activeJob?.cancel()
        }
        updateTask(taskId) {
            it.copy(state = QueueState.CANCELLED, speedLabel = "", etaLabel = "", errorText = strings().errCancelled)
        }
    }

    fun retryTask(taskId: String) {
        synchronized(cancelledIds) { cancelledIds.remove(taskId) }
        updateTask(taskId) {
            it.copy(state = QueueState.QUEUED, progress = 0f, errorText = null, speedLabel = "", etaLabel = "")
        }
        kickWorker()
    }

    fun clearFinished() {
        _tasks.update { list ->
            list.filter { it.state == QueueState.QUEUED || it.state == QueueState.ACTIVE }
        }
    }

    fun clearCache(): Long {
        val dir = File(context.cacheDir, "jsdw_work")
        val bytes = dir.walkTopDown().filter { it.isFile }.sumOf { it.length() }
        dir.deleteRecursively()
        return bytes
    }

    fun cancelAllActiveFromTimeout() {
        val current = activeTaskId ?: return
        cancelTask(current)
    }

    suspend fun updatePythonEngines(): String {
        val cfg = _config.value
        val messages = mutableListOf<String>()
        val yRes = engineUpdater.updatePackage("yt-dlp", cfg.proxyUrl)
        var newYtDir = cfg.activeYtdlpDir
        yRes.onSuccess {
            newYtDir = it.dirPath
            messages.add("yt-dlp ${it.version}")
        }.onFailure {
            messages.add("yt-dlp err: ${it.message}")
        }

        val gRes = engineUpdater.updatePackage("gallery-dl", cfg.proxyUrl)
        var newGdlDir = cfg.activeGdlDir
        gRes.onSuccess {
            newGdlDir = it.dirPath
            messages.add("gallery-dl ${it.version}")
        }.onFailure {
            messages.add("gallery-dl err: ${it.message}")
        }

        updateConfig { it.copy(activeYtdlpDir = newYtDir, activeGdlDir = newGdlDir) }
        _engineVersions.value = pythonBridge.applyEnginePaths(newYtDir, newGdlDir)
        return messages.joinToString(" | ")
    }

    suspend fun checkAppUpdates(force: Boolean = true): UpdateInfo? {
        val info = updateChecker.check(
            currentVersion = "3.0.2",
            proxyUrl = _config.value.proxyUrl,
            force = force
        )
        _updateInfo.value = info
        return info
    }

    private fun isCancelled(id: String): Boolean = synchronized(cancelledIds) { id in cancelledIds }

    private fun updateTask(id: String, transform: (QueueTask) -> QueueTask) {
        _tasks.update { list -> list.map { if (it.id == id) transform(it) else it } }
    }

    private fun kickWorker() {
        if (!workerRunning.compareAndSet(false, true)) return
        startForegroundServiceSafe()
        scope.launch {
            try {
                while (true) {
                    val next = _tasks.value.lastOrNull { it.state == QueueState.QUEUED } ?: break
                    if (isCancelled(next.id)) continue
                    activeTaskId = next.id
                    val job = launch { processTask(next) }
                    activeJob = job
                    job.join()
                    activeJob = null
                    activeTaskId = null
                }
            } finally {
                workerRunning.set(false)
                stopForegroundServiceSafe()
                if (_tasks.value.any { it.state == QueueState.QUEUED }) {
                    kickWorker()
                }
            }
        }
    }

    private fun startForegroundServiceSafe() {
        try {
            val intent = Intent(context, DownloadService::class.java).apply {
                action = DownloadService.ACTION_START
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        } catch (_: Exception) {
            // foreground start may be restricted transiently; download still completes in process
        }
    }

    private fun stopForegroundServiceSafe() {
        try {
            val intent = Intent(context, DownloadService::class.java).apply {
                action = DownloadService.ACTION_STOP
            }
            context.startService(intent)
        } catch (_: Exception) {
            // ignore
        }
    }

    private suspend fun processTask(task: QueueTask) {
        val cfg = _config.value
        val s = I18n.of(cfg.lang)
        val workDir = File(context.cacheDir, "jsdw_work/${task.id}").apply { mkdirs() }
        val cookieFile = cookiesManager.resolveCookieFileForUrl(task.url, cfg)?.absolutePath ?: ""
        val proxy = NetworkService.resolveEffectiveProxy(task.url, cfg.proxyUrl, cfg.bypassRuProxy)

        updateTask(task.id) {
            it.copy(state = QueueState.ACTIVE, progress = 0.02f, stageLabel = it.modeLabel, errorText = null)
        }

        val callback = object : PyProgressCallback {
            override fun onProgress(percent: Float, speed: String, eta: String, stage: String) {
                val frac = (percent / 100f).coerceIn(0f, 1f)
                updateTask(task.id) {
                    it.copy(progress = frac, speedLabel = speed, etaLabel = eta, stageLabel = stage)
                }
                DownloadService.updateNotificationProgress(context, task.title, percent.toInt(), speed)
            }
        }

        try {
            val mode = task.downloadMode
            val wantGallery = mode == "gallery-all" || mode == "gallery-mixed" || task.route.engine == EngineKind.GALLERY_DL

            if (wantGallery && mode != "audio") {
                handleGalleryFlow(task, workDir, cookieFile, proxy, cfg, s, callback)
                return
            }

            if (task.route.platform.key == "tiktok" && task.route.kind == MediaKind.CAROUSEL && mode == "audio") {
                val ttRes = FallbackDownloaders.downloadTikTokSlideshow(
                    url = task.url,
                    outDir = workDir,
                    proxyUrl = cfg.proxyUrl,
                    bypassRuProxy = cfg.bypassRuProxy,
                    includeAudio = true,
                    onProgress = { d, t ->
                        callback.onProgress(d * 100f / t.coerceAtLeast(1), "", "", "TikTok audio")
                    },
                    isCancelled = { isCancelled(task.id) }
                )
                val audioOnly = ttRes.getOrNull()?.filter { MediaStoreSaver.isAudioExt(it.extension) }.orEmpty()
                if (audioOnly.isNotEmpty()) {
                    saveAndFinish(task, audioOnly, UrlRouter.extractSafeFolderSlug(task.url), false, "TikTok audio")
                    return
                }
            }

            // yt-dlp path (video / audio / hybrid video-best)
            val chosenLang = task.audioLang.ifBlank { cfg.preferredAudioLang }
            val yRes = pythonBridge.downloadYtdlp(task.id, task.url, workDir, mode, cookieFile, proxy, chosenLang, callback)
            if (isCancelled(task.id)) throw CancellationException("cancelled")

            when (yRes) {
                is PyDownloadResult.MuxNeeded -> {
                    callback.onProgress(95f, "", "", "MediaMuxer")
                    val outFile = File(workDir, "${yRes.stem}.${yRes.outputExt}")
                    val muxRes = MediaMuxerHelper.muxVideoAndAudio(
                        yRes.videoFile,
                        yRes.audioFile,
                        outFile,
                        isWebm = yRes.outputExt.equals("webm", ignoreCase = true)
                    )
                    val muxedFile = muxRes.getOrElse {
                        throw IllegalStateException("MediaMuxer: ${it.message}")
                    }
                    val (finalFile, note) = applySponsorBlockIfEnabled(
                        task, muxedFile, workDir, cfg, proxy, callback,
                        baseNote = buildString {
                            append(yRes.outputExt.uppercase())
                            if (chosenLang.isNotBlank() && task.route.platform.key.startsWith("youtube")) {
                                append(" · ").append(chosenLang.uppercase())
                            }
                        }
                    )
                    saveAndFinish(
                        task.copy(title = yRes.title.ifBlank { task.title }),
                        listOf(finalFile),
                        null,
                        false,
                        note
                    )
                }
                is PyDownloadResult.SingleFiles -> {
                    val file = yRes.files.firstOrNull() ?: throw IllegalStateException("Empty download result")
                    val preparedFile = when {
                        yRes.needsAudioExtract && yRes.isAudio -> {
                            val extOut = File(workDir, "${yRes.stem}.m4a")
                            MediaMuxerHelper.extractAudioTrack(file, extOut).getOrDefault(file)
                        }
                        !yRes.isAudio && MediaMuxerHelper.isMpegTs(file) -> {
                            callback.onProgress(95f, "", "", "MediaMuxer")
                            val remuxOut = File(workDir, "${yRes.stem}.mp4")
                            MediaMuxerHelper.remuxToMp4(file, remuxOut).getOrElse {
                                val tsRenamed = File(workDir, "${yRes.stem}.ts")
                                if (file.renameTo(tsRenamed)) tsRenamed else file
                            }
                        }
                        else -> {
                            val renamed = File(workDir, "${yRes.stem}.${file.extension.ifBlank { yRes.ext }}")
                            if (file.absolutePath != renamed.absolutePath && file.renameTo(renamed)) renamed else file
                        }
                    }
                    val (finalFile, note) = applySponsorBlockIfEnabled(
                        task, preparedFile, workDir, cfg, proxy, callback,
                        baseNote = preparedFile.extension.uppercase()
                    )
                    saveAndFinish(
                        task.copy(title = yRes.title.ifBlank { task.title }),
                        listOf(finalFile),
                        null,
                        false,
                        note
                    )
                }
                is PyDownloadResult.Error -> {
                    val canFallbackToGallery = (task.route.platform.supportsGallery) &&
                        (task.route.engine == EngineKind.HYBRID || UrlRouter.isNoVideoError(yRes.message))
                    if (canFallbackToGallery) {
                        handleGalleryFlow(task, workDir, cookieFile, proxy, cfg, s, callback)
                    } else {
                        throw IllegalStateException(yRes.message)
                    }
                }
            }
        } catch (_: CancellationException) {
            updateTask(task.id) {
                it.copy(state = QueueState.CANCELLED, speedLabel = "", etaLabel = "", errorText = s.errCancelled)
            }
        } catch (e: Exception) {
            if (isCancelled(task.id)) {
                updateTask(task.id) {
                    it.copy(state = QueueState.CANCELLED, speedLabel = "", etaLabel = "", errorText = s.errCancelled)
                }
            } else {
                val msg = ErrorTranslator.translate(e.message ?: "error", s)
                updateTask(task.id) {
                    it.copy(state = QueueState.ERROR, speedLabel = "", etaLabel = "", errorText = msg)
                }
            }
        } finally {
            // Always remove temporary working files to keep /data usage minimal
            workDir.deleteRecursively()
        }
    }

    private suspend fun handleGalleryFlow(
        task: QueueTask,
        workDir: File,
        cookieFile: String,
        proxy: String,
        cfg: AppConfig,
        s: UiStrings,
        callback: PyProgressCallback
    ) {
        val gMode = if (task.downloadMode == "gallery-mixed" || task.downloadMode == "best") "gallery-mixed" else "gallery-all"
        val slug = UrlRouter.extractSafeFolderSlug(task.url)

        val gRes = pythonBridge.downloadGallery(task.id, task.url, workDir, gMode, cookieFile, proxy, callback)
        if (isCancelled(task.id)) throw CancellationException("cancelled")

        if (gRes is PyDownloadResult.SingleFiles && gRes.files.isNotEmpty()) {
            saveAndFinish(task, gRes.files, slug, true, "gallery-dl")
            return
        }

        // Built-in fallbacks when gallery-dl fails
        if (task.route.platform.key == "instagram") {
            callback.onProgress(20f, "", "", "PolarisLoggedOut")
            val igRes = FallbackDownloaders.downloadInstagramPublic(
                url = task.url,
                outDir = workDir,
                proxyUrl = cfg.proxyUrl,
                bypassRuProxy = cfg.bypassRuProxy,
                includeVideos = gMode == "gallery-mixed",
                onProgress = { d, t ->
                    callback.onProgress(20f + d * 75f / t.coerceAtLeast(1), "", "", "PolarisLoggedOut $d/$t")
                },
                isCancelled = { isCancelled(task.id) }
            )
            igRes.onSuccess { files ->
                saveAndFinish(task, files, slug, true, "PolarisLoggedOut")
                return
            }.onFailure { err ->
                throw IllegalStateException(err.message ?: s.errIgAuth)
            }
        }

        if (task.route.platform.key == "tiktok") {
            callback.onProgress(20f, "", "", "TikTok slideshow")
            val ttRes = FallbackDownloaders.downloadTikTokSlideshow(
                url = task.url,
                outDir = workDir,
                proxyUrl = cfg.proxyUrl,
                bypassRuProxy = cfg.bypassRuProxy,
                includeAudio = gMode == "gallery-mixed",
                onProgress = { d, t ->
                    callback.onProgress(20f + d * 75f / t.coerceAtLeast(1), "", "", "TikTok $d/$t")
                },
                isCancelled = { isCancelled(task.id) }
            )
            ttRes.onSuccess { files ->
                saveAndFinish(task, files, slug, true, "TikTok parser")
                return
            }.onFailure { err ->
                throw IllegalStateException(err.message ?: "TikTok slideshow failed")
            }
        }

        val errMsg = (gRes as? PyDownloadResult.Error)?.message ?: "gallery-dl failed"
        throw IllegalStateException(errMsg)
    }

    private suspend fun applySponsorBlockIfEnabled(
        task: QueueTask,
        inputFile: File,
        workDir: File,
        cfg: AppConfig,
        proxy: String,
        callback: PyProgressCallback,
        baseNote: String
    ): Pair<File, String> {
        val isYt = task.route.platform.key == "youtube" || task.route.platform.key == "youtube-music"
        if (!task.sponsorBlock || !isYt) return inputFile to baseNote
        val ext = inputFile.extension.lowercase()
        if (ext !in setOf("mp4", "m4a", "webm")) return inputFile to baseNote

        val segments = SponsorBlockClient.fetchSkipSegments(task.url, cfg.sponsorBlockCategories, proxy)
        if (segments.isEmpty()) return inputFile to baseNote

        callback.onProgress(98f, "", "", "SponsorBlock")
        val cutOut = File(workDir, "${inputFile.nameWithoutExtension}_sb.${ext}")
        val res = MediaMuxerHelper.cutSegments(inputFile, cutOut, segments)
        return res.fold(
            onSuccess = { (file, removedSec) ->
                if (file.absolutePath != inputFile.absolutePath && file.exists() && file.length() > 0L) {
                    val label = if (removedSec > 0) "$baseNote · SB -${removedSec}s" else baseNote
                    file to label
                } else {
                    inputFile to baseNote
                }
            },
            onFailure = {
                inputFile to baseNote
            }
        )
    }

    private fun saveAndFinish(
        task: QueueTask,
        files: List<File>,
        subfolder: String?,
        preferPictures: Boolean,
        note: String
    ) {
        var firstUri: String? = null
        var firstMime: String? = null
        var firstLoc = "Download/JS DW"
        var savedCount = 0

        for (f in files) {
            if (!f.exists() || f.length() == 0L) continue
            val isImg = MediaStoreSaver.isImageExt(f.extension)
            val saved = MediaStoreSaver.saveFile(
                context = context,
                source = f,
                desiredName = f.name,
                subfolder = subfolder,
                preferPictures = preferPictures && isImg
            )
            saved.onSuccess { entry ->
                savedCount++
                if (firstUri == null) {
                    firstUri = entry.uri.toString()
                    firstMime = entry.mimeType
                    firstLoc = entry.displayLocation
                }
            }
        }

        if (savedCount == 0) throw IllegalStateException("Could not save files to MediaStore")

        val detail = if (savedCount == 1) {
            "$note · $firstLoc"
        } else {
            "$savedCount files · $note · $firstLoc"
        }
        updateTask(task.id) {
            it.copy(
                title = task.title,
                state = QueueState.DONE,
                progress = 1f,
                speedLabel = "",
                etaLabel = "",
                detailText = detail,
                savedUri = firstUri,
                savedMime = firstMime
            )
        }

        val hist = HistoryItem(
            id = task.id,
            url = task.url,
            title = task.title,
            platformLabel = task.platform.label,
            modeLabel = task.modeLabel,
            savedLocation = firstLoc,
            fileCount = savedCount,
            timestamp = System.currentTimeMillis()
        )
        _history.update { prev ->
            val next = (listOf(hist) + prev).take(40)
            configStore.saveHistory(next)
            next
        }
    }
}
