package com.example.remoteportal.service;

import java.time.Instant;
import java.sql.Timestamp;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class PlayUnifiedEntitlementTest {
    @Test void independentProviderGrantCannotRemoveExistingEntitlement(){
        Instant now=Instant.parse("2026-12-07T00:00:00Z");
        Timestamp future=Timestamp.from(now.plusSeconds(3600)),past=Timestamp.from(now.minusSeconds(1));
        assertEquals("TIER_3",ClientAccountStore.effectiveTier("TIER_1","TIER_3",future,now));
        assertEquals("TIER_2",ClientAccountStore.effectiveTier("TIER_2","TIER_3",past,now));
        assertEquals("TIER_4",ClientAccountStore.effectiveTier("TIER_4","TIER_2",future,now));
        assertEquals("TIER_1",ClientAccountStore.effectiveTier("TIER_1","TIER_4",future,now));
        assertEquals("TIER_2",ClientAccountStore.effectiveTier("TIER_2",null,null,now));
    }
    @Test void threeProvidersPreserveHighestUnexpiredEntitlement(){
        Instant now=Instant.now();
        Timestamp future=Timestamp.from(now.plusSeconds(60)),past=Timestamp.from(now.minusSeconds(1));
        assertEquals("TIER_3",ClientAccountStore.effectiveTier("TIER_1","TIER_2",future,"TIER_3",future,now));
        assertEquals("TIER_2",ClientAccountStore.effectiveTier("TIER_1","TIER_2",future,"TIER_3",past,now));
        assertEquals("TIER_4",ClientAccountStore.effectiveTier("TIER_4","TIER_2",future,"TIER_3",future,now));
        assertEquals("TIER_3",ClientAccountStore.effectiveTier("TIER_3",null,null,"TIER_2",future,now));
    }
    @Test void sandboxConfigurationFailsClosed(){
        assertTrue(PlayBillingSandboxService.sandboxAllowed("https://sandbox.example.com","srv-sandbox","electrical_workbench_sandbox"));
        assertFalse(PlayBillingSandboxService.sandboxAllowed("https://remote-javafx-portal.onrender.com","srv-sandbox","electrical_workbench_sandbox"));
        for(String host:new String[]{"electricalworkbench.ca","www.electricalworkbench.ca","ElectricalWorkbench.ca"})
            assertFalse(PlayBillingSandboxService.sandboxAllowed("https://"+host,"srv-sandbox","electrical_workbench_sandbox"));
        assertFalse(PlayBillingSandboxService.sandboxAllowed("https://sandbox.example.com","srv-dbj3eoc9v7es73916h1g","electrical_workbench_sandbox"));
        assertFalse(PlayBillingSandboxService.sandboxAllowed("https://sandbox.example.com","srv-sandbox","public"));
        assertFalse(PlayBillingSandboxService.sandboxAllowed("http://sandbox.example.com","srv-sandbox","electrical_workbench_sandbox"));
    }
}
