package com.gfh.electricalworkbench
import org.junit.Assert.*
import org.junit.Test
class PlayTaskAvailabilityTest {
    @Test fun supportedRoutesAreSeparatedFromUnreviewedWebPages() {
        for (route in listOf("native:circuit","/bend-calcs.html","/box-fill.html","/field-workflows.html","/cable-tray-planner.html","/calculators.html?section=s28&tab=0","/advanced-calculations.html?tool=hvac&focus=heating","/guided-calculators.html?tool=service","/power-design.html#generator","/news.html","/account-records.html","/field-suite.html#projects",PLAY_ENGINEERING_PATH,PLAY_RECORDS_PATH,PLAY_CONDUIT_ROUTE_PATH))
            assertTrue(route,isPlayTaskAvailable(route))
        for (route in listOf("/portal.html","/account.html","/api/profile/checkout/TIER_2","/field-suite.html#capture","https://example.com/checkout"))
            assertFalse(route,isPlayTaskAvailable(route))
    }
    @Test fun worksheetsWithPicturesNeverNeedAConnection() {
        for (route in listOf("/calculators.html?section=s4&tab=1","/guided-calculators.html?tool=refrig","/calculators.html?section=s28&tab=5","/advanced-calculations.html?tool=hvac","/burial-depth.html","/field-suite.html#quote")) assertTrue(route,opensOffline(route,play=false))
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
    @Test fun worksheetLinksLeadToAWorksheetOrBackToTheApp() {
        for (page in listOf("/start.html","/calculator-center.html")) { assertTrue(page,leavesWorksheet(page,true)); assertTrue(page,leavesWorksheet(page,false)) }
        // The direct download still opens the online dashboard. The Google Play edition has none.
        assertTrue(leavesWorksheet("/portal.html",true)); assertFalse(leavesWorksheet("/portal.html",false))
        for (page in listOf("/calculators.html","/account.html","",null)) assertFalse(leavesWorksheet(page,true))
        assertTrue(opensOffline("/circuit-sizing.html",true))
        val script=worksheetPagesScript()
        assertTrue(script.startsWith("window.EWBPages=[\"/")&&script.endsWith("\"];"))
        for (page in PLAY_LOCAL_WEB_PATHS) assertTrue(page,script.contains("\"$page\""))
        for (page in listOf("/portal.html","/account")) assertFalse(page,script.contains(page))
    }
    @Test fun jobQuoteAndProjectsOpenOfflineInBothEditions() {
        for (route in listOf("/field-suite.html#quote","/field-suite.html#projects","/field-suite.html#controls","/field-suite.html#code","/field-suite.html#blueprint","/transformer-loads.html","/generator-install.html","/transformer-install.html","/home-circuits.html","/lighting-control.html","/relay-trainer.html","/splitter-planner.html","/calculation-report.html")) { assertTrue(route,isPlayTaskAvailable(route)); for (play in listOf(true,false)) assertTrue(route,opensOffline(route,play)) }
        // The Play edition has its own screen for nameplates. Its drawing screen has a button that opens the packed takeoff page.
        for (route in listOf("/field-suite.html","/field-suite.html#capture")) { assertFalse(route,opensOffline(route,true)); assertTrue(route,opensOffline(route,false)) }
    }
    @Test fun reportGetsOnlyTheRecordsItLists() {
        val asked = mutableListOf<String>()
        val script = deviceRecordsScript { name -> asked.add(name); "[{\"name\":\"A </script> \u2028 B\"}]" }
        assertEquals(REPORT_RECORDS, asked)
        for (hidden in listOf("credentials", "hours", "quizHistory")) assertFalse(hidden, hidden in asked)
        assertTrue(script.startsWith("window.EWBDeviceRecords={")); assertFalse(script.contains("</script>")); assertFalse(script.contains("\u2028"))
    }
    @Test fun oneLineOpensOffline() { assertTrue(opensOffline("/one-line.html", true)); assertTrue(opensOffline("/one-line.html", false)) }
    @Test fun groundingOpensOffline() { for (route in listOf("/grounding-bonding.html", "/grounding-bonding.html?task=grid")) { for (play in listOf(true, false)) assertTrue(route, opensOffline(route, play)); assertTrue(route, isPlayTaskAvailable(route)) } }
    @Test fun fuseTypeOpensOffline() { for (route in listOf("/hardware-lookup.html", "/receptacle-selector.html", "/part-finder.html", "/fire-alarm.html", "/fuse-selector.html", "/fuse-selector.html#task=motor&amps=60&sized=td")) { for (play in listOf(true, false)) assertTrue(route, opensOffline(route, play)); assertTrue(route, isPlayTaskAvailable(route)) } }
    @Test fun lightningTrackerOpensAndReadsOnlyTheMapServices() {
        for (play in listOf(true, false)) assertTrue(opensOffline("/lightning.html?timer=app", play))
        assertTrue(isLightningPicture("https://geo.weather.gc.ca/geomet?SERVICE=WMS", "GET"))
        assertTrue(isLightningPicture("https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/CBMT_TXT_3857/MapServer/tile/8/92/71", "GET"))
        assertTrue(isLightningPicture("https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/9/184/143.jpg", "GET"))
        assertTrue(isLightningPicture("https://geolocator.api.geo.ca/?lang=en&keys=geonames,nominatim,locate,fsa&q=Barrie", "GET"))
        for (bad in listOf("https://geolocator.api.geo.ca.evil.example/?q=x", "http://geolocator.api.geo.ca/?q=x", "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/x", "http://geo.weather.gc.ca/geomet?x", "https://geo.weather.gc.ca.evil.example/geomet?", "https://geo.weather.gc.ca/other", "https://maps-cartes.services.geo.ca/other", "https://example.com/")) assertTrue(bad, !isLightningPicture(bad, "GET"))
        assertTrue(!isLightningPicture("https://geo.weather.gc.ca/geomet?x", "POST"))
    }
    @Test fun equipmentChecksOpenOffline() { for (play in listOf(true, false)) assertTrue(opensOffline("/equipment-checks.html", play)); assertTrue(isPlayTaskAvailable("/equipment-checks.html")) }
    @Test fun timesheetsOpenOffline() { for (play in listOf(true, false)) assertTrue(opensOffline("/worker-timesheets.html", play)); assertTrue(isPlayTaskAvailable("/worker-timesheets.html")) }
    @Test fun harmonicsOpenOffline() { for (play in listOf(true, false)) assertTrue(opensOffline("/power-quality.html", play)); assertTrue(isPlayTaskAvailable("/power-quality.html")) }
    @Test fun completeCircuitOpensOffline() { for (play in listOf(true, false)) assertTrue(opensOffline("/complete-circuit.html", play)); assertTrue(isPlayTaskAvailable("/complete-circuit.html")) }
    @Test fun unitConversionsOpenOffline() { for (play in listOf(true, false)) assertTrue(opensOffline("/unit-conversions.html", play)); assertTrue(isPlayTaskAvailable("/unit-conversions.html")) }
    @Test fun assistantOnlyAllowsExactKnownToolDestinations(){
        assertEquals("/box-fill.html",mobileAssistantTarget("calc-box-fill","/box-fill.html")?.destination)
        for ((id, route) in listOf("calc-voltage" to "/circuit-sizing.html", "calc-transformer" to "/guided-calculators.html?tool=xfmr")) {
            assertEquals(route, mobileAssistantTarget(id, route)?.destination)
            assertTrue(isPlayTaskAvailable(route))
            assertTrue(opensOffline(route, false))
        }
        assertNull(mobileAssistantTarget("calc-box-fill","https://example.com/checkout"))
        assertNull(mobileAssistantTarget("calc-box-fill","/box-fill.html?redirect=1"))
        assertNull(mobileAssistantTarget("unknown","/box-fill.html"))
        assertNull(mobileAssistantTarget("calc-box-fill","/motor-starter-selector.html"))
    }
    @Test fun directWorksheetLinksKeepTheirExactDestination() {
        for (route in listOf("/cable-tray-planner.html", "/guided-calculators.html?tool=xfmr", "/power-design.html#generator", "/advanced-calculations.html?tool=hvac&focus=heating")) {
            assertEquals(route, directWorksheetRoute(route))
        }
        for (route in listOf("/portal.html", "/installation-route.html", "/account.html", "https://example.com/calculators.html", "//example.com/calculators.html", "/%63alculators.html")) {
            assertNull(route, directWorksheetRoute(route))
        }
    }
    @Test fun conduitPlannerCannotNavigateOrSendToUnreviewedDestinations(){
        val origin="https://portal.example"
        assertTrue(isConduitPlannerNavigation(origin+PLAY_CONDUIT_ROUTE_PATH+"?platform=android",origin))
        assertTrue(isConduitPlannerNavigation(origin+PLAY_CONDUIT_ROUTE_PATH+"?"+CONDUIT_PAGE_QUERY,origin))
        for(path in listOf("/drawing-read-engine.js","/installation-route/pdfjs/pdf.mjs","/installation-route/pdfjs/pdf.worker.mjs","/webjars/pdfjs-dist/6.5.438/standard_fonts/FoxitSans.pfb"))
            assertTrue(path,isConduitPlannerRequest(origin+path,"GET",origin))
        for(path in listOf("/webjars/pdfjs-dist/6.5.438/build/pdf.mjs","/webjars/pdfjs-dist/6.5.438/cmaps/../../x","/webjars/other/1/cmaps/a.bcmap","/webjars/pdfjs-dist/6.5.438/cmaps/%2e%2e"))
            assertFalse(path,isConduitPlannerRequest(origin+path,"GET",origin))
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
