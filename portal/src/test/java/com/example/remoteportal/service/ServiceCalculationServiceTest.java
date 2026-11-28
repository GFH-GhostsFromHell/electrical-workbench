package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ServiceCalculationServiceTest {
    @Test
    void apartmentDiversityChangesAtSixAndTwentyOneSuites() {
        assertSuiteDemand(5, 15500, 0, 0);
        assertSuiteDemand(6, 16750, 1, 0);
        assertSuiteDemand(20, 34250, 15, 0);
        assertSuiteDemand(21, 34750, 15, 1);
        assertSuiteDemand(22, 35250, 15, 2);
    }

    private void assertSuiteDemand(int suites, double expectedWatts, int tier25, int tier10) {
        var result = new ServiceCalculationService().apartment(
            suites, 90, 0, 0, 0, 0, false, 0, 0.75, 1, 240, 1);
        assertEquals(expectedWatts, result.get("suiteDemandAfterDiversityW"));
        assertEquals(tier25, result.get("remainingSuites25Percent"));
        assertEquals(tier10, result.get("remainingSuites10Percent"));
    }
}
