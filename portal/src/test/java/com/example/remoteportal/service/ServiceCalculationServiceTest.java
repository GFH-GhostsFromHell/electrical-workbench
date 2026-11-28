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

    @Test
    void apartmentAddsHvacEvseAndCommonLoadsOutsideSuiteDiversity() {
        var calculator = new ServiceCalculationService();
        var result = calculator.apartment(5, 90, 0, 0, 8, 2, false, 8, 240, 1, 7);
        assertEquals(15500.0, result.get("suiteDemandAfterDiversityW"));
        assertEquals(18000.0, result.get("totalSuiteHvacDemandW"));
        assertEquals(6000.0, result.get("houseDemandW"));
        assertEquals(7000.0, result.get("evseDemandW"));
        assertEquals(46500.0, result.get("calculatedDemandW"));

        var interlocked = calculator.apartment(5, 90, 0, 0, 8, 2, true, 8, 240, 1, 7);
        assertEquals(38500.0, interlocked.get("calculatedDemandW"));
    }

    private void assertSuiteDemand(int suites, double expectedWatts, int tier25, int tier10) {
        var result = new ServiceCalculationService().apartment(
            suites, 90, 0, 0, 0, 0, false, 0, 0.75, 1, 240, 1);
        assertEquals(expectedWatts, result.get("suiteDemandAfterDiversityW"));
        assertEquals(tier25, result.get("remainingSuites25Percent"));
        assertEquals(tier10, result.get("remainingSuites10Percent"));
    }
}
