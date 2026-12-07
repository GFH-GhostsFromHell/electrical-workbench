package com.example.remoteportal.service;
import com.apple.itunes.storekit.model.*;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ApplePurchasePolicyTest {
    private static final UUID ACCOUNT=UUID.fromString("47d29a1f-19bf-4880-b079-7ed6edc94b1f");
    private static final Instant NOW=Instant.parse("2026-12-07T00:00:00Z");
    private JWSTransactionDecodedPayload fixture(){
        var d=new JWSTransactionDecodedPayload();
        d.setBundleId(ApplePurchasePolicy.BUNDLE);
        d.setProductId("ewb_ios_tier2_monthly");
        d.setSubscriptionGroupIdentifier("fixture-group");
        d.setAppAccountToken(ACCOUNT);
        d.setEnvironment(Environment.SANDBOX);
        d.setRawType("Auto-Renewable Subscription");
        d.setRawInAppOwnershipType("PURCHASED");
        d.setOriginalTransactionId("123456789");
        d.setTransactionId("123456790");
        d.setExpiresDate(NOW.plusSeconds(3600).toEpochMilli());
        d.setSignedDate(NOW.minusSeconds(10).toEpochMilli());
        return d;
    }
    private ApplePurchasePolicy.Verified evaluate(JWSTransactionDecodedPayload d,Status state){
        return ApplePurchasePolicy.evaluate(d,ACCOUNT,"fixture-group",Environment.SANDBOX,state,NOW);
    }
    @Test void onlyActiveUnexpiredUnrevokedPurchasedTransactionsQualify(){
        assertTrue(evaluate(fixture(),Status.ACTIVE).entitled());
        for(var status:new Status[]{Status.EXPIRED,Status.REVOKED,Status.BILLING_RETRY,Status.BILLING_GRACE_PERIOD})
            assertFalse(evaluate(fixture(),status).entitled());
        var d=fixture();d.setRevocationDate(NOW.toEpochMilli());assertFalse(evaluate(d,Status.ACTIVE).entitled());
        d=fixture();d.setIsUpgraded(true);assertFalse(evaluate(d,Status.ACTIVE).entitled());
        d=fixture();d.setExpiresDate(NOW.minusSeconds(1).toEpochMilli());assertFalse(evaluate(d,Status.ACTIVE).entitled());
    }
    @Test void graceRequiresMatchingSignedRenewalAndFutureExpiry(){
        var d=fixture();d.setExpiresDate(NOW.minusSeconds(60).toEpochMilli());
        var r=new JWSRenewalInfoDecodedPayload();
        r.setEnvironment(Environment.SANDBOX);
        r.setOriginalTransactionId(d.getOriginalTransactionId());
        r.setProductId(d.getProductId());
        r.setSignedDate(NOW.minusSeconds(10).toEpochMilli());
        r.setGracePeriodExpiresDate(NOW.plusSeconds(600).toEpochMilli());
        var grace=ApplePurchasePolicy.evaluate(d,ACCOUNT,"fixture-group",Environment.SANDBOX,Status.BILLING_GRACE_PERIOD,r,NOW);
        assertTrue(grace.entitled());assertEquals(NOW.plusSeconds(600),grace.expiresAt());
        r.setOriginalTransactionId("999");assertFalse(ApplePurchasePolicy.evaluate(d,ACCOUNT,"fixture-group",Environment.SANDBOX,Status.BILLING_GRACE_PERIOD,r,NOW).entitled());
        r.setOriginalTransactionId(d.getOriginalTransactionId());r.setGracePeriodExpiresDate(NOW.minusSeconds(1).toEpochMilli());
        assertFalse(ApplePurchasePolicy.evaluate(d,ACCOUNT,"fixture-group",Environment.SANDBOX,Status.BILLING_GRACE_PERIOD,r,NOW).entitled());
    }
    @Test void rejectsWrongAccountEnvironmentProductAndFamilyShare(){
        var d=fixture();d.setAppAccountToken(UUID.randomUUID());assertThrows(IllegalArgumentException.class,()->evaluate(d,Status.ACTIVE));
        var env=fixture();env.setEnvironment(Environment.PRODUCTION);assertThrows(IllegalArgumentException.class,()->evaluate(env,Status.ACTIVE));
        var product=fixture();product.setProductId("unknown");assertThrows(IllegalArgumentException.class,()->evaluate(product,Status.ACTIVE));
        var family=fixture();family.setRawInAppOwnershipType("FAMILY_SHARED");assertThrows(IllegalArgumentException.class,()->evaluate(family,Status.ACTIVE));
        var group=fixture();group.setSubscriptionGroupIdentifier("wrong");assertThrows(IllegalArgumentException.class,()->evaluate(group,Status.ACTIVE));
    }
}
