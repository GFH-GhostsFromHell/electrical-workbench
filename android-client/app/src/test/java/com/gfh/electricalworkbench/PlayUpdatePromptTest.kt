package com.gfh.electricalworkbench

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlayUpdatePromptTest {
    private val day = 24L * 60 * 60 * 1000
    private val last = day * 10

    @Test fun firstOfferAndNewVersionAreEligible() {
        assertTrue(shouldOfferPlayUpdate(472, -1, 0, last, false))
        assertTrue(shouldOfferPlayUpdate(473, 472, last, last + 1000, false))
    }

    @Test fun sameVersionIsThrottledUntilNextDay() {
        assertFalse(shouldOfferPlayUpdate(472, 472, last, last + day - 1, false))
        assertTrue(shouldOfferPlayUpdate(472, 472, last, last + day, false))
    }

    @Test fun manualCheckBypassesCooldownAndClockRollbackRecovers() {
        assertTrue(shouldOfferPlayUpdate(472, 472, last, last + 1000, true))
        assertTrue(shouldOfferPlayUpdate(472, 472, last, last - 1000, false))
    }
}
