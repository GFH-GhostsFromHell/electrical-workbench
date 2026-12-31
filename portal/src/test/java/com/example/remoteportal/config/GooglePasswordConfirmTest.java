package com.example.remoteportal.config;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.remoteportal.service.ClientAccountStore;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

/** One correct password on the sign-in page connects the Google sign-in that was waiting for it, through the real filters. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:google-confirm;DB_CLOSE_DELAY=-1", "spring.datasource.driver-class-name=org.h2.Driver", "GOOGLE_CLIENT_ID=fixture", "GOOGLE_CLIENT_SECRET=fixture"})
@AutoConfigureMockMvc
class GooglePasswordConfirmTest {
  @Autowired private MockMvc web;
  @Autowired private ClientAccountStore accounts;
  @Autowired private JdbcTemplate db;

  @BeforeEach void people() {
    db.update("delete from client_account where username in ('owner1','other1')");
    accounts.upsert("owner1", "Owner", "owner1@example.com", "owner-pass-123", true, "TIER_2");
    accounts.upsert("other1", "Other", "other1@example.com", "other-pass-123", true, "TIER_1");
  }

  private MockHttpSession waiting(long secondsAgo) {
    MockHttpSession session = new MockHttpSession();
    SecurityConfig.GooglePending.remember(session, "owner1@example.com", "owner-sub");
    session.setAttribute(SecurityConfig.GooglePending.ISSUED, Instant.now().getEpochSecond() - secondsAgo);
    return session;
  }

  private void signIn(MockHttpSession session, String name, String password, String goesTo) throws Exception {
    web.perform(post("/login").session(session).param("username", name).param("password", password)).andExpect(redirectedUrl(goesTo));
  }

  private Object provider(String username) { return accounts.get(username).get("authProvider"); }

  @Test void aWrongPasswordConnectsNothingAndTheRightOneThenDoes() throws Exception {
    MockHttpSession session = waiting(5);
    signIn(session, "owner1@example.com", "wrong", "/?error=1");
    assertEquals("PASSWORD", provider("owner1"));
    signIn(session, "owner1@example.com", "owner-pass-123", "/portal.html");
    assertEquals("PASSWORD_GOOGLE", provider("owner1"));
    assertEquals("owner1", accounts.ensureGoogleAccount("owner1@example.com", "Owner", "owner-sub"));
    assertEquals("TIER_2", accounts.tier("owner1"));
  }

  @Test void anotherAccountSignsInWithoutBeingConnected() throws Exception {
    signIn(waiting(5), "other1", "other-pass-123", "/portal.html");
    assertEquals("PASSWORD", provider("other1"));
    assertEquals("PASSWORD", provider("owner1"));
  }

  @Test void anOldGoogleSignInIsForgotten() throws Exception {
    signIn(waiting(601), "owner1", "owner-pass-123", "/portal.html");
    assertEquals("PASSWORD", provider("owner1"));
  }

  @Test void anOrdinarySignInIsUnchanged() throws Exception {
    signIn(new MockHttpSession(), "owner1", "owner-pass-123", "/portal.html");
    assertEquals("PASSWORD", provider("owner1"));
  }
}
