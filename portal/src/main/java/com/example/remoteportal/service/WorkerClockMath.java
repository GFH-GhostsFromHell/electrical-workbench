package com.example.remoteportal.service;

import java.time.*;
import java.util.*;

public final class WorkerClockMath {
 private WorkerClockMath(){}
 public record Punch(String action, Instant at){}
 public record Interval(Instant start,Instant end,boolean paidBreak){}
 public record Result(String state,Instant startedAt,Instant lastAt,long workSeconds,long unpaidSeconds,long paidBreakSeconds,List<Interval> paidIntervals){}
 public static String next(String state,String action){
   return switch(state){
     case "OFF" -> "IN".equals(action)?"WORK":invalid();
     case "WORK" -> switch(action){case "UNPAID_BREAK"->"UNPAID";case "PAID_BREAK"->"PAID";case "OUT"->"CLOSED";default->invalid();};
     case "UNPAID","PAID" -> switch(action){case "RESUME"->"WORK";case "OUT"->"CLOSED";default->invalid();};
     default -> invalid();
   };
 }
 private static String invalid(){throw new IllegalArgumentException("Invalid clock transition");}
 // Elapsed UTC seconds, not wall clock subtraction. No automatic meal deduction.
 public static Result summarize(List<Punch> punches,Instant asOf){
   String state="OFF";Instant first=null,last=null;long work=0,unpaid=0,paid=0;List<Interval> intervals=new ArrayList<>();
   for(Punch p:punches){
     Objects.requireNonNull(p.at());if(last!=null&&p.at().isBefore(last))throw new IllegalArgumentException("Punches out of order");
     String target=next(state,p.action());if(first==null)first=p.at();
     if(last!=null){long n=Duration.between(last,p.at()).getSeconds();if(state.equals("UNPAID"))unpaid+=n;else if(state.equals("WORK")||state.equals("PAID")){work+=n;if(state.equals("PAID"))paid+=n;intervals.add(new Interval(last,p.at(),state.equals("PAID")));}}
     state=target;last=p.at();
   }
   if(last!=null&&!state.equals("CLOSED")&&asOf!=null&&!asOf.isBefore(last)){long n=Duration.between(last,asOf).getSeconds();if(state.equals("UNPAID"))unpaid+=n;else if(state.equals("WORK")||state.equals("PAID")){work+=n;if(state.equals("PAID"))paid+=n;intervals.add(new Interval(last,asOf,state.equals("PAID")));}}
   return new Result(state,first,last,work,unpaid,paid,List.copyOf(intervals));
 }
 public static Map<LocalDate,Long> byDay(List<Interval> intervals,LocalDate week,ZoneId zone,boolean excludePaidBreaks){
   Map<LocalDate,Long> totals=new LinkedHashMap<>();
   for(int i=0;i<7;i++){LocalDate d=week.plusDays(i);Instant lo=d.atStartOfDay(zone).toInstant(),hi=d.plusDays(1).atStartOfDay(zone).toInstant();long seconds=0;
     for(Interval v:intervals){if(excludePaidBreaks&&v.paidBreak())continue;Instant a=v.start().isAfter(lo)?v.start():lo,b=v.end().isBefore(hi)?v.end():hi;if(b.isAfter(a))seconds=Math.addExact(seconds,Duration.between(a,b).getSeconds());}
     totals.put(d,seconds);
   }return totals;
 }
 public static long minutes(long seconds){return Math.round(seconds/60.0);}
}
