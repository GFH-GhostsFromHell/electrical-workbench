package com.example.remoteportal.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.Callable;

/**
 * Toronto's current weather for the picture behind sign-in, read from Environment and Climate Change Canada.
 * The server asks once for everybody, so nothing about a visitor is sent. No answer means the plain picture.
 */
@Service
public class TorontoWeatherService {
    static final URI SOURCE = URI.create("https://api.weather.gc.ca/collections/citypageweather-realtime/items/on-143?f=json&lang=en");
    /** The station reports hourly. After this long the report no longer describes the sky outside. */
    static final Duration TOO_OLD = Duration.ofHours(3);
    private static final ObjectMapper JSON = new ObjectMapper();

    /** sky is clear, cloudy, fog, rain or snow. It is null when the weather is not known. */
    public record Weather(String place, String sky, String words, Integer celsius, boolean night, Instant observedAt, String source) {}
    static final Weather UNKNOWN = new Weather("Toronto", null, null, null, false, null, "Environment and Climate Change Canada");

    private final Callable<String> fetch;
    private final Clock clock;
    private volatile Weather last = UNKNOWN;

    @Autowired
    public TorontoWeatherService() { this(TorontoWeatherService::download, Clock.systemUTC()); }
    TorontoWeatherService(Callable<String> fetch, Clock clock) { this.fetch = fetch; this.clock = clock; }

    public Weather current() {
        Weather now = last;
        return now.observedAt() == null || now.observedAt().plus(TOO_OLD).isBefore(clock.instant()) ? UNKNOWN : now;
    }

    @Scheduled(initialDelay = 1_000, fixedDelay = 600_000)
    public void refresh() {
        // A failed or unreadable answer keeps the last report until it is too old.
        try { Weather read = read(JSON.readTree(fetch.call())); if (read.sky() != null) last = read; }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); }
        catch (Exception ex) { org.slf4j.LoggerFactory.getLogger(getClass()).info("Toronto weather is unavailable: {}", ex.getClass().getSimpleName()); }
    }

    private static String download() throws Exception {
        try (HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build()) {
            HttpResponse<String> reply = http.send(HttpRequest.newBuilder(SOURCE).timeout(Duration.ofSeconds(12))
                .header("Accept", "application/json").header("User-Agent", "ElectricalWorkbench/1.0 (Toronto weather for the sign-in picture)").build(), HttpResponse.BodyHandlers.ofString());
            if (reply.statusCode() != 200) throw new java.io.IOException("Status " + reply.statusCode());
            return reply.body();
        }
    }

    static Weather read(JsonNode city) {
        JsonNode now = city.path("properties").path("currentConditions");
        String words = now.path("condition").path("en").asText("").strip();
        int icon = now.path("iconCode").path("value").asInt(-1);
        JsonNode warmth = now.path("temperature").path("value").path("en");
        Double degrees = warmth.isNumber() ? Double.valueOf(warmth.asDouble()) : null;
        Instant seen;
        try { seen = Instant.parse(now.path("timestamp").path("en").asText("")); } catch (java.time.format.DateTimeParseException ex) { return UNKNOWN; }
        String sky = sky(words, icon);
        if (sky == null) return UNKNOWN;
        return new Weather("Toronto", sky, words.isEmpty() ? null : words.substring(0, Math.min(60, words.length())),
            degrees == null ? null : (int) Math.round(degrees), icon >= 30 && icon <= 39, seen, UNKNOWN.source());
    }

    /** The words come first. The icon number is used when a station sends no words, or only what has just ended. */
    static String sky(String words, int icon) {
        String w = words.toLowerCase(Locale.ROOT);
        if (!w.startsWith("recent")) {
            if (has(w, "snow", "flurr", "ice pellet", "ice crystal")) return "snow";
            if (has(w, "rain", "drizzle", "shower", "thunder", "hail", "precipitation")) return "rain";
            if (has(w, "fog", "mist", "haze", "smoke")) return "fog";
            if (has(w, "mostly cloudy", "overcast") || w.equals("cloudy")) return "cloudy";
            if (has(w, "sun", "clear", "partly cloudy", "few clouds")) return "clear";
        }
        return switch (icon) {
            case 0, 1, 2, 30, 31, 32 -> "clear";
            case 3, 10, 33 -> "cloudy";
            case 6, 9, 11, 12, 13, 14, 19, 27, 28, 36, 39 -> "rain";
            case 7, 8, 15, 16, 17, 18, 25, 26, 37, 38, 40 -> "snow";
            case 23, 24, 44 -> "fog";
            default -> null;
        };
    }
    private static boolean has(String words, String... any) { for (String one : any) if (words.contains(one)) return true; return false; }
}
