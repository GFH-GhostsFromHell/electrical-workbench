package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WorkedResultTest {
    @Test fun answerShowsOnlyBesideTheEntriesItCameFrom() {
        val answer = WorkedResult("A near mark: 412 mm", listOf("Offset", "mm", "150"))
        assertEquals("A near mark: 412 mm", answer.shown(listOf("Offset", "mm", "150")))
        assertEquals(ENTRIES_CHANGED, answer.shown(listOf("Offset", "mm", "160")))
        assertEquals(ENTRIES_CHANGED, answer.shown(listOf("Offset", "in", "150")))
        // Typing the old value back brings the answer back.
        assertTrue(answer.current(listOf("Offset", "mm", "150")))
    }
    @Test fun messageWithoutEntriesAlwaysShows() {
        assertEquals("No saved shoe deduct.", WorkedResult("No saved shoe deduct.").shown(listOf("anything")))
    }
    @Test fun changedNoticeIsNotReadAsTapeMarks() {
        assertFalse(ENTRIES_CHANGED.startsWith("10 FT EMT"))
    }
}
