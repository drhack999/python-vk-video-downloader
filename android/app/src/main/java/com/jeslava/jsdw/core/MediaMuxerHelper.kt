package com.jeslava.jsdw.core

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

/**
 * Native Android MediaMuxer helper for merging separate video/audio streams and
 * extracting clean M4A audio tracks without bundling a heavy ffmpeg binary.
 */
object MediaMuxerHelper {
    private const val BUFFER_SIZE = 2 * 1024 * 1024

    fun muxVideoAndAudio(videoFile: File, audioFile: File, outputFile: File, isWebm: Boolean): Result<File> {
        var muxer: MediaMuxer? = null
        val vExtractor = MediaExtractor()
        val aExtractor = MediaExtractor()
        return try {
            vExtractor.setDataSource(videoFile.absolutePath)
            aExtractor.setDataSource(audioFile.absolutePath)

            val vTrackIndex = findTrack(vExtractor, "video/")
                ?: return Result.failure(IllegalStateException("No video track found"))
            val aTrackIndex = findTrack(aExtractor, "audio/")
                ?: return Result.failure(IllegalStateException("No audio track found"))

            vExtractor.selectTrack(vTrackIndex)
            aExtractor.selectTrack(aTrackIndex)

            val vFormat = vExtractor.getTrackFormat(vTrackIndex)
            val aFormat = aExtractor.getTrackFormat(aTrackIndex)

            val format = if (isWebm) MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM else MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4
            outputFile.parentFile?.mkdirs()
            if (outputFile.exists()) outputFile.delete()

            muxer = MediaMuxer(outputFile.absolutePath, format)
            val outVideo = muxer.addTrack(vFormat)
            val outAudio = muxer.addTrack(aFormat)
            muxer.start()

            val buffer = ByteBuffer.allocateDirect(BUFFER_SIZE)
            val info = MediaCodec.BufferInfo()
            copyTrack(vExtractor, muxer, outVideo, buffer, info)
            copyTrack(aExtractor, muxer, outAudio, buffer, info)

            muxer.stop()
            Result.success(outputFile)
        } catch (e: Exception) {
            if (outputFile.exists()) outputFile.delete()
            Result.failure(e)
        } finally {
            runCatching { muxer?.release() }
            runCatching { vExtractor.release() }
            runCatching { aExtractor.release() }
        }
    }

    fun extractAudioTrack(inputFile: File, outputFile: File): Result<File> {
        var muxer: MediaMuxer? = null
        val extractor = MediaExtractor()
        return try {
            extractor.setDataSource(inputFile.absolutePath)
            val aTrackIndex = findTrack(extractor, "audio/")
                ?: return Result.failure(IllegalStateException("No audio track found"))
            extractor.selectTrack(aTrackIndex)
            val aFormat = extractor.getTrackFormat(aTrackIndex)
            val mime = aFormat.getString(MediaFormat.KEY_MIME)?.lowercase() ?: ""
            val isWebm = mime.contains("opus") || mime.contains("vorbis")
            val format = if (isWebm) MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM else MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4

            outputFile.parentFile?.mkdirs()
            if (outputFile.exists()) outputFile.delete()

            muxer = MediaMuxer(outputFile.absolutePath, format)
            val outTrack = muxer.addTrack(aFormat)
            muxer.start()

            val buffer = ByteBuffer.allocateDirect(BUFFER_SIZE)
            val info = MediaCodec.BufferInfo()
            copyTrack(extractor, muxer, outTrack, buffer, info)

            muxer.stop()
            Result.success(outputFile)
        } catch (e: Exception) {
            if (outputFile.exists()) outputFile.delete()
            Result.failure(e)
        } finally {
            runCatching { muxer?.release() }
            runCatching { extractor.release() }
        }
    }

