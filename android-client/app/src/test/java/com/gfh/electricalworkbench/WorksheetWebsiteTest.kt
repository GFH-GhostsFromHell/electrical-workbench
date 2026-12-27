package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

class WorksheetWebsiteTest {
    @Test fun opensOnlyWebsites() {
        val opened = mutableListOf<String>()
        val files = WorksheetFiles(onPrint = {}, mayOpen = ::isWorksheetWebsite, onOpen = { opened += it }) { _, _ -> }
        assertTrue(files.open("https://esasafe.com/role/oesc/"))
        for (value in listOf("javascript:alert(1)", "file:///data/x", "intent://scan/#Intent;end", "https://", "https://esasafe.com@evil.invalid/", "not a url", ""))
            assertFalse(value, files.open(value))
        assertEquals(listOf("https://esasafe.com/role/oesc/"), opened)
    }

    @Test fun storeEditionOpensOnlyTheReferenceSites() {
        val opened = mutableListOf<String>()
        val files = WorksheetFiles(onPrint = {}, mayOpen = ::isWorksheetReferenceSite, onOpen = { opened += it }) { _, _ -> }
        for (value in listOf("http://esasafe.com/", "https://esasafe.com.evil.invalid/", "https://evil.invalid/?esasafe.com", "https://esasafe.com:8443/",
            "https://evil.invalid@esasafe.com/", "https://electricalworkbench.ca/portal.html", "https://remote-javafx-portal.onrender.com/portal.html", "https://checkout.stripe.com/", "javascript:alert(1)"))
            assertFalse(value, files.open(value))
        assertTrue(files.open("https://www.ontario.ca/laws/regulation/910213"))
        assertEquals(listOf("https://www.ontario.ca/laws/regulation/910213"), opened)
    }
}
