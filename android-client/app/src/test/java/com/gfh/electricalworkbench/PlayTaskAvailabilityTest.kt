package com.gfh.electricalworkbench
import org.junit.Assert.*
import org.junit.Test
class PlayTaskAvailabilityTest {
    @Test fun supportedRoutesAreSeparatedFromUnreviewedWebPages() {
        for (route in listOf("native:circuit","/bend-calcs.html","/box-fill.html","/field-workflows.html","/news.html","/account-records.html","/field-suite.html#projects",PLAY_ENGINEERING_PATH,PLAY_RECORDS_PATH))
            assertTrue(route,isPlayTaskAvailable(route))
        for (route in listOf("/portal.html","/account.html","/api/profile/checkout/TIER_2","/field-suite.html#quote","https://example.com/checkout"))
            assertFalse(route,isPlayTaskAvailable(route))
    }
}
