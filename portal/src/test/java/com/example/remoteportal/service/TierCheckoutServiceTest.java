package com.example.remoteportal.service;

import com.stripe.model.Price;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TierCheckoutServiceTest {
  private static final String SIGNING_SECRET = "fixture-only-signing-secret";
  private static final String SANDBOX_SCHEMA = "electrical_workbench_sandbox";
  private final JdbcTemplate db = mock(JdbcTemplate.class);

  @Test
  void requiresExplicitSandboxFlagTestKeySeparateRenderServiceAndSeparateSchema() {
    when(db.queryForObject("select current_schema", String.class)).thenReturn(SANDBOX_SCHEMA);
    assertTrue(service("sk_test_fixture", true, "").configured("TIER_2"));
    assertFalse(service("sk_test_fixture", false, "").configured("TIER_2"));
    assertFalse(service("sk_live_fixture", true, "").configured("TIER_2"));
    assertFalse(service("sk_test_fixture", true, "srv-dbj3eoc9v7es73916h1g").configured("TIER_2"));
    when(db.queryForObject("select current_schema", String.class)).thenReturn("public");
    assertFalse(service("sk_test_fixture", true, "").configured("TIER_2"));
  }

  @Test
  void validatesMonthlyCadPricesAndRejectsOtherTerms() {
    Price price = new Price();
    price.setActive(true);
    price.setLivemode(false);
    price.setCurrency("cad");
    price.setUnitAmount(999L);
    Price.Recurring recurring = new Price.Recurring();
    recurring.setInterval("month");
    recurring.setIntervalCount(1L);
    price.setRecurring(recurring);
    assertDoesNotThrow(() -> TierCheckoutService.validatePrice(price, "TIER_2"));
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3"));
    price.setUnitAmount(1999L);
    assertDoesNotThrow(() -> TierCheckoutService.validatePrice(price, "TIER_3"));
    price.setCurrency("usd");
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3"));
    price.setCurrency("cad");
    recurring.setIntervalCount(2L);
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3"));
  }

  @Test
  void rejectsLiveAndTamperedEventsAndIgnoresUnrelatedSandboxSubscriptions() throws Exception {
    when(db.queryForObject("select current_schema", String.class)).thenReturn(SANDBOX_SCHEMA);
    TierCheckoutService service = service("sk_test_fixture", true, "");
    clearInvocations(db);

    String liveEvent = event(true);
    assertThrows(IllegalArgumentException.class, () -> service.handleWebhook(liveEvent, sign(liveEvent)));
    String testEvent = event(false);
    assertThrows(com.stripe.exception.SignatureVerificationException.class,
        () -> service.handleWebhook(testEvent, sign(liveEvent)));
    assertDoesNotThrow(() -> service.handleWebhook(testEvent, sign(testEvent)));
    verifyNoInteractions(db);
  }

  private TierCheckoutService service(String key, boolean enabled, String renderService) {
    return new TierCheckoutService(db, mock(ClientAccountStore.class), key, SIGNING_SECRET,
        "price_tier2", "price_tier3", "https://sandbox.example.invalid", false,
        enabled, renderService, "bpc_fixture");
  }

  private static String event(boolean live) {
    return """
        {"id":"evt_fixture","object":"event","type":"customer.subscription.updated",
         "livemode":%s,"data":{"object":{"id":"sub_fixture","object":"subscription","metadata":{}}}}
        """.formatted(live);
  }

  private static String sign(String payload) throws Exception {
    long timestamp = Instant.now().getEpochSecond();
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(SIGNING_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
    byte[] signature = mac.doFinal((timestamp + "." + payload).getBytes(StandardCharsets.UTF_8));
    return "t=" + timestamp + ",v1=" + HexFormat.of().formatHex(signature);
  }
}
