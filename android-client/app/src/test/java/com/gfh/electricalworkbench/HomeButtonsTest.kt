package com.gfh.electricalworkbench

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.NavigationBar
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w480dp-h1600dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class HomeButtonsTest {
    @get:Rule val compose = createComposeRule()
    private val labels = listOf("Projects", "Safety", "Study", "Code updates", "Testing & commissioning", "Trade & career", "Box fill", "Conduit fill")
    private val tabs = listOf("Home", "Tools", "Safety ", "More", "Profile")

    private fun layout(text: String): TextLayoutResult {
        val found = mutableListOf<TextLayoutResult>()
        compose.onNodeWithText(text, useUnmergedTree = true).fetchSemanticsNode().config[SemanticsActions.GetTextLayoutResult].action!!.invoke(found)
        return found.single()
    }

    @Test fun wordsStayWholeAndTabsStayOnScreenAtEveryTextSize() {
        var width by mutableStateOf(360); var scale by mutableStateOf(1f)
        compose.setContent {
            CompositionLocalProvider(LocalDensity provides Density(2f, scale)) {
                Column(Modifier.requiredWidth(width.dp)) {
                    Box(Modifier.padding(horizontal = 14.dp)) { HomeButtons(*labels.map { it to {} }.toTypedArray()) }
                    Box(Modifier.testTag("bar")) { NavigationBar { tabs.forEach { MobileTabItem(it == "Home", {}, Icons.Default.Person, it, Color.Blue, Color.Black) } } }
                }
            }
        }
        val problems = mutableListOf<String>()
        fun check(good: Boolean, words: String) { if (!good) problems += words }
        for (w in listOf(320, 360, 390, 412)) for (s in listOf(1f, 1.15f, 1.3f, 1.5f, 1.8f, 2f)) {
            width = w; scale = s; compose.waitForIdle(); val at = "${w}dp at $s"
            for (label in labels) {
                val text = layout(label); val button = compose.onNodeWithText(label).fetchSemanticsNode().boundsInRoot
                // Compose's own overflow flag also reports text that fits to the pixel, so the drawn lines are measured.
                check((0 until text.lineCount).all { text.getLineRight(it) - text.getLineLeft(it) <= text.size.width + 1f } && text.multiParagraph.height <= text.size.height + 1f, "$label is cut off, $at: ${text.size}")
                check(text.size.width <= button.width - 8f && text.size.height <= button.height - 8f, "$label touches the edge of its button, $at: ${text.size} in $button")
                Regex("\\S+").findAll(label).forEach { check(text.getLineForOffset(it.range.first) == text.getLineForOffset(it.range.last), "${it.value} is broken, $at: ${text.size}") }
            }
            val bar = compose.onNodeWithTag("bar").fetchSemanticsNode().boundsInRoot
            for (tab in tabs) {
                val name = layout(tab)
                val box = compose.onNodeWithText(tab).fetchSemanticsNode().boundsInRoot
                val needs = name.multiParagraph.intrinsics.maxIntrinsicWidth
                check(needs <= name.size.width + 1f && needs <= box.width, "$tab is cut off, $at: needs $needs, has ${name.size.width} in ${box.width}")
                check(box.left >= bar.left && box.right <= bar.right, "$tab leaves the screen, $at")
                check(box.width >= 48 * 2 && box.height >= 48 * 2, "$tab is hard to tap, $at: ${box.width} x ${box.height}")
            }
        }
        assertEquals("", problems.joinToString("\n"))
    }

    @Test fun ordinaryPhonesKeepTwoColumns() {
        assertEquals(2, homeButtonColumns(332f, 1f)); assertEquals(2, homeButtonColumns(332f, 1.3f))
        assertEquals(1, homeButtonColumns(332f, 1.5f)); assertEquals(1, homeButtonColumns(292f, 1.3f))
    }
}
