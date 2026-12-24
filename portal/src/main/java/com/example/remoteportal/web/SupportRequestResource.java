package com.example.remoteportal.web;

import com.example.remoteportal.service.MailDeliveryService;
import java.security.Principal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mail.MailException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Authenticated, bounded support mail intake. No payment changes or public reviews. */
@RestController
public class SupportRequestResource {
  private static final Set<String> CATEGORIES = Set.of("feedback", "rating", "feature", "bug", "refund", "general");
  private static final Set<String> PLATFORMS = Set.of("ios", "android", "windows", "web", "other");
  private static final Set<String> PROVIDERS = Set.of("apple", "google", "stripe", "unknown");
  private final MailDeliveryService mail;
  private final Map<String, Integer> counts = new HashMap<>();
  private long window = -1;
  private int total;

  public SupportRequestResource(MailDeliveryService mail) { this.mail = mail; }

  public record Request(String category, String platform, Integer rating, String provider,
      String version, String replyEmail, String message) {}

  @PostMapping(value="/api/profile/support-request", consumes=MediaType.APPLICATION_JSON_VALUE,
      headers="X-Workbench-Support=1")
  public Map<String,Object> submit(Principal principal, @RequestBody Request request) {
    if (principal == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    if (request == null) throw invalid();
    String category = field(request.category(), 20);
    String platform = field(request.platform(), 20);
    String provider = field(request.provider(), 20);
    String version = field(request.version(), 80);
    String email = field(request.replyEmail(), 254);
    String message = field(request.message(), 4000);
    if (!CATEGORIES.contains(category) || !PLATFORMS.contains(platform)
        || (!provider.isEmpty() && !PROVIDERS.contains(provider))
        || ("refund".equals(category) && provider.isEmpty())
        || (!email.isEmpty() && !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))
        || (request.rating() != null && (request.rating() < 1 || request.rating() > 5))
        || ("rating".equals(category) && request.rating() == null)
        || (!"rating".equals(category) && message.isBlank())) throw invalid();
    if (!mail.configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    reserve(principal.getName());
    String reference = UUID.randomUUID().toString();
    String body = "Reference: " + reference + "\nAccount: " + principal.getName()
        + "\nCategory: " + category + "\nPlatform: " + platform + "\nApp version: " + version
        + "\nReply email (user supplied): " + email + "\nRating: " + (request.rating() == null ? "Not supplied" : request.rating())
        + "\nPayment provider: " + provider + "\n\n" + message
        + "\n\nSupport intake only. No refund, cancellation or entitlement change has been authorized or processed.";
    try {
      mail.sendSupportRequest(reference, body);
    } catch (MailException | IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Support email could not be sent. Use the email option.");
    }
    return Map.of("sent", true, "reference", reference);
  }

  // A deliberately conservative fixed-window limit per account and per instance.
  private synchronized void reserve(String account) {
    long now = Instant.now().getEpochSecond() / 600;
    if (now != window) { counts.clear(); total = 0; window = now; }
    String key = account.toLowerCase(Locale.ROOT);
    int used = counts.getOrDefault(key, 0);
    if (used >= 5 || total >= 100) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
    counts.put(key, used + 1); total++;
  }

  private static String field(String value, int max) {
    if (value == null) return "";
    if (value.length() > max || value.indexOf(0) >= 0) throw invalid();
    return value.strip();
  }

  private static ResponseStatusException invalid() {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid support request.");
  }
}
