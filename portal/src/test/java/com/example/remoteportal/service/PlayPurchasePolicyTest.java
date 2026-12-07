package com.example.remoteportal.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class PlayPurchasePolicyTest {
    private static final String ACCOUNT="a".repeat(64);
    private static final Instant NOW=Instant.parse("2026-12-07T00:00:00Z");
    private final ObjectMapper mapper=new ObjectMapper();
    private ObjectNode purchase(String state,String expiry) {
        var root=mapper.createObjectNode();
        root.put("subscriptionState",state);
        root.put("acknowledgementState","ACKNOWLEDGEMENT_STATE_PENDING");
        root.putObject("externalAccountIdentifiers").put("obfuscatedExternalAccountId",ACCOUNT);
        var line=root.putArray("lineItems").addObject();
        line.put("productId","ewb_tier2_monthly").put("expiryTime",expiry);
        line.putObject("offerDetails").put("basePlanId","monthly");
        line.putObject("autoRenewingPlan").put("autoRenewEnabled",true);
        return root;
    }
    @Test void activeGraceAndCanceledBeforeExpiryQualify() {
        for(String state:new String[]{"ACTIVE","IN_GRACE_PERIOD","CANCELED"}) {
            var result=PlayPurchasePolicy.verify(purchase("SUBSCRIPTION_STATE_"+state,"2027-01-01T00:00:00Z"),ACCOUNT,false,NOW);
            assertTrue(result.entitled());assertEquals("TIER_2",result.tier());assertFalse(result.acknowledged());
        }
    }
    @Test void expiredOrUnpaidDoesNotQualify() {
        for(String state:new String[]{"PENDING","ON_HOLD","PAUSED","EXPIRED","PENDING_PURCHASE_CANCELED"})
            assertFalse(PlayPurchasePolicy.verify(purchase("SUBSCRIPTION_STATE_"+state,"2027-01-01T00:00:00Z"),ACCOUNT,false,NOW).entitled());
        assertFalse(PlayPurchasePolicy.verify(purchase("SUBSCRIPTION_STATE_ACTIVE","2026-12-06T00:00:00Z"),ACCOUNT,false,NOW).entitled());
    }
    @Test void rejectsWrongAccountTestPurchaseUnknownPlanAndMalformedResponse() {
        var root=purchase("SUBSCRIPTION_STATE_ACTIVE","2027-01-01T00:00:00Z");
        assertThrows(IllegalArgumentException.class,()->PlayPurchasePolicy.verify(root,"b".repeat(64),false,NOW));
        root.putObject("testPurchase");
        assertThrows(IllegalArgumentException.class,()->PlayPurchasePolicy.verify(root,ACCOUNT,false,NOW));
        assertTrue(PlayPurchasePolicy.verify(root,ACCOUNT,true,NOW).testPurchase());
        root.remove("testPurchase");
        ((ObjectNode)root.path("lineItems").get(0)).put("productId","wrong");
        assertThrows(IllegalArgumentException.class,()->PlayPurchasePolicy.verify(root,ACCOUNT,false,NOW));
        assertThrows(IllegalArgumentException.class,()->PlayPurchasePolicy.verify(mapper.createObjectNode(),ACCOUNT,false,NOW));
    }
}
