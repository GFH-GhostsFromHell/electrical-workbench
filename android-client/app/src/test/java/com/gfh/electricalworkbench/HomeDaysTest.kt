package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class HomeDaysTest {
    @Test fun `twelve days in a row show twelve places, then start again`() {
        val first = LocalDate.of(2027, 3, 8) // the clocks change on March 14
        val shown = (0L until 12L).map { HomeDays.place(first.plusDays(it)) }
        assertEquals(HomeDays.places.toSet(), shown.toSet())
        assertEquals(shown.first(), HomeDays.place(first.plusDays(12)))
    }

    @Test fun `the same day shows the same place as the website and the other apps`() {
        // branding.test.cjs checks the website for these same days.
        assertEquals("factory", HomeDays.place(LocalDate.of(2026, 12, 31)))
        assertEquals("water", HomeDays.place(LocalDate.of(2027, 1, 1)))
        assertEquals("nuclear", HomeDays.place(LocalDate.of(2027, 1, 2)))
    }

    @Test fun `each theme has its own version`() {
        val day = LocalDate.of(2027, 1, 2)
        assertEquals("home-days/nuclear-midnight.webp", HomeDays.file(day, "midnight"))
        assertEquals("home-days/nuclear-workshop.webp", HomeDays.file(day, "workshop"))
        assertEquals("home-days/nuclear-daylight.webp", HomeDays.file(day, "daylight"))
    }
}
