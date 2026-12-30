package com.gfh.electricalworkbench

import android.app.Activity
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ElectricBolt
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.paint
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat

/** The original bolt in the app bar. Sign-in shows the EW logo; launcher and store artwork are separate. */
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
        Image(painterResource(R.drawable.ewb_brand_icon), contentDescription = null, modifier = Modifier.size(48.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Electrical Workbench", color = colors.onBackground, fontSize = 20.sp,
                lineHeight = 24.sp, fontWeight = FontWeight.SemiBold)
            // Darker when the weather greys the picture behind it.
            val weather = SignInSky.now
            Text("Built for the Canadian Electrical Code", color = if (weather == null) colors.onSurfaceVariant else colors.onBackground,
                fontSize = 12.sp, lineHeight = 16.sp)
            if (weather != null) Text(weather.line, color = colors.onBackground, fontSize = 12.sp, lineHeight = 16.sp)
        }
    }
}

/** The blog's transmission line by day, placed as on the website, in Toronto's weather. High Contrast stays plain. */
@Composable
internal fun signInScene(): Modifier {
    val plain = Modifier.background(MaterialTheme.colorScheme.background)
    val sky = signInSky()
    if (EWColors.selectedTheme == "contrast") return plain
    return plain.clipToBounds().paint(painterResource(R.drawable.sign_in_scene), sizeToIntrinsics = false,
        alignment = BiasAlignment(.7f, 1f), contentScale = ContentScale.Crop).then(sky)
}

/** Sign-in is white, the Daylight colours, as on the website, iPhone and Windows, without changing
 *  the saved workspace theme. Keep the explicit high-contrast preference, including the system-bar icons. */
@Suppress("DEPRECATION")
@Composable
internal fun WorkbenchSignInTheme(content: @Composable () -> Unit) {
    val contrast = EWColors.selectedTheme == "contrast"
    val scheme = (if (contrast) darkColorScheme() else lightColorScheme()).copy(
        background = if (contrast) Color.Black else Color(0xFFF2F6FB),
        surface = if (contrast) Color.Black else Color(0xFFFFFFFF),
        surfaceVariant = if (contrast) Color.Black else Color(0xFFEBF1F6),
        onBackground = if (contrast) Color.White else Color(0xFF14283E),
        onSurface = if (contrast) Color.White else Color(0xFF14283E),
        onSurfaceVariant = if (contrast) Color.White else Color(0xFF4A5D70),
        primary = if (contrast) Color(0xFFFFE15C) else Color(0xFF145A7F),
        onPrimary = if (contrast) Color.Black else Color(0xFFFFFFFF),
        outline = if (contrast) Color.White else Color(0xFF7F93A5),
        error = if (contrast) Color(0xFFFFB5B0) else Color(0xFFAB271C)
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
            controller.isAppearanceLightStatusBars = !contrast
            controller.isAppearanceLightNavigationBars = !contrast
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
