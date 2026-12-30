package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;

class TorontoWeatherServiceTest {
    /** Cut down from the service's own answer for Toronto on 2026-12-30. */
    private static String report(String words, int icon, String degrees, String at) {
        return "{\"properties\":{\"currentConditions\":{\"iconCode\":{\"value\":" + icon + "},\"timestamp\":{\"en\":\"" + at + "\"},\"temperature\":{\"value\":{\"en\":" + degrees + "}},\"condition\":{\"en\":\"" + words + "\"}}}}";
    }
    private static TorontoWeatherService at(String time, java.util.concurrent.Callable<String> fetch) { return new TorontoWeatherService(fetch, Clock.fixed(Instant.parse(time), ZoneOffset.UTC)); }

    @Test void readsTheOfficialReport() {
        var service = at("2026-12-30T03:30:00Z", () -> report("Partly Cloudy", 32, "-0.3", "2026-12-30T03:00:00Z"));
        assertNull(service.current().sky());
        service.refresh(); var now = service.current();
        assertEquals("clear", now.sky()); assertEquals("Partly Cloudy", now.words()); assertEquals(0, now.celsius()); assertTrue(now.night());
        assertEquals("Toronto", now.place()); assertEquals("Environment and Climate Change Canada", now.source());
    }
    @Test void everyKindOfSky() {
        String[][] cases = {{"Sunny","clear"},{"Mainly Sunny","clear"},{"Clear","clear"},{"Mostly Cloudy","cloudy"},{"Cloudy","cloudy"},{"Fog","fog"},{"Mist","fog"},{"Freezing Fog","fog"},
            {"Light Rain","rain"},{"Drizzle","rain"},{"Freezing Rain","rain"},{"Thunderstorm","rain"},{"Light Rain and Fog","rain"},{"Light Snow","snow"},{"Light Snow Shower","snow"},{"Blowing Snow","snow"},{"Rain and Snow","snow"}};
        for (String[] c : cases) assertEquals(c[1], TorontoWeatherService.sky(c[0], -1), c[0]);
        assertEquals("snow", TorontoWeatherService.sky("", 16)); assertEquals("fog", TorontoWeatherService.sky("", 24));
        assertEquals("cloudy", TorontoWeatherService.sky("Recent Snow", 10)); assertNull(TorontoWeatherService.sky("", -1)); assertNull(TorontoWeatherService.sky("Not Observed", 29));
    }
    @Test void anOldFailedOrOddAnswerIsNeverShownAsCurrent() {
        var answer = new AtomicReference<>(report("Snow", 17, "-5.6", "2026-12-30T03:00:00Z"));
        var service = at("2026-12-30T03:30:00Z", answer::get);
        service.refresh(); assertEquals("snow", service.current().sky()); assertEquals(-6, service.current().celsius());
        for (String bad : new String[]{"not json", "{}", report("Snow", 17, "1", "soon")}) { answer.set(bad); service.refresh(); assertEquals("snow", service.current().sky(), bad); }
        var late = at("2026-12-30T06:30:00Z", () -> report("Snow", 17, "-5", "2026-12-30T03:00:00Z"));
        late.refresh(); assertNull(late.current().sky()); assertNull(late.current().celsius());
        var noWarmth = at("2026-12-30T03:30:00Z", () -> report("Fog", 24, "null", "2026-12-30T03:00:00Z"));
        noWarmth.refresh(); assertEquals("fog", noWarmth.current().sky()); assertNull(noWarmth.current().celsius());
    }
}
