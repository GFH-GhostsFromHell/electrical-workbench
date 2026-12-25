package com.gfh.electricalworkbench
import org.junit.Assert.*
import org.junit.Test
class PlayTaskAvailabilityTest {
    @Test fun supportedRoutesAreSeparatedFromUnreviewedWebPages() {
        for (route in listOf("native:circuit","/bend-calcs.html","/box-fill.html","/field-workflows.html","/cable-tray-planner.html","/calculators.html?section=s28&tab=0","/guided-calculators.html?tool=service","/power-design.html#generator","/news.html","/account-records.html","/field-suite.html#projects",PLAY_ENGINEERING_PATH,PLAY_RECORDS_PATH,PLAY_CONDUIT_ROUTE_PATH))
            assertTrue(route,isPlayTaskAvailable(route))
        for (route in listOf("/portal.html","/account.html","/api/profile/checkout/TIER_2","/field-suite.html#quote","https://example.com/checkout"))
            assertFalse(route,isPlayTaskAvailable(route))
    }
    @Test fun worksheetsWithPicturesNeverNeedAConnection() {
        for (route in listOf("/calculators.html?section=s4&tab=1","/guided-calculators.html?tool=refrig","/advanced-calculations.html?tool=hvac","/burial-depth.html","/field-suite.html#quote")) assertTrue(route,opensOffline(route,play=false))
        for (route in listOf("/calculators.html?section=s4&tab=1","/advanced-calculations.html?tool=hvac","/existing-service-capacity.html")) assertTrue(route,opensOffline(route,play=true))
        for (route in listOf("/news.html","/portal.html","https://example.com/calculators.html","/engineering-power.html")) {assertFalse(route,opensOffline(route,false));assertFalse(route,opensOffline(route,true))}
    }
    @Test fun worksheetsOnlySaveKnownKindsOfFiles() {
        assertEquals("Plant 2.xlsx", worksheetFileName("Plant 2.xlsx"))
        assertEquals("Plant 2.xml", worksheetFileName("Plant 2.xml"))
        assertFalse(worksheetFileName("/../secret.json")!!.contains("/"))
        for (name in listOf("run.apk", "page.html", ".xlsx", "", "noextension")) assertNull(name, worksheetFileName(name))
    }
    @Test fun printJobsAlwaysHaveAPlainName() {
        assertEquals("Strut rack - cut list", worksheetPrintName("Strut rack - cut list"))
        assertEquals("Motor-VFD", worksheetPrintName("Motor/VFD"))
        assertEquals("Electrical Workbench", worksheetPrintName("  "))
    }
    @Test fun oneLineOpensOffline() { assertTrue(opensOffline("/one-line.html", true)); assertTrue(opensOffline("/one-line.html", false)) }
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
