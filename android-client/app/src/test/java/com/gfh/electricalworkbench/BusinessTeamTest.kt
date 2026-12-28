package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class BusinessTeamTest {
    @Test fun invitationKeepsWhatThePersonHasToKnow() {
        val rows = teamInvitations("""[{"id":"3f2a-91","ownerUsername":"boss","businessName":"","assignedTier":"TIER_2","roleLabel":" Apprentice "},{"id":"../members/x","ownerUsername":"evil"}]""")
        assertEquals(1, rows.size)
        assertEquals("boss", rows[0].businessName)
        assertEquals("Apprentice", rows[0].roleLabel)
        val text = invitationEffect(rows[0].assignedTier, "TIER_3")
        assertTrue(text.contains("TIER 2 instead of TIER 3"))
        assertTrue(text.contains("see your name and email"))
        assertFalse(invitationEffect("TIER_2", "TIER_2").contains("instead of"))
    }
    @Test fun leavingSaysWhatHappensToThePlan() {
        assertTrue(leavingEffect("TIER_3", "TIER_1").contains("goes back to TIER 1"))
        assertTrue(leavingEffect("TIER_1", "TIER_1").contains("stays at TIER 1"))
    }
    @Test fun serverReasonIsShownInWords() {
        assertEquals("This invitation has expired.", enterpriseReason("""{"message":"This invitation has expired."}"""))
        assertNull(enterpriseReason("<html>502</html>"))
        assertNull(enterpriseReason("{}"))
    }
    @Test fun aLostReplyIsNotCalledNoChange() {
        assertTrue(teamActionFailure(false).contains("Nothing was changed"))
        assertTrue(teamActionFailure(true).contains("may have gone through"))
        assertFalse(teamActionFailure(true).contains("Nothing was changed"))
    }
    @Test fun storeEditionOffersNoButtonToAPageItCannotOpen() {
        for (page in listOf("/portal.html", "/portal.html#enterprise", "/field-operations.html")) assertFalse(page, isPlayTaskAvailable(page))
    }
}
