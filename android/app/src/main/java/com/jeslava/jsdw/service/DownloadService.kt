package com.jeslava.jsdw.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.jeslava.jsdw.JsDwApp
import com.jeslava.jsdw.MainActivity
import com.jeslava.jsdw.R

class DownloadService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureChannel(this)
        when (intent?.action) {
            ACTION_STOP -> {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_CANCEL_ACTIVE -> {
                (application as? JsDwApp)?.coordinator?.cancelAllActiveFromTimeout()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                val notif = buildNotification(this, "JS DW", 0, "", indeterminate = true)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIF_ID,
                        notif,
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                        } else {
                            0
                        }
                    )
                } else {
                    startForeground(NOTIF_ID, notif)
                }
            }
        }
        return START_NOT_STICKY
    }

    // Android 15 dataSync timeout safeguard
    override fun onTimeout(startId: Int, fgsType: Int) {
        (application as? JsDwApp)?.coordinator?.cancelAllActiveFromTimeout()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    companion object {
        const val CHANNEL_ID = "jsdw_downloads"
        const val NOTIF_ID = 3021
        const val ACTION_START = "com.jeslava.jsdw.action.START"
        const val ACTION_STOP = "com.jeslava.jsdw.action.STOP"
        const val ACTION_CANCEL_ACTIVE = "com.jeslava.jsdw.action.CANCEL_ACTIVE"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                    val ch = NotificationChannel(
                        CHANNEL_ID,
                        "JS DW Downloads",
                        NotificationManager.IMPORTANCE_LOW
                    ).apply {
                        setShowBadge(false)
                    }
                    nm.createNotificationChannel(ch)
                }
            }
        }

        fun buildNotification(
            context: Context,
            title: String,
            percent: Int,
            speed: String,
            indeterminate: Boolean
        ): Notification {
            val openIntent = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val cancelIntent = PendingIntent.getService(
                context,
                1,
                Intent(context, DownloadService::class.java).apply { action = ACTION_CANCEL_ACTIVE },
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val text = buildString {
                if (!indeterminate) append("$percent%")
                if (speed.isNotBlank()) {
                    if (isNotEmpty()) append(" · ")
                    append(speed)
                }
                if (isEmpty()) append("...")
            }
            return NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_jsdw)
                .setContentTitle(title.take(60))
                .setContentText(text)
                .setContentIntent(openIntent)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setProgress(100, percent.coerceIn(0, 100), indeterminate)
                .addAction(0, "Stop", cancelIntent)
                .build()
        }

        fun updateNotificationProgress(context: Context, title: String, percent: Int, speed: String) {
            runCatching {
                ensureChannel(context)
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.notify(NOTIF_ID, buildNotification(context, title, percent, speed, indeterminate = percent <= 0))
            }
        }
    }
}
