package com.example.remoteportal.web;

import com.example.remoteportal.service.AppleBillingSandboxService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AppleBillingResourceTest {
    @Test void disabledEndpointsCannotInitiateOrVerifyPurchase(){
        @SuppressWarnings("unchecked") ObjectProvider<AppleBillingSandboxService> services=mock(ObjectProvider.class);
        var resource=new AppleBillingResource(services);
        assertEquals(false,resource.options(()->"alice").get("enabled"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,
            ()->resource.reserve(()->"alice",new AppleBillingResource.Reserve(UUID.randomUUID()))).getStatusCode());
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,
            ()->resource.verify(()->"alice",new AppleBillingResource.Receipt("fixture"))).getStatusCode());
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,
            ()->resource.receive(new AppleBillingResource.Notification("fixture"))).getStatusCode());
    }
    @Test void authenticatedPrincipalIsOnlyAccountSource(){
        @SuppressWarnings("unchecked") ObjectProvider<AppleBillingSandboxService> services=mock(ObjectProvider.class);
        var sandbox=mock(AppleBillingSandboxService.class);
        when(services.getIfAvailable()).thenReturn(sandbox);
        var resource=new AppleBillingResource(services);
        when(sandbox.verify("alice","fixture")).thenReturn(Map.of("testOnly",true,"accepted",true));
        assertEquals(true,resource.verify(()->"alice",new AppleBillingResource.Receipt("fixture")).get("accepted"));
        assertEquals(HttpStatus.BAD_REQUEST,assertThrows(ResponseStatusException.class,
            ()->resource.verify(()->"bob",new AppleBillingResource.Receipt("x".repeat(65537)))).getStatusCode());
        verify(sandbox).verify("alice","fixture");
        verifyNoMoreInteractions(sandbox);
    }
}
