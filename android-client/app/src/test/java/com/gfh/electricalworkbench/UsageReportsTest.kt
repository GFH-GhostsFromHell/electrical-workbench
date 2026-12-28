package com.gfh.electricalworkbench

import android.content.Context
import org.robolectric.RuntimeEnvironment
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class UsageReportsTest {
    private val context: Context = RuntimeEnvironment.getApplication()

    @Test fun offUntilAnsweredAndNoForgetsTheIdentifier() {
        val saved = context.getSharedPreferences("ewb.usage.v1", Context.MODE_PRIVATE)
        saved.edit().clear().commit()
        assertNull(UsageReports.choice(context))
        saved.edit().putString("client", "x").commit()
        UsageReports.choose(context, false)
        assertEquals(false, UsageReports.choice(context))
        assertFalse(saved.contains("client"))
    }

    @Test fun reportHoldsOnlyTheListedFields() {
        val body = JSONObject(UsageReports.body("tool_open", "id", 5, "0.1.760", "box-fill")!!)
        assertEquals(setOf("event", "platform", "version", "client", "session", "tool"), body.keys().asSequence().toSet())
        assertEquals("android", body.getString("platform"))
        assertNull(UsageReports.body("tool_open", "id", 5, "local build", "box-fill"))
    }
}
