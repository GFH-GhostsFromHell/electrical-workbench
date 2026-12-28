package com.gfh.electricalworkbench

import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class CalculationTicketsTest {
    private val id = UUID.randomUUID().toString()

    @Test fun failedArithmeticIsExplainedAndOrdinaryResultsAreNot() {
        assertEquals(1, calculationProblems("Voltage drop: NaN V\nPercent: 2.1%").size)
        assertEquals(1, calculationProblems("Fault: Infinity A").size)
        assertTrue(calculationProblems("Voltage drop: 2.10 V\nNanaimo").isEmpty())
    }
    @Test fun aTicketCarriesTheReasonInputsAndResultWithinTheServerLimits() {
        val t = calculationTicket(id, "native-fault", "Fault current", "x".repeat(3000), "", "", emptyList(),
            listOf("kVA" to "75", "Blank" to " "), "FLA: 208 A\n\nFault: 6939 A")
        assertEquals("USER", t.getString("source")); assertEquals(2000, t.getString("reason").length)
        assertEquals(1, t.getJSONArray("inputs").length()); assertEquals(2, t.getJSONArray("results").length())
        assertEquals("AI_ASSIST", calculationTicket(id, "a", "A", "", "", "", listOf("NaN"), emptyList(), "NaN").getString("source"))
    }
    @Test fun aWorksheetCanOnlyHandOverATicket() {
        var given = 0
        val bridge = TicketBridge { given++ }
        assertFalse(bridge.file("not json")); assertFalse(bridge.file("{\"id\":\"1\"}")); assertFalse(bridge.file("{\"id\":\"$id\",\"x\":\"${"a".repeat(200_001)}\"}"))
        assertTrue(bridge.file("{\"id\":\"$id\"}")); assertEquals(1, given)
        assertEquals("window.EWBFlag&&EWBFlag.answered(\"$id\",\"sent\",\"CT-7\")", ticketAnswerScript("{\"id\":\"$id\"}", TicketAnswer(TicketState.SENT, "CT-7")))
    }
}
