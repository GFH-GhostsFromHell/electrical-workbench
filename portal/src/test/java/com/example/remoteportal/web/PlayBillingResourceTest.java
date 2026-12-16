package com.example.remoteportal.web;

import com.example.remoteportal.service.PlayBillingSandboxService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlayBillingResourceTest {
    @Test void defaultDisabledApiCannotReserveOrVerifyPurchases(){
        @SuppressWarnings("unchecked") ObjectProvider<PlayBillingSandboxService> services=mock(ObjectProvider.class);
        var endpoint=new PlayBillingResource(services);
        assertEquals(false,endpoint.options(()->"alice").get("enabled"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,
            ()->endpoint.reserve(()->"alice",new PlayBillingResource.Start(UUID.randomUUID()))).getStatusCode());
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,
            ()->endpoint.verify(()->"alice",new PlayBillingResource.Purchase("test-token-123456789"))).getStatusCode());
    }
    @Test void verificationUsesAuthenticatedAccountAndRejectsMalformedToken(){
        @SuppressWarnings("unchecked") ObjectProvider<PlayBillingSandboxService> services=mock(ObjectProvider.class);
        PlayBillingSandboxService sandbox=mock(PlayBillingSandboxService.class);
        when(services.getIfAvailable()).thenReturn(sandbox);
        when(sandbox.verify("alice","test-token-123456789")).thenReturn(Map.of("testOnly",true,"outcome","ACKNOWLEDGED"));
        var endpoint=new PlayBillingResource(services);
        assertEquals("ACKNOWLEDGED",endpoint.verify(()->"alice",new PlayBillingResource.Purchase("test-token-123456789")).get("outcome"));
        assertEquals(HttpStatus.BAD_REQUEST,assertThrows(ResponseStatusException.class,
            ()->endpoint.verify(()->"bob",new PlayBillingResource.Purchase("../invalid"))).getStatusCode());
        verify(sandbox).verify("alice","test-token-123456789");
        verifyNoMoreInteractions(sandbox);
    }
}
