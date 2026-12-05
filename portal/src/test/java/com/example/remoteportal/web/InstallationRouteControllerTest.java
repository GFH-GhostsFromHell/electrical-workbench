package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.InstallationRoutePlanner.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class InstallationRouteControllerTest {
  private final ClientAccountStore accounts=mock(ClientAccountStore.class);
  private final InstallationRouteController controller=new InstallationRouteController(accounts);
  private final Principal user=()->"test";
  private final Request request=new Request(20,20,.25,new Point(1,1),new Point(9,1),List.of(),.2,.05,"CONDUIT");

  @Test void lowerTiersAndNoAccountAreDenied() throws Exception {
    for(String tier:List.of("TIER_1","TIER_2","TIER_3","ADMIN")){
      when(accounts.tier("test")).thenReturn(tier);
      assertEquals(403,controller.page(user).getStatusCode().value());
      assertEquals(403,assertThrows(ResponseStatusException.class,()->controller.plan(user,request)).getStatusCode().value());
    }
    assertEquals(403,controller.page(null).getStatusCode().value());
  }
  @Test void activeEnterpriseOnlyAndRecheckOnEachRequest() throws Exception {
    when(accounts.tier("test")).thenReturn("TIER_4");
    when(accounts.get("test")).thenReturn(Map.of("enabled",true,"subscriptionTier","TIER_4"));
    assertEquals(200,controller.page(user).getStatusCode().value());
    assertEquals(200,controller.plan(user,request).getStatusCode().value());
    assertTrue(controller.page(user).getHeaders().getCacheControl().contains("no-store"));
    when(accounts.get("test")).thenReturn(Map.of("enabled",false,"subscriptionTier","TIER_4"));
    assertEquals(403,controller.page(user).getStatusCode().value());
    assertEquals(403,assertThrows(ResponseStatusException.class,()->controller.plan(user,request)).getStatusCode().value());
  }
  @Test void entitlementDatabaseFailureFailsClosed(){
    when(accounts.tier("test")).thenThrow(new IllegalStateException("unavailable"));
    assertEquals(403,assertThrows(ResponseStatusException.class,()->controller.plan(user,request)).getStatusCode().value());
  }
}
