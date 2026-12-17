package com.example.remoteportal.service;
import java.time.*;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class AssistantAttemptBudgetTest {
    final Clock clock=Clock.fixed(Instant.parse("2026-12-17T12:00:00Z"),ZoneOffset.UTC);
    @Test void globalAndPerUser(){var b=new AssistantAttemptBudget(clock,3,2);assertTrue(b.reserve("a"));assertTrue(b.reserve("a"));assertFalse(b.reserve("a"));assertTrue(b.reserve("b"));assertFalse(b.reserve("c"));}
    @Test void zeroDefaultAndBadIdentity(){var b=new AssistantAttemptBudget(clock,0,0);assertFalse(b.reserve("a"));assertFalse(b.reserve(null));}
    @Test void atomicParallelReservation(){var b=new AssistantAttemptBudget(clock,10,10);assertEquals(10,IntStream.range(0,100).parallel().filter(i->b.reserve("a")).count());}
}
