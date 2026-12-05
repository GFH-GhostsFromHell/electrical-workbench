package com.example.remoteportal.service;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class WorkerClockMathTest {
 private WorkerClockMath.Punch p(String action,String at){return new WorkerClockMath.Punch(action,Instant.parse(at));}
 @Test void unpaidAndPaidBreaksAreDifferent(){
  var r=WorkerClockMath.summarize(List.of(p("IN","2026-12-01T12:00:00Z"),p("UNPAID_BREAK","2026-12-01T16:00:00Z"),p("RESUME","2026-12-01T16:30:00Z"),p("PAID_BREAK","2026-12-01T18:00:00Z"),p("RESUME","2026-12-01T18:15:00Z"),p("OUT","2026-12-01T20:30:00Z")),null);
  assertEquals("CLOSED",r.state());assertEquals(8*3600,r.workSeconds());assertEquals(1800,r.unpaidSeconds());assertEquals(900,r.paidBreakSeconds());
  var map=WorkerClockMath.byDay(r.paidIntervals(),LocalDate.of(2026,12,1),ZoneId.of("America/Toronto"),true);assertEquals(27900L,map.get(LocalDate.of(2026,12,1)));
 }
 @Test void midnightAndWeekBoundariesSplitByActualElapsedTime(){
  var r=WorkerClockMath.summarize(List.of(p("IN","2026-12-07T02:00:00Z"),p("OUT","2026-12-07T11:00:00Z")),null);
  var a=WorkerClockMath.byDay(r.paidIntervals(),LocalDate.of(2026,11,30),ZoneId.of("America/Toronto"),false);
  var b=WorkerClockMath.byDay(r.paidIntervals(),LocalDate.of(2026,12,7),ZoneId.of("America/Toronto"),false);
  assertEquals(10800L,a.get(LocalDate.of(2026,12,6)));assertEquals(21600L,b.get(LocalDate.of(2026,12,7)));
 }
 @Test void daylightSavingUsesInstants(){
  var r=WorkerClockMath.summarize(List.of(p("IN","2026-11-01T04:00:00Z"),p("OUT","2026-11-01T09:00:00Z")),null);
  assertEquals(18000,r.workSeconds());assertEquals(18000L,WorkerClockMath.byDay(r.paidIntervals(),LocalDate.of(2026,11,1),ZoneId.of("America/Toronto"),false).get(LocalDate.of(2026,11,1)));
 }
 @Test void openAndInvalidTransitions(){
  var r=WorkerClockMath.summarize(List.of(p("IN","2026-12-01T12:00:00Z"),p("UNPAID_BREAK","2026-12-01T13:00:00Z")),Instant.parse("2026-12-01T13:30:00Z"));assertEquals(3600,r.workSeconds());assertEquals(1800,r.unpaidSeconds());
  assertThrows(IllegalArgumentException.class,()->WorkerClockMath.next("WORK","IN"));assertThrows(IllegalArgumentException.class,()->WorkerClockMath.next("OFF","OUT"));
  assertThrows(IllegalArgumentException.class,()->WorkerClockMath.summarize(List.of(p("IN","2026-12-01T12:00:00Z"),p("OUT","2026-12-01T11:00:00Z")),null));
  assertEquals(1,WorkerClockMath.minutes(59));assertEquals(1,WorkerClockMath.minutes(30));
 }
}
