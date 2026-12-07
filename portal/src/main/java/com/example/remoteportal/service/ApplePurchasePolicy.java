package com.example.remoteportal.service;

import com.apple.itunes.storekit.model.*;
import java.time.Instant;
import java.util.*;

/** Pure policy for an Apple-verified transaction and a fresh Server API status. */
public final class ApplePurchasePolicy {
    public static final String BUNDLE="ca.gfh.electricalworkbench";
    public static final Map<String,String> PRODUCTS=Map.of("ewb_ios_tier2_monthly","TIER_2","ewb_ios_tier3_monthly","TIER_3");
    private ApplePurchasePolicy(){}
    public record Verified(String originalTransactionId,String transactionId,String tier,Instant expiresAt,boolean entitled){}
    static void identity(JWSTransactionDecodedPayload data,UUID account,String group,Environment environment){
        if(data==null || account==null || group==null || group.isBlank() ||
            !BUNDLE.equals(data.getBundleId()) || !account.equals(data.getAppAccountToken()) ||
            !group.equals(data.getSubscriptionGroupIdentifier()) || environment!=data.getEnvironment() ||
            !PRODUCTS.containsKey(data.getProductId()) ||
            !"Auto-Renewable Subscription".equals(data.getRawType()) ||
            !"PURCHASED".equals(data.getRawInAppOwnershipType()) ||
            !validId(data.getTransactionId()) || !validId(data.getOriginalTransactionId()))
            throw new IllegalArgumentException("Apple transaction identity mismatch");
    }
    static boolean validId(String id){return id!=null&&id.matches("[0-9]{1,40}");}
    public static Verified evaluate(JWSTransactionDecodedPayload data,UUID account,String group,
                                   Environment env,Status status,Instant now){
        identity(data,account,group,env);
        if(now==null || data.getExpiresDate()==null || data.getSignedDate()==null ||
            data.getSignedDate()>now.plusSeconds(300).toEpochMilli() || status==null)
            throw new IllegalArgumentException("Incomplete Apple transaction");
        Instant expires=Instant.ofEpochMilli(data.getExpiresDate());
        // Grace period is deliberately withheld until signed renewal information is validated.
        boolean eligible=status==Status.ACTIVE && expires.isAfter(now) &&
            data.getRevocationDate()==null && !Boolean.TRUE.equals(data.getIsUpgraded());
        return new Verified(data.getOriginalTransactionId(),data.getTransactionId(),PRODUCTS.get(data.getProductId()),expires,eligible);
    }
}
