package com.jeslava.jsdw.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jeslava.jsdw.core.AppThemeIcon

@Immutable
data class JsDwPalette(
    val bg: Color,
    val surface: Color,
    val surfaceElevated: Color,
    val border: Color,
    val textPrimary: Color,
    val textMuted: Color,
    val accent: Color,
    val accentOn: Color,
    val ok: Color,
    val warn: Color,
    val err: Color,
    val navBg: Color,
    val navBorder: Color,
    val selectedBg: Color,
    val cardRadius: Dp,
    val buttonRadius: Dp,
    val monoAccent: Boolean
)

val CyberMinimalPalette = JsDwPalette(
    bg = Color(0xFF0B0E11),
    surface = Color(0xFF12171D),
    surfaceElevated = Color(0xFF181F28),
    border = Color(0xFF232E3B),
    textPrimary = Color(0xFFF4F7FA),
    textMuted = Color(0xFF8E9FB2),
    accent = Color(0xFF38BDF8),
    accentOn = Color(0xFF06131C),
    ok = Color(0xFF22D3EE),
    warn = Color(0xFFFBBF24),
    err = Color(0xFFF87171),
    navBg = Color(0xFF0D1116),
    navBorder = Color(0xFF19212A),
    selectedBg = Color(0xFF10202E),
    cardRadius = 14.dp,
    buttonRadius = 12.dp,
    monoAccent = false
)

val ObsidianPalette = JsDwPalette(
    bg = Color(0xFF0D0E12),
    surface = Color(0xFF151821),
    surfaceElevated = Color(0xFF1C212C),
    border = Color(0xFF2D3545),
    textPrimary = Color(0xFFF1F5F9),
    textMuted = Color(0xFF94A3B8),
    accent = Color(0xFF93C5FD),
    accentOn = Color(0xFF0B1422),
    ok = Color(0xFF6EE7B7),
    warn = Color(0xFFFCD34D),
    err = Color(0xFFFCA5A5),
    navBg = Color(0xFF0F1117),
    navBorder = Color(0xFF202632),
    selectedBg = Color(0xFF1B2434),
    cardRadius = 16.dp,
    buttonRadius = 12.dp,
    monoAccent = false
)

val PixelCyanPalette = JsDwPalette(
    bg = Color(0xFF06080B),
    surface = Color(0xFF0D1117),
    surfaceElevated = Color(0xFF121820),
    border = Color(0xFF0284C7),
    textPrimary = Color(0xFFF4F4F5),
    textMuted = Color(0xFF8B95A5),
    accent = Color(0xFF00E5FF),
    accentOn = Color(0xFF041216),
    ok = Color(0xFF00F5A0),
    warn = Color(0xFFFACC15),
    err = Color(0xFFFB7185),
    navBg = Color(0xFF080A0E),
    navBorder = Color(0xFF162430),
    selectedBg = Color(0xFF082028),
    cardRadius = 4.dp,
    buttonRadius = 3.dp,
    monoAccent = true
)

val LocalJsDwPalette = staticCompositionLocalOf { CyberMinimalPalette }

fun paletteFor(icon: AppThemeIcon): JsDwPalette = when (icon) {
    AppThemeIcon.CYBER_MINIMAL -> CyberMinimalPalette
    AppThemeIcon.OBSIDIAN_3D -> ObsidianPalette
    AppThemeIcon.PIXEL_CYAN -> PixelCyanPalette
}

@Composable
fun JsDwTheme(themeIcon: AppThemeIcon, content: @Composable () -> Unit) {
    val palette = paletteFor(themeIcon)
    val fontFamily = if (palette.monoAccent) FontFamily.Monospace else FontFamily.SansSerif

    val scheme = darkColorScheme(
        primary = palette.accent,
        onPrimary = palette.accentOn,
        background = palette.bg,
        onBackground = palette.textPrimary,
        surface = palette.surface,
        onSurface = palette.textPrimary,
        surfaceVariant = palette.surfaceElevated,
        onSurfaceVariant = palette.textMuted,
        outline = palette.border,
        error = palette.err
    )

    val typography = Typography(
        headlineSmall = TextStyle(fontFamily = fontFamily, fontWeight = FontWeight.Bold, fontSize = 22.sp, lineHeight = 27.sp),
        titleMedium = TextStyle(fontFamily = fontFamily, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 21.sp),
        bodyMedium = TextStyle(fontFamily = fontFamily, fontWeight = FontWeight.Normal, fontSize = 14.sp, lineHeight = 19.sp),
        bodySmall = TextStyle(fontFamily = fontFamily, fontWeight = FontWeight.Normal, fontSize = 12.sp, lineHeight = 16.sp),
        labelLarge = TextStyle(fontFamily = fontFamily, fontWeight = FontWeight.SemiBold, fontSize = 14.sp),
        labelSmall = TextStyle(fontFamily = fontFamily, fontWeight = FontWeight.Medium, fontSize = 11.sp)
    )

    CompositionLocalProvider(LocalJsDwPalette provides palette) {
        MaterialTheme(
            colorScheme = scheme,
            typography = typography,
            content = content
        )
    }
}
