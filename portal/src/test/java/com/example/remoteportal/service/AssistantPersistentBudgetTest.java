package com.example.remoteportal.service;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.UUID;
import java.util.stream.IntStream;
import static org.junit.jupiter.api.Assertions.*;
class AssistantPersistentBudgetTest {
    final Clock day=Clock.fixed(Instant.parse("2026-12-17T12:00:00Z"),ZoneOffset.UTC);
    JdbcDataSource source(){var s=new JdbcDataSource();s.setURL("jdbc:h2:mem:"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=5000");return s;}
    @Test void persistedAcrossWorkersAndRestart(){
        var ds=source();var a=new AssistantPersistentBudget(ds,day,300,100,5,2);a.initializeSchema();
        assertTrue(a.reserve("one"));assertTrue(a.reserve("one"));assertFalse(a.reserve("one"));
        var second=new AssistantPersistentBudget(ds,day,300,100,5,2);assertTrue(second.reserve("two"));assertFalse(second.reserve("three"));
        second.initializeSchema();assertFalse(second.reserve("two"));
    }
    @Test void concurrentWorkersCannotOverspend(){
        var ds=source();var a=new AssistantPersistentBudget(ds,day,400,100,10,10);a.initializeSchema();
        var b=new AssistantPersistentBudget(ds,day,400,100,10,10);
        assertEquals(4,IntStream.range(0,20).parallel().filter(i->(i%2==0?a:b).reserve("user"+i)).count());
    }
    @Test void monthlyBudgetPersistsAcrossDays(){
        var ds=source();var a=new AssistantPersistentBudget(ds,day,200,100,1,1);a.initializeSchema();assertTrue(a.reserve("one"));
        var b=new AssistantPersistentBudget(ds,Clock.offset(day,Duration.ofDays(1)),200,100,1,1);assertTrue(b.reserve("one"));
        assertFalse(new AssistantPersistentBudget(ds,Clock.offset(day,Duration.ofDays(2)),200,100,1,1).reserve("two"));
        assertFalse(a.reserve("two"));
        assertTrue(new AssistantPersistentBudget(ds,Clock.offset(day,Duration.ofDays(20)),200,100,1,1).reserve("two"));
    }
    @Test void disabledOrMissingSchemaFailsClosed(){
        var ds=source();assertFalse(new AssistantPersistentBudget(ds,day,100,100,1,1).reserve("one"));
        var disabled=new AssistantPersistentBudget(ds,day,0,100,1,1);disabled.initializeSchema();assertFalse(disabled.reserve("one"));
    }
}
