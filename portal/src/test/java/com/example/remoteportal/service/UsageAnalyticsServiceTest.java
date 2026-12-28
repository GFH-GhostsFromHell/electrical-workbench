package com.example.remoteportal.service;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class UsageAnalyticsServiceTest {
  private final List<URI> to = new ArrayList<>();
  private final List<String> sent = new ArrayList<>();
  private final ObjectMapper json = new ObjectMapper();
  private UsageAnalyticsService service(String id, String secret) {
    return new UsageAnalyticsService(id, secret, json, (uri, body) -> { to.add(uri); sent.add(body); });
  }
  private static UsageAnalyticsService.Event tool(String client) {
    return new UsageAnalyticsService.Event("tool_open", "android", "0.1.760", client, 1798416000L, "box-fill");
  }

  @Test void nothingLeavesTheServerUntilBothSettingsExist() {
    assertFalse(service("", "").record(tool("a")));
    assertFalse(service("G-TEST12345", "").record(tool("a")));
    assertFalse(service("", "secret").record(tool("a")));
    UsageAnalyticsService wrong = service("UA-1234-1", "secret");
    assertEquals("", wrong.measurementId());
    assertFalse(wrong.record(tool("a")));
    assertTrue(sent.isEmpty());
  }

  @Test void sendsOnlyTheListedFieldsWithAdvertisingRefused() throws Exception {
    assertTrue(service("G-TEST12345", "s&1").record(tool("a")));
    assertEquals("https://www.google-analytics.com/mp/collect?measurement_id=G-TEST12345&api_secret=s%261", to.get(0).toString());
    JsonNode body = json.readTree(sent.get(0));
    assertEquals(json.readTree("""
        {"client_id":"a","consent":{"ad_user_data":"DENIED","ad_personalization":"DENIED"},
         "events":[{"name":"tool_open","params":{"session_id":"1798416000","engagement_time_msec":1,
           "app_platform":"android","app_version":"0.1.760","tool_id":"box-fill"}}]}"""), body);
  }

  @Test void oneDeviceCannotFloodIt() {
    UsageAnalyticsService usage = service("G-TEST12345", "secret");
    for (int i = 0; i < 300; i++) usage.record(tool("a"));
    // The minute can turn over once during the loop.
    assertTrue(sent.size() == 60 || sent.size() == 120, "sent " + sent.size());
    assertTrue(usage.record(tool("b")));
  }
}
