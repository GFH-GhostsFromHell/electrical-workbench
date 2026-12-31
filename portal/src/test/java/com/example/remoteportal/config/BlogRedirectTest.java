package com.example.remoteportal.config;

import com.example.remoteportal.service.AppSignInService;
import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.web.*;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.context.annotation.*;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.net.URI;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Exercises /blog through the real security rules. */
class BlogRedirectTest {
  private static final String BLOG = "https://blog.electricalworkbench.ca";

  @Configuration @EnableWebMvc @EnableWebSecurity @Import(SecurityConfig.class)
  static class App {
    @Bean ClientAccountStore accounts() { return Mockito.mock(ClientAccountStore.class); }
    @Bean AppSignInService apps() { return Mockito.mock(AppSignInService.class); }
  }

  private interface Check { void run(MockMvc mvc) throws Exception; }

  private static void with(String setting, Check check) throws Exception {
    try (var context = new AnnotationConfigWebApplicationContext()) {
      context.setServletContext(new MockServletContext());
      // The same name the Render environment uses.
      if (setting != null) context.getEnvironment().getPropertySources()
          .addFirst(new MapPropertySource("blog", Map.of("EWB_BLOG_URL", setting)));
      context.register(App.class, BlogAddress.class, BlogRedirectController.class, LoginPageController.class);
      context.refresh();
      check.run(MockMvcBuilders.webAppContextSetup(context)
          .addFilters(context.getBean("springSecurityFilterChain", Filter.class)).build());
    }
  }

  @Test void signedOutReadersReachTheSamePageOnTheBlog() throws Exception {
    with(BLOG + "/", mvc -> {
      mvc.perform(get("/blog")).andExpect(status().isFound()).andExpect(header().string("Location", BLOG + "/"));
      mvc.perform(get("/blog/")).andExpect(header().string("Location", BLOG + "/"));
      mvc.perform(head("/blog")).andExpect(status().isFound()).andExpect(header().string("Location", BLOG + "/"));
      mvc.perform(get(URI.create("/blog/article-format/worked-example/?ewb_q=3%20phase%26x")))
          .andExpect(header().string("Location", BLOG + "/article-format/worked-example/?ewb_q=3%20phase%26x"))
          .andExpect(header().string("Cache-Control", "no-store"));
    });
  }

  @Test void withoutAValidSettingTheBlogAddressLeadsHome() throws Exception {
    for (String setting : new String[]{"", " ", "http://blog.electricalworkbench.ca", "https://example.com",
        "https://blog.electricalworkbench.ca.example.com", "https://blog.electricalworkbench.ca/x"})
      with(setting, mvc -> mvc.perform(get("/blog/anything")).andExpect(status().isFound())
          .andExpect(header().string("Location", "/")));
  }

  @Test void signInPageLinksToTheBlogOnlyWhenItIsOn() throws Exception {
    String link = "<a href=\"/blog\">Blog</a>";
    with(BLOG, mvc -> mvc.perform(get("/")).andExpect(status().isOk()).andExpect(content().string(containsString(link))));
    with("", mvc -> mvc.perform(get("/")).andExpect(status().isOk()).andExpect(content().string(not(containsString(link)))));
  }

  @Test void theBlogIsOnUnlessItIsSwitchedOff() throws Exception {
    with(null, mvc -> mvc.perform(get("/blog")).andExpect(status().isFound())
        .andExpect(header().string("Location", BLOG + "/")));
  }

  @Test void nothingElseBecomesPublic() throws Exception {
    with(BLOG, mvc -> {
      for (String path : new String[]{"/blogger", "/blog-admin", "/portal.html", "/api/profile"})
        mvc.perform(get(path).header("Accept", "*/*")).andExpect(status().isUnauthorized());
      mvc.perform(post("/blog")).andExpect(status().isForbidden());
    });
  }
}
