package com.example.remoteportal.service;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class ApsAutomationClientTest {
    @Test void missingCredentialsFailClosed() {
        var client=new ApsAutomationClient("id","");
        assertFalse(client.configured());
        assertThrows(IllegalStateException.class,client::discoverEngines);
    }
    @Test void configurationDoesNotRequireNetwork() {
        assertTrue(new ApsAutomationClient("synthetic-id","synthetic-secret").configured());
    }
}
