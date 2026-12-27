package com.gfh.electricalworkbench

import android.app.Activity
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ElectricBolt
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat

/** The original bolt inside the app; launcher and store artwork are separate. */
@Composable
internal fun WorkbenchBrandMark(
    modifier: Modifier = Modifier,
    tint: Color = MaterialTheme.colorScheme.primary
) {
    Icon(Icons.Default.ElectricBolt, contentDescription = null, modifier = modifier, tint = tint)
}

@Composable
internal fun WorkbenchBrandHeader() {
    val colors = MaterialTheme.colorScheme
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        WorkbenchBrandMark(Modifier.size(38.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Electrical Workbench", color = colors.onBackground, fontSize = 20.sp,
                lineHeight = 24.sp, fontWeight = FontWeight.SemiBold)
            Text("Built for the Canadian Electrical Code", color = colors.onSurfaceVariant,
                fontSize = 12.sp, lineHeight = 16.sp)
        }
    }
}

/** Sign-in has its own low-glare navy palette, without changing the saved workspace theme.
 *  Keep the explicit high-contrast preference, including the system-bar icons. */
@Suppress("DEPRECATION")
@Composable
internal fun WorkbenchSignInTheme(content: @Composable () -> Unit) {
    val contrast = EWColors.selectedTheme == "contrast"
    val scheme = darkColorScheme(
        background = if (contrast) Color.Black else Color(0xFF091A2E),
        surface = if (contrast) Color.Black else Color(0xFF102740),
        surfaceVariant = if (contrast) Color.Black else Color(0xFF15324E),
        onBackground = Color(0xFFF5F9FF),
        onSurface = Color(0xFFF5F9FF),
        onSurfaceVariant = if (contrast) Color.White else Color(0xFFBCD0E3),
        primary = if (contrast) Color(0xFFFFE15C) else Color(0xFF69D6F1),
        onPrimary = Color(0xFF081A2B),
        outline = if (contrast) Color.White else Color(0xFF718BA5),
        error = Color(0xFFFFB5B0)
    )
    val window = (LocalContext.current as? Activity)?.window
    DisposableEffect(window, scheme.background) {
        if (window == null) {
            onDispose { }
        } else {
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            val previousLightStatus = controller.isAppearanceLightStatusBars
            val previousLightNavigation = controller.isAppearanceLightNavigationBars
            val previousStatusColor = window.statusBarColor
            val previousNavigationColor = window.navigationBarColor
            controller.isAppearanceLightStatusBars = false
            controller.isAppearanceLightNavigationBars = false
            window.statusBarColor = scheme.background.toArgb()
            window.navigationBarColor = scheme.background.toArgb()
            onDispose {
                controller.isAppearanceLightStatusBars = previousLightStatus
                controller.isAppearanceLightNavigationBars = previousLightNavigation
                window.statusBarColor = previousStatusColor
                window.navigationBarColor = previousNavigationColor
            }
        }
    }
    MaterialTheme(colorScheme = scheme, content = content)
}
