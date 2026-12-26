package com.jeslava.jsdw.core

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

/**
 * Saves downloaded media to public Download/JS DW or Pictures/JS DW via MediaStore
 * so files immediately appear in Gallery and Files apps on Android 10-15.
 */
object MediaStoreSaver {
    data class SavedEntry(
        val uri: Uri,
        val displayLocation: String,
        val mimeType: String
    )

    fun mimeForExt(ext: String): String = when (ext.lowercase().trimStart('.')) {
        "mp4", "m4v" -> "video/mp4"
        "webm" -> "video/webm"
        "mkv" -> "video/x-matroska"
        "mov" -> "video/quicktime"
        "m4a", "aac" -> "audio/mp4"
        "mp3" -> "audio/mpeg"
        "opus", "ogg" -> "audio/ogg"
        "jpg", "jpeg" -> "image/jpeg"
        "png" -> "image/png"
        "webp" -> "image/webp"
        "gif" -> "image/gif"
        else -> "application/octet-stream"
    }

    fun isImageExt(ext: String): Boolean = ext.lowercase().trimStart('.') in setOf("jpg", "jpeg", "png", "webp", "gif")
    fun isVideoExt(ext: String): Boolean = ext.lowercase().trimStart('.') in setOf("mp4", "m4v", "webm", "mkv", "mov")
    fun isAudioExt(ext: String): Boolean = ext.lowercase().trimStart('.') in setOf("m4a", "aac", "mp3", "opus", "ogg")

    fun saveFile(
        context: Context,
        source: File,
        desiredName: String,
        subfolder: String? = null,
        preferPictures: Boolean = false
    ): Result<SavedEntry> {
        val ext = source.extension.lowercase().ifBlank { desiredName.substringAfterLast('.', "bin").lowercase() }
        val safeName = desiredName.replace(Regex("""[\\/:*?"<>|]+"""), "_").take(110).let {
            if (it.contains('.')) it else "$it.$ext"
        }
        val mime = mimeForExt(ext)
        val usePictures = preferPictures || isImageExt(ext)

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveQPlus(context, source, safeName, mime, usePictures, subfolder)
        } else {
            saveLegacy(context, source, safeName, mime, usePictures, subfolder)
        }
    }

    private fun saveQPlus(
        context: Context,
        source: File,
        fileName: String,
        mime: String,
        usePictures: Boolean,
        subfolder: String?
    ): Result<SavedEntry> {
        val resolver = context.contentResolver
        val baseDir = if (usePictures) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS
        val relPath = buildString {
            append(baseDir).append("/JS DW")
            if (!subfolder.isNullOrBlank()) {
                val safeSub = subfolder.replace(Regex("""[^a-zA-Z0-9_-]+"""), "_").take(40)
                if (safeSub.isNotBlank()) append("/").append(safeSub)
            }
        }
        val collection = when {
            usePictures -> MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            else -> MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        }

        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, relPath)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }

        return try {
            val uri = resolver.insert(collection, values)
                ?: return Result.failure(IllegalStateException("MediaStore insert failed"))
            resolver.openOutputStream(uri)?.use { out ->
                FileInputStream(source).use { inp -> inp.copyTo(out) }
            } ?: run {
                resolver.delete(uri, null, null)
                return Result.failure(IllegalStateException("MediaStore stream failed"))
            }
            val done = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
            resolver.update(uri, done, null, null)
            Result.success(SavedEntry(uri, relPath, mime))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    @Suppress("DEPRECATION")
    private fun saveLegacy(
        context: Context,
        source: File,
        fileName: String,
        mime: String,
        usePictures: Boolean,
        subfolder: String?
    ): Result<SavedEntry> {
        return try {
            val root = Environment.getExternalStoragePublicDirectory(
                if (usePictures) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS
            )
            val dir = if (subfolder.isNullOrBlank()) File(root, "JS DW") else File(File(root, "JS DW"), subfolder)
            dir.mkdirs()
            val dst = File(dir, fileName)
            FileInputStream(source).use { inp -> FileOutputStream(dst).use { out -> inp.copyTo(out) } }
            MediaScannerConnection.scanFile(context, arrayOf(dst.absolutePath), arrayOf(mime), null)
            Result.success(SavedEntry(Uri.fromFile(dst), dir.name, mime))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
