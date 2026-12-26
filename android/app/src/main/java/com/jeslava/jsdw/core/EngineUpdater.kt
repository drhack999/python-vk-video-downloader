package com.jeslava.jsdw.core

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.zip.ZipInputStream

/**
 * Downloads verified pure-Python wheels from PyPI into app-private filesDir so
 * yt-dlp and gallery-dl can be updated without rebuilding the APK.
 */
class EngineUpdater(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true }
    private val enginesRoot = File(context.filesDir, "engines").apply { mkdirs() }
    private val allowedHosts = setOf("pypi.org", "files.pythonhosted.org")

    data class UpdateResult(
        val packageName: String,
        val version: String,
        val dirPath: String
    )

    suspend fun updatePackage(packageName: String, proxyUrl: String = ""): Result<UpdateResult> =
        withContext(Dispatchers.IO) {
            try {
                val client = NetworkService.buildClient(proxyUrl, readTimeoutSec = 30, followRedirects = true)
                val metaReq = Request.Builder()
                    .url("https://pypi.org/pypi/$packageName/json")
                    .header("Accept", "application/json")
                    .build()

                val (version, wheelUrl, sha256) = client.newCall(metaReq).execute().use { res ->
                    if (!res.isSuccessful) error("PyPI HTTP ${res.code} for $packageName")
                    val root = json.parseToJsonElement(res.body?.string() ?: "").jsonObject
                    val ver = root["info"]?.jsonObject?.get("version")?.jsonPrimitive?.content
                        ?: error("Missing version for $packageName")
                    val urls = root["urls"]?.jsonArray ?: error("Missing urls for $packageName")
                    val wheel = urls.map { it.jsonObject }.firstOrNull {
                        it["packagetype"]?.jsonPrimitive?.content == "bdist_wheel" &&
                            (it["filename"]?.jsonPrimitive?.content?.endsWith("none-any.whl") == true)
                    } ?: error("No pure-Python wheel found for $packageName $ver")
                    val dlUrl = wheel["url"]?.jsonPrimitive?.content ?: error("Missing wheel URL")
                    val hash = wheel["digests"]?.jsonObject?.get("sha256")?.jsonPrimitive?.content ?: ""
                    Triple(ver, dlUrl, hash)
                }

                val parsedHost = java.net.URI(wheelUrl).host?.lowercase() ?: ""
                if (parsedHost !in allowedHosts) {
                    error("Blocked unexpected host: $parsedHost")
                }

                val tmpWheel = File(context.cacheDir, "${packageName}_${version}.whl")
                val dlReq = Request.Builder().url(wheelUrl).build()
                client.newCall(dlReq).execute().use { res ->
                    if (!res.isSuccessful) error("Wheel HTTP ${res.code}")
                    res.body?.byteStream()?.use { input ->
                        FileOutputStream(tmpWheel).use { output -> input.copyTo(output) }
                    } ?: error("Empty wheel body")
                }

                if (sha256.isNotBlank()) {
                    val actual = sha256Hex(tmpWheel)
                    if (!actual.equals(sha256, ignoreCase = true)) {
                        tmpWheel.delete()
                        error("SHA-256 mismatch for $packageName $version")
                    }
                }

                val targetDir = File(enginesRoot, "${packageName.replace("-", "_")}_$version")
                val stagingDir = File(enginesRoot, "${packageName.replace("-", "_")}_staging_${System.currentTimeMillis()}")
                stagingDir.mkdirs()

                val canonicalStaging = stagingDir.canonicalPath + File.separator
                var totalBytes = 0L
                val maxBytes = 64L * 1024L * 1024L

                ZipInputStream(tmpWheel.inputStream().buffered()).use { zis ->
                    var entry = zis.nextEntry
                    while (entry != null) {
                        val outFile = File(stagingDir, entry.name)
                        if (!outFile.canonicalPath.startsWith(canonicalStaging)) {
                            tmpWheel.delete()
                            stagingDir.deleteRecursively()
                            error("Zip-Slip blocked: ${entry.name}")
                        }
                        if (entry.isDirectory) {
                            outFile.mkdirs()
                        } else {
                            outFile.parentFile?.mkdirs()
                            FileOutputStream(outFile).use { fos ->
                                val buf = ByteArray(8192)
                                while (true) {
                                    val n = zis.read(buf)
                                    if (n <= 0) break
                                    totalBytes += n
                                    if (totalBytes > maxBytes) {
                                        tmpWheel.delete()
                                        stagingDir.deleteRecursively()
                                        error("Wheel archive exceeded size limit")
                                    }
                                    fos.write(buf, 0, n)
                                }
                            }
                        }
                        zis.closeEntry()
                        entry = zis.nextEntry
                    }
                }
                tmpWheel.delete()

                // Remove old versions of this package to keep storage footprint tiny
                val prefix = packageName.replace("-", "_") + "_"
                enginesRoot.listFiles()?.forEach { child ->
                    if (child.isDirectory && child.name.startsWith(prefix) && child.name != stagingDir.name) {
                        child.deleteRecursively()
                    }
                }
                if (targetDir.exists()) targetDir.deleteRecursively()
                stagingDir.renameTo(targetDir)

                Result.success(UpdateResult(packageName, version, targetDir.absolutePath))
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    private fun sha256Hex(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(8192)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }
}
