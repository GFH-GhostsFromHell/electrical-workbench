package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class PlanRouteAccessTest {
    @Test fun routesNeedTierThree() {
        assertEquals(listOf("TIER_3", "TIER_4", "ADMIN"), listOf("", "TIER_1", "TIER_2", "TIER_3", "TIER_4", "ADMIN").filter(::planRoutesOpen))
    }

    @Test fun everyRouteFileIsCovered() {
        val folder = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "portal/src/main/resources/static") }.first { it.isDirectory }
        assertEquals(PLAN_ROUTE_FILES, folder.list()!!.filter { it.startsWith("plan-route") }.toSet())
    }
}
