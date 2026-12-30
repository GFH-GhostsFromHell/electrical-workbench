package com.example.remoteportal.web;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.remoteportal.service.MailDeliveryService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mail.MailSendException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class TesterRequestResourceTest {
  private final MailDeliveryService mail = mock(MailDeliveryService.class);
  private final MockMvc web = MockMvcBuilders.standaloneSetup(new TesterRequestResource(mail)).build();

  @BeforeEach void mailIsOn() { when(mail.configured()).thenReturn(true); }

  private ResultActions ask(String platform, String name, String email, String website) throws Exception {
    return web.perform(post("/api/public/tester-request").header("X-Workbench-Tester", "1").contentType(MediaType.APPLICATION_JSON)
        .content("{\"platform\":\"" + platform + "\",\"name\":\"" + name + "\",\"email\":\"" + email + "\",\"website\":\"" + website + "\"}"));
  }

  @Test void emailsTheOwnerForEachPhone() throws Exception {
    ask("android", "Pat", "pat@example.com", "").andExpect(status().isOk()).andExpect(jsonPath("$.sent").value(true));
    ask("ios", "Pat", "pat@example.com", "").andExpect(status().isOk());
    verify(mail).sendTesterRequest(eq("Android"), contains("pat@example.com"));
    verify(mail).sendTesterRequest(eq("iPhone"), contains("TestFlight"));
  }

  @Test void refusesBadDetails() throws Exception {
    String[][] bad = {{"windows", "Pat", "pat@example.com"}, {"ios", " ", "pat@example.com"}, {"ios", "Pat", "pat"},
        {"ios", "Pat", "a@b.ca,c@d.ca"}, {"ios", "Pat\\nBcc: x", "pat@example.com"}, {"ios", "P".repeat(81), "pat@example.com"}};
    for (String[] b : bad) ask(b[0], b[1], b[2], "").andExpect(status().isBadRequest());
    verify(mail, never()).sendTesterRequest(any(), any());
  }

  @Test void dropsAutomaticFormFillers() throws Exception {
    ask("ios", "Pat", "pat@example.com", "http://spam.example").andExpect(status().isOk());
    verify(mail, never()).sendTesterRequest(any(), any());
  }

  @Test void limitsOneAddressAndTheWholeServer() throws Exception {
    for (int i = 0; i < 3; i++) ask("ios", "Pat", "pat@example.com", "").andExpect(status().isOk());
    ask("ios", "Pat", "PAT@example.com", "").andExpect(status().isTooManyRequests());
    for (int i = 0; i < 27; i++) ask("ios", "Pat", "p" + i + "@example.com", "").andExpect(status().isOk());
    ask("ios", "Pat", "last@example.com", "").andExpect(status().isTooManyRequests());
  }

  @Test void neverSaysSentWhenItWasNot() throws Exception {
    doThrow(new MailSendException("test")).when(mail).sendTesterRequest(any(), any());
    ask("ios", "Pat", "pat@example.com", "").andExpect(status().isBadGateway());
    when(mail.configured()).thenReturn(false);
    ask("ios", "Pat", "pat@example.com", "").andExpect(status().isServiceUnavailable());
  }
}
