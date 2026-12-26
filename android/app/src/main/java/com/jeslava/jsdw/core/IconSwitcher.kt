package com.jeslava.jsdw.core

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

object IconSwitcher {
    private val aliases = mapOf(
        AppThemeIcon.CYBER_MINIMAL to "com.jeslava.jsdw.CyberLauncherAlias",
        AppThemeIcon.OBSIDIAN_3D to "com.jeslava.jsdw.ObsidianLauncherAlias",
        AppThemeIcon.PIXEL_CYAN to "com.jeslava.jsdw.PixelLauncherAlias"
    )

    fun applyIcon(context: Context, icon: AppThemeIcon) {
        val pm = context.packageManager
        val target = aliases[icon] ?: return
        val pkg = context.packageName
        // Enable the new alias first so the launcher always has a valid entry point
        pm.setComponentEnabledSetting(
            ComponentName(pkg, target),
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
        )
        for ((key, className) in aliases) {
            if (key == icon) continue
            pm.setComponentEnabledSetting(
                ComponentName(pkg, className),
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP
            )
        }
    }
}
