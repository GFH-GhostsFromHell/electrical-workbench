package com.gfh.electricalworkbench
import org.junit.Assert.*
import org.junit.Test
class PlayTaskAvailabilityTest {
    @Test fun supportedRoutesAreSeparatedFromUnreviewedWebPages() {
        for (route in listOf("native:circuit","/bend-calcs.html","/box-fill.html","/field-workflows.html","/cable-tray-planner.html","/news.html","/account-records.html","/field-suite.html#projects",PLAY_ENGINEERING_PATH,PLAY_RECORDS_PATH,PLAY_CONDUIT_ROUTE_PATH))
            assertTrue(route,isPlayTaskAvailable(route))
        for (route in listOf("/portal.html","/account.html","/api/profile/checkout/TIER_2","/field-suite.html#quote","https://example.com/checkout"))
            assertFalse(route,isPlayTaskAvailable(route))
    }
    @Test fun assistantOnlyAllowsExactKnownToolDestinations(){
        assertEquals("/box-fill.html",mobileAssistantTarget("calc-box-fill","/box-fill.html")?.destination)
        assertEquals("native:circuit",mobileAssistantTarget("calc-voltage","/circuit-sizing.html")?.destination)
        assertEquals("native:transformer",mobileAssistantTarget("calc-transformer","/guided-calculators.html?tool=xfmr")?.destination)
        assertNull(mobileAssistantTarget("calc-box-fill","https://example.com/checkout"))
        assertNull(mobileAssistantTarget("calc-box-fill","/box-fill.html?redirect=1"))
        assertNull(mobileAssistantTarget("unknown","/box-fill.html"))
        assertNull(mobileAssistantTarget("calc-box-fill","/motor-starter-selector.html"))
    }
    @Test fun conduitPlannerCannotNavigateOrSendToUnreviewedDestinations(){
        val origin="https://portal.example"
        assertTrue(isConduitPlannerNavigation(origin+PLAY_CONDUIT_ROUTE_PATH+"?platform=android",origin))
        assertTrue(isConduitPlannerRequest(origin+"/api/installation-route/revit-draft","POST",origin))
        assertTrue(isConduitPlannerRequest(origin+"/api/installation-route/sample-preview.png","GET",origin))
        for(url in listOf(origin+"/account.html",origin+"/api/profile/checkout/TIER_4",origin+"/api/installation-route/sample.pdf",
            origin+"/%69nstallation-route.html",origin+PLAY_CONDUIT_ROUTE_PATH+"?redirect=1",
            "https://portal.example.evil"+PLAY_CONDUIT_ROUTE_PATH,"http://portal.example"+PLAY_CONDUIT_ROUTE_PATH,
            "https://portal.example:444"+PLAY_CONDUIT_ROUTE_PATH,"https://evil@portal.example"+PLAY_CONDUIT_ROUTE_PATH))
            assertFalse(url,isConduitPlannerRequest(url,"GET",origin))
        assertFalse(isConduitPlannerNavigation(origin+"/workbench-theme.js",origin))
        assertFalse(isConduitPlannerRequest(origin+"/api/installation-route/revit-draft","GET",origin))
        assertFalse(isConduitPlannerRequest(origin+"/installation-route.html","POST",origin))
    }
}
