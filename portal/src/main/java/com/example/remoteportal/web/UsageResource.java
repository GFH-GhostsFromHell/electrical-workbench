package com.example.remoteportal.web;

import com.example.remoteportal.service.UsageAnalyticsService;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Anonymous usage, sent only by people who agreed. Every value is a fixed choice or a short ID, so nothing typed can pass. */
@RestController
public class UsageResource {
  private static final Set<String> PLATFORMS = Set.of("android", "ios", "windows");
  private static final Set<String> EVENTS = Set.of("workbench_open", "tool_open");
  private static final Pattern CLIENT = Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");
  private static final Pattern VERSION = Pattern.compile("[0-9]{1,5}(\\.[0-9]{1,5}){0,3}");
  private static final Pattern TOOL = Pattern.compile("[a-z0-9][a-z0-9-]{0,59}");
  private final UsageAnalyticsService usage;

  public UsageResource(UsageAnalyticsService usage) { this.usage = usage; }

  public record Report(String event, String platform, String version, String client, Long session, String tool) {}

  @GetMapping("/api/public/usage-config")
  public Map<String, String> config() { return Map.of("measurementId", usage.measurementId()); }

  @PostMapping(value = "/api/public/usage", consumes = MediaType.APPLICATION_JSON_VALUE)
  public ResponseEntity<Void> report(@RequestBody Report r) {
    String tool = r.tool() == null ? "" : r.tool();
    if (r.event() == null || !EVENTS.contains(r.event()) || r.platform() == null || !PLATFORMS.contains(r.platform())
        || !fits(VERSION, r.version()) || !fits(CLIENT, r.client()) || r.session() == null || r.session() < 1
        || r.session() > 99_999_999_999L || "tool_open".equals(r.event()) != fits(TOOL, tool)
        || ("workbench_open".equals(r.event()) && !tool.isEmpty()))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid usage report.");
    usage.record(new UsageAnalyticsService.Event(r.event(), r.platform(), r.version(), r.client(), r.session(), tool));
    return ResponseEntity.noContent().build();
  }

  private static boolean fits(Pattern pattern, String value) { return value != null && pattern.matcher(value).matches(); }
}
