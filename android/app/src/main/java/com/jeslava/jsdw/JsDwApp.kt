package com.jeslava.jsdw

import android.app.Application
import com.jeslava.jsdw.core.ConfigStore
import com.jeslava.jsdw.core.CookiesManager
import com.jeslava.jsdw.core.DownloadCoordinator
import com.jeslava.jsdw.core.EngineUpdater
import com.jeslava.jsdw.core.PythonBridge
import com.jeslava.jsdw.core.UpdateChecker
import com.jeslava.jsdw.service.DownloadService

class JsDwApp : Application() {
    lateinit var coordinator: DownloadCoordinator
        private set

    override fun onCreate() {
        super.onCreate()
        DownloadService.ensureChannel(this)
        coordinator = DownloadCoordinator(
            context = this,
            configStore = ConfigStore(this),
            cookiesManager = CookiesManager(this),
            pythonBridge = PythonBridge(this),
            engineUpdater = EngineUpdater(this),
            updateChecker = UpdateChecker(this)
        )
    }
}
