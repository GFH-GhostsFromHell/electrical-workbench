package com.example.remoteportal.service;

import com.apple.itunes.storekit.client.AppStoreServerAPIClient;
import com.apple.itunes.storekit.model.*;
import com.apple.itunes.storekit.verification.SignedDataVerifier;
import java.io.InputStream;
import java.time.Instant;
import java.util.*;

/** Staged sandbox verifier. No Spring bean, live credentials, purchase endpoint or entitlement write. */
public final class AppleSandboxVerifier {
    private final AppStoreServerAPIClient api;
    private final SignedDataVerifier signed;
    private final String group;
    public AppleSandboxVerifier(Set<InputStream> trustedAppleRoots,String iapPrivateKey,String keyId,String issuerId,String group){
        if(trustedAppleRoots==null||trustedAppleRoots.isEmpty()||group==null||group.isBlank())
            throw new IllegalArgumentException("Apple sandbox verification configuration missing");
        this.group=group;
        signed=new SignedDataVerifier(trustedAppleRoots,ApplePurchasePolicy.BUNDLE,null,Environment.SANDBOX,true);
        api=new AppStoreServerAPIClient(iapPrivateKey,keyId,issuerId,ApplePurchasePolicy.BUNDLE,Environment.SANDBOX);
    }
    /** Verify the device JWS, then re-read Apple's current subscription status. Never grant from a stale client receipt. */
    public ApplePurchasePolicy.Verified verify(String jws,UUID expectedAccount) throws Exception {
        try {
            if(jws==null || jws.length()>65536 || !jws.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"))
                throw new IllegalArgumentException("Invalid signed transaction");
            var submitted=signed.verifyAndDecodeTransaction(jws);
            ApplePurchasePolicy.identity(submitted,expectedAccount,group,Environment.SANDBOX);
            return refresh(submitted.getOriginalTransactionId(),expectedAccount);
        } catch(Exception failed) {
            throw new IllegalStateException("Apple subscription verification unavailable");
        }
    }

    /** Fresh server status, usable without persisting the original signed receipt. */
    public ApplePurchasePolicy.Verified refresh(String originalId,UUID expectedAccount) {
        try {
            if(!ApplePurchasePolicy.validId(originalId)||expectedAccount==null)throw new IllegalArgumentException();
            var response=api.getAllSubscriptionStatuses(originalId,null);
            if(response==null||response.getEnvironment()!=Environment.SANDBOX||
               !ApplePurchasePolicy.BUNDLE.equals(response.getBundleId())||response.getData()==null)
                throw new IllegalArgumentException("Unexpected Apple status response");
            List<ApplePurchasePolicy.Verified> matches=new ArrayList<>();
            for(var subscription:response.getData()){
                if(!group.equals(subscription.getSubscriptionGroupIdentifier())||subscription.getLastTransactions()==null)continue;
                for(var latest:subscription.getLastTransactions()){
                    if(!originalId.equals(latest.getOriginalTransactionId()))continue;
                    var current=signed.verifyAndDecodeTransaction(latest.getSignedTransactionInfo());
                    if(!originalId.equals(current.getOriginalTransactionId()))
                        throw new IllegalArgumentException("Apple transaction lineage mismatch");
                    JWSRenewalInfoDecodedPayload renewal=null;
                    if(latest.getStatus()==Status.BILLING_GRACE_PERIOD){
                        if(latest.getSignedRenewalInfo()==null)throw new IllegalArgumentException("Missing signed renewal information");
                        renewal=signed.verifyAndDecodeRenewalInfo(latest.getSignedRenewalInfo());
                    }
                    matches.add(ApplePurchasePolicy.evaluate(current,expectedAccount,group,Environment.SANDBOX,latest.getStatus(),renewal,Instant.now()));
                }
            }
            if(matches.size()!=1)throw new IllegalArgumentException("Current subscription not uniquely verified");
            return matches.getFirst();
        } catch(Exception failed) {
            // Do not propagate raw JWS, credentials or provider responses.
            throw new IllegalStateException("Apple subscription verification unavailable");
        }
    }
    public record Notice(String originalId,UUID account){}
    public Notice notification(String jws) {
        try {
            if(jws==null||jws.length()>131072)throw new IllegalArgumentException();
            var payload=signed.verifyAndDecodeNotification(jws);
            var data=payload.getData();
            if(data==null||data.getSignedTransactionInfo()==null)return null;
            var txn=signed.verifyAndDecodeTransaction(data.getSignedTransactionInfo());
            ApplePurchasePolicy.identity(txn,txn.getAppAccountToken(),group,Environment.SANDBOX);
            return new Notice(txn.getOriginalTransactionId(),txn.getAppAccountToken());
        } catch(Exception rejected){throw new IllegalArgumentException("Invalid Apple notification");}
    }
}
