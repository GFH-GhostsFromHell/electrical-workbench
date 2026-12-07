package com.example.remoteportal.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.Map;
import java.util.Set;

/** Pure validation of a response fetched from Google, never client-provided JSON. */
public final class PlayPurchasePolicy {
    private PlayPurchasePolicy() {}
    public static final String PACKAGE = "com.gfh.electricalworkbench";
    public static final Map<String,String> TIERS = Map.of("ewb_tier2_monthly","TIER_2","ewb_tier3_monthly","TIER_3");
    private static final Set<String> ENTITLED = Set.of("SUBSCRIPTION_STATE_ACTIVE","SUBSCRIPTION_STATE_IN_GRACE_PERIOD","SUBSCRIPTION_STATE_CANCELED");
    private static final Set<String> KNOWN = Set.of("SUBSCRIPTION_STATE_ACTIVE","SUBSCRIPTION_STATE_IN_GRACE_PERIOD","SUBSCRIPTION_STATE_CANCELED",
        "SUBSCRIPTION_STATE_PENDING","SUBSCRIPTION_STATE_ON_HOLD","SUBSCRIPTION_STATE_PAUSED","SUBSCRIPTION_STATE_EXPIRED","SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED");
    public record Verified(String productId,String tier,String state,Instant expiry,boolean entitled,boolean acknowledged,boolean testPurchase,String linkedToken,String successfulOrderId) {
        public Verified(String productId,String tier,String state,Instant expiry,boolean entitled,boolean acknowledged,boolean testPurchase,String linkedToken) {
            this(productId,tier,state,expiry,entitled,acknowledged,testPurchase,linkedToken,"");
        }
        public Verified(String productId,String tier,String state,Instant expiry,boolean entitled,boolean acknowledged,boolean testPurchase) {
            this(productId,tier,state,expiry,entitled,acknowledged,testPurchase,"");
        }
    }

    public static Verified verify(JsonNode response, String expectedAccountId, boolean allowTestPurchase, Instant now) {
        if (response == null || !response.isObject() || now == null) throw new IllegalArgumentException("Invalid purchase response");
        if (expectedAccountId == null || !expectedAccountId.matches("[a-f0-9]{64}"))
            throw new IllegalArgumentException("Invalid account binding");
        String bound = response.path("externalAccountIdentifiers").path("obfuscatedExternalAccountId").asText("");
        if (!java.security.MessageDigest.isEqual(expectedAccountId.getBytes(java.nio.charset.StandardCharsets.US_ASCII),
                bound.getBytes(java.nio.charset.StandardCharsets.US_ASCII)))
            throw new IllegalArgumentException("Purchase account mismatch");
        boolean test = response.hasNonNull("testPurchase");
        if (test && !allowTestPurchase) throw new IllegalArgumentException("Test purchase not permitted");
        String state = response.path("subscriptionState").asText("");
        if (!KNOWN.contains(state)) throw new IllegalArgumentException("Unknown subscription state");
        JsonNode lines = response.path("lineItems");
        if (!lines.isArray() || lines.size()!=1) throw new IllegalArgumentException("Unsupported subscription items");
        JsonNode line=lines.get(0);
        String product=line.path("productId").asText("");
        String tier=TIERS.get(product);
        if (tier==null || !"monthly".equals(line.path("offerDetails").path("basePlanId").asText("")) ||
            !line.path("autoRenewingPlan").isObject())
            throw new IllegalArgumentException("Unrecognized subscription plan");
        Instant expiry;
        try { expiry=Instant.parse(line.path("expiryTime").asText("")); }
        catch (RuntimeException bad) { throw new IllegalArgumentException("Missing or invalid expiry"); }
        String ack=response.path("acknowledgementState").asText("");
        if (!Set.of("ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED","ACKNOWLEDGEMENT_STATE_PENDING").contains(ack))
            throw new IllegalArgumentException("Unknown acknowledgement state");
        String linked=response.path("linkedPurchaseToken").asText("");
        if(!linked.isEmpty() && !linked.matches("[A-Za-z0-9._~-]{10,4096}"))throw new IllegalArgumentException("Invalid linked purchase token");
        String order=line.path("latestSuccessfulOrderId").asText("");
        if(!order.isEmpty() && !order.matches("[A-Za-z0-9._~-]{10,200}"))throw new IllegalArgumentException("Invalid provider order");
        return new Verified(product,tier,state,expiry,ENTITLED.contains(state)&&expiry.isAfter(now),
            "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED".equals(ack),test,linked,order);
    }
}
