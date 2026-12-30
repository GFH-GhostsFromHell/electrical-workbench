package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.PortalStore;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.security.Principal;
import java.util.List;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PlanRouteFilesControllerTest {
  private final ClientAccountStore accounts=mock(ClientAccountStore.class);
  private final MockMvc web=MockMvcBuilders.standaloneSetup(
      new PlanRouteFilesController(new PortalStore(mock(JdbcTemplate.class),accounts))).build();
  private final Principal worker=()->"worker";

  @Test void routeFilesNeedTierThreeOrFour() throws Exception {
    for(String tier:List.of("TIER_1","TIER_2","TIER_3","TIER_4")){
      when(accounts.tier("worker")).thenReturn(tier);
      boolean open=tier.equals("TIER_3")||tier.equals("TIER_4");
      for(String file:PlanRouteFilesController.FILES)
        web.perform(get("/"+file).principal(worker)).andExpect(status().is(open?200:403))
            .andExpect(header().string("Cache-Control","no-store"));
    }
  }

  @Test void refusesWithoutAnAccountAndOtherSpellings() throws Exception {
    web.perform(get("/plan-route.js")).andExpect(status().isForbidden());
    when(accounts.tier("worker")).thenReturn("TIER_2");
    for(String path:List.of("/plan-route.js/","/plan-route.js/x","/plan-route-engine.js?v=1"))
      web.perform(get(path).principal(worker)).andExpect(status().isForbidden());
    when(accounts.tier("worker")).thenReturn("TIER_3");
    web.perform(get("/plan-route-other.js").principal(worker)).andExpect(status().isNotFound());
  }

  @Test void administratorsCanCheckIt() throws Exception {
    var admin=new UsernamePasswordAuthenticationToken("admin","",AuthorityUtils.createAuthorityList("ROLE_ADMIN"));
    web.perform(get("/plan-route.js").principal(admin)).andExpect(status().isOk());
  }
}
