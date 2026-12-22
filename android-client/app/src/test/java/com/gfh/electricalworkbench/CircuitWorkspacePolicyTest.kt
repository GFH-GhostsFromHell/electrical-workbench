package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

class CircuitWorkspacePolicyTest {
    private val input=CircuitReviewMath.Input(40.0,1.25,600.0,3,40.0,66360.0,12.9,85.0,75,90,1.0,1.0,50.0,3.0)
    @Test fun adaptivePairsRespectWidthAndTextSize() {
        assertFalse(CircuitWorkspacePolicy.pairedFields(299f,1f))
        assertTrue(CircuitWorkspacePolicy.pairedFields(300f,1f))
        assertFalse(CircuitWorkspacePolicy.pairedFields(340f,1.3f))
    }
    @Test fun onlyMatchingReviewedSnapshotCanBeDisplayed() {
        fun current(c:CircuitReviewMath.Input?,label:String="wire",table:String="Table 2") =
            CircuitWorkspacePolicy.reviewMatches(input,c,"wire",label,"Table 2",table)
        assertTrue(current(input))
        assertFalse(current(null))
        assertFalse(current(input.copy(loadA=42.0)))
        assertFalse(current(input.copy(oneWayLengthM=45.0)))
        assertFalse(current(input.copy(selectedOcpdA=60.0)))
        assertFalse(current(input,"another wire"))
        assertFalse(current(input,table="Table 4"))
        assertFalse(CircuitWorkspacePolicy.reviewMatches(null,input,"wire","wire","Table 2","Table 2"))
    }
}
