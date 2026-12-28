package com.example.remoteportal.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Passes anonymous app usage to Google Analytics. The apps hold no Google key and Google never sees the device's address.
 * Only the fields below leave the server: no account, calculation, project or free text. See docs/USAGE_ANALYTICS.md.
 */
@Service
public class UsageAnalyticsService {
  private static final Logger LOG = LoggerFactory.getLogger(UsageAnalyticsService.class);
  private static final Pattern MEASUREMENT_ID = Pattern.compile("G-[A-Z0-9]{6,14}");
  private static final int PER_DEVICE = 60, PER_MINUTE = 1200;

  /** Everything one event may contain. The caller has already checked each value. */
  public record Event(String name, String platform, String version, String client, long session, String tool) {}

  /** Separate from the service so a test never contacts Google. */
  interface Sender { void send(URI to, String json); }

  private final String measurementId, secret;
  private final ObjectMapper json;
  private final Sender sender;
  private final Map<String, Integer> counts = new HashMap<>();
  private long minute = -1;
  private int total;

  @Autowired
  public UsageAnalyticsService(@Value("${GA_MEASUREMENT_ID:}") String measurementId,
      @Value("${GA_API_SECRET:}") String secret, ObjectMapper json) {
    this(measurementId, secret, json, overHttps());
  }

  UsageAnalyticsService(String measurementId, String secret, ObjectMapper json, Sender sender) {
    String id = measurementId == null ? "" : measurementId.strip();
    if (!id.isEmpty() && !MEASUREMENT_ID.matcher(id).matches()) {
      LOG.warn("GA_MEASUREMENT_ID is not a Google Analytics web ID (G-...). Usage analytics stays off.");
      id = "";
    }
    this.measurementId = id;
    this.secret = secret == null ? "" : secret.strip();
    this.json = json;
    this.sender = sender;
  }

  /** Public by design: every visitor who agrees receives it. Empty while analytics is off. */
  public String measurementId() { return measurementId; }

  /** False when the event was dropped, because analytics is off or the limit is reached. */
  public boolean record(Event event) {
    if (measurementId.isEmpty() || secret.isEmpty() || !allowed(event.client())) return false;
    Map<String, Object> params = new LinkedHashMap<>();
    params.put("session_id", Long.toString(event.session()));
    params.put("engagement_time_msec", 1);
    params.put("app_platform", event.platform());
    params.put("app_version", event.version());
    if (!event.tool().isEmpty()) params.put("tool_id", event.tool());
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("client_id", event.client());
    body.put("consent", Map.of("ad_user_data", "DENIED", "ad_personalization", "DENIED"));
    body.put("events", List.of(Map.of("name", event.name(), "params", params)));
    try {
      sender.send(URI.create("https://www.google-analytics.com/mp/collect?measurement_id=" + measurementId
          + "&api_secret=" + java.net.URLEncoder.encode(secret, java.nio.charset.StandardCharsets.UTF_8)),
          json.writeValueAsString(body));
      return true;
    } catch (JsonProcessingException | RuntimeException failure) {
      // The address holds the secret, so only the kind of failure is logged.
      LOG.debug("Usage event not sent: {}", failure.getClass().getSimpleName());
      return false;
    }
  }

  // The endpoint needs no sign-in, so one device or a script cannot flood it.
  private synchronized boolean allowed(String client) {
    long now = System.currentTimeMillis() / 60_000;
    if (now != minute) { counts.clear(); total = 0; minute = now; }
    int used = counts.getOrDefault(client, 0);
    if (used >= PER_DEVICE || total >= PER_MINUTE) return false;
    counts.put(client, used + 1); total++;
    return true;
  }

  private static Sender overHttps() {
    HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    return (to, body) -> http.sendAsync(HttpRequest.newBuilder(to).timeout(Duration.ofSeconds(10))
        .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build(),
        HttpResponse.BodyHandlers.discarding());
  }
}
