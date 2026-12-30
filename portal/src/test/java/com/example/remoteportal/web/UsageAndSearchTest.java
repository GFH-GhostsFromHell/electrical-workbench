package com.example.remoteportal.web;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.remoteportal.service.PublicSite;
import com.example.remoteportal.service.UsageAnalyticsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Through the real security rules, signed out, as a search engine or an app sees it. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:usage-search;DB_CLOSE_DELAY=-1", "spring.datasource.driver-class-name=org.h2.Driver"})
@AutoConfigureMockMvc
class UsageAndSearchTest {
  private static final String GOOD = """
      {"event":"tool_open","platform":"ios","version":"0.4.0","client":"0b5e3c1e-7d3f-4b59-9c55-0a3a5f7e1c22","session":1798416000,"tool":"box-fill"}""";
  @Autowired private MockMvc web;
  @MockitoBean private UsageAnalyticsService usage;

  @Test void searchEnginesCanReadWhatTheyNeed() throws Exception {
    web.perform(get("/robots.txt")).andExpect(status().isOk()).andExpect(content().string(containsString("Sitemap: " + PublicSite.ADDRESS + "/sitemap.xml")));
    String map = web.perform(get("/sitemap.xml")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    for (String page : PublicSite.PAGES) {
      assertTrue(map.contains("<loc>" + PublicSite.ADDRESS + page + "</loc><lastmod>" + PublicSite.UPDATED + "</lastmod>"), page);
      web.perform(get(page)).andExpect(status().isOk()).andExpect(header().string("Link", "<" + PublicSite.ADDRESS + page + ">; rel=\"canonical\""));
    }
    web.perform(get("/google9a69fff20bf05fc6.html")).andExpect(status().isOk()).andExpect(content().string("google-site-verification: google9a69fff20bf05fc6.html"));
    web.perform(get("/fbb3bdf0a578e932fd3f2475a05a8cbb.txt")).andExpect(status().isOk()).andExpect(content().string("fbb3bdf0a578e932fd3f2475a05a8cbb"));
    web.perform(get("/")).andExpect(content().string(containsString("msvalidate.01")));
    for (String page : PublicSite.PAGES.stream().filter(p -> p.startsWith("/tools/")).toList()) web.perform(get(page + ".html")).andExpect(status().isOk());
    web.perform(get("/tools/box-fill.webp")).andExpect(status().isOk());
    web.perform(get("/tools/share.png")).andExpect(status().isOk());
    web.perform(get("/tools/nothing-here")).andExpect(status().isNotFound());
    web.perform(get("/usage.js")).andExpect(status().isOk());
    web.perform(get("/box-fill.html").accept(MediaType.TEXT_HTML)).andExpect(status().is3xxRedirection()).andExpect(header().doesNotExist("Link"));
  }

  @Test void takesACompleteReportWithoutASignIn() throws Exception {
    when(usage.measurementId()).thenReturn("G-TEST12345");
    web.perform(get("/api/public/usage-config")).andExpect(status().isOk()).andExpect(jsonPath("$.measurementId").value("G-TEST12345"));
    web.perform(post("/api/public/usage").contentType(MediaType.APPLICATION_JSON).content(GOOD)).andExpect(status().isNoContent());
    verify(usage).record(new UsageAnalyticsService.Event("tool_open", "ios", "0.4.0", "0b5e3c1e-7d3f-4b59-9c55-0a3a5f7e1c22", 1798416000L, "box-fill"));
  }

  @Test void refusesAnythingThatCouldHoldPersonalText() throws Exception {
    String[][] changes = {{"box-fill", "Smith house 12"}, {"box-fill", ""}, {"tool_open", "purchase"}, {"\"ios\"", "\"mine\""},
        {"0.4.0", "bryn@example.com"}, {"0b5e3c1e-7d3f-4b59-9c55-0a3a5f7e1c22", "bryn"}, {"1798416000", "-1"}, {"tool_open", "workbench_open"}};
    for (String[] change : changes)
      web.perform(post("/api/public/usage").contentType(MediaType.APPLICATION_JSON).content(GOOD.replace(change[0], change[1]))).andExpect(status().isBadRequest());
    verify(usage, never()).record(any());
  }
}
