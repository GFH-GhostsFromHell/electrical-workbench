package com.example.remoteportal.service;

import java.time.*;
import java.util.*;

/** Testable single-process attempt limiter. NOT a durable monetary spending cap.
 * Production must replace it with a shared persistent atomic reservation and provider-side limits.
 */
public final class AssistantAttemptBudget {
    private final Clock clock;
    private final int dailyGlobal,dailyUser;
    private LocalDate day;
    private int attempts;
    private final Map<String,Integer> users=new HashMap<>();
    public AssistantAttemptBudget(Clock clock,int dailyGlobal,int dailyUser){
        this.clock=Objects.requireNonNull(clock);
        if(dailyGlobal<0||dailyGlobal>10000||dailyUser<0||dailyUser>dailyGlobal)throw new IllegalArgumentException("Invalid limits.");
        this.dailyGlobal=dailyGlobal;this.dailyUser=dailyUser;
    }
    public synchronized boolean reserve(String authenticatedUser){
        if(authenticatedUser==null||authenticatedUser.isBlank()||authenticatedUser.length()>255)return false;
        LocalDate now=LocalDate.now(clock.withZone(ZoneOffset.UTC));
        if(day==null||now.isAfter(day)){day=now;attempts=0;users.clear();}
        if(now.isBefore(day)||attempts>=dailyGlobal||users.getOrDefault(authenticatedUser,0)>=dailyUser)return false;
        attempts++;users.merge(authenticatedUser,1,Integer::sum);return true;
    }
}
