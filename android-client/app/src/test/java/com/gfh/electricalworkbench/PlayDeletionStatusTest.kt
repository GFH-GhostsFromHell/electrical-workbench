package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

class PlayDeletionStatusTest {
    @Test fun onlyPendingReviewStatesAreDisplayed() {
        assertEquals("Deletion request recorded. Processing is pending.", playDeletionStatusMessage(true, "RECEIVED"))
        assertEquals("Deletion request recorded. Processing is pending.", playDeletionStatusMessage(true, ""))
        assertEquals("Deletion request recorded. Processing is pending.", playDeletionStatusMessage(true, "COMPLETED"))
        assertTrue(playDeletionStatusMessage(false, "NONE").startsWith("No pending"))
        assertTrue(playDeletionStatusMessage(true, "BILLING_OR_PROVIDER_REVIEW").contains("does not cancel"))
        assertTrue(playDeletionStatusMessage(true, "SHARED_RECORD_REVIEW").contains("ownership"))
        assertTrue(playDeletionStatusMessage(true, "WAITING_FOR_CUSTOMER").contains("verification"))
    }
}
