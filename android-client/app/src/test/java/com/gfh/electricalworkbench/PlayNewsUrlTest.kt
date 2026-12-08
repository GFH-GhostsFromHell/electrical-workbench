package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

class PlayNewsUrlTest {
    @Test fun permitsOnlyOfficialHttpsDestinations() {
        assertTrue(isOfficialPlayNewsUrl("https://esasafe.com/code-technical/"))
        assertTrue(isOfficialPlayNewsUrl("https://www.esasafe.com:443/document.pdf"))
        for (value in listOf("http://esasafe.com/", "https://esasafe.com.evil.invalid/", "https://esasafe.com@evil.invalid/",
            "https://evil.invalid@esasafe.com/", "https://esasafe.com:8443/", "javascript:alert(1)", "https://", "not a url"))
            assertFalse(value, isOfficialPlayNewsUrl(value))
    }
}
