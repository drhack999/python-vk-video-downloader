package com.jeslava.jsdw.core

import android.content.Context
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File

class ConfigStore(context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = false
    }

    // Stored in noBackupFilesDir so proxy settings and metadata never leak to cloud backup
    private val configFile = File(context.noBackupFilesDir, "jsdw_config.json")
    private val historyFile = File(context.filesDir, "jsdw_history.json")

    fun loadConfig(): AppConfig {
        return try {
            if (!configFile.exists()) return AppConfig()
            json.decodeFromString<AppConfig>(configFile.readText(Charsets.UTF_8))
        } catch (_: Exception) {
            AppConfig()
        }
    }

    fun saveConfig(config: AppConfig) {
        try {
            configFile.parentFile?.mkdirs()
            val tmp = File(configFile.parentFile, "${configFile.name}.tmp")
            tmp.writeText(json.encodeToString(config), Charsets.UTF_8)
            tmp.renameTo(configFile)
        } catch (_: Exception) {
            // ignore write error
        }
    }

    fun loadHistory(): List<HistoryItem> {
        return try {
            if (!historyFile.exists()) return emptyList()
            json.decodeFromString<List<HistoryItem>>(historyFile.readText(Charsets.UTF_8))
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveHistory(items: List<HistoryItem>) {
        try {
            historyFile.parentFile?.mkdirs()
            val trimmed = items.take(40)
            historyFile.writeText(json.encodeToString(trimmed), Charsets.UTF_8)
        } catch (_: Exception) {
            // ignore write error
        }
    }
}
