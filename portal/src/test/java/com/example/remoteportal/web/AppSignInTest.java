package com.example.remoteportal.web;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.remoteportal.service.AppSignInService;
import com.example.remoteportal.service.ClientAccountStore;
import java.util.Base64;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

/** An installed app signing in through the website, over the real filters. The password form stands in for Google's page. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:app-sign-in;DB_CLOSE_DELAY=-1", "spring.datasource.driver-class-name=org.h2.Driver", "GOOGLE_CLIENT_ID=fixture", "GOOGLE_CLIENT_SECRET=fixture"})
@AutoConfigureMockMvc
class AppSignInTest {
  // RFC 7636, appendix B
  private static final String VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", STATE = "s".repeat(43);
  @Autowired private MockMvc web;
  @Autowired private ClientAccountStore accounts;
  @Autowired private AppSignInService apps;
  @Autowired private JdbcTemplate db;

  @BeforeEach void person() {
    db.update("delete from client_account where username in ('appuser','someone')");
    accounts.upsert("appuser", "App User", "appuser@example.com", "right-pass-123", true, "TIER_2");
    accounts.upsert("someone", "Someone", "someone@example.com", "other-pass-123", true, "TIER_1");
  }

  private static String basic(String name, String secret) { return "Basic " + Base64.getEncoder().encodeToString((name + ":" + secret).getBytes()); }
  private int bootstrap(String name, String secret) throws Exception {
    return web.perform(get("/api/client/bootstrap").header("Authorization", basic(name, secret))).andReturn().getResponse().getStatus();
  }
  private String key() { return apps.exchange(apps.issueCode("appuser", CHALLENGE), VERIFIER).key(); }

  @Test void theWholeWayFromTheAppAndBack() throws Exception {
    MockHttpSession browser = new MockHttpSession();
    web.perform(get("/app-sign-in").session(browser).param("challenge", CHALLENGE).param("state", STATE)).andExpect(redirectedUrl("/oauth2/authorization/google"));
    String google = web.perform(get("/oauth2/authorization/google").session(browser)).andExpect(status().is3xxRedirection()).andReturn().getResponse().getRedirectedUrl();
    assertTrue(google.startsWith("https://accounts.google.com/") && google.contains("prompt=select_account") && google.contains("nonce=") && google.contains("state="), google);
    web.perform(post("/login").session(browser).param("username", "appuser").param("password", "right-pass-123")).andExpect(redirectedUrl("/app-signed-in"));
    String page = web.perform(get("/app-signed-in").session(browser)).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse().getContentAsString();
    assertTrue(page.contains("appuser@example.com") && page.contains("package=com.gfh.electricalworkbench;end") && page.contains("state=" + STATE), page);
    assertTrue(browser.isInvalid(), "the browser is not left signed in");
    var code = Pattern.compile("code=([A-Za-z0-9_-]+)").matcher(page);
    assertTrue(code.find());
    String body = "{\"code\":\"" + code.group(1) + "\",\"verifier\":\"" + VERIFIER + "\"}";
    String answer = web.perform(post("/api/public/app-sign-in/exchange").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()).andExpect(jsonPath("$.username").value("appuser")).andReturn().getResponse().getContentAsString();
    web.perform(post("/api/public/app-sign-in/exchange").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
    String key = answer.replaceAll(".*\"key\":\"([^\"]+)\".*", "$1");
    assertEquals(200, bootstrap("appuser", key));
    // The app opens its online pages through the ordinary form.
    web.perform(post("/login").param("username", "appuser").param("password", key)).andExpect(redirectedUrl("/portal.html"));
    web.perform(post("/api/public/app-sign-in/end").contentType(MediaType.APPLICATION_JSON).content("{\"key\":\"" + key + "\"}")).andExpect(status().isNoContent());
    assertEquals(401, bootstrap("appuser", key));
  }

  @Test void anOrdinaryWebsiteSignInIsUnchanged() throws Exception {
    MockHttpSession browser = new MockHttpSession();
    assertFalse(web.perform(get("/oauth2/authorization/google").session(browser)).andReturn().getResponse().getRedirectedUrl().contains("prompt="));
    web.perform(post("/login").session(browser).param("username", "appuser").param("password", "right-pass-123")).andExpect(redirectedUrl("/portal.html"));
    web.perform(get("/app-signed-in").session(browser)).andExpect(redirectedUrl("/portal.html"));
    web.perform(get("/app-sign-in").param("challenge", "short").param("state", STATE)).andExpect(redirectedUrl("/?googleError=expired"));
  }

  @Test void aStolenCodeIsUselessWithoutTheAppsSecretAndIsUsedUp() {
    String code = apps.issueCode("appuser", CHALLENGE);
    assertThrows(IllegalArgumentException.class, () -> apps.exchange(code, "x".repeat(43)));
    assertThrows(IllegalArgumentException.class, () -> apps.exchange(code, VERIFIER));
    String late = apps.issueCode("appuser", CHALLENGE);
    db.update("update app_sign_in_code set expires_at=timestamp '2020-01-01 00:00:00'");
    assertThrows(IllegalArgumentException.class, () -> apps.exchange(late, VERIFIER));
  }

  @Test void aKeyIsForOneAccountAndIsNotItsPassword() throws Exception {
    String key = key();
    assertEquals(401, bootstrap("someone", key));
    assertEquals(401, bootstrap("admin", key));
    assertEquals(401, bootstrap("appuser", key + "x"));
    assertEquals(200, bootstrap("appuser", "right-pass-123"));
    assertThrows(IllegalArgumentException.class, () -> accounts.changePassword("appuser", key, "new-pass-12345"));
    assertThrows(IllegalArgumentException.class, () -> accounts.requirePasswordForGoogleLink("appuser", key));
    assertEquals(0, db.queryForObject("select count(*) from app_sign_in_key where key_hash=?", Integer.class, key), "only a hash is kept");
  }

  @Test void whatEndsAKey() throws Exception {
    String changed = key();
    accounts.changePassword("appuser", "right-pass-123", "new-pass-12345");
    assertEquals(401, bootstrap("appuser", changed));
    String lost = key();
    web.perform(post("/api/profile/app-sign-ins/end-all").header("Authorization", basic("appuser", "new-pass-12345"))).andExpect(status().isForbidden());
    assertEquals(200, bootstrap("appuser", lost));
    web.perform(post("/api/profile/app-sign-ins/end-all").header("Authorization", basic("appuser", "new-pass-12345")).header("X-Requested-With", "XMLHttpRequest")).andExpect(status().isNoContent());
    assertEquals(401, bootstrap("appuser", lost));
    String idle = key();
    db.update("update app_sign_in_key set last_used_at=timestamp '2020-01-01 00:00:00'");
    assertEquals(401, bootstrap("appuser", idle));
    String off = key();
    db.update("update client_account set enabled=false where username='appuser'");
    assertEquals(401, bootstrap("appuser", off));
    db.update("delete from client_account where username='appuser'");
    assertEquals(0, db.queryForObject("select count(*) from app_sign_in_key where username='appuser'", Integer.class));
  }
}
