package com.example.remoteportal.service;

import java.time.Instant;
import java.util.Set;

/**
 * Staged orchestration. No Spring bean, endpoint or scheduler.
 * The supplied grant implementation must persist an idempotent entitlement
 * for the same verified account before returning true. Never use a UI/client
 * callback as proof of a grant. Lifecycle revocation requires a separate,
 * provider-aware entitlement resolver.
 */
public final class PlayPurchaseCoordinator {
    public enum Outcome { NOT_ELIGIBLE, GRANT_PENDING, ACKNOWLEDGEMENT_PENDING, ACKNOWLEDGED }
    @FunctionalInterface public interface DurableGrant {
        boolean persist(String accountId, String token, PlaySubscriptionLedger.Snapshot verified);
    }
    @FunctionalInterface public interface Acknowledger {
        void acknowledge(String token, String accountId, boolean testDomain) throws Exception;
    }
    private static final Set<String> ENTITLED=Set.of("SUBSCRIPTION_STATE_ACTIVE","SUBSCRIPTION_STATE_IN_GRACE_PERIOD","SUBSCRIPTION_STATE_CANCELED");
    private final PlaySubscriptionLedger ledger;
    private final boolean testDomain;
    public PlayPurchaseCoordinator(PlaySubscriptionLedger ledger,boolean testDomain){
        this.ledger=ledger;this.testDomain=testDomain;
    }
    public Outcome process(String accountId,String token,PlaySubscriptionLedger.TrustedVerifier verifier,DurableGrant grant,Acknowledger ack){
        var snapshot=ledger.reconcile(accountId,token,verifier);
        if(snapshot.testPurchase()!=testDomain || !ENTITLED.contains(snapshot.state()) || !snapshot.expiresAt().isAfter(Instant.now()))
            return Outcome.NOT_ELIGIBLE;
        if(!grant.persist(accountId,token,snapshot))return Outcome.GRANT_PENDING;
        if(snapshot.acknowledged())return Outcome.ACKNOWLEDGED;
        try{
            ack.acknowledge(token,accountId,testDomain);
            var refreshed=ledger.reconcile(accountId,token,verifier);
            return refreshed.acknowledged()?Outcome.ACKNOWLEDGED:Outcome.ACKNOWLEDGEMENT_PENDING;
        }catch(InterruptedException interrupted){
            Thread.currentThread().interrupt();
            return Outcome.ACKNOWLEDGEMENT_PENDING;
        }catch(Exception failure){
            // No raw provider error or token is surfaced. A later trusted
            // retry must re-verify before attempting acknowledgement again.
            return Outcome.ACKNOWLEDGEMENT_PENDING;
        }
    }
}
