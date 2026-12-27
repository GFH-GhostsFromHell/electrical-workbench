package com.example.remoteportal.service;

import com.stripe.StripeClient;
import com.stripe.model.Price;
import com.stripe.model.Subscription;
import com.stripe.model.SubscriptionItem;
import com.stripe.model.SubscriptionItemCollection;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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
  void requiresLiveModeOnTheProductionServiceAndRejectsSandboxEvents() throws Exception {
    when(db.queryForObject("select current_schema", String.class)).thenReturn("public");
    assertFalse(liveService("sk_test_fixture", false, "srv-dbj3eoc9v7es73916h1g").configured("TIER_2"));
    assertFalse(liveService("sk_live_fixture", true, "srv-dbj3eoc9v7es73916h1g").configured("TIER_2"));
    assertFalse(liveService("sk_live_fixture", false, "other-service").configured("TIER_2"));
    TierCheckoutService live = liveService("sk_live_fixture", false, "srv-dbj3eoc9v7es73916h1g");
    assertTrue(live.configured("TIER_2"));
    // Billing stays on at both production addresses while the domain changes over, and nowhere else.
    String service = "srv-dbj3eoc9v7es73916h1g";
    assertTrue(liveService("sk_live_fixture", false, service, "https://electricalworkbench.ca").configured("TIER_2"));
    assertTrue(liveService("sk_live_fixture", false, service, "https://electricalworkbench.ca/").configured("TIER_2"));
    for (String origin : new String[] {"http://electricalworkbench.ca", "https://electricalworkbench.ca.example.com", "https://sandbox.example.invalid"})
      assertFalse(liveService("sk_live_fixture", false, service, origin).configured("TIER_2"));
    String testEvent = event(false);
    assertThrows(IllegalArgumentException.class, () -> live.handleWebhook(testEvent, sign(testEvent)));
    String liveEvent = event(true);
    assertDoesNotThrow(() -> live.handleWebhook(liveEvent, sign(liveEvent)));
    when(db.queryForObject("select current_schema", String.class)).thenReturn(SANDBOX_SCHEMA);
    assertFalse(liveService("sk_live_fixture", false, "srv-dbj3eoc9v7es73916h1g").configured("TIER_2"));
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
    assertDoesNotThrow(() -> TierCheckoutService.validatePrice(price, "TIER_2", false));
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3", false));
    price.setUnitAmount(1999L);
    assertDoesNotThrow(() -> TierCheckoutService.validatePrice(price, "TIER_3", false));
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3", true));
    price.setLivemode(true);
    assertDoesNotThrow(() -> TierCheckoutService.validatePrice(price, "TIER_3", true));
    price.setLivemode(false);
    price.setCurrency("usd");
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3", false));
    price.setCurrency("cad");
    recurring.setIntervalCount(2L);
    assertThrows(IllegalStateException.class, () -> TierCheckoutService.validatePrice(price, "TIER_3", false));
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

  @Test
  void reconcilesDeclinePaymentRenewalPlanChangesAndCancellation() throws Exception {
    JdbcTemplate sandbox = new JdbcTemplate(new DriverManagerDataSource(
        "jdbc:h2:mem:" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE"
            + ";INIT=CREATE SCHEMA IF NOT EXISTS electrical_workbench_sandbox\\;SET SCHEMA electrical_workbench_sandbox"));
    sandbox.execute("""
        create table client_account (username varchar(100) primary key,
          subscription_tier varchar(20), requested_tier varchar(20))
        """);
    sandbox.update("insert into client_account values ('tester','TIER_1','TIER_1')");
    TierCheckoutService service = new TierCheckoutService(sandbox, mock(ClientAccountStore.class),
        "sk_test_fixture", SIGNING_SECRET, "price_tier2", "price_tier3",
        "https://sandbox.example.invalid", false, true, false, "", "bpc_fixture");
    // Exercise entitlement writes with a database and signed event. Stripe's API is stubbed.
    StripeClient stripe = mock(StripeClient.class, RETURNS_DEEP_STUBS);
    ReflectionTestUtils.setField(service, "stripe", stripe);
    service.init();
    Subscription subscription = new Subscription();
    subscription.setLivemode(false);
    subscription.setCustomer("cus_fixture");
    subscription.setMetadata(Map.of("application", "electrical-workbench-sandbox", "username", "tester"));
    SubscriptionItem item = new SubscriptionItem();
    Price price = new Price();
    price.setId("price_tier2");
    item.setPrice(price);
    item.setQuantity(1L);
    SubscriptionItemCollection items = new SubscriptionItemCollection();
    items.setData(List.of(item));
    subscription.setItems(items);
    when(stripe.v1().subscriptions().retrieve("sub_fixture")).thenReturn(subscription);

    subscription.setStatus("incomplete");
    deliver(service, "declined");
    assertEquals("TIER_1", tier(sandbox));
    subscription.setStatus("active");
    deliver(service, "paid");
    deliver(service, "renewed");
    assertEquals("TIER_2", tier(sandbox));
    price.setId("price_tier3");
    deliver(service, "upgrade");
    deliver(service, "paid");
    assertEquals("TIER_3", tier(sandbox));
    price.setId("price_tier2");
    deliver(service, "downgrade");
    assertEquals("TIER_2", tier(sandbox));
    subscription.setStatus("past_due");
    deliver(service, "failed_renewal");
    assertEquals("TIER_1", tier(sandbox));
    subscription.setStatus("active");
    deliver(service, "recovered");
    assertEquals("TIER_2", tier(sandbox));
    subscription.setStatus("canceled");
    deliver(service, "canceled");
    deliver(service, "old_event_arrives_late");
    assertEquals("TIER_1", tier(sandbox));
    assertEquals(9, sandbox.queryForObject("select count(*) from stripe_event_log", Integer.class));
  }

  private static String tier(JdbcTemplate sandbox) {
    return sandbox.queryForObject("select subscription_tier from client_account where username='tester'", String.class);
  }

  private static void deliver(TierCheckoutService service, String id) throws Exception {
    String payload = event(false).replace("evt_fixture", "evt_" + id)
        .replace("\"metadata\":{}", "\"metadata\":{\"application\":\"electrical-workbench-sandbox\",\"username\":\"tester\"}");
    service.handleWebhook(payload, sign(payload));
  }

  private TierCheckoutService service(String key, boolean enabled, String renderService) {
    return new TierCheckoutService(db, mock(ClientAccountStore.class), key, SIGNING_SECRET,
        "price_tier2", "price_tier3", "https://sandbox.example.invalid", false,
        enabled, false, renderService, "bpc_fixture");
  }

  private TierCheckoutService liveService(String key, boolean sandboxEnabled, String serviceId) {
    return liveService(key, sandboxEnabled, serviceId, "https://remote-javafx-portal.onrender.com");
  }

  private TierCheckoutService liveService(String key, boolean sandboxEnabled, String serviceId, String origin) {
    return new TierCheckoutService(db, mock(ClientAccountStore.class), key, SIGNING_SECRET,
        "price_tier2", "price_tier3", origin, false,
        sandboxEnabled, true, serviceId, "bpc_fixture");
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
