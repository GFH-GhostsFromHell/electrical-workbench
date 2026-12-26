package com.gfh.electricalworkbench

import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.WebView
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.viewinterop.AndroidView
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Android gives a page a 0-high screen when its web view has no size of its own, so one-line, plan takeoff and the conduit planner opened blank. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class WebViewSizeTest {
    @get:Rule val compose = createComposeRule()

    @Test fun fullScreenPagesKeepTheirSizeInsideCompose() {
        lateinit var web: WebView
        compose.setContent {
            AndroidView(factory = { context -> WebView(context).apply { fillsScreen() }.also { web = it } }, modifier = Modifier.fillMaxSize())
        }
        compose.runOnIdle {
            assertEquals(MATCH_PARENT, web.layoutParams.width)
            assertEquals(MATCH_PARENT, web.layoutParams.height)
        }
    }
}
