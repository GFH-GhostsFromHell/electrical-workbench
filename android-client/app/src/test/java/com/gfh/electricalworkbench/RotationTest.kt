package com.gfh.electricalworkbench

import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Turning the phone rebuilt the screen, which went back to Home and lost the open worksheet and typed values. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class RotationTest {
    @Test fun everyScreenHandlesTurningThePhoneItself() {
        val app = RuntimeEnvironment.getApplication()
        val needed = ActivityInfo.CONFIG_ORIENTATION or ActivityInfo.CONFIG_SCREEN_SIZE or
            ActivityInfo.CONFIG_SMALLEST_SCREEN_SIZE or ActivityInfo.CONFIG_SCREEN_LAYOUT
        val screens = app.packageManager.getPackageInfo(app.packageName, PackageManager.GET_ACTIVITIES).activities.orEmpty()
            .filter { it.name.startsWith("com.gfh.electricalworkbench.") }
        assertTrue("No screens found", screens.size >= 9)
        assertEquals(emptyList<String>(), screens.filter { (it.configChanges and needed) != needed }.map { it.name })
    }

    @Test fun turningThePhoneKeepsTheSameScreen() {
        val controller = Robolectric.buildActivity(MobileWorkbenchActivity::class.java).setup()
        val before = controller.get()
        val turned = Configuration(before.resources.configuration).apply {
            orientation = Configuration.ORIENTATION_LANDSCAPE
            val width = screenWidthDp
            screenWidthDp = screenHeightDp
            screenHeightDp = width
        }
        controller.configurationChange(turned)
        assertSame(before, controller.get())
        assertFalse(before.isDestroyed)
    }
}
