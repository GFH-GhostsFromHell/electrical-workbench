package com.example.remoteportal.web;

import com.example.remoteportal.service.MailDeliveryService;
import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mail.MailException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Public requests to test the Android or iPhone app. Each one is emailed to the owner, who adds the
 * person in Google Play Console or App Store Connect. Nothing is stored here, and nothing is ever
 * sent to the address typed in, so the form cannot be used to email strangers.
 */
@RestController
public class TesterRequestResource {
  private static final Map<String, String> STORES = Map.of(
      "android", "Android. Add this Google account in Google Play Console, Internal testing, Testers. Then send them the join link shown there.",
      "ios", "iPhone or iPad. Add this Apple Account in App Store Connect, TestFlight. Someone outside your App Store Connect team goes in an external testing group.");
  private final MailDeliveryService mail;
  private final Map<String, Integer> counts = new HashMap<>();
  private long window = -1;
  private int total;

  public TesterRequestResource(MailDeliveryService mail) { this.mail = mail; }

  /** website is a field people never see. Only automatic form fillers complete it. */
  public record Request(String platform, String name, String email, String website) {}

  @PostMapping(value = "/api/public/tester-request", consumes = MediaType.APPLICATION_JSON_VALUE, headers = "X-Workbench-Tester=1")
  public Map<String, Object> submit(@RequestBody Request request) {
    String platform = field(request.platform(), 10), name = field(request.name(), 80), email = field(request.email(), 254);
    if (!STORES.containsKey(platform) || name.isEmpty() || !email.matches("[^\\s@<>,;]+@[^\\s@<>,;]+\\.[^\\s@<>,;]+"))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    if (request.website() != null && !request.website().isBlank()) return Map.of("sent", true);
    if (!mail.configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    reserve(email);
    try {
      mail.sendTesterRequest("ios".equals(platform) ? "iPhone" : "Android",
          "Name: " + name + "\nEmail: " + email + "\nApp: " + STORES.get(platform)
          + "\n\nSent from the public tester page. The address has not been verified.");
    } catch (MailException | IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
    }
    return Map.of("sent", true);
  }

  // Per hour and per server: three for one address (both apps and a retry), thirty in all.
  private synchronized void reserve(String email) {
    long now = Instant.now().getEpochSecond() / 3600;
    if (now != window) { counts.clear(); total = 0; window = now; }
    String key = email.toLowerCase(Locale.ROOT);
    int used = counts.getOrDefault(key, 0);
    if (used >= 3 || total >= 30) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
    counts.put(key, used + 1); total++;
  }

  private static String field(String value, int max) {
    if (value == null) return "";
    if (value.length() > max || value.chars().anyMatch(Character::isISOControl)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    return value.strip();
  }
}
