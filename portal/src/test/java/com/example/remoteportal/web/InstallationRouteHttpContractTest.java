package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class InstallationRouteHttpContractTest {
  private final ClientAccountStore accounts=mock(ClientAccountStore.class);
  private final MockMvc mvc=MockMvcBuilders.standaloneSetup(new InstallationRouteController(accounts)).build();
  private static final String GEOMETRY="""
    {"columns":20,"rows":20,"stepM":0.25,"start":{"x":1,"y":1},"end":{"x":9,"y":1},"obstacles":[],"clearanceM":0.2,"racewayWidthM":0.05,"kind":"CONDUIT"}
    """;
  private static String pkg(boolean reviewed,int index){
    return "{\"geometry\":"+GEOMETRY+",\"routeIndex\":"+index+",\"reviewed\":"+reviewed+"}";
  }
  @BeforeEach void setup(){
    when(accounts.tier("enterprise")).thenReturn("TIER_4");
    when(accounts.get("enterprise")).thenReturn(Map.of("enabled",true,"subscriptionTier","TIER_4"));
  }
  @Test void routeAndPackageContracts() throws Exception {
    mvc.perform(post("/api/installation-route/plan").principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(GEOMETRY))
      .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
      .andExpect(jsonPath("$.routes[0].centerlineM").value(2.0));
    mvc.perform(post("/api/installation-route/package").principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(pkg(true,0)))
      .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
      .andExpect(jsonPath("$.schema").value(1)).andExpect(jsonPath("$.status").value("CONCEPT_NOT_APPROVED"))
      .andExpect(jsonPath("$.segments[0].centrelineM").value(2.0))
      .andExpect(jsonPath("$.totalCentrelineM").value(2.0)).andExpect(jsonPath("$.nextChecks").isArray());
  }
  @Test void invalidRequestsRejected() throws Exception {
    for(String body:new String[]{pkg(false,0),pkg(true,99),"{}", "{"}){
      mvc.perform(post("/api/installation-route/package").principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isBadRequest());
    }
  }
  @Test void forgedIdentityAndDowngradeRejected() throws Exception {
    for(String tier:new String[]{"TIER_1","TIER_2","TIER_3"}){
      when(accounts.tier("member")).thenReturn(tier);
      mvc.perform(post("/api/installation-route/package").principal(()->"member").contentType(MediaType.APPLICATION_JSON)
        .content(pkg(true,0).replaceFirst("\\{","{\"username\":\"enterprise\",\"subscriptionTier\":\"TIER_4\",")))
        .andExpect(status().isForbidden());
    }
    when(accounts.tier("enterprise")).thenReturn("TIER_3");
    mvc.perform(post("/api/installation-route/package").principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(pkg(true,0)))
      .andExpect(status().isForbidden());
    mvc.perform(get("/installation-route.html").principal(()->"enterprise")).andExpect(status().isForbidden());
  }
}
