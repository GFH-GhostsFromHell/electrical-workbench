package com.example.remoteportal.service;

import com.apple.itunes.storekit.model.*;
import java.time.Instant;
import java.util.*;

/** Pure policy for an Apple-verified transaction and a fresh Server API status. */
public final class ApplePurchasePolicy {
    public static final String BUNDLE="ca.gfh.electricalworkbench";
    public static final Map<String,String> PRODUCTS=Map.of("ewb_ios_tier2_monthly","TIER_2","ewb_ios_tier3_monthly","TIER_3");
    private ApplePurchasePolicy(){}
    public record Verified(String originalTransactionId,String transactionId,String tier,Instant expiresAt,boolean entitled,String providerState){
        public Verified(String originalTransactionId,String transactionId,String tier,Instant expiresAt,boolean entitled){
            this(originalTransactionId,transactionId,tier,expiresAt,entitled,"UNCLASSIFIED");
        }
    }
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
        return evaluate(data,account,group,env,status,null,now);
    }
    public static Verified evaluate(JWSTransactionDecodedPayload data,UUID account,String group,Environment env,Status status,JWSRenewalInfoDecodedPayload renewal,Instant now){
        identity(data,account,group,env);
        if(now==null || data.getExpiresDate()==null || data.getSignedDate()==null ||
            data.getSignedDate()>now.plusSeconds(300).toEpochMilli() || status==null)
            throw new IllegalArgumentException("Incomplete Apple transaction");
        Instant expires=Instant.ofEpochMilli(data.getExpiresDate());
        boolean eligibleState=status==Status.ACTIVE;
        if(status==Status.BILLING_GRACE_PERIOD && renewal!=null &&
            env==renewal.getEnvironment() &&
            data.getOriginalTransactionId().equals(renewal.getOriginalTransactionId()) &&
            data.getProductId().equals(renewal.getProductId()) &&
            renewal.getSignedDate()!=null && renewal.getSignedDate()<=now.plusSeconds(300).toEpochMilli() &&
            renewal.getGracePeriodExpiresDate()!=null){
            Instant grace=Instant.ofEpochMilli(renewal.getGracePeriodExpiresDate());
            if(grace.isAfter(expires)){expires=grace;eligibleState=true;}
        }
        boolean eligible=eligibleState && expires.isAfter(now) &&
            data.getRevocationDate()==null && !Boolean.TRUE.equals(data.getIsUpgraded());
        return new Verified(data.getOriginalTransactionId(),data.getTransactionId(),PRODUCTS.get(data.getProductId()),expires,eligible,status.name());
    }
}
