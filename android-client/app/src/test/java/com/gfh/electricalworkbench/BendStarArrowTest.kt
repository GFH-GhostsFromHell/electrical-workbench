package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test

/** Worked by hand: 10 in stub, 5 in deduct, 18 in between the backs of two 90s. */
class BendStarArrowTest {
    private fun plan(type:String,firstStar:Boolean,secondStar:Boolean=true,deduct:Double=5.0,width:Double=18.0)=
        bendMath(type,"in",30.0,3.0,0.0,0.0,10.0,deduct,width,0.0,"Near bend critical","Traditional","1/16 in",null,firstStar,secondStar)

    @Test fun arrowSubtractsTheDeductAndHooksTowardTheStub() {
        val text=plan("90° stub",false)
        assertTrue(text,text.contains("First arrow mark: 5 in"))
        assertTrue(text,text.contains("MARK A · ARROW · ← HOOK toward"))
    }
    @Test fun starUsesTheFullStubAndTurnsTheHookAround() {
        val text=plan("90° stub",true,deduct=0.0)
        assertTrue(text,text.contains("First star mark: 10 in"))
        assertTrue(text,text.contains("MARK A · STAR · HOOK FACES RIGHT → away"))
        assertFalse(text,text.contains("ARROW"))
    }
    @Test fun kickedNinetyAcceptsStar() {
        assertTrue(plan("Kicked 90°",true,deduct=0.0).contains("First star mark: 10 in"))
    }
    @Test fun secondNinetyCanUseEitherMark() {
        assertTrue(plan("Back-to-back 90s",false).contains("second STAR reference: 18 in"))
        val arrow=plan("Back-to-back 90s",true,false)
        assertTrue(arrow,arrow.contains("second ARROW mark: 13 in"))
        assertTrue(arrow,arrow.contains("toward the FIRST BEND"))
    }
    @Test fun arrowRefusesAMissingOrOversizedDeduct() {
        assertThrows(IllegalArgumentException::class.java){plan("90° stub",false,deduct=0.0)}
        assertThrows(IllegalArgumentException::class.java){plan("Back-to-back 90s",true,false,width=4.0)}
    }
}
