package com.example.remoteportal.config;

import com.example.remoteportal.service.AppSignInService;
import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.web.PublicSitePageController;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.*;
import org.mockito.Mockito;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** A WWW-Authenticate header makes browsers open a native username/password popup. */
class BrowserSignInPopupTest {
  @Configuration @EnableWebMvc @EnableWebSecurity @Import(SecurityConfig.class)
  static class App {
    @Bean ClientAccountStore accounts(){return Mockito.mock(ClientAccountStore.class);}
    @Bean AppSignInService apps() { return Mockito.mock(AppSignInService.class); }
    @Bean Pages pages(){return new Pages();}
    @Bean PublicSitePageController publicSite(){return new PublicSitePageController();}
  }
  @RestController static class Pages {
    @GetMapping({"/workbench-theme.js","/workbench-themes.css","/favicon.svg","/favicon.ico","/apple-touch-icon.png","/sign-in-scene.webp","/sign-in-scene-midnight.webp","/sign-in-scene-workshop.webp","/tool-catalog.js","/api/profile","/api/admin/users"})
    String ok(){return "ok";}
  }

  private AnnotationConfigWebApplicationContext context;
  private MockMvc mvc;

  @BeforeEach void start(){
    context=new AnnotationConfigWebApplicationContext();
    context.setServletContext(new MockServletContext());
    context.register(App.class);
    context.refresh();
    mvc=MockMvcBuilders.webAppContextSetup(context)
        .addFilters(context.getBean("springSecurityFilterChain",Filter.class)).build();
  }
  @AfterEach void stop(){context.close();}

  private static String basic(String password){
    return "Basic "+Base64.getEncoder().encodeToString(("admin:"+password).getBytes(StandardCharsets.UTF_8));
  }

  @Test void signInPageAssetsArePublic() throws Exception {
    for(String path:new String[]{"/workbench-theme.js","/workbench-themes.css","/favicon.svg","/favicon.ico","/apple-touch-icon.png","/sign-in-scene.webp","/sign-in-scene-midnight.webp","/sign-in-scene-workshop.webp"})
      mvc.perform(get(path).header("Accept","*/*")).andExpect(status().isOk());
  }
  @Test void protectedRequestsStayDeniedWithoutBrowserChallenge() throws Exception {
    for(String path:new String[]{"/tool-catalog.js","/api/profile","/api/admin/users"}){
      mvc.perform(get(path).header("Accept","*/*"))
          .andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("WWW-Authenticate"));
      mvc.perform(get(path).header("X-Requested-With","XMLHttpRequest"))
          .andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("WWW-Authenticate"));
    }
  }
  @Test void wrongPasswordIsRejectedWithoutBrowserChallenge() throws Exception {
    mvc.perform(get("/api/profile").header("Authorization",basic("wrong")))
        .andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("WWW-Authenticate"));
  }
  @Test void nativeAppsCanStillSignInWithBasicCredentials() throws Exception {
    mvc.perform(get("/api/profile").header("Authorization",basic("change-me-now"))).andExpect(status().isOk());
  }
  @Test void protectedPagesStillRedirectToTheSignInPage() throws Exception {
    mvc.perform(get("/portal.html").header("Accept","text/html,application/xhtml+xml,*/*;q=0.8"))
        .andExpect(status().is3xxRedirection()).andExpect(redirectedUrlPattern("**/"));
  }
  @Test void publicSiteAddressesOpenWithoutSignIn() throws Exception {
    for(String page:new String[]{"downloads","privacy","terms","support"})
      mvc.perform(get("/"+page).header("Accept","text/html"))
          .andExpect(status().isOk()).andExpect(forwardedUrl("/"+page+".html"));
  }
}