    fun isMpegTs(file: File): Boolean {
        return try {
            if (!file.exists() || file.length() < 377L) return false
            val header = ByteArray(377)
            file.inputStream().use { it.read(header) }
            header[0] == 0x47.toByte() && header[188] == 0x47.toByte() && header[376] == 0x47.toByte()
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Remuxes an MPEG-TS stream (for example Rutube HLS downloaded without ffmpeg)
     * into a standard MP4 container so Android Gallery and Telegram play it reliably.
     */
    fun remuxToMp4(inputFile: File, outputFile: File): Result<File> {
        var muxer: MediaMuxer? = null
        val extractor = MediaExtractor()
        return try {
            extractor.setDataSource(inputFile.absolutePath)
            val vTrack = findTrack(extractor, "video/")
            val aTrack = findTrack(extractor, "audio/")
            if (vTrack == null && aTrack == null) {
                return Result.failure(IllegalStateException("No playable tracks found in TS"))
            }

            outputFile.parentFile?.mkdirs()
            if (outputFile.exists()) outputFile.delete()
            muxer = MediaMuxer(outputFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

            val trackPairs = mutableListOf<Pair<Int, Int>>()
            if (vTrack != null) {
                val outV = muxer.addTrack(extractor.getTrackFormat(vTrack))
                trackPairs.add(vTrack to outV)
            }
            if (aTrack != null) {
                val outA = muxer.addTrack(extractor.getTrackFormat(aTrack))
                trackPairs.add(aTrack to outA)
            }
            muxer.start()

            val buffer = ByteBuffer.allocateDirect(BUFFER_SIZE)
            val info = MediaCodec.BufferInfo()
            for ((srcIdx, dstIdx) in trackPairs) {
                extractor.selectTrack(srcIdx)
                extractor.seekTo(0L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                copyTrack(extractor, muxer, dstIdx, buffer, info)
                extractor.unselectTrack(srcIdx)
            }

            muxer.stop()
            Result.success(outputFile)
        } catch (e: Exception) {
            if (outputFile.exists()) outputFile.delete()
            Result.failure(e)
        } finally {
            runCatching { muxer?.release() }
            runCatching { extractor.release() }
        }
    }

    /**
     * Cuts SponsorBlock skip segments from an MP4 or WebM file without re-encoding
     * (aligns cuts to video keyframes when a video track is present).
     */
    fun cutSegments(
        inputFile: File,
        outputFile: File,
        skipSegments: List<SkipSegment>
    ): Result<Pair<File, Int>> {
        if (skipSegments.isEmpty()) return Result.success(inputFile to 0)
        var muxer: MediaMuxer? = null
        val vExtractor = MediaExtractor()
        val aExtractor = MediaExtractor()
        return try {
            vExtractor.setDataSource(inputFile.absolutePath)
            val vTrack = findTrack(vExtractor, "video/")
            val aTrack = findTrack(vExtractor, "audio/")
            if (vTrack == null && aTrack == null) {
                return Result.failure(IllegalStateException("No tracks found"))
            }

            val refFormat = if (vTrack != null) vExtractor.getTrackFormat(vTrack) else vExtractor.getTrackFormat(aTrack!!)
            val durationUs = if (refFormat.containsKey(MediaFormat.KEY_DURATION)) {
                refFormat.getLong(MediaFormat.KEY_DURATION)
            } else {
                0L
            }
            if (durationUs <= 0L) return Result.success(inputFile to 0)

            val merged = SponsorBlockClient.mergeSegments(skipSegments)
            val keepRanges = mutableListOf<Pair<Long, Long>>()
            var cursorUs = 0L
            for (seg in merged) {
                val sUs = (seg.startSec * 1_000_000.0).toLong().coerceIn(0L, durationUs)
                val eUs = (seg.endSec * 1_000_000.0).toLong().coerceIn(0L, durationUs)
                if (sUs > cursorUs + 250_000L) {
                    keepRanges.add(cursorUs to sUs)
                }
                cursorUs = maxOf(cursorUs, eUs)
            }
            if (cursorUs < durationUs - 250_000L) {
                keepRanges.add(cursorUs to durationUs)
            }
            if (keepRanges.isEmpty()) return Result.success(inputFile to 0)

            val mime = refFormat.getString(MediaFormat.KEY_MIME)?.lowercase() ?: ""
            val isWebm = inputFile.extension.equals("webm", ignoreCase = true) || mime.contains("vp9") || mime.contains("opus")
            val outFmt = if (isWebm) MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM else MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4

            outputFile.parentFile?.mkdirs()
            if (outputFile.exists()) outputFile.delete()
            muxer = MediaMuxer(outputFile.absolutePath, outFmt)

            val outV = if (vTrack != null) muxer.addTrack(vExtractor.getTrackFormat(vTrack)) else -1
            val outA = if (aTrack != null) {
                aExtractor.setDataSource(inputFile.absolutePath)
                muxer.addTrack(aExtractor.getTrackFormat(aTrack))
            } else -1

            if (vTrack != null) vExtractor.selectTrack(vTrack)
            if (aTrack != null) aExtractor.selectTrack(aTrack)
            muxer.start()

            val buffer = ByteBuffer.allocateDirect(BUFFER_SIZE)
            val info = MediaCodec.BufferInfo()
            var outOffsetUs = 0L
            var lastVideoPtsUs = -1L
            var lastAudioPtsUs = -1L
            var keptTotalUs = 0L

            for ((rawStartUs, endUs) in keepRanges) {
                var segStartUs = rawStartUs
                if (vTrack != null) {
                    vExtractor.seekTo(rawStartUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
                    val synced = vExtractor.sampleTime
                    if (synced >= 0L && synced < endUs) {
                        segStartUs = synced
                    }
                }
                if (aTrack != null) {
                    aExtractor.seekTo(segStartUs, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                }

                var segMaxPtsUs = 0L
                if (vTrack != null && outV >= 0) {
                    while (true) {
                        val t = vExtractor.sampleTime
                        if (t < 0L || t >= endUs) break
                        buffer.clear()
                        val size = vExtractor.readSampleData(buffer, 0)
                        if (size < 0) break
                        var pts = outOffsetUs + (t - segStartUs).coerceAtLeast(0L)
                        if (pts <= lastVideoPtsUs) pts = lastVideoPtsUs + 1L
                        lastVideoPtsUs = pts
                        info.offset = 0
                        info.size = size
                        info.presentationTimeUs = pts
                        info.flags = if ((vExtractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0) {
                            MediaCodec.BUFFER_FLAG_KEY_FRAME
                        } else 0
                        muxer.writeSampleData(outV, buffer, info)
                        val rel = (t - segStartUs).coerceAtLeast(0L)
                        if (rel > segMaxPtsUs) segMaxPtsUs = rel
                        vExtractor.advance()
                    }
                }

                if (aTrack != null && outA >= 0) {
                    while (true) {
                        val t = aExtractor.sampleTime
                        if (t < 0L || t >= endUs) break
                        if (t < segStartUs - 20_000L) {
                            aExtractor.advance()
                            continue
                        }
                        buffer.clear()
                        val size = aExtractor.readSampleData(buffer, 0)
                        if (size < 0) break
                        var pts = outOffsetUs + (t - segStartUs).coerceAtLeast(0L)
                        if (pts <= lastAudioPtsUs) pts = lastAudioPtsUs + 1L
                        lastAudioPtsUs = pts
                        info.offset = 0
                        info.size = size
                        info.presentationTimeUs = pts
                        info.flags = 0
                        muxer.writeSampleData(outA, buffer, info)
                        val rel = (t - segStartUs).coerceAtLeast(0L)
                        if (rel > segMaxPtsUs) segMaxPtsUs = rel
                        aExtractor.advance()
                    }
                }

                val advanceUs = maxOf(segMaxPtsUs + 33_333L, 1_000L)
                outOffsetUs += advanceUs
                keptTotalUs += advanceUs
            }

            muxer.stop()
            val removedSec = ((durationUs - keptTotalUs).coerceAtLeast(0L) / 1_000_000L).toInt()
            Result.success(outputFile to removedSec)
        } catch (e: Exception) {
            if (outputFile.exists()) outputFile.delete()
            Result.failure(e)
        } finally {
            runCatching { muxer?.release() }
            runCatching { vExtractor.release() }
            runCatching { aExtractor.release() }
        }
    }

    private fun findTrack(extractor: MediaExtractor, mimePrefix: String): Int? {
        for (i in 0 until extractor.trackCount) {
            val mime = extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME) ?: continue
            if (mime.startsWith(mimePrefix)) return i
        }
        return null
    }

    private fun copyTrack(
        extractor: MediaExtractor,
        muxer: MediaMuxer,
        muxerTrack: Int,
        buffer: ByteBuffer,
        info: MediaCodec.BufferInfo
    ) {
        while (true) {
            buffer.clear()
            val sampleSize = extractor.readSampleData(buffer, 0)
            if (sampleSize < 0) break
            info.offset = 0
            info.size = sampleSize
            info.presentationTimeUs = extractor.sampleTime.coerceAtLeast(0L)
            info.flags = if ((extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0) {
                MediaCodec.BUFFER_FLAG_KEY_FRAME
            } else {
                0
            }
            muxer.writeSampleData(muxerTrack, buffer, info)
            extractor.advance()
        }
    }
}
