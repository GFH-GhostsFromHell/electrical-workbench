package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WorksheetAccountTest {
    @Test fun onlyTheListedCollectionsArePassedOn() {
        for (bucket in WORKSHEET_SYNC_BUCKETS) {
            assertTrue(isWorksheetSyncRequest("/api/sync/$bucket", ""))
            assertTrue(isWorksheetSyncRequest("/api/sync/$bucket/batch", "{}"))
            assertFalse(isWorksheetSyncRequest("/api/sync/$bucket", "{}"))
            assertFalse(isWorksheetSyncRequest("/api/sync/$bucket/batch", ""))
        }
        for (path in listOf("/api/profile", "/api/sync/credentials", "/api/sync/hours", "/api/sync/", "/api/sync/projects/", "/api/sync/projects?x=1",
            "/api/sync/projects/batch/batch", "//evil.example/api/sync/projects", "https://evil.example/api/sync/projects", "@evil.example/api/sync/projects", "/api/sync/../admin/users"))
            for (body in listOf("", "{}")) assertFalse(path, isWorksheetSyncRequest(path, body))
    }

    @Test fun noSignInMeansNoAnswer() {
        MobileAccountSync.disconnect()
        assertEquals(null, MobileAccountSync.worksheetReply("/api/sync/projects", "", "sam"))
        // Another person's page is refused before any request is made.
        MobileAccountSync.configure("sam", "secret")
        assertEquals(null, MobileAccountSync.worksheetReply("/api/sync/projects", "", "riley"))
        MobileAccountSync.disconnect()
    }
}
