package com.gfh.electricalworkbench

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class HomeTodayTest {
    private fun rows(vararg json: String) = json.map { JSONObject(it) }

    @Test fun theNewestProjectIsOffered() {
        val found = lastProject(rows("""{"name":"Newest","created":"2026-12-20"}""", """{"name":"Older","created":"2026-12-01"}""", """{"title":"","created":"2026-12-29"}"""))
        assertEquals("Newest", found?.name)
        assertEquals("Project, saved December 20", found?.detail())
        assertEquals("Second", lastProject(rows("""{"name":"First","created":"2026-12-20"}""", """{"title":"Second","created":"2026-12-20"}"""))?.name)
    }

    @Test fun aProjectWithoutADateStillShows() {
        assertEquals("Saved project", lastProject(rows("""{"name":"Plant","created":"soon enough"}"""))?.detail())
        assertNull(lastProject(emptyList()))
    }
}
