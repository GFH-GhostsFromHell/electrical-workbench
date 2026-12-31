package com.example.remoteportal.config;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.GoogleAccountException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.test.web.servlet.MockMvc;

/** Each failure gives one fixed word, and the profile form gets the reason through the real server. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:google-failure;DB_CLOSE_DELAY=-1", "spring.datasource.driver-class-name=org.h2.Driver", "GOOGLE_CLIENT_ID=fixture", "GOOGLE_CLIENT_SECRET=fixture"})
@AutoConfigureMockMvc
class GoogleFailureTest {
  @Autowired private MockMvc web;
  @Autowired private ClientAccountStore accounts;

  private static OAuth2AuthenticationException google(String code) { return new OAuth2AuthenticationException(new OAuth2Error(code, "someone@example.com", null)); }

  @Test void eachFailureIsOneFixedWord() {
    for (var reason : GoogleAccountException.Reason.values())
      assertEquals(reason.name().toLowerCase(), SecurityConfig.googleFailure(new OAuth2AuthenticationException(new OAuth2Error("google_account_unavailable"), "x", new GoogleAccountException(reason, "someone@example.com"))));
    assertEquals("setup", SecurityConfig.googleFailure(google("invalid_token_response")));
    assertEquals("setup", SecurityConfig.googleFailure(google("invalid_client")));
    assertEquals("cancelled", SecurityConfig.googleFailure(google("access_denied")));
    assertEquals("expired", SecurityConfig.googleFailure(google("authorization_request_not_found")));
    assertEquals("unavailable", SecurityConfig.googleFailure(google("<script>\nforged")));
    assertEquals("scriptforged", SecurityConfig.googleErrorCode(google("<script>\nforged")));
  }

  @Test void aReturnThatNobodyStartedGoesBackToTheSignInPage() throws Exception {
    web.perform(get("/login/oauth2/code/google").param("code", "x").param("state", "x")).andExpect(redirectedUrl("/?googleError=expired"));
  }

  @Test void theProfileFormIsToldWhatToFix() throws Exception {
    accounts.upsert("noemail", "No Email", null, "right-pass-123", true, "TIER_4");
    accounts.upsert("holder", "Holder", "held@example.com", "holder-pass-123", true, "TIER_1");
    String me = "Basic " + java.util.Base64.getEncoder().encodeToString("noemail:right-pass-123".getBytes());
    web.perform(post("/api/profile/google/link/start").header("Authorization", me).header("X-Requested-With", "XMLHttpRequest").contentType(MediaType.APPLICATION_JSON).content("{\"currentPassword\":\"right-pass-123\"}"))
        .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Add an email to your profile before connecting Google."));
    web.perform(put("/api/profile").header("Authorization", me).contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"No Email\",\"email\":\"held@example.com\"}"))
        .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already uses this email address")));
    web.perform(put("/api/profile").header("Authorization", me).contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"No Email\",\"email\":\"mine@example.com\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.email").value("mine@example.com"));
    web.perform(post("/api/profile/google/link/start").header("Authorization", me).header("X-Requested-With", "XMLHttpRequest").contentType(MediaType.APPLICATION_JSON).content("{\"currentPassword\":\"right-pass-123\"}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.url").value("/oauth2/authorization/google"));
  }
}
