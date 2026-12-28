package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SmallWelderProtectionTest {
    private final WorksheetCalculatorService service = new WorksheetCalculatorService();

    @Test
    void noListedProtectionWhenCalculatedLimitIsBelow15A() {
        for (String type : new String[]{"TRANSFORMER_ARC", "RESISTANCE"}) {
            double threshold = type.equals("RESISTANCE") ? 5 : 7.5;
            for (int conductor : new int[]{0, 35}) {
                var result = service.welder((threshold - .01) * 600 / 1000, 600, 0, .55, type, conductor);
                assertNull(result.get("subrule1CommonA"));
                assertNull(result.get("startingOutcomeA"));
                assertNull(result.get("nuisanceTripMaximumA"));
                assertEquals(15, service.welder(threshold * 600 / 1000, 600, 0, .55, type, conductor).get("startingOutcomeA"));
            }
        }
    }

    @Test
    void normalArcAndMotorGeneratorKeepTheirExistingBehavior() {
        assertEquals(70, service.welder(30, 600, 0, .55, "TRANSFORMER_ARC", 35).get("startingOutcomeA"));
        assertFalse(service.welder(0, 0, 5, .75, "MOTOR_GENERATOR", 0).containsKey("startingOutcomeA"));
    }
}
