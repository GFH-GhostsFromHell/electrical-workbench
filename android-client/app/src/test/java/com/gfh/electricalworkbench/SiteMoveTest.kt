package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

class SiteMoveTest {
    private val origin = "https://electricalworkbench.ca"

    @Test fun onlyThePortalItselfIsThePortal() {
        for (url in listOf(origin, "$origin/", "$origin/portal.html?x=1#top", "$origin?x", "$origin#top")) assertTrue(url, isOnOrigin(origin, url))
        for (url in listOf(null, "", "http://electricalworkbench.ca/", "$origin.example.com/", "$origin:8443/", "$origin@example.com/", "https://example.com/$origin", "https://www.electricalworkbench.ca/"))
            assertFalse("$url", isOnOrigin(origin, url))
    }

    @Test fun aSlowCopyIsTriedOnceMoreWithMoreTime() {
        fun run(worksOn: Int): Pair<List<Long>, List<Boolean>> {
            val tried = mutableListOf<Long>(); val answers = mutableListOf<Boolean>()
            SiteMove.inTurn(SiteMove.WAITS_MS, { wait, answer -> tried += wait; answer(tried.size == worksOn) }) { answers += it }
            return tried to answers
        }
        assertEquals(listOf(6_000L) to listOf(true), run(1))
        assertEquals(listOf(6_000L, 15_000L) to listOf(true), run(2))
        assertEquals(listOf(6_000L, 15_000L) to listOf(false), run(0))
    }

    @Test fun newAddressIsUsedAndTheFormerOneIsOnlyRead() {
        assertEquals(origin, BuildConfig.PORTAL_ORIGIN)
        assertEquals("https://remote-javafx-portal.onrender.com", BuildConfig.FORMER_PORTAL_ORIGIN)
        assertFalse(isPortalUrl(BuildConfig.FORMER_PORTAL_ORIGIN + "/portal.html"))
    }
}
