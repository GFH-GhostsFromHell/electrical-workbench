package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

class WorksheetWebsiteTest {
    @Test fun opensOnlyWebsites() {
        val opened = mutableListOf<String>()
        val files = WorksheetFiles(onPrint = {}, onOpen = { opened += it }) { _, _ -> }
        assertTrue(files.open("https://esasafe.com/role/oesc/"))
        for (value in listOf("javascript:alert(1)", "file:///data/x", "intent://scan/#Intent;end", "https://", "https://esasafe.com@evil.invalid/", "not a url", ""))
            assertFalse(value, files.open(value))
        assertEquals(listOf("https://esasafe.com/role/oesc/"), opened)
    }

    @Test fun storeEditionLeavesTheAddressToThePage() {
        assertFalse(WorksheetFiles(onPrint = {}, onOpen = null) { _, _ -> }.open("https://esasafe.com/role/oesc/"))
    }
}
