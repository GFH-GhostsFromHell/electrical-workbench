package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class QuickToolLayoutTest {
    @Test fun narrowWidthsAndLargeTextUseOneColumn() {
        assertEquals(1,quickToolColumns(288f,1f))
        assertEquals(1,quickToolColumns(319f,1f))
        assertEquals(2,quickToolColumns(320f,1f))
        assertEquals(2,quickToolColumns(360f,1.15f))
        assertEquals(1,quickToolColumns(360f,1.3f))
        assertEquals(1,quickToolColumns(600f,2f))
    }
    @Test fun featuredToolsHaveConciseLabelsAndKeepStatus() {
        val ids=listOf("conduit-marks","conductor-drop","pull-box","wire-connector-selector","conduit-fill","box-fill","strut-rack")
        ids.forEach { id ->
            val label=quickToolLabel(id,"Full label")
            assertTrue(label.title.length <= 16)
            assertTrue(label.title.split(" ").all { it.length<=10 })
            assertTrue(label.subtitle?.isNotBlank()==true)
        }
        assertEquals("Preview",quickToolLabel("box-fill","Box Fill · Testing Preview").subtitle)
        assertEquals("Preview",quickToolLabel("wire-connector-selector","Wire Nut & Connector Sizing").subtitle)
        assertEquals("Voltage drop",quickToolLabel("conductor-drop","Circuit Sizing & Voltage Drop").subtitle)
        assertEquals(QuickToolLabel("Other full name"),quickToolLabel("other","Other full name"))
    }
}
